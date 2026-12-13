import { NextRequest, NextResponse } from "next/server";
import { attachTempAuthCookie, GOOGLE_OAUTH_TX_COOKIE } from "@/lib/auth-token";
import { checkRateLimit } from "@/lib/rate-limit";
import {
  createGoogleAuthorizationRequest,
  isGoogleOAuthConfigured,
  resolveGoogleAppOrigin,
} from "@/lib/services/google-oauth.service";

export async function GET(req: NextRequest) {
  const origin = resolveGoogleAppOrigin(req);
  const limited = checkRateLimit(req, {
    key: "auth-google-start",
    limit: 20,
    windowMs: 15 * 60 * 1000,
  });
  if (!limited.allowed) return limited.response;

  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(
      new URL("/login?oauth_error=google_not_configured", origin)
    );
  }

  try {
    const nextPath = req.nextUrl.searchParams.get("next");
    const { authUrl, txCookieToken } = await createGoogleAuthorizationRequest({
      origin,
      nextPath,
    });

    const res = NextResponse.redirect(authUrl);
    attachTempAuthCookie(res, GOOGLE_OAUTH_TX_COOKIE, txCookieToken, 600);
    return res;
  } catch (error) {
    console.error("Google OAuth start error:", error);
    return NextResponse.redirect(
      new URL("/login?oauth_error=google_start_failed", origin)
    );
  }
}
