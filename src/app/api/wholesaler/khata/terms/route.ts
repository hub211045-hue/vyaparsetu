import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { sendTransactionalEmail } from "@/lib/services/messaging.service";
import { serializeDecimals } from "@/lib/utils";
import { khataTermsSchema, parseBody } from "@/lib/validators";

export async function PATCH(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(khataTermsSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const conn = await prisma.shopkeeperWholesalerConnection.findUnique({
      where: {
        wholesalerId_shopkeeperId: {
          wholesalerId: business.id,
          shopkeeperId: d.shopkeeperId,
        },
      },
    });
    if (!conn) {
      return NextResponse.json(
        { error: "Shopkeeper is not connected to your business" },
        { status: 403 }
      );
    }

    const account = await prisma.khataAccount.upsert({
      where: {
        wholesalerId_shopkeeperId: {
          wholesalerId: business.id,
          shopkeeperId: d.shopkeeperId,
        },
      },
      update: {
        creditLimit: d.creditLimit,
        paymentTermsDays: d.paymentTermsDays,
      },
      create: {
        wholesalerId: business.id,
        shopkeeperId: d.shopkeeperId,
        creditLimit: d.creditLimit,
        paymentTermsDays: d.paymentTermsDays,
      },
    });

    return NextResponse.json(serializeDecimals({ account }));
  } catch (error) {
    console.error("Update khata terms error:", error);
    return NextResponse.json({ error: "Failed to update credit terms" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const shopkeeperId = String(body?.shopkeeperId ?? "").trim();
    if (!shopkeeperId) {
      return NextResponse.json({ error: "shopkeeperId is required" }, { status: 400 });
    }

    const account = await prisma.khataAccount.findUnique({
      where: {
        wholesalerId_shopkeeperId: {
          wholesalerId: business.id,
          shopkeeperId,
        },
      },
      include: {
        shopkeeper: {
          include: {
            ownerProfile: { select: { id: true, email: true, fullName: true } },
          },
        },
      },
    });

    if (!account || Number(account.outstandingBalance) <= 0) {
      return NextResponse.json(
        { error: "No pending Khata balance found for this shopkeeper" },
        { status: 400 }
      );
    }

    const amount = Number(account.outstandingBalance).toFixed(2);
    await prisma.$transaction(async (tx) => {
      await tx.khataAccount.update({
        where: { id: account.id },
        data: { lastReminderSentAt: new Date() },
      });
      await createNotification(
        {
          recipientProfileId: account.shopkeeper.ownerProfile.id,
          type: "SYSTEM",
          title: `Khata Payment Reminder from ${business.businessName}`,
          message: `Friendly reminder: INR ${amount} is outstanding on your Digital Khata (Terms: Net ${account.paymentTermsDays} days). Pay via UPI QR in Khata & Ledger.`,
          linkUrl: "/shopkeeper/history",
        },
        tx
      );
    });

    // Best-effort email reminder if SMTP/email gateway is configured
    const toEmail = account.shopkeeper.ownerProfile.email;
    const esc = (s: string) =>
      s
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
    let emailed = false;
    if (toEmail) {
      const mail = await sendTransactionalEmail({
        to: toEmail,
        subject: `VyaparSetu Khata Reminder: INR ${amount} due to ${business.businessName}`,
        text: `Hi ${account.shopkeeper.ownerProfile.fullName}, your Digital Khata balance with ${business.businessName} is INR ${amount}. Sign in to VyaparSetu > Khata & Ledger to pay via UPI.`,
        html: `<p>Hi <strong>${esc(account.shopkeeper.ownerProfile.fullName)}</strong>,</p><p>Your current Digital Khata balance with <strong>${esc(business.businessName)}</strong> is <strong>INR ${esc(amount)}</strong> (Net ${account.paymentTermsDays} days).</p><p>Please settle your balance in VyaparSetu &rarr; Khata &amp; Ledger using UPI QR or UTR reference.</p>`,
      });
      emailed = mail.sent;
    }

    return NextResponse.json({
      ok: true,
      emailed,
      remindedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Send reminder error:", error);
    return NextResponse.json({ error: "Failed to send reminder" }, { status: 500 });
  }
}
