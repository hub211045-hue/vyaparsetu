import React, { Suspense } from "react";
import type { NavItem } from "@/components/DashboardShell";
import { PortalLayoutWrapper } from "@/components/PortalLayoutWrapper";
import { LoadingState } from "@/components/ui";

const SHOPKEEPER_NAV: NavItem[] = [
  { label: "Dashboard", href: "/shopkeeper", icon: "dashboard" },
  { label: "My Wholesalers", href: "/shopkeeper/wholesalers", icon: "building" },
  { label: "Wholesale Catalogue", href: "/shopkeeper/catalogue", icon: "package" },
  { label: "Saved Order Lists", href: "/shopkeeper/templates", icon: "templates" },
  { label: "Order Cart", href: "/shopkeeper/cart", icon: "cart" },
  { label: "My Orders & Tracking", href: "/shopkeeper/orders", icon: "orders" },
  { label: "Returns & Claims", href: "/shopkeeper/returns", icon: "returns" },
  { label: "New Arrivals", href: "/shopkeeper/new-arrivals", icon: "sparkles" },
  { label: "Offers & Deals", href: "/shopkeeper/offers", icon: "megaphone" },
  { label: "Restock Requests", href: "/shopkeeper/restock-requests", icon: "restock" },
  { label: "Khata & Ledger", href: "/shopkeeper/history", icon: "book" },
  { label: "Notifications", href: "/shopkeeper/notifications", icon: "bell" },
  { label: "Settings", href: "/shopkeeper/settings", icon: "settings" },
];

export default function ShopkeeperLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<LoadingState label="Loading Shopkeeper portal..." />}>
      <PortalLayoutWrapper
        allowedRoles={["SHOPKEEPER"]}
        navItems={SHOPKEEPER_NAV}
      >
        {children}
      </PortalLayoutWrapper>
    </Suspense>
  );
}
