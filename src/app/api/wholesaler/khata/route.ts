import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma, withRls } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { khataTransactionSchema, parseBody } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const [accounts, settlements, unpaidOrders] = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "WHOLESALER",
    },
    (tx) =>
      Promise.all([
        tx.khataAccount.findMany({
          where: { wholesalerId: business.id },
          include: {
            shopkeeper: {
              select: { id: true, businessName: true, city: true, phone: true },
            },
            transactions: {
              orderBy: { createdAt: "desc" },
              take: 25,
            },
          },
          orderBy: { outstandingBalance: "desc" },
        }),
        tx.khataSettlement.findMany({
          where: { wholesalerId: business.id },
          include: {
            shopkeeper: { select: { id: true, businessName: true, city: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        tx.order.findMany({
          where: {
            wholesalerId: business.id,
            status: { notIn: ["REJECTED", "CANCELLED"] },
            paymentStatus: { in: ["UNPAID", "PARTIAL"] },
          },
          select: {
            id: true,
            shopkeeperId: true,
            totalAmount: true,
            dueDate: true,
            createdAt: true,
          },
        }),
      ])
  );

  const nowMs = Date.now();
  const DAY_MS = 24 * 60 * 60 * 1000;
  const agingBuckets = { current0to15: 0, due16to30: 0, overdue30Plus: 0, overdueOrders: 0 };
  for (const ord of unpaidOrders) {
    const amt = Number(ord.totalAmount);
    const ageDays = Math.floor((nowMs - ord.createdAt.getTime()) / DAY_MS);
    if (ord.dueDate && ord.dueDate.getTime() < nowMs) agingBuckets.overdueOrders += 1;
    if (ageDays <= 15) agingBuckets.current0to15 += amt;
    else if (ageDays <= 30) agingBuckets.due16to30 += amt;
    else agingBuckets.overdue30Plus += amt;
  }

  const summary = accounts.reduce(
    (acc, a) => {
      acc.totalBilled += Number(a.totalBilled);
      acc.totalPaid += Number(a.totalPaid);
      acc.outstanding += Number(a.outstandingBalance);
      return acc;
    },
    { totalBilled: 0, totalPaid: 0, outstanding: 0 }
  );

  return NextResponse.json(
    serializeDecimals({
      accounts,
      settlements,
      agingBuckets,
      summary,
      wholesalerUpiId: auth.ctx.business?.upiId ?? null,
    })
  );
}

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(khataTransactionSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const [shopkeeper, conn, existingLedger] = await Promise.all([
      prisma.business.findFirst({
        where: { id: d.shopkeeperId, type: "SHOPKEEPER" },
      }),
      prisma.shopkeeperWholesalerConnection.findUnique({
        where: {
          wholesalerId_shopkeeperId: {
            wholesalerId: business.id,
            shopkeeperId: d.shopkeeperId,
          },
        },
      }),
      prisma.khataAccount.findUnique({
        where: {
          wholesalerId_shopkeeperId: {
            wholesalerId: business.id,
            shopkeeperId: d.shopkeeperId,
          },
        },
        select: { id: true },
      }),
    ]);

    if (!shopkeeper) {
      return NextResponse.json({ error: "Shopkeeper not found" }, { status: 404 });
    }
    if ((!conn || conn.status !== "ACCEPTED") && !existingLedger) {
      return NextResponse.json(
        { error: "Shopkeeper must be connected before logging Khata entries" },
        { status: 403 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      if (d.orderId) {
        const ord = await tx.order.findFirst({
          where: {
            id: d.orderId,
            wholesalerId: business.id,
            shopkeeperId: d.shopkeeperId,
          },
        });
        if (!ord) {
          throw new Error("Referenced order not found for this shopkeeper");
        }
      }

      const existingAcc = await tx.khataAccount.upsert({
        where: {
          wholesalerId_shopkeeperId: {
            wholesalerId: business.id,
            shopkeeperId: d.shopkeeperId,
          },
        },
        update: {},
        create: {
          wholesalerId: business.id,
          shopkeeperId: d.shopkeeperId,
        },
      });

      const txRecord = await tx.khataTransaction.create({
        data: {
          khataAccountId: existingAcc.id,
          orderId: d.orderId ?? null,
          type: d.type,
          amount: d.amount,
          paymentMode: d.paymentMode,
          referenceNo: d.referenceNo ?? null,
          description: d.description,
          recordedByProfileId: auth.ctx.profile.id,
        },
      });

      const account = await tx.khataAccount.update({
        where: { id: existingAcc.id },
        data:
          d.type === "DEBIT"
            ? {
                totalBilled: { increment: d.amount },
                outstandingBalance: { increment: d.amount },
                lastTransactionAt: new Date(),
              }
            : d.type === "CREDIT"
              ? {
                  totalPaid: { increment: d.amount },
                  outstandingBalance: { decrement: d.amount },
                  lastTransactionAt: new Date(),
                }
              : {
                  outstandingBalance: { decrement: d.amount },
                  lastTransactionAt: new Date(),
                },
      });

      if (d.orderId && d.type === "CREDIT") {
        const ord = await tx.order.findUnique({ where: { id: d.orderId } });
        if (ord && ord.wholesalerId === business.id && ord.shopkeeperId === d.shopkeeperId) {
          await tx.order.update({
            where: { id: ord.id },
            data: {
              paymentStatus: d.amount >= Number(ord.totalAmount) ? "PAID" : "PARTIAL",
            },
          });
        }
      }

      await createNotification(
        {
          recipientProfileId: shopkeeper.ownerProfileId,
          type: "SYSTEM",
          title: `Khata Entry Recorded (${d.type})`,
          message: `${business.businessName} logged INR ${d.amount.toFixed(2)} (${d.description}).`,
          linkUrl: "/shopkeeper/history",
        },
        tx
      );

      return { account, transaction: txRecord };
    });

    return NextResponse.json(serializeDecimals(result), { status: 201 });
  } catch (error) {
    console.error("Khata entry error:", error);
    return NextResponse.json({ error: "Failed to record khata transaction" }, { status: 500 });
  }
}
