import { redirect } from "next/navigation";
import { NextRequest, NextResponse } from "next/server";
import type {
  Business,
  Profile,
  SalesRepresentative,
  UserRole,
} from "@prisma/client";
import { apiOk, getRequestClientMeta } from "./api-response";
import {
  attachSessionCookie,
  getHomeRouteForRole,
  getSessionFromCookies,
  signSessionToken,
  type SessionPayload,
} from "./auth-token";
import { prisma } from "./db";
import { recordLoginSession, verifyPersistedSession } from "./services/session.service";

export * from "./auth-token";

export interface AuthenticatedContext {
  profile: Profile;
  business: Business | null;
  salesRep: SalesRepresentative | null;
  session: SessionPayload;
}

/**
 * Resolves the authenticated user context by verifying both the signed JWT cookie
 * and the active server-side session record in PostgreSQL.
 */
export async function getAuthenticatedContext(): Promise<AuthenticatedContext | null> {
  const tokenPayload = await getSessionFromCookies();
  if (!tokenPayload) return null;

  const [profile, persistedSession] = await Promise.all([
    prisma.profile.findUnique({
      where: { id: tokenPayload.sub },
      include: {
        business: true,
        salesRepProfile: {
          include: {
            wholesaler: true,
          },
        },
      },
    }),
    verifyPersistedSession(tokenPayload.sid, tokenPayload.sub),
  ]);

  if (!profile || profile.status !== "ACTIVE" || !persistedSession) {
    return null;
  }

  const resolvedBusiness =
    profile.business ??
    (profile.role === "SALES_REP" && profile.salesRepProfile?.isActive
      ? profile.salesRepProfile.wholesaler
      : null);

  return {
    profile,
    business: resolvedBusiness,
    salesRep: profile.salesRepProfile ?? null,
    session: {
      sid: persistedSession.id,
      sub: profile.id,
      role: profile.role,
      email: profile.email,
      fullName: profile.fullName,
      businessId: resolvedBusiness?.id ?? null,
      businessName: resolvedBusiness?.businessName ?? null,
      businessType: resolvedBusiness?.type ?? null,
    },
  };
}

export async function requirePageSession(
  allowedRoles?: UserRole[]
): Promise<AuthenticatedContext> {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect("/login");
  }
  if (allowedRoles && !allowedRoles.includes(ctx.profile.role)) {
    redirect(getHomeRouteForRole(ctx.profile.role));
  }
  return ctx;
}

export async function requireApiSession(
  allowedRoles?: UserRole[]
): Promise<
  | { ok: true; ctx: AuthenticatedContext }
  | { ok: false; response: NextResponse }
> {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }
  if (allowedRoles && !allowedRoles.includes(ctx.profile.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "You do not have permission to access this resource" },
        { status: 403 }
      ),
    };
  }
  if (
    (ctx.profile.role === "WHOLESALER" || ctx.profile.role === "SHOPKEEPER") &&
    !ctx.business
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Business profile not configured for this account" },
        { status: 403 }
      ),
    };
  }
  if (
    ctx.profile.role === "SALES_REP" &&
    (!ctx.salesRep || !ctx.salesRep.isActive || !ctx.business)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Sales representative profile is inactive or unlinked" },
        { status: 403 }
      ),
    };
  }
  return { ok: true, ctx };
}

/**
 * Records a persisted session in PostgreSQL, signs the HTTP-only session JWT, and builds the login JSON response.
 */
export async function createAuthenticatedLoginResponse(
  req: NextRequest,
  profile: Profile,
  business: Business | null
): Promise<NextResponse> {
  const clientMeta = getRequestClientMeta(req);
  let resolvedBusiness = business;
  if (!resolvedBusiness && profile.role === "SALES_REP") {
    const rep = await prisma.salesRepresentative.findUnique({
      where: { profileId: profile.id },
      include: { wholesaler: true },
    });
    if (rep && rep.isActive) {
      resolvedBusiness = rep.wholesaler;
    }
  }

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
    businessId: resolvedBusiness?.id ?? null,
    businessName: resolvedBusiness?.businessName ?? null,
    businessType: resolvedBusiness?.type ?? null,
  });

  const response = apiOk({
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.fullName,
      phone: profile.phone,
      role: profile.role,
      status: profile.status,
      totpEnabled: profile.totpEnabled,
      emailVerifiedAt: profile.emailVerifiedAt,
      phoneVerifiedAt: profile.phoneVerifiedAt,
    },
    business: resolvedBusiness,
    redirectTo: getHomeRouteForRole(profile.role),
  });

  attachSessionCookie(response, token);
  return response;
}
