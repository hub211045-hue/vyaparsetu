"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Package,
  Store,
  ClipboardList,
  Sparkles,
  Megaphone,
  PackagePlus,
  Users,
  MapPin,
  Wallet,
  BarChart3,
  Bell,
  Settings,
  ShoppingCart,
  BookOpen,
  ShieldCheck,
  Tags,
  Menu,
  X,
  LogOut,
  CheckCircle2,
  Clock,
  Building2,
  Layers,
  Undo2,
  BookmarkCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "./CartProvider";

export interface NavItem {
  label: string;
  href: string;
  icon: string;
}

const ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  package: Package,
  store: Store,
  orders: ClipboardList,
  sparkles: Sparkles,
  megaphone: Megaphone,
  restock: PackagePlus,
  users: Users,
  map: MapPin,
  wallet: Wallet,
  chart: BarChart3,
  bell: Bell,
  settings: Settings,
  cart: ShoppingCart,
  book: BookOpen,
  shield: ShieldCheck,
  tags: Tags,
  building: Building2,
  batches: Layers,
  returns: Undo2,
  templates: BookmarkCheck,
};

export interface ShellUserInfo {
  fullName: string;
  email: string;
  role: "ADMIN" | "WHOLESALER" | "SHOPKEEPER" | "SALES_REP";
  businessName?: string | null;
  verificationStatus?: string | null;
  city?: string | null;
  unreadNotifications: number;
}

export function DashboardShell({
  user,
  navItems,
  children,
}: {
  user: ShellUserInfo;
  navItems: NavItem[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { totalItems } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const portalLabel =
    user.role === "WHOLESALER"
      ? "Wholesaler Portal"
      : user.role === "SHOPKEEPER"
        ? "Shopkeeper Portal"
        : user.role === "SALES_REP"
          ? "Field Sales Rep"
          : "Platform Admin";

  const roleHomePath =
    user.role === "SALES_REP" ? "/sales-rep" : `/${user.role.toLowerCase()}`;

  async function handleLogout() {
    setLoggingOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#ececef]/90 backdrop-blur-2xl border-r border-black/[0.08]">
      <div>
        <div className="flex items-center justify-between px-5 py-4 border-b border-black/[0.06]">
          <Link href={roleHomePath} className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-[11px] bg-gradient-to-b from-[#2f95ff] to-[#0066cc] text-white font-bold text-sm shadow-[0_2px_8px_rgba(0,113,227,0.3)]">
              VS
            </div>
            <div>
              <p className="text-base font-bold tracking-tight text-[#1d1d1f]">
                VyaparSetu
              </p>
              <p className="text-[11px] font-semibold text-[#0071e3]">{portalLabel}</p>
            </div>
          </Link>
          <button
            type="button"
            className="lg:hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            onClick={() => setMobileOpen(false)}
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Business Card */}
        <div className="mx-3 mt-3 rounded-2xl border border-black/[0.07] bg-white/85 p-3 shadow-2xs">
          <p className="text-xs font-bold text-[#1d1d1f] truncate">
            {user.businessName || user.fullName}
          </p>
          <p className="text-[11px] text-[#6e6e73] truncate">
            {user.fullName}
            {user.city ? ` · ${user.city}` : ""}
          </p>
          {user.verificationStatus && (
            <div className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#f5f5f7] px-2 py-0.5 text-[10px] font-semibold border border-black/[0.06] text-[#1d1d1f]">
              {user.verificationStatus === "VERIFIED" ? (
                <>
                  <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                  Verified Partner
                </>
              ) : (
                <>
                  <Clock className="h-3 w-3 text-amber-600" />
                  {user.verificationStatus} Verification
                </>
              )}
            </div>
          )}
        </div>

        <nav className="mt-3 space-y-0.5 px-3 pb-4 overflow-y-auto max-h-[calc(100vh-230px)]">
          {navItems.map((item) => {
            const Icon = ICONS[item.icon] || LayoutDashboard;
            const isExactRoot =
              item.href === "/wholesaler" ||
              item.href === "/shopkeeper" ||
              item.href === "/sales-rep" ||
              item.href === "/admin";
            const active = isExactRoot
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                key={item.href}
                href={item.href}
                prefetch={false}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center justify-between rounded-xl px-3 py-2 text-[13px] font-medium transition-all duration-150",
                  active
                    ? "bg-[#0071e3] text-white shadow-xs"
                    : "text-[#1d1d1f]/80 hover:bg-black/[0.05] hover:text-[#1d1d1f]"
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={cn("h-4 w-4 shrink-0", active ? "text-white" : "text-[#6e6e73]")} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.href.endsWith("/cart") && totalItems > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      active
                        ? "bg-white text-[#0071e3]"
                        : "bg-[#0071e3]/15 text-[#0071e3]"
                    )}
                  >
                    {totalItems}
                  </span>
                )}
                {item.href.endsWith("/notifications") && user.unreadNotifications > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold",
                      active
                        ? "bg-white text-[#0071e3]"
                        : "bg-rose-100 text-rose-700"
                    )}
                  >
                    {user.unreadNotifications}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="border-t border-slate-100 p-3">
        <button
          type="button"
          disabled={loggingOut}
          onClick={handleLogout}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 transition-colors"
        >
          <LogOut className="h-3.5 w-3.5" />
          {loggingOut ? "Signing out..." : "Sign Out"}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#f5f5f7]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-4 border-b border-black/[0.08] macos-glass px-3 sm:px-6 py-2.5 sm:py-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100 shrink-0"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-sm font-bold text-slate-900 truncate">
                {user.businessName || portalLabel}
              </p>
              <p className="text-xs text-slate-500 hidden sm:block truncate">
                Signed in as {user.fullName} ({user.email})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white/90 px-3 py-1 text-[11px] font-semibold text-[#1d1d1f]">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              {portalLabel}
            </span>
            {user.role === "SHOPKEEPER" && (
              <Link
                href="/shopkeeper/cart"
                prefetch={false}
                className="inline-flex items-center gap-1 sm:gap-1.5 rounded-lg bg-amber-50 border border-amber-200 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                <span>({totalItems})</span>
              </Link>
            )}
            <Link
              href={`${roleHomePath}/notifications`}
              prefetch={false}
              className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              aria-label="Notifications"
            >
              <Bell className="h-4 w-4" />
              {user.unreadNotifications > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                  {user.unreadNotifications}
                </span>
              )}
            </Link>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 max-w-7xl w-full mx-auto overflow-x-clip">
          {children}
        </main>
      </div>
    </div>
  );
}
