import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { orderTemplateSchema, parseBody } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const templates = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "SHOPKEEPER",
    },
    async (tx) => {
      const rows = await tx.orderTemplate.findMany({
        where: { shopkeeperId: business.id },
        include: {
          wholesaler: { select: { id: true, businessName: true, city: true, state: true } },
        },
        orderBy: { updatedAt: "desc" },
      });

      const productIds = Array.from(
        new Set(
          rows.flatMap((r) =>
            Array.isArray(r.items)
              ? (r.items as Array<{ productId?: string }>).map((i) => i.productId).filter((v): v is string => Boolean(v))
              : []
          )
        )
      );

      if (productIds.length === 0) return rows;

      const liveProducts = await tx.product.findMany({
        where: { id: { in: productIds }, isActive: true },
        select: {
          id: true,
          name: true,
          brand: true,
          unit: true,
          imageUrl: true,
          mrp: true,
          sellingPrice: true,
          minOrderQty: true,
          hsnCode: true,
          gstRate: true,
          barcode: true,
          wholesaleSlabs: true,
          schemeBuyQty: true,
          schemeFreeQty: true,
        },
      });
      const prodMap = new Map(liveProducts.map((p) => [p.id, p]));

      return rows.map((row) => ({
        ...row,
        items: Array.isArray(row.items)
          ? (row.items as Array<Record<string, unknown>>).map((item) => {
              const pid = typeof item.productId === "string" ? item.productId : "";
              const live = prodMap.get(pid);
              if (!live) return { ...item, unavailable: true };
              return {
                ...item,
                name: live.name,
                brand: live.brand,
                unit: live.unit,
                imageUrl: live.imageUrl,
                mrp: Number(live.mrp),
                sellingPrice: Number(live.sellingPrice),
                minOrderQty: live.minOrderQty,
                hsnCode: live.hsnCode,
                gstRate: Number(live.gstRate),
                barcode: live.barcode,
                wholesaleSlabs: live.wholesaleSlabs,
                schemeBuyQty: live.schemeBuyQty,
                schemeFreeQty: live.schemeFreeQty,
                unavailable: false,
              };
            })
          : [],
      }));
    }
  );

  return NextResponse.json(serializeDecimals({ templates }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(orderTemplateSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const products = await prisma.product.findMany({
      where: {
        id: { in: d.items.map((i) => i.productId) },
        wholesalerId: d.wholesalerId,
        isActive: true,
      },
      select: { id: true, name: true, brand: true, unit: true, sellingPrice: true, minOrderQty: true, imageUrl: true },
    });
    const prodMap = new Map(products.map((p) => [p.id, p]));
    const cleanItems = d.items
      .filter((i) => prodMap.has(i.productId))
      .map((i) => {
        const p = prodMap.get(i.productId)!;
        return {
          productId: p.id,
          name: p.name,
          brand: p.brand,
          unit: p.unit,
          sellingPrice: Number(p.sellingPrice),
          minOrderQty: p.minOrderQty,
          imageUrl: p.imageUrl,
          quantity: Math.max(i.quantity, p.minOrderQty),
        };
      });

    if (cleanItems.length === 0) {
      return NextResponse.json(
        { error: "No valid catalogue products matched for this template" },
        { status: 400 }
      );
    }

    const template = await prisma.orderTemplate.create({
      data: {
        shopkeeperId: business.id,
        wholesalerId: d.wholesalerId,
        name: d.name,
        items: cleanItems,
      },
      include: {
        wholesaler: { select: { id: true, businessName: true, city: true } },
      },
    });

    return NextResponse.json(serializeDecimals({ template }), { status: 201 });
  } catch (error) {
    console.error("Create template error:", error);
    return NextResponse.json({ error: "Failed to save order template" }, { status: 500 });
  }
}
