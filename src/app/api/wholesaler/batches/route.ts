import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { inventoryBatchSchema, parseBody } from "@/lib/validators";

function getBatchExpiryStatus(expiryDate: Date | null): {
  status: "EXPIRED" | "EXPIRING_SOON" | "WATCH" | "FRESH" | "NO_EXPIRY";
  daysToExpiry: number | null;
} {
  if (!expiryDate) return { status: "NO_EXPIRY", daysToExpiry: null };
  const days = Math.ceil((expiryDate.getTime() - Date.now()) / (24 * 60 * 60 * 1000));
  if (days <= 0) return { status: "EXPIRED", daysToExpiry: days };
  if (days <= 30) return { status: "EXPIRING_SOON", daysToExpiry: days };
  if (days <= 60) return { status: "WATCH", daysToExpiry: days };
  return { status: "FRESH", daysToExpiry: days };
}

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const batches = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    (tx) =>
      tx.inventoryBatch.findMany({
        where: { wholesalerId: business.id },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              brand: true,
              sku: true,
              unit: true,
              sellingPrice: true,
            },
          },
        },
        orderBy: [{ expiryDate: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }],
      })
  );

  const enriched = batches.map((b) => ({
    ...b,
    ...getBatchExpiryStatus(b.expiryDate),
  }));

  return NextResponse.json(serializeDecimals({ batches: enriched }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(inventoryBatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const product = await prisma.product.findFirst({
      where: { id: d.productId, wholesalerId: business.id },
      include: { inventory: true },
    });
    if (!product) {
      return NextResponse.json({ error: "Product not found in your catalogue" }, { status: 404 });
    }

    const mfgDate = d.mfgDate ? new Date(d.mfgDate) : null;
    const expiryDate = d.expiryDate ? new Date(d.expiryDate) : null;
    if (mfgDate && Number.isNaN(mfgDate.getTime())) {
      return NextResponse.json({ error: "Invalid manufacture date" }, { status: 400 });
    }
    if (expiryDate && Number.isNaN(expiryDate.getTime())) {
      return NextResponse.json({ error: "Invalid expiry date" }, { status: 400 });
    }

    const batch = await prisma.$transaction(async (tx) => {
      const inv = await tx.inventory.upsert({
        where: { productId: product.id },
        update: {
          quantityAvailable: { increment: d.quantityTotal },
          isAvailable: true,
          lastRestockedAt: new Date(),
        },
        create: {
          productId: product.id,
          wholesalerId: business.id,
          quantityAvailable: d.quantityTotal,
          isAvailable: true,
          lastRestockedAt: new Date(),
        },
      });

      return tx.inventoryBatch.create({
        data: {
          inventoryId: inv.id,
          productId: product.id,
          wholesalerId: business.id,
          batchNumber: d.batchNumber,
          mfgDate,
          expiryDate,
          quantityTotal: d.quantityTotal,
          quantityRemaining: d.quantityTotal,
          notes: d.notes ?? null,
        },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              brand: true,
              sku: true,
              unit: true,
              sellingPrice: true,
            },
          },
        },
      });
    });

    return NextResponse.json(
      serializeDecimals({ batch: { ...batch, ...getBatchExpiryStatus(batch.expiryDate) } }),
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to add batch";
    return NextResponse.json(
      { error: msg.includes("Unique") ? "Batch number already exists for this product" : msg },
      { status: 400 }
    );
  }
}
