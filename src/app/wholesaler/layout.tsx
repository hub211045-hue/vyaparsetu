import React, { Suspense } from "react";
import { PortalLayoutWrapper } from "@/components/PortalLayoutWrapper";
import type { NavItem } from "@/components/DashboardShell";
import { LoadingState } from "@/components/ui";

const WHOLESALER_NAV: NavItem[] = [
  { label: "Overview", href: "/wholesaler", icon: "dashboard" },
  { label: "Products & Stock", href: "/wholesaler/products", icon: "package" },
  { label: "Batches & Expiry", href: "/wholesaler/batches", icon: "batches" },
  { label: "Shopkeepers", href: "/wholesaler/shopkeepers", icon: "store" },
  { label: "Orders & Dispatch", href: "/wholesaler/orders", icon: "orders" },
  { label: "Returns & Credits", href: "/wholesaler/returns", icon: "returns" },
  { label: "New Arrivals", href: "/wholesaler/new-arrivals", icon: "sparkles" },
  { label: "Offers & Schemes", href: "/wholesaler/offers", icon: "megaphone" },
  { label: "Restock Quotes", href: "/wholesaler/restock-requests", icon: "restock" },
  { label: "Sales Reps", href: "/wholesaler/sales-reps", icon: "users" },
  { label: "Shop Visits", href: "/wholesaler/visits", icon: "map" },
  { label: "Digital Khata", href: "/wholesaler/khata", icon: "wallet" },
  { label: "Reports & Analytics", href: "/wholesaler/reports", icon: "chart" },
  { label: "Notifications", href: "/wholesaler/notifications", icon: "bell" },
  { label: "Settings", href: "/wholesaler/settings", icon: "settings" },
];

export default function WholesalerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<LoadingState label="Loading Wholesaler workspace..." />}>
      <PortalLayoutWrapper
        allowedRoles={["WHOLESALER"]}
        navItems={WHOLESALER_NAV}
      >
        {children}
      </PortalLayoutWrapper>
    </Suspense>
  );
}
