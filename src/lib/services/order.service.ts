import type {
  OrderSource,
  OrderStatus,
  PaymentMethod,
  Prisma,
} from "@prisma/client";
import { prisma } from "../db";
import { createNotification } from "../notifications";
import { generateCode } from "../utils";
import {
  decryptDeliveryOtp,
  generateEncryptedDeliveryOtp,
  verifyDeliveryOtp,
} from "./delivery-otp.service";
import { computeGstForLine, computeOrderTaxSummary } from "./gst.service";
import {
  assertCreditLimitAllowed,
  computeDueDateForOrder,
  debitKhataForOrder,
  reverseKhataForCancelledOrder,
} from "./khata.service";
import { calculateEffectivePricing } from "./pricing.service";

export const ORDER_SELECT_FULL = {
  wholesaler: {
    select: {
      id: true,
      businessName: true,
      gstNumber: true,
      licenseNumber: true,
      address: true,
      locality: true,
      city: true,
      state: true,
      pincode: true,
      latitude: true,
      longitude: true,
      phone: true,
      email: true,
      ownerProfileId: true,
    },
  },
  shopkeeper: {
    select: {
      id: true,
      businessName: true,
      gstNumber: true,
      address: true,
      locality: true,
      city: true,
      state: true,
      pincode: true,
      latitude: true,
      longitude: true,
      phone: true,
      email: true,
      ownerProfileId: true,
    },
  },
  salesRep: {
    select: {
      id: true,
      fullName: true,
      phone: true,
      employeeCode: true,
    },
  },
  items: {
    include: {
      product: {
        select: {
          id: true,
          brand: true,
          sku: true,
          barcode: true,
          hsnCode: true,
          gstRate: true,
          imageUrl: true,
        },
      },
    },
  },
  trackingEvents: {
    orderBy: { createdAt: "asc" as const },
  },
  returnRequests: {
    orderBy: { createdAt: "desc" as const },
    select: {
      id: true,
      returnNumber: true,
      creditNoteNumber: true,
      reason: true,
      creditAmount: true,
      status: true,
      createdAt: true,
    },
  },
} as const;

export interface CreateOrderItemSpec {
  productId?: string | null;
  productName?: string;
  unit?: string;
  quantity: number;
  overrideUnitPrice?: number;
  bypassMoq?: boolean;
  bypassStockCheck?: boolean;
}

interface ResolvedOrderLine {
  productId: string | null;
  productName: string;
  unit: string;
  quantity: number;
  freeQty: number;
  unitPrice: number;
  hsnCode: string | null;
  gstRate: number;
  taxableAmount: number;
  gstAmount: number;
  lineTotal: number;
}

const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PENDING: ["ACCEPTED", "REJECTED", "CANCELLED"],
  ACCEPTED: ["PROCESSING", "DISPATCHED", "CANCELLED"],
  PROCESSING: ["DISPATCHED", "CANCELLED"],
  DISPATCHED: ["DELIVERED"],
  DELIVERED: [],
  REJECTED: [],
  CANCELLED: [],
};

const MILESTONE_META: Record<OrderStatus, { title: string; defaultDesc: string }> = {
  PENDING: {
    title: "Order Placed",
    defaultDesc: "Order submitted to wholesaler.",
  },
  ACCEPTED: {
    title: "Order Accepted by Wholesaler",
    defaultDesc: "Wholesaler verified stock and confirmed the order.",
  },
  PROCESSING: {
    title: "Packing & Dispatch Preparation",
    defaultDesc: "Items are being picked, checked, and packed at warehouse.",
  },
  DISPATCHED: {
    title: "Dispatched in Transit",
    defaultDesc: "Shipment handed over to delivery carrier and en route to shop.",
  },
  DELIVERED: {
    title: "Delivered Successfully",
    defaultDesc: "Shipment received at shopkeeper store.",
  },
  REJECTED: {
    title: "Order Rejected",
    defaultDesc: "Wholesaler could not fulfill this order.",
  },
  CANCELLED: {
    title: "Order Cancelled",
    defaultDesc: "Order was cancelled and stock/ledger adjusted.",
  },
};

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Deducts inventory quantity across FEFO batches (earliest expiry date first) if batch rows exist.
 */
