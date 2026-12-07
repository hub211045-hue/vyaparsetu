import React from "react";
import Link from "next/link";

export function PublicFooter() {
  return (
    <footer className="no-print border-t border-black/[0.08] bg-white mt-auto">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-gradient-to-b from-[#2f95ff] to-[#0066cc] text-white font-bold text-xs shadow-2xs">
                VS
              </div>
              <span className="text-base font-bold text-[#1d1d1f]">VyaparSetu</span>
            </div>
            <p className="text-xs leading-relaxed text-[#6e6e73] max-w-sm">
              Digitizing India&apos;s wholesale mandi and neighbourhood kirana trade — structured catalogues, direct stock requests, digital khata ledgers, and live order tracking.
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold uppercase tracking-wider text-[#1d1d1f]">
              Platform Access
            </p>
            <ul className="space-y-1.5 text-[#6e6e73]">
              <li>
                <Link href="/login" className="hover:text-[#0071e3] transition-colors">
                  Sign In to Dashboard
                </Link>
              </li>
              <li>
                <Link href="/register?role=WHOLESALER" className="hover:text-[#0071e3] transition-colors">
                  Register as Wholesaler
                </Link>
              </li>
              <li>
                <Link href="/register?role=SHOPKEEPER" className="hover:text-[#0071e3] transition-colors">
                  Register as Shopkeeper
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-[#0071e3] transition-colors">
                  About VyaparSetu
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-2 text-xs">
            <p className="font-semibold uppercase tracking-wider text-[#1d1d1f]">
              Trade Coverage
            </p>
            <p className="text-[#6e6e73]">
              Indore · Jaipur · Bhopal · Pune Wholesale Mandis
            </p>
            <p className="text-[#86868b]">
              GST Invoices · Role-Isolated Portals · Digital Khata
            </p>
          </div>
        </div>

        <div className="mt-8 border-t border-black/[0.06] pt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#86868b]">
          <p>&copy; 2026 VyaparSetu B2B Trade Platform. All rights reserved.</p>
          <p>Built for Indian Wholesale Distributors &amp; Kirana Retailers</p>
        </div>
      </div>
    </footer>
  );
}
