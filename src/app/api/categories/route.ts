import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals, slugify } from "@/lib/utils";
import { categoryCreateSchema, parseBody } from "@/lib/validators";

export async function GET(req: NextRequest) {
  const showAll = req.nextUrl.searchParams.get("all") === "true";
  const categories = await prisma.productCategory.findMany({
    where: showAll ? undefined : { isActive: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: { select: { products: true } },
    },
  });

  return NextResponse.json(serializeDecimals({ categories }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = parseBody(categoryCreateSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const slug = slugify(parsed.data.name);
    const existing = await prisma.productCategory.findFirst({
      where: { OR: [{ name: parsed.data.name }, { slug }] },
    });
    if (existing) {
      return NextResponse.json(
        { error: "A category with this name already exists" },
        { status: 409 }
      );
    }

    const category = await prisma.productCategory.create({
      data: {
        name: parsed.data.name,
        slug,
        description: parsed.data.description ?? null,
        imageUrl: parsed.data.imageUrl ?? null,
        sortOrder: parsed.data.sortOrder,
        isActive: parsed.data.isActive,
      },
    });

    return NextResponse.json(serializeDecimals({ category }), { status: 201 });
  } catch (error) {
    console.error("Create category error:", error);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}
