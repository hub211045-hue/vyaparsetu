import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.orderTemplate.findFirst({
    where: { id, shopkeeperId: auth.ctx.business!.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  await prisma.orderTemplate.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
