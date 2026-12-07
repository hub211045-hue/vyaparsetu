import { NextRequest } from "next/server";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { profileUpdateSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { profile, business } = auth.ctx;
  return apiOk({
    profile: {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      phone: profile.phone,
      role: profile.role,
      status: profile.status,
      isVerified: profile.isVerified,
      avatarUrl: profile.avatarUrl,
      lastLoginAt: profile.lastLoginAt,
      loginCount: profile.loginCount,
      createdAt: profile.createdAt,
    },
    business,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const parsed = await parseJsonBody(req, profileUpdateSchema);
    if (!parsed.ok) return parsed.response;

    const d = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      const profile = await tx.profile.update({
        where: { id: auth.ctx.profile.id },
        data: {
          ...(d.fullName ? { fullName: d.fullName } : {}),
          ...(d.phone ? { phone: d.phone } : {}),
          ...(d.avatarUrl !== undefined ? { avatarUrl: d.avatarUrl } : {}),
        },
      });

      let business = auth.ctx.business;
      if (business) {
        business = await tx.business.update({
          where: { id: business.id },
          data: {
            ...(d.businessName ? { businessName: d.businessName } : {}),
            ...(d.gstNumber !== undefined ? { gstNumber: d.gstNumber } : {}),
            ...(d.licenseNumber !== undefined ? { licenseNumber: d.licenseNumber } : {}),
            ...(d.description !== undefined ? { description: d.description } : {}),
            ...(d.address ? { address: d.address } : {}),
            ...(d.city ? { city: d.city } : {}),
            ...(d.state ? { state: d.state } : {}),
            ...(d.pincode ? { pincode: d.pincode } : {}),
            ...(d.minimumOrderValue !== undefined
              ? { minimumOrderValue: d.minimumOrderValue }
              : {}),
          },
        });
      }

      return { profile, business };
    });

    return apiOk({
      profile: {
        id: updated.profile.id,
        email: updated.profile.email,
        fullName: updated.profile.fullName,
        phone: updated.profile.phone,
        role: updated.profile.role,
        status: updated.profile.status,
        isVerified: updated.profile.isVerified,
        avatarUrl: updated.profile.avatarUrl,
        lastLoginAt: updated.profile.lastLoginAt,
        loginCount: updated.profile.loginCount,
      },
      business: updated.business,
    });
  } catch (error) {
    console.error("Update profile error:", error);
    return apiError("Failed to update profile", 500);
  }
}
