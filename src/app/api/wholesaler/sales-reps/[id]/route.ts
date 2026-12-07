import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, salesRepSchema } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.salesRepresentative.findFirst({
    where: { id, wholesalerId: auth.ctx.business!.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Sales representative not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(salesRepSchema.partial(), body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const salesRep = await prisma.salesRepresentative.update({
      where: { id },
      data: parsed.data,
    });

    return NextResponse.json(serializeDecimals({ salesRep }));
  } catch (error) {
    console.error("Patch sales rep error:", error);
    return NextResponse.json({ error: "Failed to update sales rep" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.salesRepresentative.findFirst({
    where: { id, wholesalerId: auth.ctx.business!.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Sales representative not found" }, { status: 404 });
  }

  await prisma.salesRepresentative.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
