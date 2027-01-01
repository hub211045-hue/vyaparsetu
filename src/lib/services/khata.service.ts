import type { PaymentMethod, Prisma } from "@prisma/client";

export function computeDueDateForOrder(
  paymentMethod: PaymentMethod,
  paymentTermsDays: number,
  now = new Date()
): Date | null {
  if (paymentMethod !== "CREDIT") return null;
  const days = Math.max(0, Math.min(365, paymentTermsDays || 15));
  return new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
}

/**
 * Validates that a shopkeeper's Credit order stays within any configured wholesaler credit limit
 * and returns the Khata account terms for due-date computation.
 */
export async function assertCreditLimitAllowed(
  tx: Prisma.TransactionClient,
  params: {
    wholesalerId: string;
    shopkeeperId: string;
    newOrderAmount: number;
    paymentMethod: PaymentMethod;
  }
): Promise<{ paymentTermsDays: number }> {
  const khata = await tx.khataAccount.findUnique({
    where: {
      wholesalerId_shopkeeperId: {
        wholesalerId: params.wholesalerId,
        shopkeeperId: params.shopkeeperId,
      },
    },
    select: {
      creditLimit: true,
      outstandingBalance: true,
      paymentTermsDays: true,
    },
  });

  const paymentTermsDays = khata?.paymentTermsDays ?? 15;
  if (params.paymentMethod !== "CREDIT") {
    return { paymentTermsDays };
  }

  if (khata?.creditLimit !== null && khata?.creditLimit !== undefined) {
    const limit = Number(khata.creditLimit);
    const outstanding = Number(khata.outstandingBalance);
    if (limit > 0 && outstanding + params.newOrderAmount > limit) {
      throw new Error(
        `Credit limit of INR ${limit.toFixed(2)} exceeded (current due INR ${outstanding.toFixed(2)}). Settle Khata dues or choose UPI/Bank Transfer.`
      );
    }
  }

  return { paymentTermsDays };
}

/**
 * Credits a wholesaler-shopkeeper Digital Khata ledger when a billed order is created.
 */
export async function debitKhataForOrder(
  tx: Prisma.TransactionClient,
  params: {
    wholesalerId: string;
    shopkeeperId: string;
    orderId: string;
    orderNumber: string;
    sourceLabel: string;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    actorProfileId: string;
    now?: Date;
  }
): Promise<void> {
  const now = params.now ?? new Date();
  const khata = await tx.khataAccount.upsert({
    where: {
      wholesalerId_shopkeeperId: {
        wholesalerId: params.wholesalerId,
        shopkeeperId: params.shopkeeperId,
      },
    },
    update: {
      totalBilled: { increment: params.totalAmount },
      outstandingBalance: { increment: params.totalAmount },
      lastTransactionAt: now,
    },
    create: {
      wholesalerId: params.wholesalerId,
      shopkeeperId: params.shopkeeperId,
      totalBilled: params.totalAmount,
      totalPaid: 0,
      outstandingBalance: params.totalAmount,
      lastTransactionAt: now,
    },
  });

  await tx.khataTransaction.create({
    data: {
      khataAccountId: khata.id,
      orderId: params.orderId,
      type: "DEBIT",
      amount: params.totalAmount,
      paymentMode: params.paymentMethod,
      referenceNo: params.orderNumber,
      description: `Order ${params.orderNumber} (${params.sourceLabel})`,
      recordedByProfileId: params.actorProfileId,
    },
  });
}

/**
 * Applies a verified settlement or credit note against KhataAccount and reconciles oldest unpaid orders.
 */
export async function applyKhataCreditAndReconcile(
  tx: Prisma.TransactionClient,
  params: {
    wholesalerId: string;
    shopkeeperId: string;
    amount: number;
    paymentMode: PaymentMethod;
    referenceNo: string;
    description: string;
    actorProfileId: string;
    orderId?: string | null;
    now?: Date;
  }
) {
  const now = params.now ?? new Date();
  const khata = await tx.khataAccount.upsert({
    where: {
      wholesalerId_shopkeeperId: {
        wholesalerId: params.wholesalerId,
        shopkeeperId: params.shopkeeperId,
      },
    },
    update: {
      totalPaid: { increment: params.amount },
      outstandingBalance: { decrement: params.amount },
      lastTransactionAt: now,
    },
    create: {
      wholesalerId: params.wholesalerId,
      shopkeeperId: params.shopkeeperId,
      totalPaid: params.amount,
      outstandingBalance: -params.amount,
      lastTransactionAt: now,
    },
  });

  const ledgerTx = await tx.khataTransaction.create({
    data: {
      khataAccountId: khata.id,
      orderId: params.orderId ?? null,
      type: "CREDIT",
      amount: params.amount,
      paymentMode: params.paymentMode,
      referenceNo: params.referenceNo,
      description: params.description,
      recordedByProfileId: params.actorProfileId,
    },
  });

  // FIFO settle unpaid orders up to remaining settlement pool if no single orderId targeted
  if (params.orderId) {
    await tx.order.updateMany({
      where: { id: params.orderId, wholesalerId: params.wholesalerId },
      data: { paymentStatus: "PAID", paymentReference: params.referenceNo },
    });
  } else {
    let remaining = params.amount;
    const unpaidOrders = await tx.order.findMany({
      where: {
        wholesalerId: params.wholesalerId,
        shopkeeperId: params.shopkeeperId,
        status: { notIn: ["REJECTED", "CANCELLED"] },
        paymentStatus: { in: ["UNPAID", "PARTIAL"] },
      },
      orderBy: { createdAt: "asc" },
      select: { id: true, totalAmount: true },
    });

    for (const ord of unpaidOrders) {
      if (remaining <= 0) break;
      const ordAmt = Number(ord.totalAmount);
      if (remaining >= ordAmt) {
        await tx.order.update({
          where: { id: ord.id },
          data: { paymentStatus: "PAID", paymentReference: params.referenceNo },
        });
        remaining -= ordAmt;
      } else {
        await tx.order.update({
          where: { id: ord.id },
          data: { paymentStatus: "PARTIAL" },
        });
        remaining = 0;
      }
    }
  }

  return { khata, transaction: ledgerTx };
}

/**
 * Reverses billed & outstanding Khata balances when an order is rejected or cancelled.
 */
export async function reverseKhataForCancelledOrder(
  tx: Prisma.TransactionClient,
  params: {
    wholesalerId: string;
    shopkeeperId: string;
    orderId: string;
    orderNumber: string;
    statusLabel: string;
    totalAmount: number;
    paymentMethod: PaymentMethod;
    actorProfileId: string;
    now?: Date;
  }
): Promise<void> {
  const now = params.now ?? new Date();
  const khata = await tx.khataAccount.findUnique({
    where: {
      wholesalerId_shopkeeperId: {
        wholesalerId: params.wholesalerId,
        shopkeeperId: params.shopkeeperId,
      },
    },
  });

  if (!khata) return;

  await tx.khataAccount.update({
    where: { id: khata.id },
    data: {
      totalBilled: {
        decrement: Math.min(Number(khata.totalBilled), params.totalAmount),
      },
      outstandingBalance: { decrement: params.totalAmount },
      lastTransactionAt: now,
    },
  });

  await tx.khataTransaction.create({
    data: {
      khataAccountId: khata.id,
      orderId: params.orderId,
      type: "ADJUSTMENT",
      amount: params.totalAmount,
      paymentMode: params.paymentMethod,
      referenceNo: params.orderNumber,
      description: `Reversal for ${params.statusLabel.toLowerCase()} order ${params.orderNumber}`,
      recordedByProfileId: params.actorProfileId,
    },
  });
}
