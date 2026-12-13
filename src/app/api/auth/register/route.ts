import { NextRequest } from "next/server";
import { apiError, apiOk, getRequestClientMeta, parseJsonBody } from "@/lib/api-response";
import {
  attachSessionCookie,
  getHomeRouteForRole,
  hashPassword,
  signSessionToken,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createBulkNotifications, createNotification } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import { recordLoginSession } from "@/lib/services/session.service";
import { slugify } from "@/lib/utils";
import { registerSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  const limited = checkRateLimit(req, {
    key: "auth-register",
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  try {
    const parsed = await parseJsonBody(req, registerSchema);
    if (!parsed.ok) return parsed.response;

    const data = parsed.data;
    const existing = await prisma.profile.findUnique({
      where: { email: data.email },
    });
    if (existing) {
      return apiError("An account with this email already exists", 409);
    }

    const passwordHash = await hashPassword(data.password);
    const baseSlug = slugify(data.businessName) || "business";
    const slugBytes = new Uint8Array(3);
    crypto.getRandomValues(slugBytes);
    const slugSuffix = Array.from(slugBytes, (b) => b.toString(16).padStart(2, "0")).join("");
    const uniqueSlug = `${baseSlug}-${slugSuffix}`;
    const clientMeta = getRequestClientMeta(req);

    const result = await prisma.$transaction(async (tx) => {
      const profile = await tx.profile.create({
        data: {
          email: data.email,
          passwordHash,
          fullName: data.fullName,
          phone: data.phone,
          role: data.role,
          status: "ACTIVE",
          isVerified: false,
        },
      });

      const business = await tx.business.create({
        data: {
          ownerProfileId: profile.id,
          type: data.role,
          businessName: data.businessName,
          slug: uniqueSlug,
          gstNumber: data.gstNumber ?? null,
          licenseNumber: data.licenseNumber ?? null,
          description: data.description ?? null,
          address: data.address,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          phone: data.phone,
          email: data.email,
          verificationStatus: "PENDING",
          isActive: true,
        },
      });

      const session = await recordLoginSession(tx, {
        profileId: profile.id,
        meta: clientMeta,
      });

      await createNotification(
        {
          recipientProfileId: profile.id,
          type: "SYSTEM",
          title: "Welcome to VyaparSetu",
          message: `${business.businessName} registered cleanly. Platform verification is queued for review.`,
          linkUrl: getHomeRouteForRole(profile.role),
        },
        tx
      );

      const admins = await tx.profile.findMany({
        where: { role: "ADMIN", status: "ACTIVE" },
        select: { id: true },
      });
      if (admins.length > 0) {
        await createBulkNotifications(
          admins.map((a) => ({
            recipientProfileId: a.id,
            type: "SYSTEM",
            title: "New Business Verification Request",
            message: `${business.businessName} (${data.role}) registered from ${data.city}, ${data.state}.`,
            linkUrl: "/admin/verification",
            relatedEntityType: "Business",
            relatedEntityId: business.id,
          })),
          tx
        );
      }

      return { profile, business, session };
    });

    const token = await signSessionToken({
      sid: result.session.id,
      sub: result.profile.id,
      role: result.profile.role,
      email: result.profile.email,
      fullName: result.profile.fullName,
      businessId: result.business.id,
      businessName: result.business.businessName,
      businessType: result.business.type,
    });

    const response = apiOk(
      {
        user: {
          id: result.profile.id,
          email: result.profile.email,
          fullName: result.profile.fullName,
          phone: result.profile.phone,
          role: result.profile.role,
        },
        business: result.business,
        redirectTo: getHomeRouteForRole(result.profile.role),
      },
      201
    );

    attachSessionCookie(response, token);
    return response;
  } catch (error) {
    console.error("Register error:", error);
    return apiError("Registration failed", 500);
  }
}
