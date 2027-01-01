import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createBulkNotifications } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { complaintCreateSchema, parseBody } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession();
  if (!auth.ok) return auth.response;

  const isAdmin = auth.ctx.profile.role === "ADMIN";
  const complaints = await prisma.complaint.findMany({
    where: isAdmin
      ? undefined
      : {
          OR: [
            { reporterProfileId: auth.ctx.profile.id },
            ...(auth.ctx.business && auth.ctx.profile.role !== "SALES_REP"
              ? [{ reportedBusinessId: auth.ctx.business.id }]
              : []),
          ],
        },
    include: {
      reporter: {
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          business: { select: { id: true, businessName: true, city: true } },
        },
      },
      reportedBusiness: {
        select: { id: true, businessName: true, type: true, city: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json(serializeDecimals({ complaints }));
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER", "SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = parseBody(complaintCreateSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    if (parsed.data.reportedBusinessId) {
      const target = await prisma.business.findUnique({
        where: { id: parsed.data.reportedBusinessId },
        select: { id: true },
      });
      if (!target) {
        return NextResponse.json({ error: "Reported business not found" }, { status: 404 });
      }
    }

    const complaint = await prisma.complaint.create({
      data: {
        reporterProfileId: auth.ctx.profile.id,
        reportedBusinessId: parsed.data.reportedBusinessId ?? null,
        subject: parsed.data.subject,
        category: parsed.data.category,
        description: parsed.data.description,
      },
      include: {
        reportedBusiness: { select: { id: true, businessName: true } },
      },
    });

    const admins = await prisma.profile.findMany({
      where: { role: "ADMIN", status: "ACTIVE" },
      select: { id: true },
    });
    await createBulkNotifications(
      admins.map((a) => ({
        recipientProfileId: a.id,
        type: "SYSTEM",
        title: `New Support Ticket: ${complaint.subject}`,
        message: `${auth.ctx.business?.businessName ?? auth.ctx.profile.fullName} submitted a ${complaint.category} issue.`,
        linkUrl: "/admin/reports",
        relatedEntityType: "Complaint",
        relatedEntityId: complaint.id,
      }))
    );

    return NextResponse.json(serializeDecimals({ complaint }), { status: 201 });
  } catch (error) {
    console.error("Create complaint error:", error);
    return NextResponse.json({ error: "Failed to submit issue" }, { status: 500 });
  }
}
