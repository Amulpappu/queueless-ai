"use client";

import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, KeyRound, MapPin, ShieldAlert, X, CheckCircle2 } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { t } from "@/lib/i18n";

interface QrScannerModalProps {
  open: boolean;
  initialQrCode?: string | null;
  cafeLat: number;
  cafeLng: number;
  onClose: () => void;
  onUnlocked: () => Promise<void>;
}

export function QrScannerModal({
  open,
  initialQrCode,
  cafeLat,
  cafeLng,
  onClose,
  onUnlocked,
}: QrScannerModalProps) {
  const { lang, demoMode } = useApp();
  const copy = t(lang);
  const [tab, setTab] = useState<"camera" | "code">("code");
  const [codeInput, setCodeInput] = useState(initialQrCode || "");
  const [geo, setGeo] = useState<{ lat: number | null; lng: number | null; status: string }>({
    lat: null,
    lng: null,
    status: "Checking location...",
  });
  const [simulateOutside, setSimulateOutside] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (initialQrCode) setCodeInput(initialQrCode);
  }, [initialQrCode]);

  // Request optional browser geolocation (if denied, don't block; QR check still applies)
  useEffect(() => {
    if (!open) return;
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGeo({ lat: null, lng: null, status: "Location unavailable (QR check still active)" });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGeo({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          status: "Location detected",
        });
      },
      () => {
        setGeo({
          lat: null,
          lng: null,
          status: "Location denied (allowed — QR proof still enforced)",
        });
      },
      { enableHighAccuracy: true, timeout: 4000 }
    );
  }, [open]);

  // Camera QR scanning loop
  useEffect(() => {
    if (!open || tab !== "camera") return;

    let cancelled = false;
    async function startCam() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (cancelled) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const scanFrame = () => {
          if (cancelled || !videoRef.current || !canvasRef.current) return;
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (video.readyState === video.HAVE_ENOUGH_DATA) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext("2d");
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const qr = jsQR(imgData.data, imgData.width, imgData.height);
              if (qr?.data) {
                setCodeInput(qr.data);
                submitUnlock(qr.data);
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch {
        setError("Camera access unavailable. Use the 6-digit backup code from the counter.");
        setTab("code");
      }
    }

    startCam();
    return () => {
      cancelled = true;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((tr) => tr.stop());
        streamRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, tab]);

  if (!open) return null;

  async function submitUnlock(overrideCode?: string) {
    const raw = (overrideCode ?? codeInput).trim();
    if (!raw) {
      setError("Enter the 6-digit backup code or scan the café QR.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      // In Demo Mode, if user isn't physically at Rathinam campus, we send null unless testing outside-café
      const sendLat = simulateOutside ? cafeLat + 0.005 : geo.lat;
      const sendLng = simulateOutside ? cafeLng + 0.005 : geo.lng;

      const res = await fetch("/api/qr/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: raw,
          lat: demoMode && !simulateOutside ? cafeLat : sendLat,
          lng: demoMode && !simulateOutside ? cafeLng : sendLng,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(lang === "ta" && data.error_ta ? data.error_ta : data.error || "Unlock failed.");
      } else {
        await onUnlocked();
        onClose();
      }
    } catch {
      setError("Network error while verifying café QR.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-stone-900">{copy.scanToOrder}</h2>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-1.5 text-sm text-stone-600">{copy.scanQrDesc}</p>

        {/* Mode tabs */}
        <div className="mt-4 grid grid-cols-2 gap-2 rounded-2xl bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setTab("camera")}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
              tab === "camera" ? "bg-white text-orange-600 shadow-sm" : "text-stone-600"
            }`}
          >
            <Camera className="h-4 w-4" /> Scan QR
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold transition ${
              tab === "code" ? "bg-white text-orange-600 shadow-sm" : "text-stone-600"
            }`}
          >
            <KeyRound className="h-4 w-4" /> 6-Digit / Paste QR
          </button>
        </div>

        {tab === "camera" ? (
          <div className="mt-4 overflow-hidden rounded-2xl bg-stone-950">
            <video ref={videoRef} className="h-60 w-full object-cover" playsInline muted />
            <canvas ref={canvasRef} className="hidden" />
            <p className="py-2 text-center text-xs text-stone-300">
              Point camera at the rotating QR screen at Rathinam Café
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-xs font-semibold uppercase tracking-wide text-stone-500">
              {copy.backupCode} or QR Payload
            </label>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="e.g. 482910 or QLAI-..."
              className="w-full rounded-2xl border border-stone-300 px-4 py-3.5 text-center font-mono text-lg font-bold tracking-widest text-stone-900 focus:border-orange-500 focus:outline-none"
            />
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitUnlock()}
              className="w-full rounded-2xl bg-orange-600 py-3.5 text-base font-bold text-white shadow-sm hover:bg-orange-500 disabled:opacity-50"
            >
              {submitting ? "Verifying..." : copy.unlockOrderMode}
            </button>
          </div>
        )}

        {/* Geolocation status */}
        <div className="mt-3 flex items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
          <MapPin className="h-4 w-4 shrink-0 text-orange-500" />
          <span>{demoMode && !simulateOutside ? "Demo Mode: Simulated at Rathinam Café (0m)" : geo.status}</span>
        </div>

        {/* Cheat-case tester in Demo Mode */}
        {demoMode && (
          <div className="mt-3 rounded-2xl border border-stone-200 bg-stone-50 p-3 text-xs">
            <div className="font-semibold text-stone-700">Security / Anti-Cheat Demo Controls:</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSimulateOutside((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 font-semibold ${
                  simulateOutside
                    ? "bg-red-100 text-red-700"
                    : "bg-white text-stone-700 ring-1 ring-stone-200"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {simulateOutside ? "GPS: 550m Away (ON)" : "Simulate Outside Café"}
              </button>
              <button
                type="button"
                onClick={() => submitUnlock("QLAI-10000-expiredoldphoto00000000000000000000")}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 font-semibold text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
              >
                Test Old QR Photo
              </button>
            </div>
            <p className="mt-2 text-[11px] text-stone-500">
              Tip: Open <code className="font-mono">/qr-display</code> or <code className="font-mono">/counter</code> in another tab to read the live 6-digit backup code!
            </p>
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="mt-3 flex items-center gap-1.5 text-[11px] text-stone-400">
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          10-min single-order session · Max 5 attempts/min · Revoked right after payment
        </div>
      </div>
    </div>
  );
}
