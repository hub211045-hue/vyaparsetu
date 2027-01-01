"use client";

import React, { useEffect, useRef, useState } from "react";
import { ScanBarcode, Camera, Search } from "lucide-react";
import { Modal } from "./ui";

interface BarcodeScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manualCode, setManualCode] = useState("");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let timer: number | null = null;

    async function startCamera() {
      setCameraError(null);
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera API unavailable here. Type or paste barcode / SKU below.");
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraActive(true);
        }

        const BD = (
          window as unknown as {
            BarcodeDetector?: new (opts?: { formats?: string[] }) => BarcodeDetectorLike;
          }
        ).BarcodeDetector;
        if (!BD) {
          setCameraError(
            "Live auto-decode is supported on Chrome/Android. Type barcode digits below on this browser."
          );
          return;
        }

        const detector = new BD({
          formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "qr_code"],
        });

        const scanFrame = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            if (videoRef.current.readyState >= 2) {
              const results = await detector.detect(videoRef.current);
              const hit = results.find((r) => r.rawValue)?.rawValue?.trim();
              if (hit) {
                onDetected(hit);
                onClose();
                return;
              }
            }
          } catch {
            // ignore transient frame error
          }
          timer = window.setTimeout(scanFrame, 350);
        };
        timer = window.setTimeout(scanFrame, 450);
      } catch {
        setCameraError("Camera permission denied or no camera detected. Enter barcode below.");
      }
    }

    startCamera();

    return () => {
      cancelled = true;
      setCameraActive(false);
      if (timer) window.clearTimeout(timer);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open, onClose, onDetected]);

  function submitManual(e: React.FormEvent) {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    onDetected(clean);
    setManualCode("");
    onClose();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Product Barcode / EAN / SKU"
      subtitle="Point camera at wholesale carton barcode or enter code manually"
    >
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 aspect-video flex items-center justify-center">
          <video
            ref={videoRef}
            muted
            playsInline
            className="h-full w-full object-cover"
          />
          {!cameraActive && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-slate-300 text-xs p-4 text-center">
              <Camera className="h-7 w-7 text-slate-400" />
              <span>{cameraError || "Starting scanner camera..."}</span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-x-10 top-1/2 -translate-y-1/2 h-0.5 bg-emerald-400/80 shadow-[0_0_8px_#34d399]" />
        </div>

        {cameraError && cameraActive && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
            {cameraError}
          </p>
        )}

        <form onSubmit={submitManual} className="flex gap-2">
          <div className="relative flex-1">
            <ScanBarcode className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Enter EAN-13 barcode or SKU (e.g. 8901491101837)"
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm font-mono focus:border-[#0071e3] focus:outline-hidden"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071e3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#005bb5]"
          >
            <Search className="h-3.5 w-3.5" />
            Find SKU
          </button>
        </form>
      </div>
    </Modal>
  );
}
