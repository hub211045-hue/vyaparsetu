import { NextRequest } from "next/server";
import { apiError, apiOk } from "@/lib/api-response";
import { requireApiSession } from "@/lib/auth";
import {
  listProfileSessions,
  revokeOtherSessions,
  revokeSessionById,
} from "@/lib/services/session.service";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const sessions = await listProfileSessions(auth.ctx.profile.id);
  return apiOk({
    currentSessionId: auth.ctx.session.sid,
    lastLoginAt: auth.ctx.profile.lastLoginAt,
    loginCount: auth.ctx.profile.loginCount,
    sessions,
  });
}

export async function DELETE(req: NextRequest) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const scope = req.nextUrl.searchParams.get("scope");
  const targetId = req.nextUrl.searchParams.get("id")?.trim();

  if (scope === "others") {
    const revoked = await revokeOtherSessions(
      auth.ctx.profile.id,
      auth.ctx.session.sid
    );
    return apiOk({ revoked });
  }

  if (!targetId) {
    return apiError("Session ID is required", 400);
  }

  if (targetId === auth.ctx.session.sid) {
    return apiError("Use Sign Out to end your current session", 400);
  }

  const revoked = await revokeSessionById(targetId, auth.ctx.profile.id);
  return apiOk({ revoked });
}
