import { NextRequest } from "next/server";
import { apiError, apiOk, parseJsonBody } from "@/lib/api-response";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { resolveCoordinatesFromLocation } from "@/lib/services/location.service";
import { profileUpdateSchema } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const { profile, business, salesRep } = auth.ctx;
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
      emailVerifiedAt: profile.emailVerifiedAt,
      phoneVerifiedAt: profile.phoneVerifiedAt,
      totpEnabled: profile.totpEnabled,
      totpEnabledAt: profile.totpEnabledAt,
      lastLoginAt: profile.lastLoginAt,
      loginCount: profile.loginCount,
      createdAt: profile.createdAt,
    },
    business,
    salesRep,
  });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const parsed = await parseJsonBody(req, profileUpdateSchema);
    if (!parsed.ok) return parsed.response;

    const d = parsed.data;
    const phoneChanged = Boolean(d.phone && d.phone !== auth.ctx.profile.phone);

    let nextCoords: { latitude: number | null; longitude: number | null } | null = null;
    if (auth.ctx.business && auth.ctx.profile.role !== "SALES_REP") {
      const hasExplicitCoords =
        d.latitude !== undefined || d.longitude !== undefined;
      if (hasExplicitCoords) {
        nextCoords = {
          latitude: d.latitude ?? null,
          longitude: d.longitude ?? null,
        };
      } else {
        const locationTextChanged =
          (d.pincode && d.pincode !== auth.ctx.business.pincode) ||
          (d.city && d.city !== auth.ctx.business.city) ||
          (d.state && d.state !== auth.ctx.business.state) ||
          auth.ctx.business.latitude === null ||
          auth.ctx.business.longitude === null;
        if (locationTextChanged) {
          const resolved = await resolveCoordinatesFromLocation({
            pincode: d.pincode ?? auth.ctx.business.pincode,
            city: d.city ?? auth.ctx.business.city,
            state: d.state ?? auth.ctx.business.state,
          });
          if (resolved) {
            nextCoords = resolved;
          }
        }
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const profile = await tx.profile.update({
        where: { id: auth.ctx.profile.id },
        data: {
          ...(d.fullName ? { fullName: d.fullName } : {}),
          ...(d.phone ? { phone: d.phone } : {}),
          ...(phoneChanged ? { phoneVerifiedAt: null } : {}),
          ...(d.avatarUrl !== undefined ? { avatarUrl: d.avatarUrl } : {}),
        },
      });

      let business = auth.ctx.business;
      if (business && auth.ctx.profile.role !== "SALES_REP") {
        const isWholesaler = business.type === "WHOLESALER";
        business = await tx.business.update({
          where: { id: business.id },
          data: {
            ...(d.businessName ? { businessName: d.businessName } : {}),
            ...(d.gstNumber !== undefined ? { gstNumber: d.gstNumber } : {}),
            ...(d.licenseNumber !== undefined ? { licenseNumber: d.licenseNumber } : {}),
            ...(d.description !== undefined ? { description: d.description } : {}),
            ...(d.address ? { address: d.address } : {}),
            ...(d.locality !== undefined ? { locality: d.locality } : {}),
            ...(d.city ? { city: d.city } : {}),
            ...(d.state ? { state: d.state } : {}),
            ...(d.pincode ? { pincode: d.pincode } : {}),
            ...(nextCoords ? { latitude: nextCoords.latitude, longitude: nextCoords.longitude } : {}),
            ...(isWholesaler && d.deliveryRadiusKm !== undefined
              ? { deliveryRadiusKm: d.deliveryRadiusKm }
              : {}),
            ...(isWholesaler && d.serviceablePincodes !== undefined
              ? { serviceablePincodes: d.serviceablePincodes }
              : {}),
            ...(d.minimumOrderValue !== undefined
              ? { minimumOrderValue: d.minimumOrderValue }
              : {}),
            ...(isWholesaler && d.upiId !== undefined ? { upiId: d.upiId ?? null } : {}),
            ...(isWholesaler && d.upiDisplayName !== undefined
              ? { upiDisplayName: d.upiDisplayName ?? null }
              : {}),
          },
        });
      }

      if (
        auth.ctx.profile.role === "SALES_REP" &&
        auth.ctx.salesRep &&
        (d.fullName || d.phone)
      ) {
        await tx.salesRepresentative.update({
          where: { id: auth.ctx.salesRep.id },
          data: {
            ...(d.fullName ? { fullName: d.fullName } : {}),
            ...(d.phone ? { phone: d.phone } : {}),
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
        emailVerifiedAt: updated.profile.emailVerifiedAt,
        phoneVerifiedAt: updated.profile.phoneVerifiedAt,
        totpEnabled: updated.profile.totpEnabled,
        totpEnabledAt: updated.profile.totpEnabledAt,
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
