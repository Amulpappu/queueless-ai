"use client";

import React, { useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Camera, KeyRound, MapPin, ShieldAlert, X } from "lucide-react";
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F2A44]/60 p-3 sm:items-center">
      <div className="w-full max-w-md rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-5 text-[#1F2A44]">
        <div className="flex items-center justify-between border-b border-[#EADFCF] pb-3">
          <h2 className="font-heading text-lg text-[#1F2A44]">{copy.scanToOrder}</h2>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-white text-[#5B6475]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs text-[#5B6475]">{copy.scanQrDesc}</p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setTab("camera")}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[8px] border text-xs font-bold ${
              tab === "camera"
                ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                : "border-[#EADFCF] bg-white text-[#5B6475]"
            }`}
          >
            <Camera className="h-4 w-4" /> Scan QR
          </button>
          <button
            type="button"
            onClick={() => setTab("code")}
            className={`flex h-10 items-center justify-center gap-1.5 rounded-[8px] border text-xs font-bold ${
              tab === "code"
                ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                : "border-[#EADFCF] bg-white text-[#5B6475]"
            }`}
          >
            <KeyRound className="h-4 w-4" /> 6-Digit / Paste QR
          </button>
        </div>

        {tab === "camera" ? (
          <div className="mt-4 overflow-hidden rounded-[12px] bg-[#1F2A44]">
            <video ref={videoRef} className="h-56 w-full object-cover" playsInline muted />
            <canvas ref={canvasRef} className="hidden" />
            <p className="py-2 text-center text-xs text-[#EADFCF]">
              Point camera at the rotating QR screen at Rathinam Café
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-3">
            <label className="block text-xs font-bold uppercase tracking-wide text-[#5B6475]">
              {copy.backupCode} or QR Payload
            </label>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="e.g. 482910"
              className="w-full rounded-[8px] border border-[#EADFCF] bg-white px-4 py-3 text-center font-mono-code text-lg font-bold tracking-widest text-[#1F2A44] focus:border-[#1F2A44] focus:outline-none"
            />
            <button
              type="button"
              disabled={submitting}
              onClick={() => submitUnlock()}
              className="h-12 w-full rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? "Verifying..." : copy.unlockOrderMode}
            </button>
          </div>
        )}

        <div className="mt-3 flex items-center gap-2 rounded-[8px] border border-[#EADFCF] bg-white px-3 py-2 text-xs text-[#5B6475]">
          <MapPin className="h-4 w-4 shrink-0 text-[#1F2A44]" />
          <span>
            {demoMode && !simulateOutside
              ? "Demo Mode: Simulated at Rathinam Café (0m)"
              : geo.status}
          </span>
        </div>

        {demoMode && (
          <div className="mt-3 rounded-[12px] border border-[#EADFCF] bg-white p-3 text-xs">
            <div className="font-bold text-[#1F2A44]">Anti-Cheat Demo Controls</div>
            <div className="mt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSimulateOutside((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-[8px] border px-2.5 py-1.5 font-bold ${
                  simulateOutside
                    ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                    : "border-[#EADFCF] bg-[#FBF7F0] text-[#1F2A44]"
                }`}
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                {simulateOutside ? "GPS: 550m Away (ON)" : "Simulate Outside Café"}
              </button>
              <button
                type="button"
                onClick={() => submitUnlock("QLAI-10000-expiredoldphoto00000000000000000000")}
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-2.5 py-1.5 font-bold text-[#1F2A44]"
              >
                Test Old QR Photo
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[#5B6475]">
              Open <span className="font-mono-code">/staff</span> in another tab to read the live 6-digit code.
            </p>
          </div>
        )}

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-[8px] border border-[#1F2A44] bg-white p-3 text-xs font-bold text-[#1F2A44]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#F28C28]" />
            <span>{error}</span>
          </div>
        )}

        <p className="mt-3 text-[11px] text-[#5B6475]">
          10-min single-order session · Max 5 attempts/min · Revoked right after payment
        </p>
      </div>
    </div>
  );
}
