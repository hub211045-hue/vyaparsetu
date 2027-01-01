import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { createBulkNotifications } from "@/lib/notifications";
import { serializeDecimals, normalizeImageUrl } from "@/lib/utils";
import { parseBody, productSchema } from "@/lib/validators";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const categoryId = req.nextUrl.searchParams.get("categoryId")?.trim() || "";
  const onlyNew = req.nextUrl.searchParams.get("newArrivals") === "true";

  const products = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    async (tx) =>
      tx.product.findMany({
        where: {
          wholesalerId: business.id,
          ...(categoryId ? { categoryId } : {}),
          ...(onlyNew ? { isNewArrival: true } : {}),
          ...(q
            ? {
                OR: [
                  { name: { contains: q, mode: "insensitive" } },
                  { brand: { contains: q, mode: "insensitive" } },
                  { sku: { contains: q, mode: "insensitive" } },
                ],
              }
            : {}),
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          inventory: {
            include: {
              batches: {
                where: { quantityRemaining: { gt: 0 } },
                orderBy: [{ expiryDate: { sort: "asc", nulls: "last" } }],
                take: 5,
              },
            },
          },
        },
        orderBy: [{ createdAt: "desc" }],
      })
  );

  return NextResponse.json(serializeDecimals({ products }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(productSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const category = await prisma.productCategory.findUnique({
      where: { id: d.categoryId },
    });
    if (!category) {
      return NextResponse.json({ error: "Selected category not found" }, { status: 400 });
    }

    const product = await prisma.$transaction(async (tx) => {
      const created = await tx.product.create({
        data: {
          wholesalerId: business.id,
          categoryId: d.categoryId,
          sku: d.sku ?? null,
          name: d.name,
          description: d.description ?? null,
          brand: d.brand,
          imageUrl: normalizeImageUrl(d.imageUrl),
          sellingPrice: d.sellingPrice,
          mrp: d.mrp ?? null,
          hsnCode: d.hsnCode ?? null,
          gstRate: d.gstRate ?? 0,
          barcode: d.barcode ?? null,
          wholesaleSlabs: d.wholesaleSlabs ?? [],
          schemeBuyQty: d.schemeBuyQty ?? null,
          schemeFreeQty: d.schemeFreeQty ?? null,
          unit: d.unit,
          minOrderQty: d.minOrderQty,
          isNewArrival: d.isNewArrival,
          isActive: d.isActive,
          catalogGroup: d.catalogGroup ?? null,
          inventory: {
            create: {
              wholesalerId: business.id,
              quantityAvailable: d.quantityAvailable,
              lowStockThreshold: d.lowStockThreshold,
              isAvailable: d.isAvailable ?? d.quantityAvailable > 0,
              lastRestockedAt: d.quantityAvailable > 0 ? new Date() : null,
            },
          },
        },
        include: {
          category: { select: { id: true, name: true, slug: true } },
          inventory: {
            include: {
              batches: {
                where: { quantityRemaining: { gt: 0 } },
                orderBy: [{ expiryDate: { sort: "asc", nulls: "last" } }],
                take: 5,
              },
            },
          },
        },
      });

      if (d.isNewArrival && d.isActive) {
        const connections = await tx.shopkeeperWholesalerConnection.findMany({
          where: { wholesalerId: business.id, status: "ACCEPTED" },
          include: { shopkeeper: { select: { ownerProfileId: true } } },
        });
        await createBulkNotifications(
          connections.map((c) => ({
            recipientProfileId: c.shopkeeper.ownerProfileId,
            type: "NEW_PRODUCT",
            title: `New Arrival: ${created.name}`,
            message: `${business.businessName} added ${created.brand} ${created.name} (INR ${Number(created.sellingPrice).toFixed(2)}/${created.unit}).`,
            linkUrl: "/shopkeeper/new-arrivals",
            relatedEntityType: "Product",
            relatedEntityId: created.id,
          })),
          tx
        );
      }

      return created;
    });

    return NextResponse.json(serializeDecimals({ product }), { status: 201 });
  } catch (error) {
    console.error("Create product error:", error);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}
