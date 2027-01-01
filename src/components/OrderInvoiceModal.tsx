"use client";

import React from "react";
import { Printer, Truck, Building2, Store, Receipt } from "lucide-react";
import { formatDate, formatINR } from "@/lib/utils";
import { Modal, StatusBadge } from "./ui";

export interface InvoiceBusinessInfo {
  id: string;
  businessName: string;
  gstNumber?: string | null;
  licenseNumber?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  pincode?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface InvoiceOrderItem {
  id: string;
  productName: string;
  unit: string;
  quantity: number;
  freeQty?: number;
  unitPrice: number;
  hsnCode?: string | null;
  gstRate?: number;
  taxableAmount?: number;
  gstAmount?: number;
  lineTotal: number;
  product?: { brand?: string | null; sku?: string | null } | null;
}

export interface InvoiceOrderData {
  id: string;
  orderNumber: string;
  source: string;
  status: string;
  subtotal: number;
  discountTotal: number;
  taxableSubtotal?: number;
  cgstTotal?: number;
  sgstTotal?: number;
  igstTotal?: number;
  taxTotal?: number;
  totalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  dueDate?: string | null;
  deliveryAddress?: string | null;
  notes?: string | null;
  trackingNumber?: string | null;
  transporterName?: string | null;
  vehicleNumber?: string | null;
  deliveryOtp?: string | null;
  deliveryOtpRequired?: boolean;
  deliveryOtpVerifiedAt?: string | null;
  deliveryProofUrl?: string | null;
  salesRep?: { fullName?: string | null; employeeCode?: string | null } | null;
  returnRequests?: Array<{
    id: string;
    returnNumber: string;
    creditNoteNumber?: string | null;
    status: string;
    creditAmount: number;
  }>;
  createdAt: string;
  wholesaler?: InvoiceBusinessInfo | null;
  shopkeeper?: InvoiceBusinessInfo | null;
  items: InvoiceOrderItem[];
}

export function OrderInvoiceModal({
  order,
  open,
  onClose,
}: {
  order: InvoiceOrderData | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!order) return null;

  const supplier = order.wholesaler;
  const buyer = order.shopkeeper;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Tax Invoice & Order Slip · ${order.orderNumber}`}
      subtitle="B2B Wholesale Supply Document — Print or Save as PDF"
      maxWidth="max-w-3xl"
    >
      <div className="space-y-5">
        <div className="no-print flex items-center justify-between gap-3 rounded-xl bg-[#0071e3]/[0.08] border border-[#0071e3]/20 px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-[#1d1d1f]">
            <Receipt className="h-4 w-4 shrink-0 text-[#0071e3]" />
            <span>
              Official invoice summary for <strong>{order.orderNumber}</strong>. Click print to save as PDF.
            </span>
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0071e3] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] shrink-0 transition-colors"
          >
            <Printer className="h-3.5 w-3.5" />
            Print / Save PDF
          </button>
        </div>

        <div
          id="vyapar-invoice-sheet"
          className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-7 space-y-5 sm:space-y-6 text-slate-900"
        >
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-5">
            <div>
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-gradient-to-b from-[#2f95ff] to-[#0066cc] text-white flex items-center justify-center font-bold text-sm">
                  VS
                </div>
                <div>
                  <p className="text-lg font-bold tracking-tight text-slate-900">
                    VyaparSetu B2B Tax Invoice
                  </p>
                  <p className="text-xs text-slate-500">
                    GST-Ready Wholesale–Retail Digital Supply Invoice
                  </p>
                </div>
              </div>
            </div>
            <div className="text-right text-xs space-y-1">
              <p className="text-sm font-bold text-slate-900 font-mono">
                {order.orderNumber}
              </p>
              <p className="text-slate-600">Date: {formatDate(order.createdAt)}</p>
              {order.dueDate && (
                <p className="text-amber-700 font-semibold">
                  Due: {formatDate(order.dueDate)}
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <StatusBadge status={order.status} />
                <StatusBadge status={order.paymentStatus} />
              </div>
            </div>
          </div>

          {/* Supplier & Buyer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-[#0071e3]">
                <Building2 className="h-3.5 w-3.5" />
                Supplier / Wholesaler
              </p>
              <p className="text-sm font-bold text-slate-900 pt-1">
                {supplier?.businessName || "Registered Wholesaler"}
              </p>
              {supplier?.gstNumber && (
                <p className="font-mono text-slate-600">GSTIN: {supplier.gstNumber}</p>
              )}
              {supplier?.address && (
                <p className="text-slate-600">
                  {supplier.address}, {supplier.city}, {supplier.state} - {supplier.pincode}
                </p>
              )}
              {supplier?.phone && (
                <p className="text-slate-600">Ph: {supplier.phone}</p>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1">
              <p className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-amber-700">
                <Store className="h-3.5 w-3.5" />
                Billed To / Shopkeeper
              </p>
              <p className="text-sm font-bold text-slate-900 pt-1">
                {buyer?.businessName || "Registered Shopkeeper"}
              </p>
              {buyer?.gstNumber && (
                <p className="font-mono text-slate-600">GSTIN: {buyer.gstNumber}</p>
              )}
              <p className="text-slate-600">
                {order.deliveryAddress ||
                  (buyer?.address
                    ? `${buyer.address}, ${buyer.city}, ${buyer.state} - ${buyer.pincode}`
                    : "Shop delivery address on file")}
              </p>
              {buyer?.phone && <p className="text-slate-600">Ph: {buyer.phone}</p>}
            </div>
          </div>

          {/* Line items */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100 text-slate-700 uppercase tracking-wider">
                <tr>
                  <th className="px-3 py-2.5">#</th>
                  <th className="px-3 py-2.5">Item, Brand &amp; HSN</th>
                  <th className="px-3 py-2.5 text-right">Qty (+Free)</th>
                  <th className="px-3 py-2.5 text-right">Rate</th>
                  <th className="px-3 py-2.5 text-right">Taxable</th>
                  <th className="px-3 py-2.5 text-right">GST</th>
                  <th className="px-3 py-2.5 text-right">Total (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {order.items.map((it, idx) => {
                  const taxable = Number(it.taxableAmount ?? it.unitPrice * it.quantity);
                  const gstAmt = Number(it.gstAmount ?? 0);
                  const gstRate = Number(it.gstRate ?? 0);
                  return (
                    <tr key={it.id} className="hover:bg-slate-50/60">
                      <td className="px-3 py-2.5 text-slate-500">{idx + 1}</td>
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-slate-900">{it.productName}</p>
                        <p className="text-[11px] text-slate-500">
                          {it.product?.brand || "Wholesale Item"}
                          {it.product?.sku ? ` · SKU: ${it.product.sku}` : ""}
                          {it.hsnCode ? ` · HSN: ${it.hsnCode}` : ""}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 text-right font-medium">
                        {it.quantity} {it.unit}
                        {it.freeQty && it.freeQty > 0 ? (
                          <span className="block text-[10px] font-bold text-emerald-700">
                            +{it.freeQty} Free
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatINR(it.unitPrice)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        {formatINR(taxable)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-slate-600">
                        {gstRate > 0 ? `${gstRate}% (${formatINR(gstAmt)})` : "0%"}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold">
                        {formatINR(it.lineTotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Totals & Dispatch Info */}
          <div className="flex flex-col sm:flex-row justify-between gap-4 border-t border-slate-200 pt-4 text-xs">
            <div className="space-y-1.5 text-slate-600 max-w-md">
              <p>
                <span className="font-semibold text-slate-800">Payment Terms:</span>{" "}
                {order.paymentMethod.replace(/_/g, " ")} ({order.paymentStatus})
              </p>
              <p>
                <span className="font-semibold text-slate-800">Order Channel:</span>{" "}
                {order.source.replace(/_/g, " ")}
                {order.salesRep?.fullName ? ` (Rep: ${order.salesRep.fullName})` : ""}
              </p>
              {order.deliveryOtpVerifiedAt && (
                <p className="font-semibold text-emerald-700">
                  ✓ Delivery OTP Verified on {formatDate(order.deliveryOtpVerifiedAt)}
                </p>
              )}
              {order.returnRequests && order.returnRequests.length > 0 && (
                <div className="pt-1 space-y-0.5">
                  {order.returnRequests.map((ret) => (
                    <p key={ret.id} className="text-[11px] font-semibold text-amber-800">
                      Credit Note / RMA {ret.creditNoteNumber || ret.returnNumber}: {ret.status} ({formatINR(ret.creditAmount)})
                    </p>
                  ))}
                </div>
              )}
              {order.trackingNumber && (
                <p className="flex items-center gap-1.5 text-slate-700">
                  <Truck className="h-3.5 w-3.5 text-[#0071e3]" />
                  <span>
                    Tracking: <strong className="font-mono">{order.trackingNumber}</strong>
                    {order.transporterName ? ` · ${order.transporterName}` : ""}
                    {order.vehicleNumber ? ` (${order.vehicleNumber})` : ""}
                  </span>
                </p>
              )}
              {order.notes && (
                <p className="text-slate-500">Note: {order.notes}</p>
              )}
            </div>

            <div className="w-full sm:w-auto sm:min-w-[240px] space-y-1.5 rounded-xl bg-slate-50 border border-slate-200 p-3.5">
              <div className="flex justify-between text-slate-600">
                <span>Taxable Subtotal</span>
                <span>{formatINR(order.taxableSubtotal || order.subtotal)}</span>
              </div>
              {Number(order.cgstTotal ?? 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>CGST</span>
                  <span>+ {formatINR(order.cgstTotal)}</span>
                </div>
              )}
              {Number(order.sgstTotal ?? 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>SGST</span>
                  <span>+ {formatINR(order.sgstTotal)}</span>
                </div>
              )}
              {Number(order.igstTotal ?? 0) > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>IGST</span>
                  <span>+ {formatINR(order.igstTotal)}</span>
                </div>
              )}
              {Number(order.discountTotal) > 0 && (
                <div className="flex justify-between text-teal-700">
                  <span>Discount</span>
                  <span>- {formatINR(order.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span className="text-[#0071e3]">{formatINR(order.totalAmount)}</span>
              </div>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-400 border-t border-slate-100 pt-3">
            Computer-generated B2B trade invoice via VyaparSetu. Subject to wholesaler terms.
          </p>
        </div>
      </div>
    </Modal>
  );
}
