"use client";

import React from "react";
import { ExternalLink, MapPin, Navigation } from "lucide-react";
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
  formatDistanceLabel,
  type DeliveryServiceabilityResult,
  type LocationTarget,
} from "@/lib/location-utils";

interface LocationBadgeRowProps {
  location: LocationTarget & { label?: string | null };
  originLocation?: (LocationTarget & { label?: string | null }) | null;
  serviceability?: DeliveryServiceabilityResult | null;
  showMapLink?: boolean;
}

export function LocationBadgeRow({
  location,
  originLocation,
  serviceability,
  showMapLink = true,
}: LocationBadgeRowProps) {
  const distanceLabel = formatDistanceLabel(serviceability?.distanceKm);
  const placeLine = [location.locality, location.city, location.state]
    .filter(Boolean)
    .join(", ");

  const mapHref = originLocation
    ? buildGoogleMapsDirectionsUrl(originLocation, location)
    : buildGoogleMapsPlaceUrl(location);

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
      {(placeLine || location.pincode) && (
        <span className="inline-flex items-center gap-1 rounded-full bg-[#f5f5f7] border border-black/[0.06] px-2.5 py-0.5 font-medium text-[#424245]">
          <MapPin className="h-3 w-3 text-[#0071e3] shrink-0" />
          {placeLine}
          {location.pincode ? ` · ${location.pincode}` : ""}
        </span>
      )}

      {distanceLabel && (
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 font-semibold text-sky-800">
          <Navigation className="h-3 w-3 shrink-0" />
          {distanceLabel}
        </span>
      )}

      {serviceability && (
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-semibold ${
            serviceability.serviceable
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-amber-200 bg-amber-50 text-amber-800"
          }`}
          title={serviceability.reason}
        >
          {serviceability.badgeLabel}
        </span>
      )}

      {showMapLink && (location.city || location.pincode || location.latitude != null) && (
        <a
          href={mapHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full bg-white border border-black/[0.08] px-2.5 py-0.5 font-semibold text-[#0071e3] hover:bg-[#0071e3]/[0.06] transition-colors"
        >
          {originLocation ? "Route" : "Map"}
          <ExternalLink className="h-2.5 w-2.5" />
        </a>
      )}
    </div>
  );
}