async function deductFefoBatches(
  tx: Prisma.TransactionClient,
  productId: string,
  qtyNeeded: number
): Promise<void> {
  if (qtyNeeded <= 0) return;
  const batches = await tx.inventoryBatch.findMany({
    where: { productId, quantityRemaining: { gt: 0 } },
    orderBy: [{ expiryDate: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }],
  });
  let remaining = qtyNeeded;
  for (const batch of batches) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, batch.quantityRemaining);
    if (take > 0) {
      await tx.inventoryBatch.update({
        where: { id: batch.id },
        data: { quantityRemaining: { decrement: take } },
      });
      remaining -= take;
    }
  }
}

/**
 * Validates requested order line items, resolves slab pricing + Buy-X-Get-Y schemes + GST,
 * checks MOQ and inventory, and decrements reserved stock (including FEFO batches) atomically.
 */
async function resolveAndReserveOrderLines(
  tx: Prisma.TransactionClient,
  wholesalerId: string,
  items: CreateOrderItemSpec[]
): Promise<ResolvedOrderLine[]> {
  const resolvedItems: ResolvedOrderLine[] = [];

  for (const spec of items) {
    if (!Number.isInteger(spec.quantity) || spec.quantity <= 0) {
      throw new Error("Order quantity must be a positive integer");
    }

    if (spec.productId) {
      const prod = await tx.product.findUnique({
        where: { id: spec.productId },
        include: { inventory: true },
      });

      if (!prod || prod.wholesalerId !== wholesalerId || !prod.isActive) {
        throw new Error(
          "One or more selected products are unavailable from this wholesaler"
        );
      }

      if (!spec.bypassMoq && spec.quantity < prod.minOrderQty) {
        throw new Error(
          `${prod.name} requires a minimum order quantity of ${prod.minOrderQty} ${prod.unit}`
        );
      }

      const pricing = calculateEffectivePricing({
        basePrice: Number(prod.sellingPrice),
        mrp: prod.mrp ? Number(prod.mrp) : null,
        quantity: spec.quantity,
        wholesaleSlabs: prod.wholesaleSlabs,
        schemeBuyQty: prod.schemeBuyQty,
        schemeFreeQty: prod.schemeFreeQty,
      });

      const unitPrice =
        spec.overrideUnitPrice !== undefined
          ? Number(spec.overrideUnitPrice)
          : pricing.unitPrice;
      const freeQty = spec.overrideUnitPrice !== undefined ? 0 : pricing.freeQty;
      const totalStockNeeded = spec.quantity + freeQty;

      const available = prod.inventory?.quantityAvailable ?? 0;
      const isInvAvailable = prod.inventory?.isAvailable ?? false;
      if (!spec.bypassStockCheck && (!isInvAvailable || available < totalStockNeeded)) {
        throw new Error(
          `Insufficient stock for ${prod.name}. Need ${totalStockNeeded} (incl. ${freeQty} scheme free) ${prod.unit}; available: ${available}`
        );
      }

      const gstCalc = computeGstForLine({
        unitPrice,
        quantity: spec.quantity,
        gstRate: Number(prod.gstRate ?? 0),
        hsnCode: prod.hsnCode,
      });

      resolvedItems.push({
        productId: prod.id,
        productName: prod.name,
        unit: prod.unit,
        quantity: spec.quantity,
        freeQty,
        unitPrice,
        hsnCode: prod.hsnCode ?? null,
        gstRate: gstCalc.gstRate,
        taxableAmount: gstCalc.taxableAmount,
        gstAmount: gstCalc.gstAmount,
        lineTotal: gstCalc.lineTotal,
      });

      if (!spec.bypassStockCheck) {
        const reserved = await tx.inventory.updateMany({
          where: {
            productId: prod.id,
            isAvailable: true,
            quantityAvailable: { gte: totalStockNeeded },
          },
          data: {
            quantityAvailable: { decrement: totalStockNeeded },
          },
        });
        if (reserved.count === 0) {
          throw new Error(
            `Insufficient stock for ${prod.name}. Available: ${available} ${prod.unit}`
          );
        }
        await deductFefoBatches(tx, prod.id, totalStockNeeded);
        const remaining = await tx.inventory.findUnique({
          where: { productId: prod.id },
          select: { quantityAvailable: true },
        });
        if (remaining && remaining.quantityAvailable <= 0) {
          await tx.inventory.update({
            where: { productId: prod.id },
            data: { isAvailable: false },
          });
        }
      } else if (prod.inventory) {
        const deduct = Math.min(available, totalStockNeeded);
        if (deduct > 0) {
          await tx.inventory.updateMany({
            where: {
              productId: prod.id,
              quantityAvailable: { gte: deduct },
            },
            data: {
              quantityAvailable: { decrement: deduct },
            },
          });
          await deductFefoBatches(tx, prod.id, deduct);
          if (available - deduct <= 0) {
            await tx.inventory.update({
              where: { productId: prod.id },
              data: { isAvailable: false },
            });
          }
        }
      }
      continue;
    }

    if (spec.productName && spec.overrideUnitPrice !== undefined) {
      const unitPrice = Number(spec.overrideUnitPrice);
      const lineTotal = roundCurrency(unitPrice * spec.quantity);
      resolvedItems.push({
        productId: null,
        productName: spec.productName,
        unit: spec.unit || "piece",
        quantity: spec.quantity,
        freeQty: 0,
        unitPrice,
        hsnCode: null,
        gstRate: 0,
        taxableAmount: lineTotal,
        gstAmount: 0,
        lineTotal,
      });
      continue;
    }

    throw new Error("Invalid order line item");
  }

  return resolvedItems;
}

