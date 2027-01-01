import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { generateCode, serializeDecimals } from "@/lib/utils";
import { khataSettlementCreateSchema, parseBody } from "@/lib/validators";

/**
 * Generates an NPCI standard UPI intent URI + PNG data URL QR code when wholesaler has UPI configured.
 */
export async function GET(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const wholesalerId = req.nextUrl.searchParams.get("wholesalerId")?.trim() || "";
  const amount = Number(req.nextUrl.searchParams.get("amount") || 0);
  if (!wholesalerId || !Number.isFinite(amount) || amount <= 0) {
    return NextResponse.json({ error: "Valid wholesalerId and amount required" }, { status: 400 });
  }

  const business = auth.ctx.business!;
  const conn = await prisma.shopkeeperWholesalerConnection.findUnique({
    where: {
      wholesalerId_shopkeeperId: {
        wholesalerId,
        shopkeeperId: business.id,
      },
    },
    include: {
      wholesaler: {
        select: { id: true, businessName: true, upiId: true, upiDisplayName: true, phone: true },
      },
    },
  });
  if (!conn) {
    return NextResponse.json({ error: "Not connected to this wholesaler" }, { status: 403 });
  }

  const upiId = conn.wholesaler.upiId;
  if (!upiId) {
    return NextResponse.json({
      configured: false,
      wholesalerName: conn.wholesaler.businessName,
      upiId: null,
      qrDataUrl: null,
      upiUri: null,
    });
  }

  const pa = encodeURIComponent(upiId.trim());
  const pn = encodeURIComponent(
    (conn.wholesaler.upiDisplayName || conn.wholesaler.businessName).slice(0, 60)
  );
  const am = encodeURIComponent(amount.toFixed(2));
  const tn = encodeURIComponent(`VyaparSetu Khata ${business.businessName.slice(0, 30)}`);
  const upiUri = `upi://pay?pa=${pa}&pn=${pn}&am=${am}&cu=INR&tn=${tn}`;
  const qrDataUrl = await QRCode.toDataURL(upiUri, { width: 220, margin: 1 });

  return NextResponse.json({
    configured: true,
    wholesalerName: conn.wholesaler.businessName,
    upiId,
    qrDataUrl,
    upiUri,
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(khataSettlementCreateSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const [wholesaler, khata] = await Promise.all([
      prisma.business.findFirst({
        where: { id: d.wholesalerId, type: "WHOLESALER" },
        select: { id: true, businessName: true, ownerProfileId: true },
      }),
      prisma.khataAccount.findUnique({
        where: {
          wholesalerId_shopkeeperId: {
            wholesalerId: d.wholesalerId,
            shopkeeperId: business.id,
          },
        },
      }),
    ]);

    if (!wholesaler) {
      return NextResponse.json({ error: "Wholesaler not found" }, { status: 404 });
    }
    if (!khata) {
      return NextResponse.json(
        { error: "No active Khata ledger account exists with this wholesaler yet" },
        { status: 400 }
      );
    }

    const settlementNumber = generateCode("STL");
    const settlement = await prisma.$transaction(async (tx) => {
      const created = await tx.khataSettlement.create({
        data: {
          settlementNumber,
          khataAccountId: khata.id,
          wholesalerId: wholesaler.id,
          shopkeeperId: business.id,
          amount: d.amount,
          paymentMode: d.paymentMode,
          utrReference: d.utrReference,
          notes: d.notes ?? null,
          proofUrl: d.proofUrl ?? null,
          status: "PENDING",
          submittedByProfileId: auth.ctx.profile.id,
        },
      });

      await createNotification(
        {
          recipientProfileId: wholesaler.ownerProfileId,
          type: "SYSTEM",
          title: `Payment Submitted (${settlementNumber})`,
          message: `${business.businessName} submitted INR ${d.amount.toFixed(2)} via ${d.paymentMode} (Ref: ${d.utrReference}). Verify to credit Digital Khata.`,
          linkUrl: "/wholesaler/khata",
          relatedEntityType: "KhataSettlement",
          relatedEntityId: created.id,
        },
        tx
      );

      return created;
    });

    return NextResponse.json(serializeDecimals({ settlement }), { status: 201 });
  } catch (error) {
    console.error("Create settlement error:", error);
    return NextResponse.json({ error: "Failed to submit payment proof" }, { status: 500 });
  }
}
