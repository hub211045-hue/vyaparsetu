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
