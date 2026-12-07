import { NextRequest } from "next/server";
import { apiError, apiOk, getRequestClientMeta, parseJsonBody } from "@/lib/api-response";
import {
  attachSessionCookie,
  getHomeRouteForRole,
  signSessionToken,
  verifyPassword,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordLoginSession } from "@/lib/services/session.service";
import { loginSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  try {
    const parsed = await parseJsonBody(req, loginSchema);
    if (!parsed.ok) return parsed.response;

    const { email, password } = parsed.data;
    const profile = await prisma.profile.findUnique({
      where: { email },
      include: { business: true },
    });

    if (!profile || !(await verifyPassword(password, profile.passwordHash))) {
      return apiError("Invalid email or password", 401);
    }

    if (profile.status !== "ACTIVE") {
      return apiError(
        `Account is currently ${profile.status.toLowerCase()}. Contact platform admin.`,
        403
      );
    }

    const clientMeta = getRequestClientMeta(req);
    const session = await prisma.$transaction((tx) =>
      recordLoginSession(tx, {
        profileId: profile.id,
        meta: clientMeta,
      })
    );

    const token = await signSessionToken({
      sid: session.id,
      sub: profile.id,
      role: profile.role,
      email: profile.email,
      fullName: profile.fullName,
      businessId: profile.business?.id ?? null,
      businessName: profile.business?.businessName ?? null,
      businessType: profile.business?.type ?? null,
    });

    const response = apiOk({
      user: {
        id: profile.id,
        email: profile.email,
        fullName: profile.fullName,
        phone: profile.phone,
        role: profile.role,
        status: profile.status,
      },
      business: profile.business,
      redirectTo: getHomeRouteForRole(profile.role),
    });

    attachSessionCookie(response, token);
    return response;
  } catch (error) {
    console.error("Login error:", error);
    return apiError("Unable to sign in", 500);
  }
}
