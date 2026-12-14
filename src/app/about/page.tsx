import React from "react";
import Link from "next/link";
import { Building2, Store, ShieldCheck, ArrowRight, CheckCircle2 } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { PerspectiveCard } from "@/components/motion/PerspectiveCard";
import { ScrollReveal } from "@/components/motion/ScrollReveal";

export default function AboutPage() {
  return (
    <div className="min-h-screen w-full min-w-0 flex flex-col bg-[#f5f5f7]">
      <PublicHeader />

      <main className="w-full min-w-0 mx-auto max-w-5xl px-4 sm:px-6 py-10 sm:py-14 space-y-8 sm:space-y-10 flex-1">
        <ScrollReveal className="space-y-3">
          <span className="rounded-full bg-[#0071e3]/10 px-3.5 py-1 text-xs font-semibold text-[#0071e3]">
            About VyaparSetu
          </span>
          <h1 className="text-3xl sm:text-5xl font-bold text-[#1d1d1f]">
            Precision Infrastructure for Wholesale–Kirana Trade
          </h1>
          <p className="text-base text-[#6e6e73] leading-relaxed">
            VyaparSetu unifies wholesalers, field sales representatives, and retail kirana stores onto one isolated trade operating system — digital catalogues, confidential contract rates, automated stock quoting, tempo tracking, and GST Khata ledgers.
          </p>
        </ScrollReveal>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ScrollReveal delayMs={60}>
            <PerspectiveCard className="h-full rounded-[22px] macos-window p-6 space-y-4">
              <div className="flex items-center gap-2.5 text-[#0071e3]">
                <Building2 className="h-6 w-6" />
                <h2 className="text-lg font-bold text-[#1d1d1f]">Wholesaler Portal</h2>
              </div>
              <ul className="space-y-2.5 text-sm text-[#1d1d1f]">
                {[
                  "Multi-brand SKU catalogue & real-time stock control",
                  "Private retailer network with approve/reject controls",
                  "Targeted discount offers & new-arrival alerts",
                  "Restock inquiry quoting & one-click order conversion",
                  "Sales rep visit tracking & field order capture",
                  "Live vehicle/tempo dispatch tracking & Khata ledger",
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#0071e3] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </PerspectiveCard>
          </ScrollReveal>

          <ScrollReveal delayMs={120}>
            <PerspectiveCard className="h-full rounded-[22px] macos-window p-6 space-y-4">
              <div className="flex items-center gap-2.5 text-[#5e5ce6]">
                <Store className="h-6 w-6" />
                <h2 className="text-lg font-bold text-[#1d1d1f]">Shopkeeper / Retailer Portal</h2>
              </div>
              <ul className="space-y-2.5 text-sm text-[#1d1d1f]">
                {[
                  "Browse connected wholesaler catalogues & contract prices",
                  "Compare competing brands & MOQ requirements cleanly",
                  "Claim exclusive wholesaler offers directly as orders",
                  "Request missing or unlisted items for price quotes",
                  "1-click Repeat Reorder & Printable GST Invoices",
                  "Live 5-step delivery tracking & transparent Khata view",
                ].map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-[#5e5ce6] shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </PerspectiveCard>
          </ScrollReveal>
        </div>

        <ScrollReveal delayMs={160}>
          <div className="rounded-[24px] bg-[#1d1d1f] text-white p-7 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xl">
            <div className="flex items-start gap-3">
              <ShieldCheck className="h-6 w-6 text-[#38bdf8] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-base font-bold text-white">
                  Row-Level Security &amp; Confidential Trade Pricing
                </h3>
                <p className="text-xs sm:text-sm text-white/75 mt-0.5">
                  Every wholesaler&apos;s private prices, khata records, and customer lists are isolated at both API RBAC and PostgreSQL Row-Level Security layers.
                </p>
              </div>
            </div>
            <Link
              href="/register"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#005bb5] shrink-0 transition-colors"
            >
              Get Started
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </ScrollReveal>
      </main>

      <PublicFooter />
    </div>
  );
}
