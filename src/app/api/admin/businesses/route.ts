import { NextRequest, NextResponse } from "next/server";
import type { BusinessType, VerificationStatus } from "@prisma/client";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const typeParam = req.nextUrl.searchParams.get("type")?.trim() as
    | BusinessType
    | undefined;
  const verParam = req.nextUrl.searchParams.get("verificationStatus")?.trim() as
    | VerificationStatus
    | undefined;

  const businesses = await prisma.business.findMany({
    where: {
      ...(typeParam ? { type: typeParam } : {}),
      ...(verParam ? { verificationStatus: verParam } : {}),
    },
    include: {
      ownerProfile: {
        select: { id: true, fullName: true, email: true, phone: true, status: true },
      },
      _count: {
        select: {
          products: true,
          wholesalerOrders: true,
          shopkeeperOrders: true,
          wholesalerConns: true,
          shopkeeperConns: true,
        },
      },
    },
    orderBy: [{ verificationStatus: "asc" }, { createdAt: "desc" }],
  });

  return NextResponse.json(serializeDecimals({ businesses }));
}
