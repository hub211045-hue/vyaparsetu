"use client";

import React from "react";
import {
  CheckCircle2,
  PackageCheck,
  Truck,
  Clock,
  MapPin,
  Phone,
  Calendar,
  XCircle,
  ExternalLink,
} from "lucide-react";
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsPlaceUrl,
} from "@/lib/location-utils";
import { cn, formatDate, formatDateTime } from "@/lib/utils";
import { Modal, StatusBadge } from "./ui";

export interface TrackingEventItem {
  id: string;
  status: string;
  title: string;
  description?: string | null;
  location?: string | null;
  createdAt: string;
}

export interface TrackableOrder {
  id: string;
  orderNumber: string;
  status: string;
  trackingNumber?: string | null;
  transporterName?: string | null;
  vehicleNumber?: string | null;
  driverPhone?: string | null;
  estimatedDeliveryDate?: string | null;
  deliveryNote?: string | null;
  deliveryAddress?: string | null;
  wholesaler?: {
    businessName: string;
    address?: string | null;
    locality?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  shopkeeper?: {
    businessName: string;
    address?: string | null;
    locality?: string | null;
    city?: string | null;
    state?: string | null;
    pincode?: string | null;
    latitude?: number | null;
    longitude?: number | null;
  } | null;
  trackingEvents?: TrackingEventItem[];
}

const STEPS = [
  { key: "PENDING", label: "Order Placed", icon: Clock },
  { key: "ACCEPTED", label: "Accepted", icon: CheckCircle2 },
  { key: "PROCESSING", label: "Packing", icon: PackageCheck },
  { key: "DISPATCHED", label: "Dispatched", icon: Truck },
  { key: "DELIVERED", label: "Delivered", icon: MapPin },
];

export function OrderTrackingModal({
  order,
  open,
  onClose,
}: {
  order: TrackableOrder | null;
  open: boolean;
  onClose: () => void;
}) {
  if (!order) return null;

  const isTerminalClosed =
    order.status === "REJECTED" || order.status === "CANCELLED";
  const currentIdx = STEPS.findIndex((s) => s.key === order.status);
  const events = order.trackingEvents ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Live Delivery Tracking · ${order.orderNumber}`}
      subtitle={
        order.trackingNumber
          ? `Tracking ID: ${order.trackingNumber}`
          : "Real-time order dispatch timeline"
      }
      maxWidth="max-w-2xl"
    >
      <div className="space-y-6">
        {/* Progress Stepper */}
        {isTerminalClosed ? (
          <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-rose-900">
            <XCircle className="h-5 w-5 text-rose-600 shrink-0" />
            <div>
              <p className="text-sm font-bold">Order {order.status}</p>
              <p className="text-xs text-rose-700 mt-0.5">
                {order.deliveryNote || "This order is closed and will not be dispatched."}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4">
            <div className="grid grid-cols-5 gap-1 sm:gap-2">
              {STEPS.map((step, idx) => {
                const reached = currentIdx >= idx;
                const Icon = step.icon;
                return (
                  <div key={step.key} className="flex flex-col items-center text-center min-w-0">
                    <div
                      className={cn(
                        "flex h-7 w-7 sm:h-9 sm:w-9 items-center justify-center rounded-full border text-xs font-bold transition-colors",
                        reached
                          ? "border-[#0071e3] bg-[#0071e3] text-white"
                          : "border-slate-300 bg-white text-slate-400"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </div>
                    <span
                      className={cn(
                        "mt-1.5 text-[9px] sm:text-[11px] font-semibold leading-tight break-words",
                        reached ? "text-[#0071e3]" : "text-slate-400"
                      )}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Carrier / Logistics Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
            <p className="font-semibold uppercase tracking-wider text-slate-500">
              Dispatch & Carrier Info
            </p>
            <p className="text-sm font-bold text-slate-900">
              {order.transporterName || "Standard Wholesaler Tempo / Fleet"}
            </p>
            {order.vehicleNumber && (
              <p className="text-slate-700 font-mono">
                Vehicle No: {order.vehicleNumber}
              </p>
            )}
            {order.driverPhone && (
              <p className="flex items-center gap-1.5 text-slate-700">
                <Phone className="h-3.5 w-3.5 text-[#0071e3]" />
                {order.driverPhone}
              </p>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 space-y-1.5">
            <p className="font-semibold uppercase tracking-wider text-slate-500">
              Route & Estimated Arrival
            </p>
            <p className="font-semibold text-slate-900">
              {order.wholesaler?.businessName || "Wholesaler"} →{" "}
              {order.shopkeeper?.businessName || "Shopkeeper"}
            </p>
            {order.estimatedDeliveryDate && (
              <p className="flex items-center gap-1.5 text-teal-800 font-medium">
                <Calendar className="h-3.5 w-3.5" />
                ETA: {formatDate(order.estimatedDeliveryDate)}
              </p>
            )}
            {order.deliveryAddress && (
              <p className="text-slate-500 line-clamp-2">{order.deliveryAddress}</p>
            )}
            {(order.wholesaler || order.shopkeeper || order.deliveryAddress) && (
              <a
                href={
                  order.wholesaler && (order.shopkeeper || order.deliveryAddress)
                    ? buildGoogleMapsDirectionsUrl(
                        {
                          label: order.wholesaler.businessName,
                          address: order.wholesaler.address,
                          locality: order.wholesaler.locality,
                          city: order.wholesaler.city,
                          state: order.wholesaler.state,
                          pincode: order.wholesaler.pincode,
                          latitude: order.wholesaler.latitude,
                          longitude: order.wholesaler.longitude,
                        },
                        {
                          label: order.shopkeeper?.businessName,
                          address: order.deliveryAddress || order.shopkeeper?.address,
                          locality: order.shopkeeper?.locality,
                          city: order.shopkeeper?.city,
                          state: order.shopkeeper?.state,
                          pincode: order.shopkeeper?.pincode,
                          latitude: order.shopkeeper?.latitude,
                          longitude: order.shopkeeper?.longitude,
                        }
                      )
                    : buildGoogleMapsPlaceUrl({
                        address: order.deliveryAddress,
                        city: order.shopkeeper?.city || order.wholesaler?.city,
                        pincode: order.shopkeeper?.pincode || order.wholesaler?.pincode,
                      })
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 pt-1 font-semibold text-[#0071e3] hover:underline"
              >
                <MapPin className="h-3.5 w-3.5" />
                Open Route on Google Maps
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </div>
        </div>

        {/* Chronological Event Feed */}
        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Shipment Activity Log ({events.length})
            </h3>
            <StatusBadge status={order.status} />
          </div>

          {events.length === 0 ? (
            <p className="text-xs text-slate-500 rounded-xl border border-dashed border-slate-200 p-4 text-center">
              Awaiting first tracking scan from wholesaler dispatch desk.
            </p>
          ) : (
            <div className="space-y-3 border-l-2 border-[#0071e3]/20 pl-4 ml-2">
              {events.map((ev, idx) => (
                <div key={ev.id} className="relative">
                  <span
                    className={cn(
                      "absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white",
                      idx === events.length - 1 ? "bg-[#0071e3]" : "bg-sky-400"
                    )}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{ev.title}</p>
                    <span className="text-[11px] text-slate-500">
                      {formatDateTime(ev.createdAt)}
                    </span>
                  </div>
                  {ev.description && (
                    <p className="text-xs text-slate-600 mt-0.5">{ev.description}</p>
                  )}
                  {ev.location && (
                    <p className="text-[11px] font-medium text-[#0071e3] mt-0.5">
                      {ev.location}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
