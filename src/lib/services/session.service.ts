import type { Prisma } from "@prisma/client";
import type { RequestClientMeta } from "../api-response";
import { prisma } from "../db";

export const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
const LAST_ACTIVE_TOUCH_INTERVAL_MS = 1000 * 60 * 5; // 5 minutes

type DbClient = Prisma.TransactionClient | typeof prisma;

/**
 * Persists a live login session in PostgreSQL and increments the profile's login audit counters.
 */
export async function recordLoginSession(
  db: DbClient,
  params: {
    profileId: string;
    meta?: RequestClientMeta;
    now?: Date;
  }
) {
  const now = params.now ?? new Date();
  const expiresAt = new Date(now.getTime() + SESSION_DURATION_MS);

  const session = await db.userSession.create({
    data: {
      profileId: params.profileId,
      ipAddress: params.meta?.ipAddress ?? null,
      userAgent: params.meta?.userAgent ?? null,
      deviceLabel: params.meta?.deviceLabel ?? "Web Browser",
      lastActiveAt: now,
      expiresAt,
    },
  });

  await db.profile.update({
    where: { id: params.profileId },
    data: {
      lastLoginAt: now,
      loginCount: { increment: 1 },
    },
  });

  return session;
}

/**
 * Validates that a token's session ID exists in PostgreSQL, is not revoked, and has not expired.
 */
export async function verifyPersistedSession(sessionId: string, profileId: string) {
  const now = new Date();
  const session = await prisma.userSession.findFirst({
    where: {
      id: sessionId,
      profileId,
      revokedAt: null,
      expiresAt: { gt: now },
    },
  });

  if (!session) return null;

  if (now.getTime() - session.lastActiveAt.getTime() > LAST_ACTIVE_TOUCH_INTERVAL_MS) {
    await prisma.userSession
      .update({
        where: { id: session.id },
        data: { lastActiveAt: now },
      })
      .catch(() => {});
  }

  return session;
}

export async function revokeSessionById(sessionId: string, profileId?: string): Promise<number> {
  const result = await prisma.userSession.updateMany({
    where: {
      id: sessionId,
      ...(profileId ? { profileId } : {}),
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
  return result.count;
}

export async function revokeOtherSessions(
  profileId: string,
  keepSessionId: string
): Promise<number> {
  const result = await prisma.userSession.updateMany({
    where: {
      profileId,
      id: { not: keepSessionId },
      revokedAt: null,
    },
    data: { revokedAt: new Date() },
  });
  return result.count;
}

export async function listProfileSessions(profileId: string, limit = 15) {
  return prisma.userSession.findMany({
    where: { profileId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      ipAddress: true,
      deviceLabel: true,
      lastActiveAt: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
    },
  });
}
