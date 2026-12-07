import React, { Suspense } from "react";
import type { NavItem } from "@/components/DashboardShell";
import { PortalLayoutWrapper } from "@/components/PortalLayoutWrapper";
import { LoadingState } from "@/components/ui";

const ADMIN_NAV: NavItem[] = [
  { label: "Platform Overview", href: "/admin", icon: "dashboard" },
  { label: "Users & Access", href: "/admin/users", icon: "users" },
  { label: "Businesses Directory", href: "/admin/businesses", icon: "building" },
  { label: "KYC Verification", href: "/admin/verification", icon: "shield" },
  { label: "Product Categories", href: "/admin/categories", icon: "tags" },
  { label: "Platform Orders", href: "/admin/orders", icon: "orders" },
  { label: "Disputes & Support", href: "/admin/reports", icon: "chart" },
  { label: "Notifications", href: "/admin/notifications", icon: "bell" },
  { label: "Settings", href: "/admin/settings", icon: "settings" },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<LoadingState label="Loading Platform Admin console..." />}>
      <PortalLayoutWrapper allowedRoles={["ADMIN"]} navItems={ADMIN_NAV}>
        {children}
      </PortalLayoutWrapper>
    </Suspense>
  );
}
