import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { sanitizeCsvCell } from "@/lib/services/gst.service";

export async function GET() {
  const auth = await requireApiSession(["WHOLESALER"]);
  if (!auth.ok) return auth.response;

  const business = auth.ctx.business!;
  const orders = await prisma.order.findMany({
    where: {
      wholesalerId: business.id,
      status: { notIn: ["REJECTED", "CANCELLED"] },
    },
    include: {
      shopkeeper: {
        select: { businessName: true, gstNumber: true, state: true, city: true },
      },
      items: {
        select: {
          hsnCode: true,
          gstRate: true,
          taxableAmount: true,
          gstAmount: true,
          quantity: true,
          freeQty: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const header = [
    "Invoice No",
    "Invoice Date",
    "Buyer Business",
    "Buyer GSTIN",
    "Place of Supply",
    "Order Status",
    "HSN Summary",
    "Taxable Value (INR)",
    "CGST (INR)",
    "SGST (INR)",
    "IGST (INR)",
    "Total Tax (INR)",
    "Invoice Total (INR)",
    "Payment Method",
    "Payment Status",
  ];

  const rows = [header.map(sanitizeCsvCell).join(",")];
  for (const o of orders) {
    const hsnList = Array.from(
      new Set(o.items.map((i) => i.hsnCode).filter(Boolean))
    ).join(" | ");
    const taxable =
      Number(o.taxableSubtotal) > 0
        ? Number(o.taxableSubtotal)
        : Number(o.subtotal) - Number(o.discountTotal);
    const cells = [
      o.orderNumber,
      o.createdAt.toISOString().slice(0, 10),
      o.shopkeeper.businessName,
      o.shopkeeper.gstNumber || "UNREGISTERED",
      o.shopkeeper.state,
      o.status,
      hsnList || "UNSPECIFIED",
      taxable.toFixed(2),
      Number(o.cgstTotal).toFixed(2),
      Number(o.sgstTotal).toFixed(2),
      Number(o.igstTotal).toFixed(2),
      Number(o.taxTotal).toFixed(2),
      Number(o.totalAmount).toFixed(2),
      o.paymentMethod,
      o.paymentStatus,
    ];
    rows.push(cells.map(sanitizeCsvCell).join(","));
  }

  const csvBody = rows.join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);

  return new NextResponse(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vyaparsetu-gstr1-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
