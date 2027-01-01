import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const business = auth.ctx.business!;
  const existing = await prisma.inventoryBatch.findFirst({
    where: { id, wholesalerId: business.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Batch not found" }, { status: 404 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.inventoryBatch.delete({ where: { id } });
    if (existing.quantityRemaining > 0) {
      const inv = await tx.inventory.findUnique({
        where: { id: existing.inventoryId },
        select: { quantityAvailable: true },
      });
      const nextQty = Math.max(
        0,
        (inv?.quantityAvailable ?? 0) - existing.quantityRemaining
      );
      await tx.inventory.update({
        where: { id: existing.inventoryId },
        data: { quantityAvailable: nextQty, isAvailable: nextQty > 0 },
      });
    }
  });

  return NextResponse.json({ ok: true });
}
