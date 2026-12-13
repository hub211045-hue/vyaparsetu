import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";
import { parseBody, reviewSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER", "WHOLESALER"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = parseBody(reviewSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    if (auth.ctx.business && parsed.data.businessId === auth.ctx.business.id) {
      return NextResponse.json(
        { error: "You cannot review your own business" },
        { status: 400 }
      );
    }

    const target = await prisma.business.findFirst({
      where: { id: parsed.data.businessId, isActive: true },
      select: { id: true },
    });
    if (!target) {
      return NextResponse.json({ error: "Business not found" }, { status: 404 });
    }

    const review = await prisma.businessReview.upsert({
      where: {
        businessId_reviewerProfileId: {
          businessId: parsed.data.businessId,
          reviewerProfileId: auth.ctx.profile.id,
        },
      },
      update: {
        rating: parsed.data.rating,
        comment: parsed.data.comment ?? null,
      },
      create: {
        businessId: parsed.data.businessId,
        reviewerProfileId: auth.ctx.profile.id,
        rating: parsed.data.rating,
        comment: parsed.data.comment ?? null,
      },
    });

    return NextResponse.json(serializeDecimals({ review }), { status: 201 });
  } catch (error) {
    console.error("Review error:", error);
    return NextResponse.json({ error: "Failed to save review" }, { status: 500 });
  }
}
