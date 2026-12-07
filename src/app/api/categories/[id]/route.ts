import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals, slugify } from "@/lib/utils";
import { categoryPatchSchema, parseBody } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = parseBody(categoryPatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const category = await prisma.productCategory.update({
      where: { id },
      data: {
        ...(d.name ? { name: d.name, slug: slugify(d.name) } : {}),
        ...(d.description !== undefined ? { description: d.description } : {}),
        ...(d.imageUrl !== undefined ? { imageUrl: d.imageUrl } : {}),
        ...(d.sortOrder !== undefined ? { sortOrder: d.sortOrder } : {}),
        ...(d.isActive !== undefined ? { isActive: d.isActive } : {}),
      },
    });

    return NextResponse.json(serializeDecimals({ category }));
  } catch (error) {
    console.error("Update category error:", error);
    return NextResponse.json({ error: "Failed to update category" }, { status: 500 });
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const linked = await prisma.product.count({ where: { categoryId: id } });
  if (linked > 0) {
    return NextResponse.json(
      { error: "Cannot delete category linked to active products. Deactivate it instead." },
      { status: 400 }
    );
  }

  await prisma.productCategory.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
