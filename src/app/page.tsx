import React, { Suspense } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  Store,
  ClipboardCheck,
  TrendingUp,
  Truck,
  BookOpenCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { CATALOG_GROUPS } from "@/lib/catalog-groups";
import { prisma } from "@/lib/db";
import { normalizeImageUrl } from "@/lib/utils";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import {
  PublicShowcase,
  type ShowcaseGroupItem,
  type ShowcaseProductItem,
} from "@/components/PublicShowcase";
import { ScrollReveal } from "@/components/motion/ScrollReveal";

async function LiveShowcaseContent() {
  const [products, verifiedWholesalers, verifiedShopkeepers, totalOrders] =
    await Promise.all([
      prisma.product.findMany({
        where: { isActive: true, wholesaler: { isActive: true } },
        select: {
          id: true,
          name: true,
          brand: true,
          description: true,
          imageUrl: true,
          catalogGroup: true,
          unit: true,
          minOrderQty: true,
          mrp: true,
          isNewArrival: true,
          category: { select: { name: true } },
          inventory: { select: { isAvailable: true, quantityAvailable: true } },
          wholesaler: {
            select: {
              businessName: true,
              locality: true,
              city: true,
              state: true,
              pincode: true,
              deliveryRadiusKm: true,
              serviceablePincodes: true,
              verificationStatus: true,
            },
          },
        },
        orderBy: [{ isNewArrival: "desc" }, { brand: "asc" }, { name: "asc" }],
      }),
      prisma.business.count({
        where: {
          type: "WHOLESALER",
          verificationStatus: "VERIFIED",
          isActive: true,
        },
      }),
      prisma.business.count({
        where: {
          type: "SHOPKEEPER",
          verificationStatus: "VERIFIED",
          isActive: true,
        },
      }),
      prisma.order.count(),
    ]);

  const groups: ShowcaseGroupItem[] = CATALOG_GROUPS.map((g) => {
    const matches = products.filter((p) => p.catalogGroup === g.slug);
    const brands = Array.from(new Set(matches.map((m) => m.brand)));
    return {
      ...g,
      productCount: matches.length,
      brandCount: brands.length,
      brands,
      samples: matches.slice(0, 4).map((m) => ({
        id: m.id,
        name: m.name,
        brand: m.brand,
        imageUrl: normalizeImageUrl(m.imageUrl) || g.coverImage,
        unit: m.unit,
        mrp: m.mrp ? Number(m.mrp) : null,
      })),
    };
  });

  const showcaseProducts: ShowcaseProductItem[] = products.map((p) => {
    const grp = CATALOG_GROUPS.find((g) => g.slug === p.catalogGroup);
    return {
      id: p.id,
      catalogGroup: p.catalogGroup || "basmati-rice",
      name: p.name,
      brand: p.brand,
      description: p.description,
      imageUrl: normalizeImageUrl(p.imageUrl) || grp?.coverImage || "/products/rice-basmati.jpg",
      unit: p.unit,
      minOrderQty: p.minOrderQty,
      mrp: p.mrp ? Number(p.mrp) : null,
      categoryName: p.category.name,
      isNewArrival: p.isNewArrival,
      inStock: Boolean(
        p.inventory?.isAvailable && (p.inventory?.quantityAvailable ?? 0) > 0
      ),
      stockQty: p.inventory?.quantityAvailable ?? 0,
      wholesalerName: p.wholesaler.businessName,
      wholesalerLocality: p.wholesaler.locality,
      wholesalerCity: p.wholesaler.city,
      wholesalerState: p.wholesaler.state,
      wholesalerPincode: p.wholesaler.pincode,
      wholesalerDeliveryRadiusKm: p.wholesaler.deliveryRadiusKm,
      wholesalerServiceablePincodes: p.wholesaler.serviceablePincodes,
      wholesalerVerified: p.wholesaler.verificationStatus === "VERIFIED",
    };
  });

  return (
    <>
      {/* Live Market Metrics Ribbon */}
      <section className="w-full min-w-0 border-y border-black/[0.08] bg-white">
        <div className="w-full mx-auto max-w-7xl px-4 sm:px-6 py-4 sm:py-6 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 text-center sm:text-left tabular-nums">
          <div className="border-r border-black/[0.07] pr-3 sm:pr-4">
            <p className="text-xl sm:text-3xl font-bold text-[#0071e3]">
              {verifiedWholesalers}+
            </p>
            <p className="text-[11px] sm:text-xs font-medium text-[#6e6e73] mt-0.5">
              Verified Distributors
            </p>
          </div>
          <div className="lg:border-r lg:border-black/[0.07] lg:pr-4">
            <p className="text-xl sm:text-3xl font-bold text-[#1d1d1f]">
              {verifiedShopkeepers}+
            </p>
            <p className="text-[11px] sm:text-xs font-medium text-[#6e6e73] mt-0.5">
              Kirana Retail Stores
            </p>
          </div>
          <div className="border-r border-t lg:border-t-0 border-black/[0.07] pt-3 lg:pt-0 pr-3 sm:pr-4">
            <p className="text-xl sm:text-3xl font-bold text-[#5e5ce6]">
              {products.length}
            </p>
            <p className="text-[11px] sm:text-xs font-medium text-[#6e6e73] mt-0.5">
              Packaged SKUs Live
            </p>
          </div>
          <div className="border-t lg:border-t-0 border-black/[0.07] pt-3 lg:pt-0">
            <p className="text-xl sm:text-3xl font-bold text-[#1d1d1f]">
              {totalOrders}+
            </p>
            <p className="text-[11px] sm:text-xs font-medium text-[#6e6e73] mt-0.5">
              B2B Orders Processed
            </p>
          </div>
        </div>
      </section>

      <PublicShowcase groups={groups} products={showcaseProducts} />
    </>
  );
}

