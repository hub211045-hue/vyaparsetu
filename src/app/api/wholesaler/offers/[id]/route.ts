import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody } from "@/lib/validators";

const offerPatchSchema = z.object({
  isActive: z.boolean().optional(),
  validUntil: z.string().optional(),
  title: z.string().trim().min(3).max(180).optional(),
  description: z.string().trim().max(1200).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.productOffer.findFirst({
    where: { id, wholesalerId: auth.ctx.business!.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Offer not found" }, { status: 404 });
  }

  try {
    const body = await req.json();
    const parsed = parseBody(offerPatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const offer = await prisma.productOffer.update({
      where: { id },
      data: {
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
        ...(d.title ? { title: d.title } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        ...(d.validUntil ? { validUntil: new Date(d.validUntil) } : {}),
      },
    });

    return NextResponse.json(serializeDecimals({ offer }));
  } catch (error) {
    console.error("Patch offer error:", error);
    return NextResponse.json({ error: "Failed to update offer" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const existing = await prisma.productOffer.findFirst({
    where: { id, wholesalerId: auth.ctx.business!.id },
  });
  if (!existing) {
    return NextResponse.json({ error: "Offer not found" }, { status: 404 });
  }

  await prisma.productOffer.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
