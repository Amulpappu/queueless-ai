"use client";

import React, { useState } from "react";
import { Mail, ShieldCheck, X } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { t } from "@/lib/i18n";

interface CustomerLoginModalProps {
  open: boolean;
  onClose: () => void;
}

export function CustomerLoginModal({ open, onClose }: CustomerLoginModalProps) {
  const { lang, demoMode, refreshAuth, demoSwitchRole } = useApp();
  const copy = t(lang);
  const [step, setStep] = useState<"request" | "verify">("request");
  const [rollNumber, setRollNumber] = useState("");
  const [email, setEmail] = useState("");
  const [fullName, setFullName] = useState("");
  const [otp, setOtp] = useState("");
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          rollNumber,
          email,
          fullName: fullName || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not send OTP.");
      } else {
        setDemoOtpHint(data.demoOtp || null);
        setStep("verify");
      }
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          rollNumber,
          email,
          otp,
          fullName: fullName || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid OTP.");
      } else {
        await refreshAuth();
        onClose();
      }
    } catch {
      setError("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F2A44]/60 p-3 sm:items-center">
      <div className="w-full max-w-md rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-5 text-[#1F2A44]">
        <div className="flex items-center justify-between border-b border-[#EADFCF] pb-3">
          <div className="flex items-center gap-2.5">
            <img src="/brand/QueueLess-Icon.svg" alt="" className="h-9 w-9" />
            <div>
              <h2 className="font-heading text-lg text-[#1F2A44]">{copy.signIn}</h2>
              <p className="text-xs text-[#5B6475]">One account per roll number</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-white text-[#5B6475]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {step === "request" ? (
          <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-bold text-[#1F2A44]">
                {copy.rollNumber} (e.g. RTC2026BCY077)
              </label>
              <input
                required
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
                placeholder="RTC2026BCY077"
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-white px-3.5 py-2.5 font-mono-code text-sm uppercase focus:border-[#1F2A44] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F2A44]">
                {copy.emailAddress}
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@gmail.com"
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-white px-3.5 py-2.5 text-sm focus:border-[#1F2A44] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F2A44]">
                Full Name (first-time students)
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Karthik Subramanian"
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-white px-3.5 py-2.5 text-sm focus:border-[#1F2A44] focus:outline-none"
              />
            </div>
            {error && (
              <p className="rounded-[8px] border border-[#1F2A44] bg-white p-2.5 text-xs font-bold text-[#1F2A44]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-50"
            >
              <Mail className="h-4 w-4" /> {busy ? "Sending..." : copy.sendOtp}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
            {demoOtpHint && (
              <div className="rounded-[8px] border border-[#EADFCF] bg-white p-3 text-xs text-[#1F2A44]">
                Demo Mode OTP: <strong className="font-mono-code text-sm">{demoOtpHint}</strong>
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-[#1F2A44]">
                Enter 6-digit OTP sent to {email}
              </label>
              <input
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-white px-4 py-3 text-center font-mono-code text-xl font-bold tracking-[0.4em] focus:border-[#1F2A44] focus:outline-none"
              />
            </div>
            {error && (
              <p className="rounded-[8px] border border-[#1F2A44] bg-white p-2.5 text-xs font-bold text-[#1F2A44]">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="h-11 w-full rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-50"
            >
              {busy ? "Verifying..." : copy.verifyOtp}
            </button>
            <button
              type="button"
              onClick={() => setStep("request")}
              className="w-full py-1.5 text-xs font-bold text-[#5B6475] hover:text-[#1F2A44]"
            >
              Change roll number or email
            </button>
          </form>
        )}

        {demoMode && (
          <div className="mt-4 rounded-[12px] border border-[#EADFCF] bg-white p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F2A44]">
              <ShieldCheck className="h-4 w-4 text-[#F28C28]" /> Demo Mode — Skip OTP
            </div>
            <button
              type="button"
              onClick={async () => {
                await demoSwitchRole("customer");
                onClose();
              }}
              className="mt-2 h-10 w-full rounded-[8px] bg-[#1F2A44] text-xs font-bold text-[#FBF7F0] hover:opacity-95"
            >
              Sign in as Karthik (RTC2026BCY077)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
