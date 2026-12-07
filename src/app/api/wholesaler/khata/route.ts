import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { createNotification } from "@/lib/notifications";
import { serializeDecimals } from "@/lib/utils";
import { khataTransactionSchema, parseBody } from "@/lib/validators";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const accounts = await prisma.khataAccount.findMany({
    where: { wholesalerId: auth.ctx.business!.id },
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
  });

  const summary = accounts.reduce(
    (acc, a) => {
      acc.totalBilled += Number(a.totalBilled);
      acc.totalPaid += Number(a.totalPaid);
      acc.outstanding += Number(a.outstandingBalance);
      return acc;
    },
    { totalBilled: 0, totalPaid: 0, outstanding: 0 }
  );

  return NextResponse.json(serializeDecimals({ accounts, summary }));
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
    const shopkeeper = await prisma.business.findFirst({
      where: { id: d.shopkeeperId, type: "SHOPKEEPER" },
    });
    if (!shopkeeper) {
      return NextResponse.json({ error: "Shopkeeper not found" }, { status: 404 });
    }

    const result = await prisma.$transaction(async (tx) => {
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

      let totalBilled = Number(existingAcc.totalBilled);
      let totalPaid = Number(existingAcc.totalPaid);
      let outstandingBalance = Number(existingAcc.outstandingBalance);

      if (d.type === "DEBIT") {
        totalBilled += d.amount;
        outstandingBalance += d.amount;
      } else if (d.type === "CREDIT") {
        totalPaid += d.amount;
        outstandingBalance -= d.amount;
      } else {
        outstandingBalance -= d.amount;
      }

      const account = await tx.khataAccount.update({
        where: { id: existingAcc.id },
        data: {
          totalBilled,
          totalPaid,
          outstandingBalance,
          lastTransactionAt: new Date(),
        },
      });

      if (d.orderId && d.type === "CREDIT") {
        const ord = await tx.order.findUnique({ where: { id: d.orderId } });
        if (ord && ord.wholesalerId === business.id) {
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
