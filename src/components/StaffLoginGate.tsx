"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Lock, ShieldCheck, ArrowLeft, Delete } from "lucide-react";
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
      <div className="flex min-h-screen items-center justify-center bg-stone-950 text-stone-200">
        <div className="animate-pulse text-lg font-medium">Checking staff session...</div>
      </div>
    );
  }

  if (user && allowedRoles.includes(user.role)) {
    // Force first-login PIN change for newly seeded production staff accounts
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
        <div className="flex min-h-screen flex-col items-center justify-center bg-stone-950 px-4 py-8 text-stone-100">
          <form
            onSubmit={handlePinChange}
            className="w-full max-w-md space-y-4 rounded-3xl border border-stone-800 bg-stone-900 p-6 shadow-2xl"
          >
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300">
              <Lock className="h-3.5 w-3.5" /> First Login · PIN Change Required
            </span>
            <h1 className="text-2xl font-bold text-white">Set Your Personal 4-Digit PIN</h1>
            <p className="text-sm text-stone-400">
              Welcome, <strong>{user.full_name}</strong>. Replace your one-time temporary PIN with a private 4-digit PIN before continuing.
            </p>
            <div>
              <label className="block text-xs font-semibold text-stone-300">New 4-Digit PIN</label>
              <input
                required
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="mt-1 w-full rounded-2xl border border-stone-700 bg-stone-950 px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] text-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-300">Confirm New PIN</label>
              <input
                required
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ""))}
                placeholder="••••"
                className="mt-1 w-full rounded-2xl border border-stone-700 bg-stone-950 px-4 py-3 text-center font-mono text-2xl tracking-[0.5em] text-white focus:border-orange-500 focus:outline-none"
              />
            </div>
            {error && (
              <div className="rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-center text-sm text-red-200">
                {error}
              </div>
            )}
            <button
              type="submit"
              disabled={submitting || newPin.length !== 4 || confirmPin.length !== 4}
              className="w-full rounded-2xl bg-orange-600 py-3.5 text-sm font-bold text-white hover:bg-orange-500 disabled:opacity-50"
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
          `Logged in as ${data.user.role.toUpperCase()}, but this screen requires ${allowedRoles.join(" / ").toUpperCase()}.`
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-stone-950 px-4 py-8 text-stone-100">
      <div className="w-full max-w-md rounded-3xl border border-stone-800 bg-stone-900 p-6 shadow-2xl">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-stone-800 px-3 py-1.5 text-xs font-medium text-stone-300 hover:bg-stone-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Customer App
          </Link>
          <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/20 px-2.5 py-1 text-xs font-semibold text-orange-300">
            <Lock className="h-3.5 w-3.5" /> Staff PIN Required
          </span>
        </div>

        <h1 className="text-2xl font-bold text-white">{title}</h1>
        <p className="mt-1 text-sm text-stone-400">{subtitle}</p>

        {user && !allowedRoles.includes(user.role) && (
          <div className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
            Signed in as <strong>{user.full_name}</strong> ({user.role}). Sign in with an authorized staff PIN below or{" "}
            <button onClick={logout} className="underline">
              sign out
            </button>
            .
          </div>
        )}

        {/* 4-digit PIN dots */}
        <div className="my-6 flex justify-center gap-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className={`flex h-14 w-14 items-center justify-center rounded-2xl border-2 text-2xl font-bold transition ${
                pin.length > i
                  ? "border-orange-500 bg-orange-500/20 text-white"
                  : "border-stone-700 bg-stone-950 text-stone-600"
              }`}
            >
              {pin.length > i ? "•" : ""}
            </div>
          ))}
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/15 px-3 py-2 text-center text-sm text-red-200">
            {error}
          </div>
        )}

        {/* Large Touch Keypad */}
        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => pressDigit(d)}
              className="h-14 rounded-2xl bg-stone-800 text-xl font-bold text-white active:scale-95 hover:bg-stone-700"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setPin("")}
            className="h-14 rounded-2xl bg-stone-800/60 text-xs font-semibold text-stone-400 hover:bg-stone-800"
          >
            CLEAR
          </button>
          <button
            type="button"
            onClick={() => pressDigit("0")}
            className="h-14 rounded-2xl bg-stone-800 text-xl font-bold text-white active:scale-95 hover:bg-stone-700"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            className="flex h-14 items-center justify-center rounded-2xl bg-stone-800/60 text-stone-300 hover:bg-stone-800"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-4 text-center text-xs text-stone-500">
          Auto-logout after 30 min idle · All actions logged to audit_log
        </p>

        {demoMode && (
          <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
              <ShieldCheck className="h-4 w-4" /> Demo Mode PINs
            </div>
            <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-xs text-stone-300">
              <span>Counter: <strong>1111</strong></span>
              <span>Cook: <strong>2222</strong></span>
              <span>Service: <strong>3333</strong></span>
              <span>Owner: <strong>9999</strong></span>
            </div>
            <button
              type="button"
              onClick={() => demoSwitchRole(defaultDemoRole)}
              className="mt-3 w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
            >
              Instant Demo Sign-In ({defaultDemoRole.toUpperCase()})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
