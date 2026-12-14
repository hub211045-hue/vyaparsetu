"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Building2, CheckCircle2, PackageCheck, Sparkles } from "lucide-react";
import { formatINR } from "@/lib/utils";

export interface DrawerProductItem {
  id: string;
  name: string;
  brand: string;
  description?: string | null;
  imageUrl: string;
  unit: string;
  minOrderQty: number;
  mrp?: number | null;
  sellingPrice?: number | null;
  categoryName?: string;
  isNewArrival?: boolean;
  inStock?: boolean;
  stockQty?: number;
  wholesalerName?: string;
  wholesalerLocality?: string | null;
  wholesalerCity?: string;
  wholesalerState?: string;
  wholesalerPincode?: string | null;
  wholesalerDeliveryRadiusKm?: number | null;
  wholesalerServiceablePincodes?: string[];
  wholesalerVerified?: boolean;
}

interface ProductQuickDrawerProps {
  product: DrawerProductItem | null;
  open: boolean;
  onClose: () => void;
  alternatives?: DrawerProductItem[];
  onSelectAlternative?: (item: DrawerProductItem) => void;
  footer?: React.ReactNode;
}

export function ProductQuickDrawer({
  product,
  open,
  onClose,
  alternatives = [],
  onSelectAlternative,
  footer,
}: ProductQuickDrawerProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!mounted || !open || !product) return null;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-[100] flex items-end sm:items-center justify-center sm:justify-end p-0 sm:p-7"
      role="dialog"
      aria-modal="true"
      aria-label={product.name}
    >
      {/* Subtle macOS Dimmed Vibrancy Backdrop */}
      <div
        className="vs-backdrop-transition fixed inset-0 bg-black/25 backdrop-blur-[4px]"
        onClick={onClose}
      />

      {/* Genuine macOS Quick Look Floating Window / Mobile Sheet */}
      <aside className="vs-drawer-transition relative z-10 w-full sm:max-w-[420px] max-h-[88vh] sm:max-h-[86vh] flex flex-col rounded-t-[24px] sm:rounded-[22px] border border-black/[0.1] bg-white/95 backdrop-blur-2xl shadow-[0_32px_90px_rgba(0,0,0,0.24),0_4px_18px_rgba(0,0,0,0.08)] overflow-hidden">
        {/* Clean Frosted Header Bar */}
        <div className="flex items-center justify-between gap-3 border-b border-black/[0.07] bg-white/85 px-4 py-3.5 backdrop-blur-xl shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="rounded-full bg-[#1d1d1f] px-2.5 py-0.5 text-[10px] font-semibold text-white shrink-0">
              {product.brand}
            </span>
            {product.categoryName && (
              <span className="text-xs font-medium text-[#6e6e73] truncate">
                {product.categoryName}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close product popup"
            className="flex h-7 w-7 items-center justify-center rounded-full bg-black/[0.06] text-[#6e6e73] hover:bg-black/[0.12] hover:text-[#1d1d1f] transition-colors shrink-0"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Scrollable Content (Fits tightly to content height) */}
        <div className="overflow-y-auto p-3.5 sm:p-4 space-y-3.5 bg-white/80">
          {/* Clean Edge-to-Edge Studio Packshot */}
          <div className="relative h-44 sm:h-48 w-full rounded-2xl border border-black/[0.07] bg-white p-3 overflow-hidden flex items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={product.imageUrl}
              alt={product.name}
              className="max-h-full max-w-full w-auto h-auto object-contain"
            />
            {product.isNewArrival && (
              <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-full bg-[#1d1d1f]/85 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-semibold text-white">
                <Sparkles className="h-2.5 w-2.5 text-amber-300" />
                New Arrival
              </span>
            )}
          </div>

          <div>
            <h2 className="text-base font-bold text-[#1d1d1f] leading-snug">
              {product.name}
            </h2>
            {product.description && (
              <p className="mt-1 text-xs text-[#6e6e73] leading-relaxed">
                {product.description}
              </p>
            )}
          </div>

          {/* Apple-Style Compact Metrics Row */}
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2 tabular-nums">
            {product.sellingPrice !== undefined && product.sellingPrice !== null ? (
              <div className="rounded-xl border border-black/[0.07] bg-[#f5f5f7]/80 px-2 sm:px-3 py-2 min-w-0">
                <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#6e6e73]">
                  Trade Rate
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#0071e3] truncate">
                  {formatINR(product.sellingPrice)}
                </p>
                <p className="text-[10px] text-[#86868b] truncate">per {product.unit}</p>
              </div>
            ) : (
              <div className="rounded-xl border border-black/[0.07] bg-[#f5f5f7]/80 px-2 sm:px-3 py-2 min-w-0">
                <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#6e6e73]">
                  Ref. MRP
                </p>
                <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#1d1d1f] truncate">
                  {product.mrp ? formatINR(product.mrp) : "On Request"}
                </p>
                <p className="text-[10px] text-[#86868b] truncate">per {product.unit}</p>
              </div>
            )}

            <div className="rounded-xl border border-black/[0.07] bg-[#f5f5f7]/80 px-2 sm:px-3 py-2 min-w-0">
              <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#6e6e73]">
                Min Order
              </p>
              <p className="mt-0.5 text-xs sm:text-sm font-bold text-[#1d1d1f] truncate">
                {product.minOrderQty} {product.unit}
              </p>
              <p className="text-[10px] text-[#86868b]">MOQ</p>
            </div>

            <div className="rounded-xl border border-black/[0.07] bg-[#f5f5f7]/80 px-2 sm:px-3 py-2 min-w-0">
              <p className="text-[9px] sm:text-[10px] font-semibold uppercase tracking-wider text-[#6e6e73]">
                Stock
              </p>
              <p
                className={`mt-0.5 text-[11px] sm:text-xs font-bold flex items-center gap-1 truncate ${
                  product.inStock === false ? "text-[#ff3b30]" : "text-[#1d8348]"
                }`}
              >
                <PackageCheck className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
                <span className="truncate">
                  {product.inStock === false
                    ? "Out"
                    : product.stockQty !== undefined
                      ? `${product.stockQty} ${product.unit}`
                      : "In Stock"}
                </span>
              </p>
              {product.mrp &&
                product.sellingPrice !== undefined &&
                product.sellingPrice !== null && (
                  <p className="text-[10px] text-[#86868b] line-through">
                    MRP {formatINR(product.mrp)}
                  </p>
                )}
            </div>
          </div>

          {product.wholesalerName && (
            <div className="rounded-xl border border-black/[0.07] bg-[#f5f5f7]/60 px-3 py-2.5 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0071e3]/10 text-[#0071e3] shrink-0">
                  <Building2 className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1d1d1f] truncate">
                    {product.wholesalerName}
                  </p>
                  {(product.wholesalerCity || product.wholesalerState || product.wholesalerPincode) && (
                    <p className="text-[11px] text-[#6e6e73] truncate">
                      {[product.wholesalerLocality, product.wholesalerCity, product.wholesalerState]
                        .filter(Boolean)
                        .join(", ")}
                      {product.wholesalerPincode ? ` · ${product.wholesalerPincode}` : ""}
                    </p>
                  )}
                </div>
              </div>
              {product.wholesalerVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 shrink-0">
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  Verified
                </span>
              )}
            </div>
          )}

          {alternatives.length > 1 && onSelectAlternative && (
            <div className="space-y-1.5 pt-0.5">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-[#6e6e73]">
                Compare Companies ({alternatives.length})
              </p>
              <div className="space-y-1.5">
                {alternatives.map((alt) => {
                  const selected = alt.id === product.id;
                  return (
                    <button
                      key={alt.id}
                      type="button"
                      onClick={() => onSelectAlternative(alt)}
                      className={`flex w-full items-center gap-2.5 rounded-xl border p-2 text-left transition-all ${
                        selected
                          ? "border-[#0071e3] bg-[#0071e3]/[0.06] ring-1 ring-[#0071e3]"
                          : "border-black/[0.08] bg-white hover:border-black/20"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={alt.imageUrl}
                        alt={alt.name}
                        className="h-9 w-9 rounded-lg object-contain bg-white border border-black/[0.06] p-0.5 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#1d1d1f] truncate">
                          {alt.brand} · {alt.name}
                        </p>
                        <p className="text-[10px] text-[#6e6e73] truncate">
                          {alt.wholesalerName || "Authorized Distributor"}
                        </p>
                      </div>
                      {alt.sellingPrice !== undefined && alt.sellingPrice !== null ? (
                        <span className="text-xs font-bold text-[#0071e3] shrink-0 tabular-nums">
                          {formatINR(alt.sellingPrice)}
                        </span>
                      ) : (
                        alt.mrp && (
                          <span className="text-xs font-semibold text-[#1d1d1f] shrink-0 tabular-nums">
                            {formatINR(alt.mrp)}
                          </span>
                        )
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Clean Action Dock */}
        {footer && (
          <div className="border-t border-black/[0.07] bg-[#f5f5f7]/85 p-3.5 backdrop-blur-xl shrink-0">
            {footer}
          </div>
        )}
      </aside>
    </div>,
    document.body
  );
}