function StaticShowcaseFallback() {
  const fallbackGroups: ShowcaseGroupItem[] = CATALOG_GROUPS.map((g) => ({
    ...g,
    productCount: 3,
    brandCount: 3,
    brands: [],
    samples: [],
  }));
  return <PublicShowcase groups={fallbackGroups} products={[]} />;
}

export default function HomePage() {
  return (
    <div className="min-h-screen w-full min-w-0 flex flex-col bg-[#f5f5f7]">
      <PublicHeader />

      {/* macOS Sequoia Light Keynote Hero + Unified Desktop Window */}
      <section className="relative w-full min-w-0 overflow-hidden bg-gradient-to-b from-white via-[#f5f5f7] to-[#f5f5f7] pt-6 pb-8 sm:pt-14 sm:pb-18">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-80 w-[44rem] rounded-full bg-[#0071e3]/10 blur-[110px]"
        />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-10 items-center">
          <div className="lg:col-span-6 space-y-4 sm:space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-white border border-black/[0.08] px-3 py-1 sm:px-3.5 sm:py-1.5 text-[11px] sm:text-xs font-semibold text-[#1d1d1f] shadow-2xs">
              <Sparkles className="h-3.5 w-3.5 text-[#0071e3]" />
              India&apos;s B2B Wholesale &amp; Kirana OS
            </span>

            <h1 className="text-[1.85rem] sm:text-5xl lg:text-[3.5rem] font-bold tracking-[-0.03em] leading-[1.1] text-[#1d1d1f]">
              Direct Wholesale Commerce.{" "}
              <span className="bg-gradient-to-r from-[#0071e3] via-[#3b82f6] to-[#5e5ce6] bg-clip-text text-transparent">
                Built for Speed &amp; Scale.
              </span>
            </h1>

            <p className="text-xs sm:text-base text-[#6e6e73] leading-relaxed max-w-xl">
              Compare multi-brand FMCG inventory, unlock confidential distributor rates, request stock quotes, and manage live dispatch and GST Khata in one place.
            </p>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-1">
              <a
                href="#catalogue"
                className="inline-flex items-center gap-2 rounded-full bg-[#0071e3] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#005bb5] shadow-[0_6px_18px_rgba(0,113,227,0.3)] active:scale-[0.98] transition-all"
              >
                Explore Products
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/register?role=SHOPKEEPER"
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-[#1d1d1f] hover:bg-black/[0.03] shadow-2xs transition-all"
              >
                <Store className="h-3.5 w-3.5 text-[#0071e3]" />
                Join as Shopkeeper
              </Link>
              <Link
                href="/register?role=WHOLESALER"
                className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-4 py-2.5 text-xs sm:text-sm font-semibold text-[#1d1d1f] hover:bg-black/[0.03] shadow-2xs transition-all"
              >
                <Building2 className="h-3.5 w-3.5 text-[#0071e3]" />
                Register Wholesaler
              </Link>
            </div>
          </div>

          {/* Clean Apple-Style Translucent Bento Showcase */}
          <div className="lg:col-span-6 space-y-3">
            <div className="grid grid-cols-3 gap-2 sm:gap-3">
              {[
                {
                  href: "/products/basmati-rice",
                  title: "Aged Basmati",
                  sub: "25 kg Wholesale",
                  img: "/products/rice-daawat.jpg",
                },
                {
                  href: "/products/cooking-oil",
                  title: "Edible Oils",
                  sub: "Tins & Jars",
                  img: "/products/oil-swadist.jpg",
                },
                {
                  href: "/products/spices-masala",
                  title: "Whole Spices",
                  sub: "Regional Masala",
                  img: "/products/spice-mdh.jpg",
                },
              ].map((tile) => (
                <Link
                  key={tile.href}
                  href={tile.href}
                  className="group relative overflow-hidden rounded-2xl sm:rounded-[20px] border border-black/[0.08] bg-white shadow-[0_6px_20px_rgba(0,0,0,0.05)] hover:-translate-y-0.5 hover:shadow-[0_14px_30px_rgba(0,0,0,0.1)] transition-all"
                >
                  <div className="h-20 sm:h-32 w-full bg-white p-1.5 sm:p-2 overflow-hidden flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={tile.img}
                      alt={tile.title}
                      className="h-full w-full object-contain transition-transform duration-500 group-hover:scale-105"
                    />
                  </div>
                  <div className="px-2 pb-2 pt-1 sm:p-2.5 bg-white border-t border-black/[0.04]">
                    <p className="text-[11px] sm:text-xs font-bold text-[#1d1d1f] truncate group-hover:text-[#0071e3] transition-colors">
                      {tile.title}
                    </p>
                    <p className="text-[9px] sm:text-[10px] text-[#6e6e73] truncate">{tile.sub}</p>
                  </div>
                </Link>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl sm:rounded-[20px] border border-black/[0.08] bg-white/90 backdrop-blur-xl p-4 sm:p-5 space-y-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#0071e3]">
                    <Building2 className="h-3.5 w-3.5" />
                    For Wholesalers
                  </span>
                </div>
                <p className="text-sm font-bold text-[#1d1d1f]">
                  Catalogues, Field Team &amp; Khata
                </p>
                <p className="text-xs text-[#6e6e73] leading-relaxed">
                  Publish stock lines, quote custom inquiries, push scheme rates, and manage live tempo dispatch.
                </p>
              </div>

              <div className="rounded-2xl sm:rounded-[20px] border border-black/[0.08] bg-white/90 backdrop-blur-xl p-4 sm:p-5 space-y-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.04)]">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5e5ce6]">
                    <Store className="h-3.5 w-3.5" />
                    For Kirana Retailers
                  </span>
                </div>
                <p className="text-sm font-bold text-[#1d1d1f]">
                  Private Rates &amp; 1-Click Reorder
                </p>
                <p className="text-xs text-[#6e6e73] leading-relaxed">
                  Compare authorized brands by MOQ, claim distributor offers, and print A4 GST tax invoices.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Suspense fallback={<StaticShowcaseFallback />}>
        <LiveShowcaseContent />
      </Suspense>

      {/* Bento Architecture */}
      <section
        id="how-it-works"
        className="w-full min-w-0 border-t border-black/[0.08] bg-white py-12 sm:py-18"
      >
        <div className="w-full mx-auto max-w-7xl px-4 sm:px-6 space-y-8 sm:space-y-10">
          <ScrollReveal className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <span className="rounded-full bg-[#0071e3]/10 px-3.5 py-1 text-xs font-semibold text-[#0071e3]">
                Unified B2B Infrastructure
              </span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-[-0.025em] text-[#1d1d1f]">
                Engineered for Real Trade Workflows
              </h2>
            </div>
            <Link
              href="/about"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0071e3] hover:underline"
            >
              Explore Full Architecture
              <ArrowRight className="h-4 w-4" />
            </Link>
          </ScrollReveal>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <ScrollReveal className="md:col-span-7" delayMs={40}>
              <div className="h-full rounded-[24px] bg-[#1d1d1f] p-7 text-white flex flex-col justify-between space-y-6 shadow-md">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0071e3] text-white shadow-sm">
                    <ShieldCheck className="h-6 w-6" />
                  </div>
                  <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-mono text-sky-300">
                    RLS · ROLE ISOLATED
                  </span>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold">
                    Private Distributor Contract Pricing
                  </h3>
                  <p className="text-sm text-white/75 leading-relaxed max-w-xl">
                    Verified wholesalers control exactly which kirana partners view their private rate cards, volume schemes, and opening stock alerts — enforced across both API middleware and PostgreSQL Row-Level Security.
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal className="md:col-span-5" delayMs={90}>
              <div className="h-full rounded-[24px] border border-black/[0.08] bg-[#f5f5f7] p-7 flex flex-col justify-between space-y-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-black/[0.07] text-[#0071e3] shadow-2xs">
                  <ClipboardCheck className="h-6 w-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-[#1d1d1f]">
                    Schemes, Offers &amp; Restock Quotes
                  </h3>
                  <p className="text-xs sm:text-sm text-[#6e6e73] leading-relaxed">
                    Claim distributor bundle offers directly into orders or request custom pricing on unlisted stock in one workflow.
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal className="md:col-span-5" delayMs={130}>
              <div className="h-full rounded-[24px] border border-black/[0.08] bg-[#f5f5f7] p-7 flex flex-col justify-between space-y-5">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-black/[0.07] text-[#5e5ce6] shadow-2xs">
                  <Truck className="h-6 w-6" />
                </div>
                <div className="space-y-2">
                  <h3 className="text-lg font-bold text-[#1d1d1f]">
                    Live Tempo &amp; Fleet Dispatch
                  </h3>
                  <p className="text-xs sm:text-sm text-[#6e6e73] leading-relaxed">
                    Real-time 5-stage tracking with transporter info, tempo number plates, driver contact, and ETA visibility.
                  </p>
                </div>
              </div>
            </ScrollReveal>

            <ScrollReveal className="md:col-span-7" delayMs={170}>
              <div className="h-full rounded-[24px] border border-[#0071e3]/20 bg-gradient-to-br from-[#0071e3]/[0.08] via-[#f5f5f7] to-white p-7 flex flex-col justify-between space-y-5">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0071e3] text-white">
                    <BookOpenCheck className="h-6 w-6" />
                  </div>
                  <span className="rounded-full border border-[#0071e3]/20 bg-white px-3 py-1 text-[11px] font-semibold text-[#0071e3]">
                    A4 GST Invoice + Ledger
                  </span>
                </div>
                <div className="space-y-2">
                  <h3 className="text-xl font-bold text-[#1d1d1f]">
                    Synchronized Digital Khata &amp; Settlement
                  </h3>
                  <p className="text-xs sm:text-sm text-[#6e6e73] leading-relaxed max-w-xl">
                    Every fulfilled order posts automatically to the shared distributor-retailer khata ledger with UPI, NEFT, or cash settlement tracking and printable A4 tax invoices.
                  </p>
                </div>
              </div>
            </ScrollReveal>
          </div>

          <ScrollReveal delayMs={200}>
            <div className="relative overflow-hidden rounded-[24px] bg-[#1d1d1f] p-7 sm:p-9 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 shadow-xl">
              <div className="relative space-y-1.5">
                <h3 className="text-xl sm:text-2xl font-bold flex items-center gap-2.5">
                  <TrendingUp className="h-5 w-5 text-[#38bdf8]" />
                  Launch your digital wholesale or kirana desk
                </h3>
                <p className="text-xs sm:text-sm text-white/75">
                  Register your business in under two minutes or sign in to your isolated partner workspace.
                </p>
              </div>
              <Link
                href="/login"
                className="relative inline-flex items-center gap-2 rounded-full bg-[#0071e3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#005bb5] shrink-0 shadow-lg transition-all"
              >
                Sign In to Portal
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </ScrollReveal>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
