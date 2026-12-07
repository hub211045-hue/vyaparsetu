import { NextResponse } from "next/server";
import { clearSessionCookieOnResponse, getSessionFromCookies } from "@/lib/auth";
import { revokeSessionById } from "@/lib/services/session.service";

export async function POST() {
  const session = await getSessionFromCookies();
  if (session?.sid) {
    await revokeSessionById(session.sid, session.sub).catch(() => {});
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookieOnResponse(response);
  return response;
}
