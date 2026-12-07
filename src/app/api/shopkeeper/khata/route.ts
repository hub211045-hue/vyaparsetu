import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const accounts = await prisma.khataAccount.findMany({
    where: { shopkeeperId: auth.ctx.business!.id },
    include: {
      wholesaler: {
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
