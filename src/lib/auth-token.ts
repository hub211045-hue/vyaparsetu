import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { NextRequest, NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";

export const SESSION_COOKIE = "vs_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

const JWT_ISSUER = "vyaparsetu";
const JWT_AUDIENCE = "vyaparsetu-web";

const PBKDF2_PREFIX = "pbkdf2";
const PBKDF2_ITERATIONS = 120000;

export interface SessionPayload {
  sid: string;
  sub: string;
  role: UserRole;
  email: string;
  fullName: string;
  businessId: string | null;
  businessName: string | null;
  businessType: "WHOLESALER" | "SHOPKEEPER" | null;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array<ArrayBuffer> {
  const clean = hex.trim();
  const out = new Uint8Array(new ArrayBuffer(clean.length / 2));
  for (let i = 0; i < out.length; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

function getRawSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("AUTH_SECRET environment variable must be set in production");
  }
  return secret || "vyaparsetu-local-dev-secret-change-in-production-min32";
}

function getSecretKey(): Uint8Array {
  return new TextEncoder().encode(getRawSecret());
}

export function getAppSecretMaterial(): string {
  return getRawSecret();
}

/**
 * Hashes user passwords using salted WebCrypto PBKDF2-SHA256.
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(new ArrayBuffer(16));
  crypto.getRandomValues(salt);
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(new Uint8Array(derived))}`;
}

/**
 * Verifies plaintext passwords against PBKDF2 hashes or legacy bcrypt hashes.
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  if (hash.startsWith(`${PBKDF2_PREFIX}$`)) {
    const parts = hash.split("$");
    if (parts.length !== 4) return false;
    const iterations = Number.parseInt(parts[1], 10);
    if (!Number.isFinite(iterations) || iterations < 1000 || iterations > 500000) {
      return false;
    }
    const salt = fromHex(parts[2]);
    const expected = fromHex(parts[3]);
    const keyMaterial = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      { name: "PBKDF2" },
      false,
      ["deriveBits"]
    );
    const derived = new Uint8Array(
      await crypto.subtle.deriveBits(
        {
          name: "PBKDF2",
          salt,
          iterations,
          hash: "SHA-256",
        },
        keyMaterial,
        expected.length * 8
      )
    );
    return timingSafeEqualBytes(derived, expected);
  }

  if (hash.startsWith("$2")) {
    const { default: bcrypt } = await import("bcryptjs");
    return bcrypt.compare(password, hash);
  }

  return false;
}

export async function signSessionToken(payload: SessionPayload): Promise<string> {
  return new SignJWT({
    sid: payload.sid,
    role: payload.role,
    email: payload.email,
    fullName: payload.fullName,
    businessId: payload.businessId,
    businessName: payload.businessName,
    businessType: payload.businessType,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(payload.sub)
    .setJti(payload.sid)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(getSecretKey());
}

export async function verifySessionToken(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (payload.tokenUse) return null;
    const sid = String(payload.sid || payload.jti || "");
    if (!payload.sub || !sid || typeof payload.role !== "string") return null;

    const role = payload.role as UserRole;
    if (
      role !== "ADMIN" &&
      role !== "WHOLESALER" &&
      role !== "SHOPKEEPER" &&
      role !== "SALES_REP"
    ) {
      return null;
    }

    return {
      sid,
      sub: payload.sub,
      role,
      email: String(payload.email ?? ""),
      fullName: String(payload.fullName ?? ""),
      businessId: payload.businessId ? String(payload.businessId) : null,
      businessName: payload.businessName ? String(payload.businessName) : null,
      businessType:
        payload.businessType === "WHOLESALER" || payload.businessType === "SHOPKEEPER"
          ? payload.businessType
          : null,
    };
  } catch {
    return null;
  }
}

export function attachSessionCookie(response: NextResponse, token: string): void {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: SESSION_MAX_AGE,
  });
}

export function clearSessionCookieOnResponse(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

export async function getSessionFromCookies(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function getSessionFromRequest(req: NextRequest): Promise<SessionPayload | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySessionToken(token);
}

export async function signMfaChallengeToken(profileId: string): Promise<string> {
  const jti = crypto.randomUUID();
  return new SignJWT({ tokenUse: "mfa_challenge" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(profileId)
    .setJti(jti)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(getSecretKey());
}

export async function verifyMfaChallengeToken(
  token: string
): Promise<{ sub: string; jti: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (payload.tokenUse !== "mfa_challenge" || !payload.sub || !payload.jti) {
      return null;
    }
    return { sub: payload.sub, jti: String(payload.jti) };
  } catch {
    return null;
  }
}

export const GOOGLE_OAUTH_TX_COOKIE = "vs_google_oauth";
export const GOOGLE_ONBOARDING_COOKIE = "vs_google_onboarding";
export const MFA_PENDING_COOKIE = "vs_mfa_pending";

export interface GoogleTxPayload {
  state: string;
  nonce: string;
  codeVerifier: string;
  nextPath: string;
}

export interface GoogleOnboardingPayload {
  sub: string;
  email: string;
  name: string;
}

export async function signGoogleTxToken(data: GoogleTxPayload): Promise<string> {
  return new SignJWT({
    tokenUse: "google_oauth_tx",
    state: data.state,
    nonce: data.nonce,
    codeVerifier: data.codeVerifier,
    nextPath: data.nextPath,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(getSecretKey());
}

export async function verifyGoogleTxToken(token: string): Promise<GoogleTxPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (
      payload.tokenUse !== "google_oauth_tx" ||
      typeof payload.state !== "string" ||
      typeof payload.nonce !== "string" ||
      typeof payload.codeVerifier !== "string"
    ) {
      return null;
    }
    return {
      state: payload.state,
      nonce: payload.nonce,
      codeVerifier: payload.codeVerifier,
      nextPath: typeof payload.nextPath === "string" ? payload.nextPath : "",
    };
  } catch {
    return null;
  }
}

export async function signGoogleOnboardingToken(
  data: GoogleOnboardingPayload
): Promise<string> {
  return new SignJWT({
    tokenUse: "google_onboarding",
    email: data.email,
    name: data.name,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(JWT_ISSUER)
    .setAudience(JWT_AUDIENCE)
    .setSubject(data.sub)
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(getSecretKey());
}

export async function verifyGoogleOnboardingToken(
  token: string
): Promise<GoogleOnboardingPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey(), {
      algorithms: ["HS256"],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (
      payload.tokenUse !== "google_onboarding" ||
      !payload.sub ||
      typeof payload.email !== "string"
    ) {
      return null;
    }
    return {
      sub: payload.sub,
      email: payload.email.toLowerCase(),
      name: typeof payload.name === "string" ? payload.name : "",
    };
  } catch {
    return null;
  }
}

export function attachTempAuthCookie(
  response: NextResponse,
  name: string,
  value: string,
  maxAgeSeconds = 600
): void {
  response.cookies.set(name, value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: maxAgeSeconds,
  });
}

export function clearTempAuthCookie(response: NextResponse, name: string): void {
  response.cookies.set(name, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 0,
  });
}

export function getHomeRouteForRole(role: UserRole): string {
  if (role === "ADMIN") return "/admin";
  if (role === "WHOLESALER") return "/wholesaler";
  if (role === "SALES_REP") return "/sales-rep";
  return "/shopkeeper";
}
