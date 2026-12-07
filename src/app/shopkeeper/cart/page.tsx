"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingCart, Trash2, CheckCircle2, ArrowRight } from "lucide-react";
import { formatINR } from "@/lib/utils";
import { useCart } from "@/components/CartProvider";
import { useToast } from "@/components/ToastProvider";
import { Card, EmptyState } from "@/components/ui";

export default function ShopkeeperCartPage() {
  const router = useRouter();
  const { groupedByWholesaler, updateQuantity, removeItem, clearWholesaler } = useCart();
  const { pushToast } = useToast();

  const [paymentMethods, setPaymentMethods] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);

  async function placeOrderForWholesaler(wholesalerId: string) {
    const group = groupedByWholesaler.find((g) => g.wholesalerId === wholesalerId);
    if (!group) return;

    setSubmittingId(wholesalerId);
    try {
      const res = await fetch("/api/shopkeeper/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          wholesalerId,
          paymentMethod: paymentMethods[wholesalerId] || "CREDIT",
          notes: notes[wholesalerId] || undefined,
          items: group.items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Order failed");
      clearWholesaler(wholesalerId);
      pushToast(`Order ${json.order.orderNumber} submitted to ${group.wholesalerName}!`, "success");
      router.push("/shopkeeper/orders");
    } catch (err) {
      pushToast(err instanceof Error ? err.message : "Failed to submit order", "error");
    } finally {
      setSubmittingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Wholesale Order Cart</h1>
        <p className="text-sm text-slate-600">
          Orders are automatically grouped per wholesaler so private invoicing and dispatch tracking stay separate.
        </p>
      </div>

      {groupedByWholesaler.length === 0 ? (
        <EmptyState
          icon={<ShoppingCart className="h-6 w-6" />}
          title="Your wholesale order cart is empty"
          description="Browse your connected wholesalers' private catalogues to add bulk cartons and bags."
          action={
            <Link
              href="/shopkeeper/catalogue"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white"
            >
              Open Wholesale Catalogue
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          }
        />
      ) : (
        <div className="space-y-6">
          {groupedByWholesaler.map((group) => (
            <Card key={group.wholesalerId} className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Supplier Order Group
                  </p>
                  <h2 className="text-lg font-bold text-slate-900">{group.wholesalerName}</h2>
                </div>
                <p className="text-xl font-extrabold text-[#0071e3]">
                  {formatINR(group.subtotal)}
                </p>
              </div>

              <div className="divide-y divide-slate-100">
                {group.items.map((item) => (
                  <div
                    key={item.productId}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-[200px] flex-1">
                      <p className="text-sm font-bold text-slate-900">{item.name}</p>
                      <p className="text-slate-500">
                        {item.brand} · {formatINR(item.sellingPrice)} / {item.unit} (MOQ:{" "}
                        {item.minOrderQty})
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        type="number"
                        min={item.minOrderQty}
                        value={item.quantity}
                        onChange={(e) =>
                          updateQuantity(
                            item.productId,
                            Number(e.target.value) || item.minOrderQty
                          )
                        }
                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
                      />
                      <span className="w-24 text-right font-bold text-slate-900">
                        {formatINR(item.sellingPrice * item.quantity)}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-slate-100 pt-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={paymentMethods[group.wholesalerId] || "CREDIT"}
                    onChange={(e) =>
                      setPaymentMethods((p) => ({
                        ...p,
                        [group.wholesalerId]: e.target.value,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="CREDIT">Khata / Trade Credit</option>
                    <option value="UPI">UPI on Dispatch</option>
                    <option value="CASH">Cash on Delivery</option>
                    <option value="BANK_TRANSFER">NEFT / RTGS</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Delivery Instructions (Optional)
                  </label>
                  <input
                    value={notes[group.wholesalerId] || ""}
                    onChange={(e) =>
                      setNotes((p) => ({ ...p, [group.wholesalerId]: e.target.value }))
                    }
                    placeholder="Deliver before 11 AM..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={submittingId === group.wholesalerId}
                  onClick={() => placeOrderForWholesaler(group.wholesalerId)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[#0071e3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] transition-colors disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submittingId === group.wholesalerId
                    ? "Placing Order..."
                    : `Confirm Order (${formatINR(group.subtotal)})`}
                </button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
