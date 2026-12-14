import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function PublicHeader() {
  return (
    <header className="no-print sticky top-0 z-40 border-b border-black/[0.08] macos-glass">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-3 sm:px-6 py-2.5 sm:py-3 gap-2 sm:gap-4">
        <Link href="/" className="group flex items-center gap-2 sm:gap-2.5 shrink-0 min-w-0">
          <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-[10px] sm:rounded-[11px] bg-gradient-to-b from-[#2f95ff] to-[#0066cc] text-white font-bold text-xs sm:text-sm shadow-[0_2px_8px_rgba(0,113,227,0.35)] transition-transform duration-200 group-hover:scale-105 shrink-0">
            VS
          </div>
          <div className="min-w-0">
            <span className="text-base sm:text-[17px] font-bold tracking-tight text-[#1d1d1f]">
              Vyapar<span className="text-[#0071e3]">Setu</span>
            </span>
            <p className="hidden sm:block text-[11px] font-medium text-[#6e6e73] -mt-0.5">
              Wholesaler–Retailer Trade OS
            </p>
          </div>
        </Link>

        <nav className="hidden md:flex items-center gap-1 rounded-full bg-black/[0.045] p-1 text-xs font-semibold text-[#1d1d1f]">
          <Link
            href="/#catalogue"
            className="rounded-full px-4 py-1.5 hover:bg-white hover:shadow-2xs transition-all"
          >
            Products
          </Link>
          <Link
            href="/#how-it-works"
            className="rounded-full px-4 py-1.5 hover:bg-white hover:shadow-2xs transition-all"
          >
            Architecture
          </Link>
          <Link
            href="/about"
            className="rounded-full px-4 py-1.5 hover:bg-white hover:shadow-2xs transition-all"
          >
            About
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <Link
            href="/login"
            className="rounded-full border border-black/[0.1] bg-white/90 px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#1d1d1f] hover:bg-white transition-all shadow-2xs"
          >
            Sign In
          </Link>
          <Link
            href="/register"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0071e3] px-3 sm:px-4 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#005bb5] shadow-[0_2px_10px_rgba(0,113,227,0.3)] active:scale-[0.98] transition-all"
          >
            <span>Get Started</span>
            <ArrowRight className="h-3.5 w-3.5 hidden sm:inline" />
          </Link>
        </div>
      </div>

      {/* Mobile Compact Navigation Strip */}
      <nav
        aria-label="Mobile navigation"
        className="flex md:hidden items-center justify-center gap-1.5 border-t border-black/[0.06] px-3 py-1.5 text-[11px] font-semibold text-[#1d1d1f] overflow-x-auto no-scrollbar"
      >
        <Link
          href="/#catalogue"
          className="shrink-0 rounded-full bg-white/85 border border-black/[0.08] px-3 py-1 hover:text-[#0071e3]"
        >
          Browse Products
        </Link>
        <Link
          href="/#how-it-works"
          className="shrink-0 rounded-full px-3 py-1 text-[#6e6e73] hover:text-[#1d1d1f]"
        >
          How It Works
        </Link>
        <Link
          href="/about"
          className="shrink-0 rounded-full px-3 py-1 text-[#6e6e73] hover:text-[#1d1d1f]"
        >
          About
        </Link>
      </nav>
    </header>
  );
}
