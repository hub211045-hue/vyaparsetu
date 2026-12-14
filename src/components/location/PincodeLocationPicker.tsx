"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Loader2,
  LocateFixed,
  MapPin,
  Plus,
  Search,
  Truck,
  X,
} from "lucide-react";
import {
  buildGoogleMapsPlaceUrl,
  hasCoordinates,
  INDIAN_PINCODE_REGEX,
  parseServiceablePincodes,
  sanitizePincodeInput,
} from "@/lib/location-utils";
import { FormField, INPUT_CLASS, SELECT_CLASS } from "@/components/ui";

export interface LocationFormValues {
  address: string;
  locality: string;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  deliveryRadiusKm?: number | null;
  serviceablePincodes?: string[];
}

interface PincodeLookupApiResponse {
  location: {
    pincode: string;
    city: string;
    state: string;
    suggestedLocality: string;
    localities: string[];
    latitude: number | null;
    longitude: number | null;
  };
}

interface ReverseGeocodeApiResponse {
  location: {
    latitude: number;
    longitude: number;
    streetAddress: string;
    locality: string;
    city: string;
    state: string;
    pincode: string;
    displayName: string;
    localities: string[];
  };
}

interface PincodeLocationPickerProps {
  value: LocationFormValues;
  onPatch: (patch: Partial<LocationFormValues>) => void;
  showDeliveryConfig?: boolean;
  addressLabel?: string;
  required?: boolean;
  compact?: boolean;
}

const RADIUS_PRESETS = ["", "10", "25", "50", "100", "250"];

