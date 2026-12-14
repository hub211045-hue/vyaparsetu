import { INDIAN_PINCODE_REGEX, sanitizePincodeInput } from "../location-utils";

export interface PincodeLookupResult {
  pincode: string;
  city: string;
  state: string;
  district: string;
  division: string;
  region: string;
  circle: string;
  country: string;
  suggestedLocality: string;
  localities: string[];
  latitude: number | null;
  longitude: number | null;
}

export interface ReverseGeocodeResult {
  latitude: number;
  longitude: number;
  streetAddress: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  displayName: string;
  localities: string[];
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;
const NOMINATIM_HEADERS = {
  "User-Agent": "VyaparSetu/1.0 (https://www.vyaparsetu.site)",
  "Accept-Language": "en",
};

const pincodeCache = new Map<string, CacheEntry<PincodeLookupResult>>();
const coordCache = new Map<string, CacheEntry<{ latitude: number; longitude: number } | null>>();

function getCached<T>(map: Map<string, CacheEntry<T>>, key: string): T | undefined {
  const entry = map.get(key);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    map.delete(key);
    return undefined;
  }
  return entry.value;
}

function setCached<T>(map: Map<string, CacheEntry<T>>, key: string, value: T): void {
  if (map.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = map.keys().next().value;
    if (oldestKey) map.delete(oldestKey);
  }
  map.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
}

interface IndiaPostOffice {
  Name?: string;
  DeliveryStatus?: string;
  District?: string;
  Division?: string;
  Region?: string;
  Circle?: string;
  State?: string;
  Country?: string;
}

interface IndiaPostResponseItem {
  Status?: string;
  Message?: string;
  PostOffice?: IndiaPostOffice[] | null;
}

function normalizeDistrictName(raw: string): string {
  return raw
    .replace(/\s+District$/i, "")
    .replace(/\s+Urban$/i, "")
    .trim();
}

/**
 * Resolves approximate lat/lng for a pincode or city/state via OpenStreetMap Nominatim (free, no key).
 * Never throws so address forms and registration remain resilient if upstream Nominatim is slow.
 */
