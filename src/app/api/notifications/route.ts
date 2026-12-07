import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET(req: NextRequest) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const limitParam = Number(req.nextUrl.searchParams.get("limit") || "40");
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : 40;

  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { recipientProfileId: auth.ctx.profile.id },
      orderBy: { createdAt: "desc" },
      take: limit,
    }),
    prisma.notification.count({
      where: { recipientProfileId: auth.ctx.profile.id, isRead: false },
    }),
  ]);

  return NextResponse.json(serializeDecimals({ notifications, unreadCount }));
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json().catch(() => ({}))) as { id?: string };
    const now = new Date();

    if (body.id) {
      await prisma.notification.updateMany({
        where: { id: body.id, recipientProfileId: auth.ctx.profile.id },
        data: { isRead: true, readAt: now },
      });
    } else {
      await prisma.notification.updateMany({
        where: { recipientProfileId: auth.ctx.profile.id, isRead: false },
        data: { isRead: true, readAt: now },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Update notifications error:", error);
    return NextResponse.json({ error: "Failed to mark notifications" }, { status: 500 });
  }
}
