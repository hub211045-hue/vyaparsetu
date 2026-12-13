import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { NextRequest } from "next/server";
import { signGoogleTxToken, verifyGoogleTxToken } from "../auth-token";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

/**
 * Resolves the canonical public origin for constructing the Google OAuth callback URI.
 */
export function resolveGoogleAppOrigin(req: NextRequest): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === "https:" || parsed.protocol === "http:") {
        return parsed.origin;
      }
    } catch {
      // Fall back to request origin when NEXT_PUBLIC_APP_URL is malformed
    }
  }
  return req.nextUrl.origin;
}

export function sanitizeSafeRedirect(nextPath?: string | null): string {
  if (!nextPath) return "";
  if (
    nextPath.startsWith("/") &&
    !nextPath.startsWith("//") &&
    !nextPath.startsWith("/\\")
  ) {
    return nextPath;
  }
  return "";
}

/**
 * Creates a Google OAuth 2.0 Authorization URL with PKCE (S256), CSRF state, and OIDC nonce.
 */
export async function createGoogleAuthorizationRequest(params: {
  origin: string;
  nextPath?: string | null;
}) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error("GOOGLE_CLIENT_ID is not configured");
  }

  const state = randomBytes(24).toString("hex");
  const nonce = randomBytes(24).toString("hex");
  const codeVerifier = randomBytes(32).toString("base64url");
  const codeChallenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const safeNext = sanitizeSafeRedirect(params.nextPath);

  const txCookieToken = await signGoogleTxToken({
    state,
    nonce,
    codeVerifier,
    nextPath: safeNext,
  });

  const redirectUri = `${params.origin}/api/auth/google/callback`;
  const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  authUrl.searchParams.set("client_id", clientId);
  authUrl.searchParams.set("redirect_uri", redirectUri);
  authUrl.searchParams.set("response_type", "code");
  authUrl.searchParams.set("scope", "openid email profile");
  authUrl.searchParams.set("state", state);
  authUrl.searchParams.set("nonce", nonce);
  authUrl.searchParams.set("code_challenge", codeChallenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  authUrl.searchParams.set("prompt", "select_account");

  return { authUrl: authUrl.toString(), txCookieToken };
}

/**
 * Validates state & PKCE cookie, exchanges authorization code, and verifies Google's signed OIDC id_token via JWKS.
 */
export async function completeGoogleCallback(params: {
  code: string;
  state: string;
  txCookieToken: string;
  origin: string;
}): Promise<{
  sub: string;
  email: string;
  name: string;
  nextPath: string;
}> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error("Google OAuth client credentials are not configured");
  }

  const tx = await verifyGoogleTxToken(params.txCookieToken);
  if (!tx) {
    throw new Error("Invalid or expired Google sign-in session");
  }

  const a = Buffer.from(tx.state, "utf8");
  const b = Buffer.from(params.state, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new Error("OAuth state validation failed");
  }

  const redirectUri = `${params.origin}/api/auth/google/callback`;
  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: params.code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: tx.codeVerifier,
    }).toString(),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text().catch(() => "");
    console.error("Google token exchange failed:", tokenRes.status, errText);
    throw new Error("Google authorization code exchange failed");
  }

  const tokenJson = (await tokenRes.json()) as { id_token?: string };
  if (!tokenJson.id_token) {
    throw new Error("Google response did not include an id_token");
  }

  const { payload } = await jwtVerify(tokenJson.id_token, GOOGLE_JWKS, {
    issuer: ["https://accounts.google.com", "accounts.google.com"],
    audience: clientId,
  });

  if (payload.nonce !== tx.nonce) {
    throw new Error("Google OIDC nonce mismatch");
  }
  if (payload.email_verified !== true || typeof payload.email !== "string" || !payload.sub) {
    throw new Error("Verified Google email account is required");
  }

  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: typeof payload.name === "string" ? payload.name.trim() : "",
    nextPath: sanitizeSafeRedirect(tx.nextPath),
  };
}
