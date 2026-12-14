"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Search,
  ArrowRight,
  Layers,
  Sparkles,
  Building2,
  PackageCheck,
  Lock,
  MapPin,
  Loader2,
} from "lucide-react";
import {
  evaluateDeliveryServiceability,
  INDIAN_PINCODE_REGEX,
  sanitizePincodeInput,
} from "@/lib/location-utils";
import { PerspectiveCard } from "@/components/motion/PerspectiveCard";
import { ScrollReveal } from "@/components/motion/ScrollReveal";
import {
  ProductQuickDrawer,
  type DrawerProductItem,
} from "@/components/ProductQuickDrawer";
import { formatINR } from "@/lib/utils";

export interface ShowcaseProductItem extends DrawerProductItem {
  catalogGroup: string;
}

export interface ShowcaseGroupItem {
  slug: string;
  name: string;
  tagline: string;
  coverImage: string;
  productCount: number;
  brandCount: number;
  brands: string[];
  samples: Array<{
    id: string;
    name: string;
    brand: string;
    imageUrl: string;
    unit: string;
    mrp: number | null;
  }>;
}

export function PublicShowcase({
  groups,
  products = [],
}: {
  groups: ShowcaseGroupItem[];
  products?: ShowcaseProductItem[];
}) {
  const [query, setQuery] = useState("");
  const [cityFilter, setCityFilter] = useState("ALL");
  const [pincodeQuery, setPincodeQuery] = useState("");
  const [pinResolved, setPinResolved] = useState<{
    pincode: string;
    city: string;
    state: string;
    latitude: number | null;
    longitude: number | null;
  } | null>(null);
  const [pinLoading, setPinLoading] = useState(false);
  const [activeGroup, setActiveGroup] = useState<string>("ALL");
  const [selectedProduct, setSelectedProduct] =
    useState<ShowcaseProductItem | null>(null);

  const activePinResolved = useMemo(() => {
    if (!INDIAN_PINCODE_REGEX.test(pincodeQuery)) return null;
    if (pinResolved && pinResolved.pincode === pincodeQuery) return pinResolved;
    return {
      pincode: pincodeQuery,
      city: "",
      state: "",
      latitude: null,
      longitude: null,
    };
  }, [pincodeQuery, pinResolved]);

  function handlePincodeChange(raw: string) {
    const clean = sanitizePincodeInput(raw);
    setPincodeQuery(clean);
    if (!INDIAN_PINCODE_REGEX.test(clean)) {
      setPinResolved(null);
      setPinLoading(false);
      return;
    }
    setPinLoading(true);
    fetch(`/api/location/pincode?code=${encodeURIComponent(clean)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.location) {
          setPinResolved({
            pincode: d.location.pincode,
            city: d.location.city,
            state: d.location.state,
            latitude: d.location.latitude ?? null,
            longitude: d.location.longitude ?? null,
          });
        }
      })
      .catch(() => {
        // Fallback keeps raw 6-digit pincode active
      })
      .finally(() => {
        setPinLoading(false);
      });
  }

  const availableCities = useMemo(() => {
    const cities = new Set<string>();
    products.forEach((p) => p.wholesalerCity && cities.add(p.wholesalerCity));
    return Array.from(cities).sort();
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeGroup !== "ALL" && p.catalogGroup !== activeGroup) return false;
      if (
        cityFilter !== "ALL" &&
        (p.wholesalerCity ?? "").toLowerCase() !== cityFilter.toLowerCase()
      ) {
        return false;
      }
      if (activePinResolved) {
        const serv = evaluateDeliveryServiceability(
          {
            pincode: p.wholesalerPincode,
            city: p.wholesalerCity,
            state: p.wholesalerState,
            deliveryRadiusKm: p.wholesalerDeliveryRadiusKm,
            serviceablePincodes: p.wholesalerServiceablePincodes,
          },
          activePinResolved
        );
        if (!serv.serviceable) return false;
      }
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q) ||
        (p.categoryName ?? "").toLowerCase().includes(q) ||
        (p.wholesalerName ?? "").toLowerCase().includes(q) ||
        (p.wholesalerCity ?? "").toLowerCase().includes(q) ||
        (p.wholesalerPincode ?? "").includes(q)
      );
    });

    if (activePinResolved) {
      return [...list].sort((a, b) => {
        const sa = evaluateDeliveryServiceability(
          {
            pincode: a.wholesalerPincode,
            city: a.wholesalerCity,
            state: a.wholesalerState,
            deliveryRadiusKm: a.wholesalerDeliveryRadiusKm,
            serviceablePincodes: a.wholesalerServiceablePincodes,
          },
          activePinResolved
        );
        const sb = evaluateDeliveryServiceability(
          {
            pincode: b.wholesalerPincode,
            city: b.wholesalerCity,
            state: b.wholesalerState,
            deliveryRadiusKm: b.wholesalerDeliveryRadiusKm,
            serviceablePincodes: b.wholesalerServiceablePincodes,
          },
          activePinResolved
        );
        return sa.matchTier - sb.matchTier;
      });
    }
    return list;
  }, [products, activeGroup, query, cityFilter, activePinResolved]);

  const drawerAlternatives = useMemo(() => {
    if (!selectedProduct) return [];
    return products.filter(
      (p) => p.catalogGroup === selectedProduct.catalogGroup
    );
  }, [products, selectedProduct]);

  const activeGroupMeta = useMemo(
    () => groups.find((g) => g.slug === activeGroup),
    [groups, activeGroup]
  );

  return (
    <section
      id="catalogue"
      className="relative w-full min-w-0 mx-auto max-w-7xl px-4 sm:px-6 py-10 sm:py-16 space-y-6 sm:space-y-8"
    >
      {/* Header & Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 sm:gap-5">
        <div className="space-y-1.5 sm:space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3]/10 px-3 py-1 text-[11px] sm:text-xs font-semibold text-[#0071e3]">
            <Layers className="h-3.5 w-3.5" />
            Verified Multi-Brand Wholesale Catalogue
          </span>
          <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#1d1d1f]">
            Explore Products &amp; Compare Brands
          </h2>
          <p className="text-xs sm:text-sm text-[#6e6e73] max-w-2xl leading-relaxed">
            Tap any SKU below to inspect supplier location, MOQ specifications, and competing brands.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 w-full lg:w-auto">
          <div className="relative w-full sm:w-40">
            <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[#0071e3]" />
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={pincodeQuery}
              onChange={(e) => handlePincodeChange(e.target.value)}
              placeholder="Pincode..."
              className="w-full rounded-full border border-black/[0.1] bg-white pl-8 pr-7 py-2 sm:py-2.5 text-xs font-mono text-[#1d1d1f] placeholder:text-[#86868b] placeholder:font-sans focus:border-[#0071e3] focus:ring-3 focus:ring-[#0071e3]/15 focus:outline-hidden shadow-2xs transition-all"
            />
            {pinLoading && (
              <Loader2 className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 animate-spin text-[#0071e3]" />
            )}
          </div>

          <select
            value={cityFilter}
            onChange={(e) => setCityFilter(e.target.value)}
            className="w-full sm:w-auto rounded-full border border-black/[0.1] bg-white px-3.5 py-2 sm:py-2.5 text-xs font-semibold text-[#1d1d1f] focus:border-[#0071e3] focus:ring-3 focus:ring-[#0071e3]/15 focus:outline-hidden shadow-2xs"
          >
            <option value="ALL">All Cities</option>
            {availableCities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative col-span-2 sm:w-60">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#86868b]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products or brands..."
              className="w-full rounded-full border border-black/[0.1] bg-white pl-10 pr-4 py-2 sm:py-2.5 text-sm text-[#1d1d1f] placeholder:text-[#86868b] focus:border-[#0071e3] focus:ring-3 focus:ring-[#0071e3]/15 focus:outline-hidden shadow-2xs transition-all"
            />
          </div>
        </div>
      </div>

      {activePinResolved && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900">
          <span className="flex items-center gap-1.5 font-medium">
            <MapPin className="h-3.5 w-3.5 text-emerald-700" />
            Showing SKUs serviceable for{" "}
            <strong>
              {activePinResolved.pincode}
              {activePinResolved.city ? ` (${activePinResolved.city}, ${activePinResolved.state})` : ""}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => handlePincodeChange("")}
            className="font-semibold text-emerald-800 underline hover:text-emerald-950"
          >
            Clear Pincode
          </button>
        </div>
      )}

      {/* macOS Segmented Category Filter Pills */}
      <div className="w-full min-w-0 flex items-center gap-1.5 overflow-x-auto pb-2 no-scrollbar">
        <button
          type="button"
          onClick={() => setActiveGroup("ALL")}
          className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
            activeGroup === "ALL"
              ? "bg-[#1d1d1f] text-white shadow-xs"
              : "bg-white border border-black/[0.08] text-[#1d1d1f] hover:bg-black/[0.03]"
          }`}
        >
          All Products ({products.length})
        </button>
        {groups.map((g) => (
          <button
            key={g.slug}
            type="button"
            onClick={() => setActiveGroup(g.slug)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-all ${
              activeGroup === g.slug
                ? "bg-[#0071e3] text-white shadow-xs"
                : "bg-white border border-black/[0.08] text-[#1d1d1f] hover:bg-black/[0.03]"
            }`}
          >
            {g.name} ({g.productCount})
          </button>
        ))}
      </div>

      {/* Optional Category Banner */}
      {activeGroupMeta && (
        <div className="rounded-2xl border border-black/[0.08] bg-white px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
          <div>
            <p className="text-sm font-bold text-[#1d1d1f]">
              {activeGroupMeta.name} · {activeGroupMeta.brandCount} Participating Brands
            </p>
            <p className="text-xs text-[#6e6e73]">{activeGroupMeta.tagline}</p>
          </div>
          <Link
            href={`/products/${activeGroupMeta.slug}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
          >
            Full Brand Comparison
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Clean Studio Products Grid (Click opens macOS Floating Popover — No overlay label) */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl border border-black/[0.08] bg-white p-10 text-center text-sm text-[#6e6e73] shadow-2xs">
          No wholesale products matched{query ? ` "${query}"` : ""}{activePinResolved ? ` for pincode ${activePinResolved.pincode}` : ""}.{" "}
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCityFilter("ALL");
              setPincodeQuery("");
              setActiveGroup("ALL");
            }}
            className="font-semibold text-[#0071e3] underline ml-1 hover:text-[#005bb5]"
          >
            Show all products
          </button>
        </div>
      ) : (
        <div className="w-full min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {filteredProducts.map((p, idx) => (
            <ScrollReveal key={p.id} delayMs={(idx % 3) * 45} className="w-full min-w-0">
              <PerspectiveCard className="h-full w-full min-w-0 rounded-[20px] border border-black/[0.08] bg-white shadow-[0_2px_10px_rgba(0,0,0,0.03)] hover:shadow-[0_14px_34px_rgba(0,0,0,0.08)]">
                <button
                  type="button"
                  onClick={() => setSelectedProduct(p)}
                  className="group flex h-full w-full min-w-0 flex-col text-left overflow-hidden rounded-[20px] focus:outline-hidden"
                >
                  <div className="relative h-48 sm:h-56 w-full min-w-0 bg-white p-3 overflow-hidden border-b border-black/[0.06] flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.imageUrl}
                      alt={p.name}
                      className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
                    />
                    <span className="absolute top-3 left-3 rounded-full bg-white/90 backdrop-blur-md border border-black/[0.08] px-2.5 py-0.5 text-[11px] font-semibold text-[#1d1d1f] shadow-2xs">
                      {p.brand}
                    </span>
                    {p.isNewArrival && (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-full bg-[#1d1d1f]/85 backdrop-blur-md px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-2xs">
                        <Sparkles className="h-3 w-3 text-amber-300" />
                        New
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 space-y-3 w-full min-w-0">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6e6e73] min-w-0">
                        <span className="truncate font-medium min-w-0">{p.categoryName}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                            p.inStock === false ? "text-[#ff3b30]" : "text-[#1d8348]"
                          }`}
                        >
                          <PackageCheck className="h-3 w-3" />
                          {p.inStock === false ? "Out of Stock" : "In Stock"}
                        </span>
                      </div>

                      <h3 className="text-base font-bold text-[#1d1d1f] group-hover:text-[#0071e3] transition-colors line-clamp-2">
                        {p.name}
                      </h3>

                      <div className="flex flex-wrap items-center gap-2 pt-1 text-xs tabular-nums">
                        {p.mrp && (
                          <span className="rounded-lg bg-[#f5f5f7] px-2.5 py-1 font-semibold text-[#1d1d1f]">
                            MRP {formatINR(p.mrp)} / {p.unit}
                          </span>
                        )}
                        <span className="rounded-lg bg-[#0071e3]/[0.08] px-2.5 py-1 font-semibold text-[#0071e3]">
                          MOQ {p.minOrderQty} {p.unit}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-black/[0.06] pt-3 text-xs w-full min-w-0 gap-2">
                      <span className="flex min-w-0 items-center gap-1.5 text-[#6e6e73]">
                        <Building2 className="h-3.5 w-3.5 text-[#0071e3] shrink-0" />
                        <span className="truncate font-medium">
                          {p.wholesalerName}
                          {p.wholesalerCity ? ` · ${p.wholesalerCity}` : ""}
                          {p.wholesalerPincode ? ` (${p.wholesalerPincode})` : ""}
                        </span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-[#86868b] group-hover:text-[#0071e3] group-hover:translate-x-0.5 transition-all shrink-0" />
                    </div>
                  </div>
                </button>
              </PerspectiveCard>
            </ScrollReveal>
          ))}
        </div>
      )}

      {/* Quick Category Strip */}
      <div className="pt-4 border-t border-black/[0.08]">
        <div className="flex items-center justify-between mb-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#6e6e73]">
            Compare By Product Family
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
          {groups.slice(0, 5).map((g) => (
            <Link
              key={g.slug}
              href={`/products/${g.slug}`}
              className="group flex items-center gap-2 sm:gap-3 rounded-2xl border border-black/[0.08] bg-white p-2 sm:p-2.5 hover:border-[#0071e3] transition-all shadow-2xs min-w-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={g.coverImage}
                alt={g.name}
                className="h-9 w-9 sm:h-11 sm:w-11 rounded-xl object-contain bg-white border border-black/[0.06] p-1 shrink-0"
              />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1d1d1f] truncate group-hover:text-[#0071e3]">
                  {g.name}
                </p>
                <p className="text-[10px] text-[#6e6e73]">
                  {g.brandCount} brands · {g.productCount} SKUs
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* macOS Quick Look Floating Sheet */}
      <ProductQuickDrawer
        product={selectedProduct}
        open={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        alternatives={drawerAlternatives}
        onSelectAlternative={(alt) =>
          setSelectedProduct(alt as ShowcaseProductItem)
        }
        footer={
          selectedProduct && (
            <div className="flex flex-col sm:flex-row gap-2">
              <Link
                href="/login"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#0071e3] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] transition-colors"
              >
                <Lock className="h-3.5 w-3.5" />
                Sign In for Private Trade Rate
              </Link>
              <Link
                href={`/products/${selectedProduct.catalogGroup}`}
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2.5 text-xs font-semibold text-[#1d1d1f] hover:bg-black/[0.03] transition-colors"
              >
                All Brands
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          )
        }
      />
    </section>
  );
}
