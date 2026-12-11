"use client";

import React, { useState } from "react";
import { GraduationCap, Mail, ShieldCheck, X } from "lucide-react";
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-stone-900">{copy.signIn}</h2>
              <p className="text-xs text-stone-500">One account per roll number</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-stone-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {step === "request" ? (
          <form onSubmit={handleSendOtp} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-stone-600">
                {copy.rollNumber} (e.g. RTC2026BCY077)
              </label>
              <input
                required
                value={rollNumber}
                onChange={(e) => setRollNumber(e.target.value.toUpperCase())}
                placeholder="RTC2026BCY077"
                className="mt-1 w-full rounded-2xl border border-stone-300 px-3.5 py-3 font-mono text-sm uppercase focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600">
                {copy.emailAddress} (any email works)
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="student@gmail.com"
                className="mt-1 w-full rounded-2xl border border-stone-300 px-3.5 py-3 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600">
                Full Name (for first-time students)
              </label>
              <input
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Karthik Subramanian"
                className="mt-1 w-full rounded-2xl border border-stone-300 px-3.5 py-3 text-sm focus:border-orange-500 focus:outline-none"
              />
            </div>
            {error && <p className="rounded-xl bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-sm font-bold text-white hover:bg-orange-500 disabled:opacity-50"
            >
              <Mail className="h-4 w-4" /> {busy ? "Sending..." : copy.sendOtp}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOtp} className="mt-4 space-y-3">
            {demoOtpHint && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                Demo Mode OTP: <strong className="font-mono text-sm">{demoOtpHint}</strong>
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-stone-600">
                Enter 6-digit OTP sent to {email}
              </label>
              <input
                required
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="mt-1 w-full rounded-2xl border border-stone-300 px-4 py-3.5 text-center font-mono text-xl font-bold tracking-[0.4em] focus:border-orange-500 focus:outline-none"
              />
            </div>
            {error && <p className="rounded-xl bg-red-50 p-2.5 text-xs text-red-700">{error}</p>}
            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="w-full rounded-2xl bg-orange-600 py-3.5 text-sm font-bold text-white hover:bg-orange-500 disabled:opacity-50"
            >
              {busy ? "Verifying..." : copy.verifyOtp}
            </button>
            <button
              type="button"
              onClick={() => setStep("request")}
              className="w-full py-2 text-xs font-medium text-stone-500 hover:text-stone-700"
            >
              Change roll number or email
            </button>
          </form>
        )}

        {demoMode && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
              <ShieldCheck className="h-4 w-4" /> Demo Mode — Skip OTP
            </div>
            <button
              type="button"
              onClick={async () => {
                await demoSwitchRole("customer");
                onClose();
              }}
              className="mt-2 w-full rounded-xl bg-emerald-600 py-2.5 text-xs font-bold text-white hover:bg-emerald-500"
            >
              Instant Sign-In as Karthik (RTC2026BCY077)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
