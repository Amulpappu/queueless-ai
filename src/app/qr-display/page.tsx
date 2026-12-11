"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ArrowLeft, HeartPulse, KeyRound, Lock, RefreshCw } from "lucide-react";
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
      subtitle="Staff/Owner login required. Show only on the registered Rathinam Café tablet."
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
        color: { dark: "#1F2A44", light: "#FBF7F0" },
      });
      setQrImageUrl(url);
    } catch {
      setError("Network error refreshing QR.");
    }
  }, []);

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
    <div className="flex min-h-screen flex-col bg-[#1F2A44] text-[#FBF7F0]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADFCF]/20 px-6 py-4">
        <div className="flex items-center gap-3">
          <Link
            href="/staff"
            className="flex h-9 items-center gap-1.5 rounded-[8px] border border-[#EADFCF]/25 px-3 text-xs font-bold text-[#FBF7F0] hover:border-[#FBF7F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Staff
          </Link>
          <img
            src="/brand/QueueLess-Logo-Dark.png"
            alt="QueueLess AI"
            className="h-8 w-auto"
          />
          <span className="hidden text-xs text-[#EADFCF]/75 sm:inline">
            · {qrData?.deviceName || "Café Device"} ({user?.full_name})
          </span>
        </div>

        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#EADFCF]">
            <HeartPulse className="h-4 w-4 text-[#F28C28]" />
            {heartbeatOk ? "Heartbeat Active (60s)" : "Heartbeat Offline"}
          </span>
          <button
            onClick={logout}
            className="h-9 rounded-[8px] border border-[#EADFCF]/25 px-3 text-xs font-bold text-[#FBF7F0]"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-4 py-8">
        {error ? (
          <div className="rounded-[12px] border border-[#EADFCF]/30 bg-[#FBF7F0] p-6 text-center text-sm font-bold text-[#1F2A44]">
            {error}
          </div>
        ) : (
          <div className="w-full max-w-md rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-7 text-center text-[#1F2A44]">
            <h1 className="font-heading text-2xl text-[#1F2A44]">Scan to Unlock Ordering</h1>
            <p className="mt-1 text-sm text-[#5B6475]">
              ஆர்டர் செய்ய QR குறியீட்டை ஸ்கேன் செய்யவும்
            </p>

            <div className="mx-auto mt-5 flex h-72 w-72 items-center justify-center rounded-[12px] border-2 border-[#1F2A44] bg-[#FBF7F0] p-3">
              {qrImageUrl ? (
                <img src={qrImageUrl} alt="Rotating Café QR" className="h-full w-full" />
              ) : (
                <RefreshCw className="h-7 w-7 animate-spin text-[#5B6475]" />
              )}
            </div>

            <div className="mt-5">
              <div className="flex justify-between text-xs font-bold text-[#5B6475]">
                <span>Rotates every 60s (60s grace)</span>
                <span className="font-mono-code text-[#1F2A44]">{secondsLeft}s</span>
              </div>
              <div className="mt-1.5 h-2 w-full overflow-hidden rounded-[4px] bg-[#EADFCF]">
                <div
                  className="h-full bg-[#F28C28] transition-all duration-1000"
                  style={{ width: `${(secondsLeft / 60) * 100}%` }}
                />
              </div>
            </div>

            {/* Perforated ticket divider */}
            <div className="ticket-perf my-5" />

            <div>
              <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5B6475]">
                <KeyRound className="h-3.5 w-3.5 text-[#1F2A44]" /> 6-Digit Backup Code
              </div>
              <div className="mt-1 font-mono-code text-4xl font-extrabold tracking-[0.25em] text-[#1F2A44]">
                {qrData?.backupCode || "------"}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[#5B6475]">
              <Lock className="h-3.5 w-3.5" /> Server HMAC · Screenshots expire after 120s
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