export interface CreateOrderWorkflowParams {
  wholesalerId: string;
  shopkeeperId: string;
  actorProfileId: string;
  salesRepId?: string | null;
  source: OrderSource;
  paymentMethod: PaymentMethod;
  deliveryAddress?: string | null;
  notes?: string | null;
  items: CreateOrderItemSpec[];
}

/**
 * Executes order creation, stock reservation, Khata debit, and notification inside an existing Prisma transaction.
 */
export async function createOrderWorkflowInTx(
  tx: Prisma.TransactionClient,
  params: CreateOrderWorkflowParams
) {
  const {
    wholesalerId,
    shopkeeperId,
    actorProfileId,
    salesRepId,
    source,
    paymentMethod,
    deliveryAddress,
    notes,
    items,
  } = params;

  const [wholesaler, shopkeeper, connection] = await Promise.all([
    tx.business.findUnique({ where: { id: wholesalerId } }),
    tx.business.findUnique({ where: { id: shopkeeperId } }),
    tx.shopkeeperWholesalerConnection.findUnique({
      where: {
        wholesalerId_shopkeeperId: { wholesalerId, shopkeeperId },
      },
    }),
  ]);

  if (!wholesaler || wholesaler.type !== "WHOLESALER" || !wholesaler.isActive) {
    throw new Error("Wholesaler account is unavailable");
  }
  if (!shopkeeper || shopkeeper.type !== "SHOPKEEPER" || !shopkeeper.isActive) {
    throw new Error("Shopkeeper account is unavailable");
  }
  if (!connection || connection.status !== "ACCEPTED") {
    throw new Error(
      "You must have an accepted wholesaler connection to place orders"
    );
  }

  const resolvedItems = await resolveAndReserveOrderLines(tx, wholesalerId, items);
  const taxSummary = computeOrderTaxSummary({
    wholesalerState: wholesaler.state,
    shopkeeperState: shopkeeper.state,
    lines: resolvedItems.map((i) =>
      computeGstForLine({
        unitPrice: i.unitPrice,
        quantity: i.quantity,
        gstRate: i.gstRate,
        hsnCode: i.hsnCode,
      })
    ),
  });
  const totalAmount = taxSummary.grandTotal;
  const { paymentTermsDays } = await assertCreditLimitAllowed(tx, {
    wholesalerId,
    shopkeeperId,
    newOrderAmount: totalAmount,
    paymentMethod,
  });
  const dueDate = computeDueDateForOrder(paymentMethod, paymentTermsDays);

  const resolvedAddress =
    deliveryAddress ||
    `${shopkeeper.address}, ${shopkeeper.city}, ${shopkeeper.state} - ${shopkeeper.pincode}`;

  const trackingNumber = generateCode("TRK");
  const orderNumber = generateCode("ORD");

  const created = await tx.order.create({
    data: {
      orderNumber,
      wholesalerId,
      shopkeeperId,
      salesRepId: salesRepId ?? null,
      source,
      status: "PENDING",
      subtotal: taxSummary.taxableSubtotal,
      discountTotal: 0,
      taxableSubtotal: taxSummary.taxableSubtotal,
      cgstTotal: taxSummary.cgstTotal,
      sgstTotal: taxSummary.sgstTotal,
      igstTotal: taxSummary.igstTotal,
      taxTotal: taxSummary.taxTotal,
      totalAmount,
      paymentMethod,
      paymentStatus: "UNPAID",
      dueDate,
      notes: notes ?? null,
      deliveryAddress: resolvedAddress,
      trackingNumber,
      items: { create: resolvedItems },
      trackingEvents: {
        create: {
          status: "PENDING",
          title: "Order Placed",
          description:
            source === "SALES_REP"
              ? "Order logged by sales representative during store visit."
              : "Order placed digitally and awaiting wholesaler confirmation.",
          location: `${shopkeeper.city}, ${shopkeeper.state}`,
        },
      },
    },
    include: ORDER_SELECT_FULL,
  });

  await debitKhataForOrder(tx, {
    wholesalerId,
    shopkeeperId,
    orderId: created.id,
    orderNumber,
    sourceLabel: source,
    totalAmount,
    paymentMethod,
    actorProfileId,
  });

  await createNotification(
    {
      recipientProfileId: wholesaler.ownerProfileId,
      type: "ORDER_NEW",
      title: `New Order ${orderNumber}`,
      message: `${shopkeeper.businessName} placed a ${source.toLowerCase()} order of INR ${totalAmount.toFixed(2)}.`,
      linkUrl: "/wholesaler/orders",
      relatedEntityType: "Order",
      relatedEntityId: created.id,
    },
    tx
  );

  return created;
}

