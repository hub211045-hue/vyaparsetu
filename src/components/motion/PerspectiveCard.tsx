"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface PerspectiveCardProps {
  children: React.ReactNode;
  className?: string;
  intensity?: number;
  glareOpacity?: number;
}

export function PerspectiveCard({
  children,
  className,
}: PerspectiveCardProps) {
  return (
    <div
      className={cn(
        "relative min-w-0 transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5",
        className
      )}
    >
      {children}
    </div>
  );
}
