import { NextRequest } from "next/server";
import type { AccountStatus, UserRole } from "@prisma/client";
import { z } from "zod";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const role = req.nextUrl.searchParams.get("role")?.trim() as UserRole | undefined;
  const status = req.nextUrl.searchParams.get("status")?.trim() as
    | AccountStatus
    | undefined;
  const q = req.nextUrl.searchParams.get("q")?.trim() || "";
  const now = new Date();

  const rows = await prisma.profile.findMany({
    where: {
      ...(role && role !== ("ALL" as UserRole) ? { role } : {}),
      ...(status && status !== ("ALL" as AccountStatus) ? { status } : {}),
      ...(q
        ? {
            OR: [
              { fullName: { contains: q, mode: "insensitive" } },
              { email: { contains: q, mode: "insensitive" } },
              {
                business: {
                  businessName: { contains: q, mode: "insensitive" },
                },
              },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      role: true,
      status: true,
      isVerified: true,
      lastLoginAt: true,
      loginCount: true,
      createdAt: true,
      business: true,
      _count: {
        select: {
          sessions: {
            where: { revokedAt: null, expiresAt: { gt: now } },
          },
        },
      },
    },
    orderBy: [{ lastLoginAt: "desc" }, { createdAt: "desc" }],
  });

  return apiOk({ users: rows });
}

const patchUserSchema = z.object({
  profileId: z.string().trim().min(1),
  status: z.enum(["PENDING", "ACTIVE", "SUSPENDED", "REJECTED"]).optional(),
  isVerified: z.boolean().optional(),
});

export async function PATCH(req: NextRequest) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  try {
    const parsed = await parseJsonBody(req, patchUserSchema);
    if (!parsed.ok) return parsed.response;

    const d = parsed.data;
    if (d.profileId === auth.ctx.profile.id && d.status && d.status !== "ACTIVE") {
      return apiError("Cannot suspend your own active admin account", 400);
    }

    const user = await prisma.profile.update({
      where: { id: d.profileId },
      data: {
        ...(d.status !== undefined ? { status: d.status } : {}),
        ...(d.isVerified !== undefined ? { isVerified: d.isVerified } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        role: true,
        status: true,
        isVerified: true,
        lastLoginAt: true,
        loginCount: true,
        business: true,
      },
    });

    if (d.status && user.business) {
      await prisma.business.update({
        where: { id: user.business.id },
        data: { isActive: d.status === "ACTIVE" },
      });
    }

    if (d.status && d.status !== "ACTIVE") {
      await prisma.userSession.updateMany({
        where: { profileId: user.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    await createNotification({
      recipientProfileId: user.id,
      type: "SYSTEM",
      title: `Account Status Updated: ${user.status}`,
      message: `Platform administrator updated your account status to ${user.status}.`,
    });

    return apiOk({ user });
  } catch (error) {
    console.error("Patch user error:", error);
    return apiError("Failed to update user", 500);
  }
}
