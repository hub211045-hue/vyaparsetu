import type { PaymentMethod, Prisma } from "@prisma/client";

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
