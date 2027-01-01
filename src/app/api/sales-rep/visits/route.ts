import { NextRequest, NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { createOrderWorkflowInTx, sanitizeOrderForRole } from "@/lib/business-ops";
import { prisma } from "@/lib/db";
import { calculateDistanceKm } from "@/lib/location-utils";
import { createNotification } from "@/lib/notifications";
import { generateCode, serializeDecimals } from "@/lib/utils";
import { parseBody, salesRepVisitSubmitSchema } from "@/lib/validators";

export async function POST(req: NextRequest) {
  const auth = await requireApiSession(["SALES_REP"]);
  if (!auth.ok) return auth.response;

  const rep = auth.ctx.salesRep!;
  const wholesaler = auth.ctx.business!;
  try {
    const body = await req.json();
    const parsed = parseBody(salesRepVisitSubmitSchema, body);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const d = parsed.data;
    const [assignment, connection] = await Promise.all([
      prisma.shopAssignment.findUnique({
        where: {
          salesRepId_shopkeeperId: {
            salesRepId: rep.id,
            shopkeeperId: d.shopkeeperId,
          },
        },
        include: {
          shopkeeper: {
            select: {
              id: true,
              businessName: true,
              latitude: true,
              longitude: true,
            },
          },
        },
      }),
      prisma.shopkeeperWholesalerConnection.findUnique({
        where: {
          wholesalerId_shopkeeperId: {
            wholesalerId: wholesaler.id,
            shopkeeperId: d.shopkeeperId,
          },
        },
      }),
    ]);

    if (!assignment || !assignment.isActive) {
      return NextResponse.json(
        { error: "This shop is not assigned to your beat route" },
        { status: 403 }
      );
    }
    if (!connection || connection.status !== "ACCEPTED") {
      return NextResponse.json(
        { error: "Shopkeeper connection is not active" },
        { status: 403 }
      );
    }

    let distanceMeters: number | null = null;
    if (
      d.visitLatitude !== null &&
      d.visitLatitude !== undefined &&
      d.visitLongitude !== null &&
      d.visitLongitude !== undefined &&
      assignment.shopkeeper.latitude !== null &&
      assignment.shopkeeper.longitude !== null
    ) {
      const km = calculateDistanceKm(
        { latitude: d.visitLatitude, longitude: d.visitLongitude },
        {
          latitude: assignment.shopkeeper.latitude,
          longitude: assignment.shopkeeper.longitude,
        }
      );
      distanceMeters = km !== null ? Math.round(km * 1000) : null;
    }

    const outcome = await prisma.$transaction(async (tx) => {
      let collectedOrder = null;
      if (d.collectOrderItems && d.collectOrderItems.length > 0) {
        collectedOrder = await createOrderWorkflowInTx(tx, {
          wholesalerId: wholesaler.id,
          shopkeeperId: d.shopkeeperId,
          actorProfileId: auth.ctx.profile.id,
          salesRepId: rep.id,
          source: "SALES_REP",
          paymentMethod: d.paymentMethod,
          notes: d.notes || `Spot order collected by ${rep.fullName}: ${d.purpose}`,
          items: d.collectOrderItems.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            bypassMoq: true,
          })),
        });
      }

      let loggedSettlement = null;
      if (d.collectionAmount && d.collectionAmount > 0) {
        const khata = await tx.khataAccount.upsert({
          where: {
            wholesalerId_shopkeeperId: {
              wholesalerId: wholesaler.id,
              shopkeeperId: d.shopkeeperId,
            },
          },
          update: {},
          create: {
            wholesalerId: wholesaler.id,
            shopkeeperId: d.shopkeeperId,
          },
        });

        const settlementNumber = generateCode("STL");
        loggedSettlement = await tx.khataSettlement.create({
          data: {
            settlementNumber,
            khataAccountId: khata.id,
            wholesalerId: wholesaler.id,
            shopkeeperId: d.shopkeeperId,
            amount: d.collectionAmount,
            paymentMode: d.collectionMode ?? "CASH",
            utrReference: d.collectionRef || `REP-${rep.employeeCode || rep.id.slice(-4).toUpperCase()}`,
            notes: `Collected during store visit by ${rep.fullName}`,
            status: "PENDING",
            submittedByProfileId: auth.ctx.profile.id,
          },
        });

        await createNotification(
          {
            recipientProfileId: wholesaler.ownerProfileId,
            type: "SYSTEM",
            title: `Rep Collection ${settlementNumber}`,
            message: `${rep.fullName} collected INR ${d.collectionAmount.toFixed(2)} from ${assignment.shopkeeper.businessName}. Verify in Khata Ledger.`,
            linkUrl: "/wholesaler/khata",
          },
          tx
        );
      }

      const visit = await tx.shopVisit.create({
        data: {
          wholesalerId: wholesaler.id,
          salesRepId: rep.id,
          shopkeeperId: d.shopkeeperId,
          visitDate: new Date(),
          status: d.status,
          purpose: d.purpose,
          notes: d.notes ?? null,
          followUpDate: d.followUpDate ? new Date(d.followUpDate) : null,
          collectedOrderId: collectedOrder?.id ?? null,
          visitLatitude: d.visitLatitude ?? null,
          visitLongitude: d.visitLongitude ?? null,
          distanceMeters,
          collectionAmount: d.collectionAmount ?? null,
          collectionMode: d.collectionMode ?? null,
        },
      });

      return { visit, collectedOrder, loggedSettlement };
    });

    return NextResponse.json(
      serializeDecimals({
        ...outcome,
        collectedOrder: outcome.collectedOrder
          ? sanitizeOrderForRole(outcome.collectedOrder, "SALES_REP")
          : null,
      }),
      { status: 201 }
    );
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Failed to log visit";
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
