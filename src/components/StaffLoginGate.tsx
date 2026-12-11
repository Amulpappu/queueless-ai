"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Delete, Lock, ShieldCheck } from "lucide-react";
import { useApp } from "@/components/AppContext";
import type { UserRole } from "@/types";

interface StaffLoginGateProps {
  allowedRoles: UserRole[];
  title: string;
  subtitle: string;
  defaultDemoRole: UserRole;
  children: React.ReactNode;
}

export function StaffLoginGate({
  allowedRoles,
  title,
  subtitle,
  defaultDemoRole,
  children,
}: StaffLoginGateProps) {
  const { user, loadingAuth, demoMode, refreshAuth, demoSwitchRole, logout } = useApp();
  const [pin, setPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loadingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#1F2A44] text-[#FBF7F0]">
        <div className="text-base font-bold">Checking staff session...</div>
      </div>
    );
  }

  if (user && allowedRoles.includes(user.role)) {
    if (user.must_change_pin) {
      async function handlePinChange(e: React.FormEvent) {
        e.preventDefault();
        setError(null);
        if (!/^\d{4}$/.test(newPin)) {
          setError("New PIN must be exactly 4 digits.");
          return;
        }
        if (newPin !== confirmPin) {
          setError("PINs do not match.");
          return;
        }
        setSubmitting(true);
        try {
          const res = await fetch("/api/auth/change-pin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ newPin }),
          });
          const data = await res.json();
          if (!res.ok) {
            setError(data.error || "Could not update PIN.");
          } else {
            setNewPin("");
            setConfirmPin("");
            await refreshAuth();
          }
        } catch {
          setError("Network error. Please retry.");
        } finally {
          setSubmitting(false);
        }
      }

      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#1F2A44] px-4 py-8 text-[#FBF7F0]">
          <form
            onSubmit={handlePinChange}
            className="w-full max-w-md space-y-4 rounded-[12px] border border-[#EADFCF]/25 bg-[#FBF7F0] p-6 text-[#1F2A44]"
          >
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5B6475]">
              <Lock className="h-3.5 w-3.5" /> First Login · PIN Change Required
            </div>
            <h1 className="font-heading text-2xl">Set Your Personal 4-Digit PIN</h1>
            <p className="text-sm text-[#5B6475]">
              Welcome, <strong>{user.full_name}</strong>. Replace your one-time temporary PIN before continuing.
            </p>
            <div>
              <label className="block text-xs font-bold text-[#1F2A44]">New 4-Digit PIN</label>
              <input
                required
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-white px-4 py-3 text-center font-mono-code text-2xl tracking-[0.5em] text-[#1F2A44] focus:border-[#1F2A44] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F2A44]">Confirm New PIN</label>
              <input
                required
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-white px-4 py-3 text-center font-mono-code text-2xl tracking-[0.5em] text-[#1F2A44] focus:border-[#1F2A44] focus:outline-none"
              />
            </div>
            {error && (
              <div className="rounded-[8px] border border-[#1F2A44] bg-white px-3 py-2 text-center text-xs font-bold text-[#1F2A44]">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting || newPin.length !== 4 || confirmPin.length !== 4}
              className="h-12 w-full rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-50"
            >
              {submitting ? "Saving PIN..." : "Save PIN & Continue"}
            </button>
          </form>
        </div>
      );
    }

    return <>{children}</>;
  }

  async function handlePinSubmit(enteredPin: string) {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/staff-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: enteredPin }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid PIN");
        setPin("");
      } else if (!allowedRoles.includes(data.user.role)) {
        setError(
          `Signed in as ${data.user.role.toUpperCase()}, but this screen requires ${allowedRoles.join(" / ").toUpperCase()}.`
        );
        setPin("");
      } else {
        await refreshAuth();
      }
    } catch {
      setError("Network error. Please retry.");
    } finally {
      setSubmitting(false);
    }
  }

  function pressDigit(d: string) {
    if (pin.length >= 4 || submitting) return;
    const next = pin + d;
    setPin(next);
    if (next.length === 4) {
      handlePinSubmit(next);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#1F2A44] px-4 py-8 text-[#FBF7F0]">
      <div className="mb-5">
        <img
          src="/brand/QueueLess-Logo-Dark.png"
          alt="QueueLess AI"
          className="h-9 w-auto"
        />
      </div>

      <div className="w-full max-w-md rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-6 text-[#1F2A44]">
        <div className="mb-4 flex items-center justify-between">
          <Link
            href="/staff"
            className="inline-flex h-9 items-center gap-1.5 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44] hover:border-[#1F2A44]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Staff Hub
          </Link>
          <span className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#5B6475]">
            <Lock className="h-3.5 w-3.5" /> Staff PIN
          </span>
        </div>

        <h1 className="font-heading text-2xl text-[#1F2A44]">{title}</h1>
        <p className="mt-1 text-sm text-[#5B6475]">{subtitle}</p>

        {user && !allowedRoles.includes(user.role) && (
          <div className="mt-3 rounded-[8px] border border-[#EADFCF] bg-white p-3 text-xs text-[#1F2A44]">
            Signed in as <strong>{user.full_name}</strong> ({user.role}). Enter an authorized PIN below or{" "}
            <button onClick={logout} className="font-bold underline">
              sign out
            </button>
            .
          </div>
        )}

        {/* 4-digit PIN boxes */}
        <div className="my-5 flex justify-center gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`flex h-14 w-14 items-center justify-center rounded-[8px] border-2 font-mono-code text-2xl font-bold ${
                pin.length > i
                  ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                  : "border-[#EADFCF] bg-white text-[#5B6475]"
              }`}
            >
              {pin.length > i ? "•" : ""}
            </div>
          ))}
        </div>

        {error && (
          <div className="mb-4 rounded-[8px] border border-[#1F2A44] bg-white px-3 py-2 text-center text-xs font-bold text-[#1F2A44]">
            {error}
          </div>
        )}

        {/* Large Touch Keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressDigit(d)}
              className="h-13 rounded-[8px] border border-[#EADFCF] bg-white font-heading text-xl text-[#1F2A44] hover:border-[#1F2A44] active:scale-95"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin("")}
            className="h-13 rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] text-xs font-bold text-[#5B6475] hover:border-[#1F2A44]"
          >
            CLEAR
          </button>
          <button
            type="button"
            onClick={() => pressDigit("0")}
            className="h-13 rounded-[8px] border border-[#EADFCF] bg-white font-heading text-xl text-[#1F2A44] hover:border-[#1F2A44] active:scale-95"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="flex h-13 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] text-[#1F2A44] hover:border-[#1F2A44]"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-center text-[11px] text-[#5B6475]">
          30-min idle auto-logout · All actions recorded in audit_log
        </p>

        {demoMode && (
          <div className="mt-4 rounded-[12px] border border-[#EADFCF] bg-white p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-[#1F2A44]">
              <ShieldCheck className="h-4 w-4 text-[#F28C28]" /> Demo Mode PINs
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono-code text-xs text-[#5B6475]">
              <span>Counter: <strong className="text-[#1F2A44]">1111</strong></span>
              <span>Cook: <strong className="text-[#1F2A44]">2222</strong></span>
              <span>Service: <strong className="text-[#1F2A44]">3333</strong></span>
              <span>Owner: <strong className="text-[#1F2A44]">9999</strong></span>
            </div>
            <button
              type="button"
              onClick={() => demoSwitchRole(defaultDemoRole)}
              className="mt-3 h-10 w-full rounded-[8px] bg-[#F28C28] text-xs font-extrabold text-[#1F2A44] hover:opacity-95"
            >
              Demo Sign-In ({defaultDemoRole.toUpperCase()})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
