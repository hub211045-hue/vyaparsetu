import React, { Suspense } from "react";
import { PortalLayoutWrapper } from "@/components/PortalLayoutWrapper";
import type { NavItem } from "@/components/DashboardShell";
import { LoadingState } from "@/components/ui";

const NAV_ITEMS: NavItem[] = [
  { label: "Beat Plan & Visits", href: "/sales-rep", icon: "map" },
  { label: "Notifications", href: "/sales-rep/notifications", icon: "bell" },
  { label: "Account & 2FA", href: "/sales-rep/settings", icon: "settings" },
];

export default function SalesRepLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense fallback={<LoadingState label="Loading Field Sales Rep portal..." />}>
      <PortalLayoutWrapper allowedRoles={["SALES_REP"]} navItems={NAV_ITEMS}>
        {children}
      </PortalLayoutWrapper>
    </Suspense>
  );
}
