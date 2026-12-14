export const INDIAN_PINCODE_REGEX = /^[1-9]\d{5}$/;

export function isValidIndianPincode(pincode: string | null | undefined): boolean {
  if (!pincode) return false;
  return INDIAN_PINCODE_REGEX.test(pincode.trim());
}

export function sanitizePincodeInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 6);
}

export function parseServiceablePincodes(input: string | string[]): {
  valid: string[];
  invalid: string[];
} {
  const tokens = Array.isArray(input)
    ? input
    : input
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter(Boolean);

  const validSet = new Set<string>();
  const invalidSet = new Set<string>();

  for (const token of tokens) {
    const clean = token.trim();
    if (!clean) continue;
    if (INDIAN_PINCODE_REGEX.test(clean)) {
      validSet.add(clean);
    } else {
      invalidSet.add(clean);
    }
  }

  return {
    valid: Array.from(validSet),
    invalid: Array.from(invalidSet),
  };
}

export interface CoordinatesLike {
  latitude?: number | null;
  longitude?: number | null;
}

export function hasCoordinates(
  loc: CoordinatesLike | null | undefined
): loc is { latitude: number; longitude: number } {
  return Boolean(
    loc &&
      typeof loc.latitude === "number" &&
      typeof loc.longitude === "number" &&
      Number.isFinite(loc.latitude) &&
      Number.isFinite(loc.longitude)
  );
}

/**
 * Great-circle Haversine distance in kilometres rounded to 1 decimal place.
 */
export function calculateDistanceKm(
  a: CoordinatesLike | null | undefined,
  b: CoordinatesLike | null | undefined
): number | null {
  if (!hasCoordinates(a) || !hasCoordinates(b)) return null;

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);

  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  const km = 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
  return Math.round(km * 10) / 10;
}

export function formatDistanceLabel(distanceKm: number | null | undefined): string | null {
  if (distanceKm === null || distanceKm === undefined || !Number.isFinite(distanceKm)) {
    return null;
  }
  if (distanceKm < 1) {
    return `${Math.max(100, Math.round(distanceKm * 1000))} m away`;
  }
  return `${distanceKm.toFixed(1)} km away`;
}

export interface LocationTarget extends CoordinatesLike {
  pincode?: string | null;
  city?: string | null;
  state?: string | null;
  locality?: string | null;
  address?: string | null;
}

export interface WholesalerServiceArea extends LocationTarget {
  deliveryRadiusKm?: number | null;
  serviceablePincodes?: string[] | null;
}

export interface DeliveryServiceabilityResult {
  serviceable: boolean;
  samePincode: boolean;
  sameCity: boolean;
  distanceKm: number | null;
  badgeLabel: string;
  reason: string;
  matchTier: number;
}

export function evaluateDeliveryServiceability(
  wholesaler: WholesalerServiceArea,
  target: LocationTarget
): DeliveryServiceabilityResult {
  const distanceKm = calculateDistanceKm(wholesaler, target);
  const wPin = (wholesaler.pincode || "").trim();
  const tPin = (target.pincode || "").trim();
  const samePincode = Boolean(wPin && tPin && wPin === tPin);
  const sameCity = Boolean(
    wholesaler.city &&
      target.city &&
      wholesaler.city.trim().toLowerCase() === target.city.trim().toLowerCase()
  );

  const listedPincodes = wholesaler.serviceablePincodes ?? [];
  const radius = wholesaler.deliveryRadiusKm ?? null;

  if (samePincode) {
    return {
      serviceable: true,
      samePincode: true,
      sameCity,
      distanceKm,
      badgeLabel: `Same Pincode (${tPin})`,
      reason: "Direct local hub in your exact pincode",
      matchTier: 1,
    };
  }

  if (listedPincodes.length > 0) {
    if (tPin && listedPincodes.includes(tPin)) {
      return {
        serviceable: true,
        samePincode: false,
        sameCity,
        distanceKm,
        badgeLabel: `Delivers to ${tPin}`,
        reason: "Your pincode is in this supplier's active delivery zone",
        matchTier: 1,
      };
    }

    if (radius !== null && distanceKm !== null && distanceKm <= radius) {
      return {
        serviceable: true,
        samePincode: false,
        sameCity,
        distanceKm,
        badgeLabel: `Within ${radius} km Zone`,
        reason: `${distanceKm.toFixed(1)} km away (within supplier's ${radius} km radius)`,
        matchTier: 2,
      };
    }

    if (tPin) {
      return {
        serviceable: false,
        samePincode: false,
        sameCity,
        distanceKm,
        badgeLabel: "Outside Delivery Pincodes",
        reason:
          distanceKm !== null
            ? `${distanceKm.toFixed(1)} km away · Supplier currently lists ${listedPincodes.length} specific pincodes`
            : `Supplier delivers to ${listedPincodes.length} listed pincodes (excluding ${tPin})`,
        matchTier: 4,
      };
    }
  }

  if (radius !== null) {
    if (distanceKm !== null) {
      if (distanceKm <= radius) {
        return {
          serviceable: true,
          samePincode: false,
          sameCity,
          distanceKm,
          badgeLabel: `Within ${radius} km Zone`,
          reason: `${distanceKm.toFixed(1)} km away (within ${radius} km delivery limit)`,
          matchTier: 2,
        };
      }
      return {
        serviceable: false,
        samePincode: false,
        sameCity,
        distanceKm,
        badgeLabel: `Beyond ${radius} km Limit`,
        reason: `${distanceKm.toFixed(1)} km away (max delivery radius is ${radius} km)`,
        matchTier: 4,
      };
    }

    if (sameCity) {
      return {
        serviceable: true,
        samePincode: false,
        sameCity: true,
        distanceKm: null,
        badgeLabel: "Same City Hub",
        reason: `Located in ${wholesaler.city}`,
        matchTier: 2,
      };
    }

    return {
      serviceable: false,
      samePincode: false,
      sameCity: false,
      distanceKm: null,
      badgeLabel: `${radius} km Local Radius`,
      reason: `Delivers within ${radius} km of ${wholesaler.city || "hub"}`,
      matchTier: 4,
    };
  }

  return {
    serviceable: true,
    samePincode: false,
    sameCity,
    distanceKm,
    badgeLabel: sameCity ? `Same City (${wholesaler.city})` : "Pan-India Supply",
    reason: sameCity
      ? `Same city hub (${wholesaler.city})`
      : "Ships across regions",
    matchTier: sameCity ? 2 : 3,
  };
}

function formatMapQuery(loc: LocationTarget & { label?: string | null }): string {
  if (hasCoordinates(loc)) {
    return `${loc.latitude.toFixed(6)},${loc.longitude.toFixed(6)}`;
  }
  const parts = [loc.label, loc.address, loc.locality, loc.city, loc.state, loc.pincode, "India"]
    .map((p) => (p || "").trim())
    .filter(Boolean);
  return parts.join(", ");
}

export function buildGoogleMapsPlaceUrl(
  loc: LocationTarget & { label?: string | null }
): string {
  const query = formatMapQuery(loc);
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

export function buildGoogleMapsDirectionsUrl(
  origin: LocationTarget & { label?: string | null },
  destination: LocationTarget & { label?: string | null }
): string {
  const originStr = formatMapQuery(origin);
  const destStr = formatMapQuery(destination);
  return `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(originStr)}&destination=${encodeURIComponent(destStr)}`;
}