/**
 * Creates a trade order with stock reservation, initial tracking milestone, Digital Khata debit, and notification.
 */
export async function createOrderWorkflow(params: CreateOrderWorkflowParams) {
  return prisma.$transaction((tx) => createOrderWorkflowInTx(tx, params));
}

function buildOrderPatchPayload(
  existingStatus: OrderStatus,
  existingTrackingNumber: string | null,
  params: {
    nextStatus?: OrderStatus;
    paymentStatus?: "UNPAID" | "PARTIAL" | "PAID";
    rejectionReason?: string;
    trackingNumber?: string;
    transporterName?: string;
    vehicleNumber?: string;
    driverPhone?: string;
    estimatedDeliveryDate?: string;
    deliveryNote?: string;
    deliveryProofUrl?: string;
    actorProfileId?: string;
  },
  now: Date,
  otpBundle?: { otpHash: string; otpEnc: string }
): Record<string, unknown> {
  const updateData: Record<string, unknown> = {};

  if (params.nextStatus && params.nextStatus !== existingStatus) {
    updateData.status = params.nextStatus;
    if (params.nextStatus === "ACCEPTED") updateData.acceptedAt = now;
    if (params.nextStatus === "DISPATCHED") {
      updateData.dispatchedAt = now;
      if (otpBundle) {
        updateData.deliveryOtpHash = otpBundle.otpHash;
        updateData.deliveryOtpEnc = otpBundle.otpEnc;
      }
    }
    if (params.nextStatus === "DELIVERED") {
      updateData.deliveredAt = now;
      updateData.deliveryOtpVerifiedAt = now;
      if (params.actorProfileId) updateData.deliveredByProfileId = params.actorProfileId;
    }
    if (params.nextStatus === "CANCELLED" || params.nextStatus === "REJECTED") {
      updateData.cancelledAt = now;
    }
  }

  if (params.paymentStatus) updateData.paymentStatus = params.paymentStatus;
  if (params.rejectionReason !== undefined) {
    updateData.rejectionReason = params.rejectionReason;
  }
  if (params.trackingNumber) {
    updateData.trackingNumber = params.trackingNumber;
  } else if (!existingTrackingNumber) {
    updateData.trackingNumber = generateCode("TRK");
  }
  if (params.transporterName !== undefined) {
    updateData.transporterName = params.transporterName;
  }
  if (params.vehicleNumber !== undefined) {
    updateData.vehicleNumber = params.vehicleNumber;
  }
  if (params.driverPhone !== undefined) {
    updateData.driverPhone = params.driverPhone;
  }
  if (params.estimatedDeliveryDate) {
    const parsedDate = new Date(params.estimatedDeliveryDate);
    if (!Number.isNaN(parsedDate.getTime())) {
      updateData.estimatedDeliveryDate = parsedDate;
    }
  }
  if (params.deliveryNote !== undefined) {
    updateData.deliveryNote = params.deliveryNote;
  }
  if (params.deliveryProofUrl !== undefined) {
    updateData.deliveryProofUrl = params.deliveryProofUrl;
  }

  return updateData;
}

