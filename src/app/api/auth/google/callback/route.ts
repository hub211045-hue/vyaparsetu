import { NextRequest, NextResponse } from "next/server";
import { getRequestClientMeta } from "@/lib/api-response";
import {
  attachSessionCookie,
  attachTempAuthCookie,
  clearTempAuthCookie,
  getHomeRouteForRole,
  GOOGLE_OAUTH_TX_COOKIE,
  GOOGLE_ONBOARDING_COOKIE,
  MFA_PENDING_COOKIE,
  signGoogleOnboardingToken,
  signMfaChallengeToken,
  signSessionToken,
} from "@/lib/auth-token";
import { prisma } from "@/lib/db";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  completeGoogleCallback,
  isGoogleOAuthConfigured,
  resolveGoogleAppOrigin,
} from "@/lib/services/google-oauth.service";
import { recordLoginSession } from "@/lib/services/session.service";

export async function GET(req: NextRequest) {
  const origin = resolveGoogleAppOrigin(req);
  const limited = checkRateLimit(req, {
    key: "auth-google-callback",
    limit: 25,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  const failRedirect = (reason: string) => {
    const res = NextResponse.redirect(
      new URL(`/login?oauth_error=${encodeURIComponent(reason)}`, origin)
    );
    clearTempAuthCookie(res, GOOGLE_OAUTH_TX_COOKIE);
    return res;
  };

  if (!isGoogleOAuthConfigured()) {
    return failRedirect("google_not_configured");
  }

  const oauthError = req.nextUrl.searchParams.get("error");
  if (oauthError) {
    return failRedirect(oauthError === "access_denied" ? "cancelled" : "google_denied");
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const txCookieToken = req.cookies.get(GOOGLE_OAUTH_TX_COOKIE)?.value;

  if (!code || !state || !txCookieToken) {
    return failRedirect("invalid_oauth_state");
  }

  try {
    const verified = await completeGoogleCallback({
      code,
      state,
      txCookieToken,
      origin,
    });

    let profile = await prisma.profile.findUnique({
      where: { googleSub: verified.sub },
      include: { business: true },
    });

    if (!profile) {
      const byEmail = await prisma.profile.findUnique({
        where: { email: verified.email },
        include: { business: true },
      });

      if (byEmail) {
        if (byEmail.googleSub && byEmail.googleSub !== verified.sub) {
          return failRedirect("google_mismatch");
        }
        profile = await prisma.profile.update({
          where: { id: byEmail.id },
          data: {
            googleSub: verified.sub,
            emailVerifiedAt: byEmail.emailVerifiedAt ?? new Date(),
          },
          include: { business: true },
        });
      }
    }

    // New user: send to /register?google=1 to select role & complete business profile
    if (!profile) {
      const onboardingToken = await signGoogleOnboardingToken({
        sub: verified.sub,
        email: verified.email,
        name: verified.name,
      });
      const res = NextResponse.redirect(new URL("/register?google=1", origin));
      clearTempAuthCookie(res, GOOGLE_OAUTH_TX_COOKIE);
      attachTempAuthCookie(res, GOOGLE_ONBOARDING_COOKIE, onboardingToken, 900);
      return res;
    }

    if (profile.status !== "ACTIVE") {
      return failRedirect("account_inactive");
    }

    // Existing account with Google Authenticator 2FA enabled: require Step 2 verification
    if (profile.totpEnabled && profile.totpSecretEnc) {
      const challengeToken = await signMfaChallengeToken(profile.id);
      const loginTarget = new URL("/login?mfa=1", origin);
      if (verified.nextPath) {
        loginTarget.searchParams.set("next", verified.nextPath);
      }
      const res = NextResponse.redirect(loginTarget);
      clearTempAuthCookie(res, GOOGLE_OAUTH_TX_COOKIE);
      attachTempAuthCookie(res, MFA_PENDING_COOKIE, challengeToken, 300);
      return res;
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

    const destination = verified.nextPath || getHomeRouteForRole(profile.role);
    const res = NextResponse.redirect(new URL(destination, origin));
    clearTempAuthCookie(res, GOOGLE_OAUTH_TX_COOKIE);
    attachSessionCookie(res, token);
    return res;
  } catch (error) {
    console.error("Google callback error:", error);
    return failRedirect("google_callback_failed");
  }
}
