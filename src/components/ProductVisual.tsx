"use client";

import React, { useState } from "react";
import { Package } from "lucide-react";
import { cn, normalizeImageUrl } from "@/lib/utils";

export function ProductVisual({
  imageUrl,
  name,
  brand,
  className,
}: {
  imageUrl?: string | null;
  name: string;
  brand?: string;
  className?: string;
}) {
  const [errored, setErrored] = useState(false);
  const safeSrc = normalizeImageUrl(imageUrl);

  if (safeSrc && !errored) {
    return (
      <div
        className={cn(
          "relative overflow-hidden bg-white p-2 sm:p-3 flex items-center justify-center",
          className
        )}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={safeSrc}
          alt={name}
          onError={() => setErrored(true)}
          className="max-h-full max-w-full w-auto h-auto object-contain transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105"
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center bg-gradient-to-br from-[#f5f5f7] to-[#e8edf5] text-[#0071e3] p-3 text-center",
        className
      )}
    >
      <Package className="h-7 w-7 opacity-80" />
      {brand && (
        <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#6e6e73] line-clamp-1">
          {brand}
        </span>
      )}
    </div>
  );
}