export function sanitizeOrderForRole<T extends Record<string, unknown>>(
  order: T,
  viewerRole: "SHOPKEEPER" | "WHOLESALER" | "ADMIN" | "SALES_REP"
) {
  const { deliveryOtpEnc, deliveryOtpHash, ...rest } = order;
  const deliveryOtpRequired = Boolean(deliveryOtpHash);
  const deliveryOtp =
    viewerRole === "SHOPKEEPER" && rest.status === "DISPATCHED"
      ? decryptDeliveryOtp(typeof deliveryOtpEnc === "string" ? deliveryOtpEnc : null)
      : null;
  return {
    ...rest,
    deliveryOtpRequired,
    ...(viewerRole === "SHOPKEEPER" ? { deliveryOtp } : {}),
  };
}

/**
 * Applies a validated order lifecycle transition, enforces Delivery OTP verification on handover,
 * updates dispatch details, restores stock/Khata on cancellation, and notifies the counterparty.
 */
export async function transitionOrderStatus(params: {
  orderId: string;
  nextStatus?: OrderStatus;
  expectedCurrentStatuses?: OrderStatus[];
  paymentStatus?: "UNPAID" | "PARTIAL" | "PAID";
  rejectionReason?: string;
  trackingNumber?: string;
  transporterName?: string;
  vehicleNumber?: string;
  driverPhone?: string;
  estimatedDeliveryDate?: string;
  deliveryNote?: string;
  deliveryOtp?: string;
  deliveryProofUrl?: string;
  location?: string;
  actorProfileId: string;
}) {
  const { orderId, nextStatus, expectedCurrentStatuses, actorProfileId } = params;

  return prisma.$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { id: orderId },
      include: ORDER_SELECT_FULL,
    });

    if (!existing) {
      throw new Error("Order not found");
    }

    if (
      expectedCurrentStatuses &&
      !expectedCurrentStatuses.includes(existing.status)
    ) {
      throw new Error(`Order status is ${existing.status}; action is no longer allowed`);
    }

    if (nextStatus && nextStatus !== existing.status) {
      const allowed = VALID_TRANSITIONS[existing.status] ?? [];
      if (!allowed.includes(nextStatus)) {
        throw new Error(
          `Cannot transition order from ${existing.status} to ${nextStatus}`
        );
      }
      if (nextStatus === "DELIVERED" && existing.deliveryOtpHash) {
        if (!params.deliveryOtp || !verifyDeliveryOtp(existing.id, existing.deliveryOtpHash, params.deliveryOtp)) {
          throw new Error(
            "Valid 4-digit Delivery Confirmation OTP from shopkeeper is required to complete delivery"
          );
        }
      }
    }

    const now = new Date();
    const otpBundle =
      nextStatus === "DISPATCHED" && existing.status !== "DISPATCHED"
        ? generateEncryptedDeliveryOtp(existing.id)
        : undefined;

    const updateData = buildOrderPatchPayload(
      existing.status,
      existing.trackingNumber,
      { ...params, actorProfileId },
      now,
      otpBundle
    );

    const updatedOrder = await tx.order.updateMany({
      where: { id: orderId, status: existing.status },
      data: updateData,
    });
    if (updatedOrder.count === 0) {
      throw new Error("Order state changed concurrently; please refresh and retry");
    }

    if (nextStatus && nextStatus !== existing.status) {
      const meta = MILESTONE_META[nextStatus];
      const eventLocation =
        params.location ||
        (nextStatus === "DELIVERED"
          ? `${existing.shopkeeper.city}, ${existing.shopkeeper.state}`
          : `${existing.wholesaler.city}, ${existing.wholesaler.state}`);

      const descParts = [
        params.deliveryNote || params.rejectionReason || meta.defaultDesc,
      ];
      if (params.transporterName || params.vehicleNumber) {
        descParts.push(
          `Carrier: ${params.transporterName || "Local Dispatch"}${params.vehicleNumber ? ` (${params.vehicleNumber})` : ""}`
        );
      }
      if (nextStatus === "DELIVERED" && existing.deliveryOtpHash) {
        descParts.push("Delivery OTP verified at shop counter.");
      }

      await tx.orderTrackingEvent.create({
        data: {
          orderId,
          status: nextStatus,
          title: meta.title,
          description: descParts.join(" · "),
          location: eventLocation,
        },
      });

      if (nextStatus === "REJECTED" || nextStatus === "CANCELLED") {
        for (const item of existing.items) {
          if (item.productId) {
            await tx.inventory.updateMany({
              where: { productId: item.productId },
              data: {
                quantityAvailable: { increment: item.quantity + (item.freeQty || 0) },
                isAvailable: true,
              },
            });
          }
        }

        await reverseKhataForCancelledOrder(tx, {
          wholesalerId: existing.wholesalerId,
          shopkeeperId: existing.shopkeeperId,
          orderId,
          orderNumber: existing.orderNumber,
          statusLabel: nextStatus,
          totalAmount: Number(existing.totalAmount),
          paymentMethod: existing.paymentMethod,
          actorProfileId,
          now,
        });
      }

      const notifyShopkeeper = actorProfileId !== existing.shopkeeper.ownerProfileId;
      const otpNotice =
        otpBundle && notifyShopkeeper
          ? ` Share Delivery OTP ${otpBundle.otp} at counter handover.`
          : "";
      await createNotification(
        {
          recipientProfileId: notifyShopkeeper
            ? existing.shopkeeper.ownerProfileId
            : existing.wholesaler.ownerProfileId,
          type: "ORDER_STATUS",
          title: `Order ${existing.orderNumber}: ${nextStatus}`,
          message:
            (params.deliveryNote ||
              params.rejectionReason ||
              `${meta.title} (${existing.wholesaler.businessName}).`) + otpNotice,
          linkUrl: notifyShopkeeper ? "/shopkeeper/orders" : "/wholesaler/orders",
          relatedEntityType: "Order",
          relatedEntityId: existing.id,
        },
        tx
      );
    }

    return tx.order.findUniqueOrThrow({
      where: { id: orderId },
      include: ORDER_SELECT_FULL,
    });
  });
}