export function PincodeLocationPicker({
  value,
  onPatch,
  showDeliveryConfig = false,
  addressLabel = "Business Address / Market Yard",
  required = true,
  compact = false,
}: PincodeLocationPickerProps) {
  const [lookingUpPin, setLookingUpPin] = useState(false);
  const [detectingGps, setDetectingGps] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const [localities, setLocalities] = useState<string[]>([]);
  const [pincodeDraft, setPincodeDraft] = useState("");
  const [pincodeDraftError, setPincodeDraftError] = useState("");

  const lastLookedUpPinRef = useRef<string>("");
  const latestValueRef = useRef(value);

  useEffect(() => {
    latestValueRef.current = value;
  }, [value]);

  async function lookupPincode(pin: string, preserveExistingAddress = true) {
    if (!INDIAN_PINCODE_REGEX.test(pin)) {
      setStatusMessage({
        tone: "error",
        text: "Enter a valid 6-digit Indian pincode (e.g. 452007).",
      });
      return;
    }

    lastLookedUpPinRef.current = pin;
    setLookingUpPin(true);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/location/pincode?code=${encodeURIComponent(pin)}`);
      const json = (await res.json()) as PincodeLookupApiResponse & { error?: string };
      if (!res.ok) {
        setStatusMessage({
          tone: "error",
          text: json.error || "Pincode lookup failed.",
        });
        setLocalities([]);
        return;
      }

      const loc = json.location;
      const cur = latestValueRef.current;
      const shouldUpdateLocality =
        !cur.locality ||
        localities.includes(cur.locality) ||
        !preserveExistingAddress;

      setLocalities(loc.localities ?? []);
      onPatch({
        pincode: loc.pincode,
        city: loc.city || cur.city,
        state: loc.state || cur.state,
        ...(shouldUpdateLocality && loc.suggestedLocality
          ? { locality: loc.suggestedLocality }
          : {}),
        ...(loc.latitude !== null && loc.longitude !== null
          ? { latitude: loc.latitude, longitude: loc.longitude }
          : {}),
      });
      setStatusMessage({
        tone: "success",
        text: `Verified ${loc.pincode}: ${loc.city}, ${loc.state}${
          loc.localities.length > 0 ? ` · ${loc.localities.length} areas found` : ""
        }`,
      });
    } catch {
      setStatusMessage({
        tone: "error",
        text: "Could not reach postal service. You can enter City and State manually.",
      });
    } finally {
      setLookingUpPin(false);
    }
  }

  useEffect(() => {
    const clean = sanitizePincodeInput(value.pincode || "");
    if (clean.length !== 6 || !INDIAN_PINCODE_REGEX.test(clean)) return;
    if (lastLookedUpPinRef.current === clean) return;
    // Wait briefly so rapid typing settles
    const timer = window.setTimeout(() => {
      lookupPincode(clean, true);
    }, 220);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value.pincode]);

  function handleDetectGps() {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setStatusMessage({
        tone: "error",
        text: "Browser GPS is unavailable here. Please type your 6-digit pincode below.",
      });
      return;
    }

    setDetectingGps(true);
    setStatusMessage({
      tone: "info",
      text: "Detecting your current GPS location...",
    });

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const res = await fetch("/api/location/reverse", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            }),
          });
          const json = (await res.json()) as ReverseGeocodeApiResponse & { error?: string };
          if (!res.ok) {
            onPatch({
              latitude: Math.round(pos.coords.latitude * 1_000_000) / 1_000_000,
              longitude: Math.round(pos.coords.longitude * 1_000_000) / 1_000_000,
            });
            setStatusMessage({
              tone: "error",
              text: json.error || "GPS pinned, please confirm pincode & address.",
            });
            return;
          }

          const loc = json.location;
          if (loc.pincode) {
            lastLookedUpPinRef.current = loc.pincode;
          }
          setLocalities(loc.localities ?? []);
          const cur = latestValueRef.current;
          onPatch({
            address: loc.streetAddress || cur.address,
            locality: loc.locality || cur.locality,
            city: loc.city || cur.city,
            state: loc.state || cur.state,
            pincode: loc.pincode || cur.pincode,
            latitude: loc.latitude,
            longitude: loc.longitude,
          });
          setStatusMessage({
            tone: "success",
            text: `Location detected: ${[loc.locality, loc.city, loc.pincode].filter(Boolean).join(", ")}`,
          });
        } catch {
          setStatusMessage({
            tone: "error",
            text: "GPS address lookup timed out. Enter your 6-digit pincode instead.",
          });
        } finally {
          setDetectingGps(false);
        }
      },
      (err) => {
        setDetectingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setStatusMessage({
            tone: "error",
            text: "Location permission denied. Allow browser location or type your 6-digit pincode below.",
          });
        } else {
          setStatusMessage({
            tone: "error",
            text: "Unable to lock GPS coordinates. Type your 6-digit pincode to auto-fill City & State.",
          });
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  function addServiceablePincodes(rawInput: string) {
    setPincodeDraftError("");
    const parsed = parseServiceablePincodes(rawInput);
    if (parsed.valid.length === 0) {
      setPincodeDraftError("Enter valid 6-digit pincodes separated by comma or space.");
      return;
    }
    const existing = new Set(value.serviceablePincodes ?? []);
    for (const pin of parsed.valid) {
      if (existing.size >= 100) break;
      existing.add(pin);
    }
    onPatch({ serviceablePincodes: Array.from(existing) });
    setPincodeDraft("");
    if (parsed.invalid.length > 0) {
      setPincodeDraftError(`Ignored invalid entries: ${parsed.invalid.join(", ")}`);
    }
  }

  function removeServiceablePincode(pin: string) {
    const next = (value.serviceablePincodes ?? []).filter((p) => p !== pin);
    onPatch({ serviceablePincodes: next });
  }

  const coordsPinned = hasCoordinates(value);
  const currentRadiusStr =
    value.deliveryRadiusKm != null ? String(value.deliveryRadiusKm) : "";
  const isPresetRadius = RADIUS_PRESETS.includes(currentRadiusStr);

  return (
    <div
      className={`rounded-2xl border border-black/[0.08] bg-[#f5f5f7]/75 ${
        compact ? "p-3.5 space-y-3" : "p-4 sm:p-5 space-y-4"
      }`}
    >
      {/* Header & GPS Detect Button */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div>
          <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1d1d1f]">
            <MapPin className="h-3.5 w-3.5 text-[#0071e3]" />
            Pincode &amp; GPS Location
          </p>
          <p className="text-[11px] text-[#6e6e73] mt-0.5">
            Enter 6-digit Indian pincode to auto-fill City/State or tap GPS to pin exact location.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDetectGps}
          disabled={detectingGps}
          className="inline-flex w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl bg-white border border-black/[0.12] px-3 py-2 text-xs font-semibold text-[#1d1d1f] hover:border-[#0071e3] hover:text-[#0071e3] disabled:opacity-60 shadow-2xs transition-all"
        >
          {detectingGps ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0071e3]" />
          ) : (
            <LocateFixed className="h-3.5 w-3.5 text-[#0071e3]" />
          )}
          {detectingGps ? "Detecting..." : "Use Current Location"}
        </button>
      </div>

      {/* Live Status Feedback Banner */}
      {statusMessage && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
            statusMessage.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : statusMessage.tone === "error"
              ? "border-amber-200 bg-amber-50 text-amber-900"
              : "border-[#0071e3]/20 bg-[#0071e3]/[0.08] text-[#1d1d1f]"
          }`}
        >
          {statusMessage.tone === "success" && (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Pincode + Locality + Street + City + State */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <FormField label={required ? "Pincode *" : "Pincode"}>
          <div className="flex gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={value.pincode}
              onChange={(e) => {
                const digits = sanitizePincodeInput(e.target.value);
                onPatch({ pincode: digits });
              }}
              required={required}
              placeholder="6-digit e.g. 452007"
              className={`${INPUT_CLASS} min-w-0 flex-1 font-mono tracking-wider`}
            />
            <button
              type="button"
              onClick={() => lookupPincode(sanitizePincodeInput(value.pincode), true)}
              disabled={lookingUpPin || value.pincode.length !== 6}
              title="Verify pincode via India Post"
              className="inline-flex items-center gap-1 rounded-xl border border-black/[0.1] bg-white px-3 text-xs font-semibold text-[#1d1d1f] hover:border-[#0071e3] hover:text-[#0071e3] disabled:opacity-50 shrink-0"
            >
              {lookingUpPin ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              Check
            </button>
          </div>
        </FormField>

        <FormField label="Area / Market / Post Office">
          <input
            type="text"
            value={value.locality}
            onChange={(e) => onPatch({ locality: e.target.value })}
            placeholder="e.g. Siyaganj, Palasia, Johari Bazar"
            className={INPUT_CLASS}
          />
        </FormField>

        {localities.length > 0 && (
          <div className="sm:col-span-2 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-[#6e6e73] mr-1">
              Nearby Areas:
            </span>
            {localities.slice(0, 8).map((area) => {
              const active = value.locality === area;
              return (
                <button
                  key={area}
                  type="button"
                  onClick={() => onPatch({ locality: area })}
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    active
                      ? "bg-[#0071e3] text-white"
                      : "bg-white border border-black/[0.1] text-[#1d1d1f] hover:border-[#0071e3]"
                  }`}
                >
                  {area}
                </button>
              );
            })}
          </div>
        )}

        <FormField
          label={required ? `${addressLabel} *` : addressLabel}
          className="sm:col-span-2"
        >
          <input
            type="text"
            value={value.address}
            onChange={(e) => onPatch({ address: e.target.value })}
            required={required}
            placeholder="Shop/Plot number, street, wholesale mandi or landmark"
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField label={required ? "City *" : "City"}>
          <input
            type="text"
            value={value.city}
            onChange={(e) => onPatch({ city: e.target.value })}
            required={required}
            placeholder="City / District"
            className={INPUT_CLASS}
          />
        </FormField>

        <FormField label={required ? "State *" : "State"}>
          <input
            type="text"
            value={value.state}
            onChange={(e) => onPatch({ state: e.target.value })}
            required={required}
            placeholder="State"
            className={INPUT_CLASS}
          />
        </FormField>
      </div>

      {/* GPS Pin Status Bar */}
      {(coordsPinned || (value.city && value.pincode)) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-black/[0.08] px-3 py-2 text-[11px]">
          <div className="flex items-center gap-2 text-[#424245]">
            <span
              className={`inline-block h-2 w-2 rounded-full ${
                coordsPinned ? "bg-emerald-500" : "bg-amber-400"
              }`}
            />
            {coordsPinned ? (
              <span className="font-mono">
                GPS Pin: {value.latitude!.toFixed(4)}, {value.longitude!.toFixed(4)}
              </span>
            ) : (
              <span>Coordinates will auto-pin from pincode on save</span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <a
              href={buildGoogleMapsPlaceUrl({
                latitude: value.latitude,
                longitude: value.longitude,
                address: value.address,
                locality: value.locality,
                city: value.city,
                state: value.state,
                pincode: value.pincode,
              })}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0071e3] hover:underline"
            >
              Preview on Google Maps
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        </div>
      )}

      {/* Wholesaler Serviceability Configuration */}
      {showDeliveryConfig && (
        <div className="border-t border-black/[0.08] pt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#1d1d1f]">
                <Truck className="h-3.5 w-3.5 text-[#0071e3]" />
                Delivery Pincodes &amp; Coverage Radius
              </p>
              <p className="text-[11px] text-[#6e6e73] mt-0.5">
                Leave empty for open Pan-India supply, or define your local delivery radius and specific serviceable pincodes.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Local Delivery Radius">
              <div className="flex gap-2">
                <select
                  value={isPresetRadius ? currentRadiusStr : "CUSTOM"}
                  onChange={(e) => {
                    const v = e.target.value;
                    if (v === "") onPatch({ deliveryRadiusKm: null });
                    else if (v === "CUSTOM") onPatch({ deliveryRadiusKm: 75 });
                    else onPatch({ deliveryRadiusKm: Number(v) });
                  }}
                  className={SELECT_CLASS}
                >
                  <option value="">Open / No Radius Limit</option>
                  <option value="10">Within 10 km</option>
                  <option value="25">Within 25 km</option>
                  <option value="50">Within 50 km</option>
                  <option value="100">Within 100 km</option>
                  <option value="250">Within 250 km</option>
                  <option value="CUSTOM">Custom km...</option>
                </select>
                {!isPresetRadius && currentRadiusStr !== "" && (
                  <input
                    type="number"
                    min={1}
                    max={3000}
                    value={value.deliveryRadiusKm ?? ""}
                    onChange={(e) =>
                      onPatch({
                        deliveryRadiusKm: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    className={`${INPUT_CLASS} w-28`}
                    placeholder="km"
                  />
                )}
              </div>
            </FormField>

            <FormField label="Add Serviceable Pincodes">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={pincodeDraft}
                  onChange={(e) => setPincodeDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addServiceablePincodes(pincodeDraft);
                    }
                  }}
                  placeholder="e.g. 452001, 452007"
                  className={INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => addServiceablePincodes(pincodeDraft)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0071e3] px-3 text-xs font-semibold text-white hover:bg-[#005bb5] shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>
            </FormField>
          </div>

          {pincodeDraftError && (
            <p className="text-[11px] font-medium text-rose-700">{pincodeDraftError}</p>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {INDIAN_PINCODE_REGEX.test(value.pincode) &&
              !(value.serviceablePincodes ?? []).includes(value.pincode) && (
                <button
                  type="button"
                  onClick={() => addServiceablePincodes(value.pincode)}
                  className="inline-flex items-center gap-1 rounded-full border border-dashed border-[#0071e3]/50 bg-[#0071e3]/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#0071e3] hover:bg-[#0071e3]/[0.12]"
                >
                  <Plus className="h-3 w-3" />
                  Include My Pincode ({value.pincode})
                </button>
              )}

            {(value.serviceablePincodes ?? []).map((pin) => (
              <span
                key={pin}
                className="inline-flex items-center gap-1 rounded-full bg-white border border-black/[0.1] px-2.5 py-1 text-[11px] font-mono font-semibold text-[#1d1d1f]"
              >
                {pin}
                <button
                  type="button"
                  onClick={() => removeServiceablePincode(pin)}
                  aria-label={`Remove ${pin}`}
                  className="text-[#86868b] hover:text-rose-600"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