export async function resolveCoordinatesFromLocation(params: {
  pincode?: string | null;
  city?: string | null;
  state?: string | null;
}): Promise<{ latitude: number; longitude: number } | null> {
  const pin = sanitizePincodeInput(params.pincode || "");
  const city = (params.city || "").trim();
  const state = (params.state || "").trim();
  const cacheKey = `${pin}|${city.toLowerCase()}|${state.toLowerCase()}`;

  const cached = getCached(coordCache, cacheKey);
  if (cached !== undefined) return cached;

  const attemptUrls: string[] = [];
  if (INDIAN_PINCODE_REGEX.test(pin)) {
    attemptUrls.push(
      `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(pin)}&country=India&format=jsonv2&limit=1`
    );
  }
  if (city || state) {
    const q = [city, state, "India"].filter(Boolean).join(", ");
    attemptUrls.push(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=jsonv2&limit=1`
    );
  }

  for (const url of attemptUrls) {
    try {
      const res = await fetch(url, {
        headers: NOMINATIM_HEADERS,
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) continue;
      const rows = (await res.json()) as Array<{ lat?: string; lon?: string }>;
      const first = Array.isArray(rows) ? rows[0] : undefined;
      if (first?.lat && first?.lon) {
        const latitude = Number(first.lat);
        const longitude = Number(first.lon);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
          const result = {
            latitude: Math.round(latitude * 1_000_000) / 1_000_000,
            longitude: Math.round(longitude * 1_000_000) / 1_000_000,
          };
          setCached(coordCache, cacheKey, result);
          return result;
        }
      }
    } catch {
      // Non-fatal fallback
    }
  }

  setCached(coordCache, cacheKey, null);
  return null;
}

/**
 * Looks up official Indian postal metadata (City/District, State, Post Office areas) for a 6-digit pincode.
 */
export async function lookupIndianPincode(
  rawPincode: string,
  includeCoordinates = true
): Promise<PincodeLookupResult | null> {
  const pincode = sanitizePincodeInput(rawPincode);
  if (!INDIAN_PINCODE_REGEX.test(pincode)) {
    return null;
  }

  const cached = getCached(pincodeCache, pincode);
  if (cached) {
    if (!includeCoordinates || (cached.latitude !== null && cached.longitude !== null)) {
      return cached;
    }
  }

  const res = await fetch(`https://api.postalpincode.in/pincode/${pincode}`, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) {
    throw new Error(`Postal lookup service responded with ${res.status}`);
  }

  const payload = (await res.json()) as IndiaPostResponseItem[];
  const item = Array.isArray(payload) ? payload[0] : undefined;
  const offices = item?.PostOffice;
  if (!item || item.Status !== "Success" || !Array.isArray(offices) || offices.length === 0) {
    return null;
  }

  const primary = offices.find((o) => o.DeliveryStatus === "Delivery") ?? offices[0];
  const district = normalizeDistrictName(primary.District || primary.Region || "");
  const state = (primary.State || primary.Circle || "").trim();
  const localities = Array.from(
    new Set(
      offices
        .map((o) => (o.Name || "").trim())
        .filter(Boolean)
    )
  );

  const coords = includeCoordinates
    ? await resolveCoordinatesFromLocation({ pincode, city: district, state })
    : null;

  const result: PincodeLookupResult = {
    pincode,
    city: district,
    state,
    district,
    division: (primary.Division || "").trim(),
    region: (primary.Region || "").trim(),
    circle: (primary.Circle || "").trim(),
    country: (primary.Country || "India").trim(),
    suggestedLocality: (primary.Name || localities[0] || "").trim(),
    localities,
    latitude: coords?.latitude ?? null,
    longitude: coords?.longitude ?? null,
  };

  setCached(pincodeCache, pincode, result);
  return result;
}

interface NominatimReversePayload {
  display_name?: string;
  address?: {
    house_number?: string;
    building?: string;
    road?: string;
    neighbourhood?: string;
    suburb?: string;
    city_district?: string;
    village?: string;
    town?: string;
    city?: string;
    state_district?: string;
    county?: string;
    state?: string;
    postcode?: string;
  };
}

/**
 * Reverse-geocodes browser GPS coordinates via OpenStreetMap Nominatim and enriches with India Post areas.
 */
export async function reverseGeocodeCoords(
  latitude: number,
  longitude: number
): Promise<ReverseGeocodeResult> {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
    String(latitude)
  )}&lon=${encodeURIComponent(String(longitude))}&addressdetails=1`;

  const res = await fetch(url, {
    headers: NOMINATIM_HEADERS,
    signal: AbortSignal.timeout(6500),
  });
  if (!res.ok) {
    throw new Error(`Reverse geocoding responded with ${res.status}`);
  }

  const data = (await res.json()) as NominatimReversePayload;
  const addr = data.address ?? {};

  const rawPin = sanitizePincodeInput(addr.postcode || "");
  const postalInfo = INDIAN_PINCODE_REGEX.test(rawPin)
    ? await lookupIndianPincode(rawPin, false).catch(() => null)
    : null;

  const locality =
    addr.neighbourhood ||
    addr.suburb ||
    addr.city_district ||
    addr.village ||
    addr.town ||
    postalInfo?.suggestedLocality ||
    "";

  const rawCity =
    addr.city ||
    addr.town ||
    postalInfo?.city ||
    addr.state_district ||
    addr.county ||
    "";

  const city = normalizeDistrictName(rawCity);
  const state = (addr.state || postalInfo?.state || "").trim();

  const streetParts = [
    addr.house_number,
    addr.building,
    addr.road,
    addr.neighbourhood,
    addr.suburb,
  ]
    .map((v) => (v || "").trim())
    .filter(Boolean);

  const uniqueStreetParts = Array.from(new Set(streetParts));
  const streetAddress =
    uniqueStreetParts.join(", ") ||
    (data.display_name
      ? data.display_name
          .split(",")
          .slice(0, 3)
          .map((s) => s.trim())
          .filter(Boolean)
          .join(", ")
      : "");

  return {
    latitude: Math.round(latitude * 1_000_000) / 1_000_000,
    longitude: Math.round(longitude * 1_000_000) / 1_000_000,
    streetAddress,
    locality: locality.trim(),
    city,
    state,
    pincode: INDIAN_PINCODE_REGEX.test(rawPin) ? rawPin : "",
    displayName: data.display_name || "",
    localities: postalInfo?.localities ?? (locality ? [locality] : []),
  };
}
