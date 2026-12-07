import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { complaintPatchSchema, parseBody } from "@/lib/validators";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiSession(["ADMIN"]);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  try {
    const body = await req.json();
    const parsed = parseBody(complaintPatchSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const complaint = await prisma.complaint.update({
      where: { id },
      data: {
        status: parsed.data.status,
        adminNote: parsed.data.adminNote ?? null,
        resolvedAt:
          parsed.data.status === "RESOLVED" || parsed.data.status === "DISMISSED"
            ? new Date()
            : null,
      },
      include: {
        reporter: { select: { id: true, role: true } },
      },
    });

    await createNotification({
      recipientProfileId: complaint.reporterProfileId,
      type: "SYSTEM",
      title: `Support Ticket ${complaint.status}`,
      message: `${complaint.subject}: ${parsed.data.adminNote || "Status updated by Admin."}`,
      linkUrl:
        complaint.reporter.role === "WHOLESALER"
          ? "/wholesaler/settings"
          : "/shopkeeper/settings",
    });

    return NextResponse.json(serializeDecimals({ complaint }));
  } catch (error) {
    console.error("Patch complaint error:", error);
    return NextResponse.json({ error: "Failed to update complaint" }, { status: 500 });
  }
}
