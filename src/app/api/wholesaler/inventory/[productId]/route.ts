import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { inventoryPatchSchema, parseBody } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ productId: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { productId } = await context.params;
  const business = auth.ctx.business!;
  const product = await prisma.product.findFirst({
    where: { id: productId, wholesalerId: business.id },
  });
  if (!product) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(inventoryPatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const inventory = await prisma.inventory.upsert({
      where: { productId },
      update: {
        ...(d.quantityAvailable !== undefined
          ? {
              quantityAvailable: d.quantityAvailable,
              isAvailable: d.isAvailable ?? d.quantityAvailable > 0,
              lastRestockedAt: new Date(),
            }
          : {}),
        ...(d.lowStockThreshold !== undefined
          ? { lowStockThreshold: d.lowStockThreshold }
          : {}),
        ...(d.isAvailable !== undefined && d.quantityAvailable === undefined
          ? { isAvailable: d.isAvailable }
          : {}),
      },
      create: {
        productId,
        wholesalerId: business.id,
        quantityAvailable: d.quantityAvailable ?? 0,
        lowStockThreshold: d.lowStockThreshold ?? 10,
        isAvailable: d.isAvailable ?? (d.quantityAvailable ?? 0) > 0,
        lastRestockedAt: new Date(),
      },
    });

    return NextResponse.json(serializeDecimals({ inventory }));
  } catch (error) {
    console.error("Update inventory error:", error);
    return NextResponse.json({ error: "Failed to update inventory" }, { status: 500 });
  }
}
