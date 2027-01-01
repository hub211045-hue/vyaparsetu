import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { normalizeImageUrl } from "@/lib/utils";

const bulkRowSchema = z.object({
  sku: z.string().trim().max(60).optional(),
  name: z.string().trim().min(2).max(160),
  brand: z.string().trim().min(1).max(100),
  categoryName: z.string().trim().min(1).max(100),
  hsnCode: z.string().trim().max(20).optional(),
  gstRate: z.coerce.number().min(0).max(28).default(0),
  barcode: z.string().trim().max(64).optional(),
  unit: z.string().trim().min(1).max(40).default("carton"),
  sellingPrice: z.coerce.number().positive().max(100000000),
  mrp: z.coerce.number().positive().max(100000000).optional(),
  minOrderQty: z.coerce.number().int().min(1).max(100000).default(1),
  quantityAvailable: z.coerce.number().int().min(0).max(100000).default(0),
  lowStockThreshold: z.coerce.number().int().min(0).max(100000).default(10),
  schemeBuyQty: z.coerce.number().int().min(1).max(100000).optional(),
  schemeFreeQty: z.coerce.number().int().min(1).max(100000).optional(),
  imageUrl: z.string().trim().max(600).optional(),
});

const bulkPayloadSchema = z.object({
  rows: z.array(bulkRowSchema).min(1).max(500),
});

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = bulkPayloadSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid CSV payload" },
        { status: 400 }
      );
    }

    const categories = await prisma.productCategory.findMany({
      where: { isActive: true },
      select: { id: true, name: true, slug: true },
    });
    if (categories.length === 0) {
      return NextResponse.json(
        { error: "No active product categories exist in platform" },
        { status: 400 }
      );
    }
    const defaultCatId = categories[0].id;

    let createdCount = 0;
    let updatedCount = 0;

    await prisma.$transaction(async (tx) => {
      for (const row of parsed.data.rows) {
        const catMatch = categories.find(
          (c) =>
            c.name.toLowerCase() === row.categoryName.toLowerCase() ||
            c.slug.toLowerCase() === row.categoryName.toLowerCase()
        );
        const categoryId = catMatch ? catMatch.id : defaultCatId;

        const existing = row.sku
          ? await tx.product.findUnique({
              where: {
                wholesalerId_sku: {
                  wholesalerId: business.id,
                  sku: row.sku,
                },
              },
            })
          : null;

        if (existing) {
          await tx.product.update({
            where: { id: existing.id },
            data: {
              name: row.name,
              brand: row.brand,
              categoryId,
              hsnCode: row.hsnCode ?? existing.hsnCode,
              gstRate: row.gstRate,
              barcode: row.barcode ?? existing.barcode,
              unit: row.unit,
              sellingPrice: row.sellingPrice,
              mrp: row.mrp ?? existing.mrp,
              minOrderQty: row.minOrderQty,
              schemeBuyQty: row.schemeBuyQty ?? null,
              schemeFreeQty: row.schemeFreeQty ?? null,
              ...(row.imageUrl ? { imageUrl: normalizeImageUrl(row.imageUrl) } : {}),
            },
          });
          await tx.inventory.upsert({
            where: { productId: existing.id },
            update: {
              quantityAvailable: row.quantityAvailable,
              lowStockThreshold: row.lowStockThreshold,
              isAvailable: row.quantityAvailable > 0,
              lastRestockedAt: new Date(),
            },
            create: {
              productId: existing.id,
              wholesalerId: business.id,
              quantityAvailable: row.quantityAvailable,
              lowStockThreshold: row.lowStockThreshold,
              isAvailable: row.quantityAvailable > 0,
            },
          });
          updatedCount += 1;
        } else {
          await tx.product.create({
            data: {
              wholesalerId: business.id,
              categoryId,
              sku: row.sku || null,
              name: row.name,
              brand: row.brand,
              hsnCode: row.hsnCode || null,
              gstRate: row.gstRate,
              barcode: row.barcode || null,
              unit: row.unit,
              sellingPrice: row.sellingPrice,
              mrp: row.mrp ?? null,
              minOrderQty: row.minOrderQty,
              schemeBuyQty: row.schemeBuyQty ?? null,
              schemeFreeQty: row.schemeFreeQty ?? null,
              imageUrl: row.imageUrl ? normalizeImageUrl(row.imageUrl) : null,
              isActive: true,
              inventory: {
                create: {
                  wholesalerId: business.id,
                  quantityAvailable: row.quantityAvailable,
                  lowStockThreshold: row.lowStockThreshold,
                  isAvailable: row.quantityAvailable > 0,
                  lastRestockedAt: row.quantityAvailable > 0 ? new Date() : null,
                },
              },
            },
          });
          createdCount += 1;
        }
      }
    });

    return NextResponse.json({
      ok: true,
      createdCount,
      updatedCount,
      totalProcessed: createdCount + updatedCount,
    });
  } catch (error) {
    console.error("Bulk CSV import error:", error);
    return NextResponse.json(
      { error: "Failed to import CSV rows cleanly" },
      { status: 500 }
    );
  }
}
