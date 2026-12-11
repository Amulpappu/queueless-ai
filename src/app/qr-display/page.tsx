"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft, HeartPulse, KeyRound, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { StaffLoginGate } from "@/components/StaffLoginGate";
import { useApp } from "@/components/AppContext";

interface QrPayload {
  qrCode: string;
  scanUrl: string;
  backupCode: string;
  secondsRemaining: number;
  deviceName: string;
  registeredDeviceToken: string;
}

export default function QrDisplayPage() {
  return (
    <StaffLoginGate
      allowedRoles={["owner", "counter", "cook", "service"]}
      title="Café Rotating QR Display"
      subtitle="Staff/Owner login required. Only show this screen on the registered Rathinam Café tablet."
      defaultDemoRole="counter"
    >
      <QrDisplayInner />
    </StaffLoginGate>
  );
}

function QrDisplayInner() {
  const { user, logout } = useApp();
  const [qrData, setQrData] = useState<QrPayload | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string>("");
  const [secondsLeft, setSecondsLeft] = useState(60);
  const [heartbeatOk, setHeartbeatOk] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchQr = useCallback(async () => {
    try {
      const res = await fetch("/api/qr/current", { cache: "no-store" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Unable to fetch live QR.");
        return;
      }
      const data: QrPayload = await res.json();
      setQrData(data);
      setSecondsLeft(data.secondsRemaining);
      setError(null);

      const url = await QRCode.toDataURL(data.scanUrl || data.qrCode, {
        width: 340,
        margin: 2,
        color: { dark: "#1c1917", light: "#ffffff" },
      });
      setQrImageUrl(url);
    } catch {
      setError("Network error refreshing QR.");
    }
  }, []);

  // Send 60-second café device heartbeat
  const sendHeartbeat = useCallback(async () => {
    try {
      const res = await fetch("/api/heartbeat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      setHeartbeatOk(res.ok);
    } catch {
      setHeartbeatOk(false);
    }
  }, []);

  useEffect(() => {
    fetchQr();
    sendHeartbeat();
    const hb = setInterval(sendHeartbeat, 60_000);
    return () => clearInterval(hb);
  }, [fetchQr, sendHeartbeat]);

  useEffect(() => {
    const tick = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          fetchQr();
          return 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [fetchQr]);

  return (
    <div className="flex min-h-screen flex-col bg-stone-950 text-white">
      <header className="flex items-center justify-between border-b border-stone-800 px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1.5 rounded-full bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-300 hover:bg-stone-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> App
          </Link>
          <div>
            <h1 className="text-lg font-extrabold">QueueLess AI · Live Café QR</h1>
            <p className="text-xs text-stone-400">
              {qrData?.deviceName || "Registered Café Device"} · Signed in: {user?.full_name}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              heartbeatOk ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
            }`}
          >
            <HeartPulse className="h-3.5 w-3.5" />
            {heartbeatOk ? "Heartbeat Active (60s)" : "Heartbeat Offline"}
          </span>
          <button
            onClick={logout}
            className="rounded-full bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-300 hover:bg-stone-700"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8">
        {error ? (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/15 p-6 text-center text-red-200">
            {error}
          </div>
        ) : (
          <div className="w-full max-w-lg rounded-3xl border border-stone-800 bg-stone-900 p-8 text-center shadow-2xl">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-3 py-1 text-xs font-bold text-orange-300">
              <ShieldCheck className="h-4 w-4" /> Rotates every 60s · 60s grace window
            </div>

            <h2 className="mt-3 text-2xl font-black">Scan to Unlock Ordering</h2>
            <p className="mt-1 text-sm text-stone-400">
              ஆர்டர் செய்ய QR குறியீட்டை ஸ்கேன் செய்யவும்
            </p>

            <div className="mx-auto mt-6 flex h-80 w-80 items-center justify-center rounded-3xl bg-white p-4 shadow-lg">
              {qrImageUrl ? (
                <img src={qrImageUrl} alt="Rotating Café QR" className="h-full w-full" />
              ) : (
                <RefreshCw className="h-8 w-8 animate-spin text-stone-400" />
              )}
            </div>

            {/* Countdown progress bar */}
            <div className="mt-5">
              <div className="flex justify-between text-xs font-semibold text-stone-400">
                <span>Next rotation in</span>
                <span className="font-mono text-orange-400">{secondsLeft}s</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-stone-800">
                <div
                  className="h-full rounded-full bg-orange-500 transition-all duration-1000"
                  style={{ width: `${(secondsLeft / 60) * 100}%` }}
                />
              </div>
            </div>

            {/* 6-digit Backup Code */}
            <div className="mt-6 rounded-2xl border border-stone-700 bg-stone-950 p-4">
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-400">
                <KeyRound className="h-3.5 w-3.5 text-orange-400" /> 6-Digit Backup Code (Broken Camera)
              </div>
              <div className="mt-1 font-mono text-4xl font-black tracking-[0.25em] text-amber-400">
                {qrData?.backupCode || "------"}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-stone-500">
              <Lock className="h-3.5 w-3.5" /> HMAC secret never leaves the server · Screenshots expire after 120s
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
