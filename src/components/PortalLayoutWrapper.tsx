import React from "react";
import type { UserRole } from "@prisma/client";
import { requirePageSession } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { DashboardShell, type NavItem } from "./DashboardShell";

export async function PortalLayoutWrapper({
  allowedRoles,
  navItems,
  children,
}: {
  allowedRoles: UserRole[];
  navItems: NavItem[];
  children: React.ReactNode;
}) {
  const ctx = await requirePageSession(allowedRoles);
  const unreadNotifications = await prisma.notification.count({
    where: { recipientProfileId: ctx.profile.id, isRead: false },
  });

  return (
    <DashboardShell
      user={{
        fullName: ctx.profile.fullName,
        email: ctx.profile.email,
        role: ctx.profile.role,
        businessName: ctx.business?.businessName ?? null,
        verificationStatus: ctx.business?.verificationStatus ?? null,
        city: ctx.business?.city ?? null,
        unreadNotifications,
      }}
      navItems={navItems}
    >
      {children}
    </DashboardShell>
  );
}
