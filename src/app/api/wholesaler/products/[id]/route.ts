import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals, normalizeImageUrl } from "@/lib/utils";
import { parseBody, productPatchSchema } from "@/lib/validators";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const product = await prisma.product.findFirst({
    where: { id, wholesalerId: auth.ctx.business!.id },
    include: {
      category: { select: { id: true, name: true, slug: true } },
      inventory: true,
    },
  });

  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  return NextResponse.json(serializeDecimals({ product }));
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  const existing = await prisma.product.findFirst({
    where: { id, wholesalerId: business.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(productPatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    if (d.categoryId !== undefined) {
      const cat = await prisma.productCategory.findUnique({
        where: { id: d.categoryId },
        select: { id: true },
      });
      if (!cat) {
        return NextResponse.json({ error: "Selected category not found" }, { status: 400 });
      }
    }

    const product = await prisma.$transaction(async (tx) => {
      if (
        d.quantityAvailable !== undefined ||
        d.lowStockThreshold !== undefined ||
        d.isAvailable !== undefined
      ) {
        await tx.inventory.upsert({
          where: { productId: id },
          update: {
            ...(d.quantityAvailable !== undefined
              ? { quantityAvailable: d.quantityAvailable, lastRestockedAt: new Date() }
              : {}),
            ...(d.lowStockThreshold !== undefined
              ? { lowStockThreshold: d.lowStockThreshold }
              : {}),
            ...(d.isAvailable !== undefined ? { isAvailable: d.isAvailable } : {}),
          },
          create: {
            productId: id,
            wholesalerId: business.id,
            quantityAvailable: d.quantityAvailable ?? 0,
            lowStockThreshold: d.lowStockThreshold ?? 10,
            isAvailable: d.isAvailable ?? (d.quantityAvailable ?? 0) > 0,
          },
        });
      }

      return tx.product.update({
        where: { id },
        data: {
          ...(d.name !== undefined ? { name: d.name } : {}),
          ...(d.brand !== undefined ? { brand: d.brand } : {}),
          ...(d.categoryId !== undefined ? { categoryId: d.categoryId } : {}),
          ...(d.catalogGroup !== undefined ? { catalogGroup: d.catalogGroup } : {}),
          ...(d.sku !== undefined ? { sku: d.sku } : {}),
          ...(d.description !== undefined ? { description: d.description } : {}),
          ...(d.imageUrl !== undefined ? { imageUrl: normalizeImageUrl(d.imageUrl) } : {}),
          ...(d.sellingPrice !== undefined ? { sellingPrice: d.sellingPrice } : {}),
          ...(d.mrp !== undefined ? { mrp: d.mrp } : {}),
          ...(d.hsnCode !== undefined ? { hsnCode: d.hsnCode } : {}),
          ...(d.gstRate !== undefined ? { gstRate: d.gstRate } : {}),
          ...(d.barcode !== undefined ? { barcode: d.barcode } : {}),
          ...(d.wholesaleSlabs !== undefined ? { wholesaleSlabs: d.wholesaleSlabs } : {}),
          ...(d.schemeBuyQty !== undefined ? { schemeBuyQty: d.schemeBuyQty } : {}),
          ...(d.schemeFreeQty !== undefined ? { schemeFreeQty: d.schemeFreeQty } : {}),
          ...(d.unit !== undefined ? { unit: d.unit } : {}),
          ...(d.minOrderQty !== undefined ? { minOrderQty: d.minOrderQty } : {}),
          ...(d.isNewArrival !== undefined ? { isNewArrival: d.isNewArrival } : {}),
          ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          inventory: true,
        },
      });
    });

    return NextResponse.json(serializeDecimals({ product }));
  } catch (error) {
    console.error("Update product error:", error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.product.findFirst({
    where: { id, wholesalerId: auth.ctx.business!.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  await prisma.product.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
