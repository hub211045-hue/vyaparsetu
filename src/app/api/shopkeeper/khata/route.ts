import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { withRls } from "@/lib/db";
import { serializeDecimals } from "@/lib/utils";

export async function GET() {
  const auth = await requireApiSession(["SHOPKEEPER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const [accounts, settlements] = await withRls(
    {
      profileId: auth.ctx.profile.id,
      businessId: business.id,
      role: "SHOPKEEPER",
    },
    (tx) =>
      Promise.all([
        tx.khataAccount.findMany({
          where: { shopkeeperId: business.id },
          include: {
            wholesaler: {
              select: {
                id: true,
                businessName: true,
                city: true,
                phone: true,
                upiId: true,
                upiDisplayName: true,
              },
            },
            transactions: {
              orderBy: { createdAt: "desc" },
              take: 25,
            },
          },
          orderBy: { outstandingBalance: "desc" },
        }),
        tx.khataSettlement.findMany({
          where: { shopkeeperId: business.id },
          include: {
            wholesaler: { select: { id: true, businessName: true } },
          },
          orderBy: { createdAt: "desc" },
          take: 25,
        }),
      ])
  );

  const summary = accounts.reduce(
    (acc, a) => {
      acc.totalBilled += Number(a.totalBilled);
      acc.totalPaid += Number(a.totalPaid);
      acc.outstanding += Number(a.outstandingBalance);
      return acc;
    },
    { totalBilled: 0, totalPaid: 0, outstanding: 0 }
  );

  return NextResponse.json(serializeDecimals({ accounts, settlements, summary }));
}
