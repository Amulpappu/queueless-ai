"use client";

import React, { useState } from "react";
import { CheckCircle2, Clock, ShieldAlert, Smartphone, X } from "lucide-react";
import type { Order } from "@/types";

interface RazorpayCheckoutInfo {
  mode: "razorpay_test" | "demo_test";
  keyId: string;
  razorpayOrderId: string;
  amountPaise: number;
  currency: string;
  demoPaymentId: string;
  demoSignature: string;
}

interface RazorpayTestModalProps {
  open: boolean;
  order: Order | null;
  razorpay: RazorpayCheckoutInfo | null;
  onClose: () => void;
  onVerified: (order: Order) => Promise<void>;
}

export function RazorpayTestModal({
  open,
  order,
  razorpay,
  onClose,
  onVerified,
}: RazorpayTestModalProps) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "error" | "warn" | "ok"; text: string } | null>(
    null
  );

  if (!open || !order || !razorpay) return null;

  async function verifyPayment(opts?: { simulateDelayed?: boolean; tamperSignature?: boolean }) {
    if (!order || !razorpay) return;
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/orders/verify-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.id,
          razorpayOrderId: razorpay.razorpayOrderId,
          razorpayPaymentId: razorpay.demoPaymentId,
          razorpaySignature: opts?.tamperSignature
            ? "fake_screenshot_tampered_signature_0000"
            : razorpay.demoSignature,
          simulateDelayed: opts?.simulateDelayed || false,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "error", text: data.error || "Verification failed." });
      } else if (data.pending) {
        setMessage({
          type: "warn",
          text: data.message || "Payment pending — awaiting gateway confirmation.",
        });
        await onVerified(data.order);
      } else {
        setMessage({ type: "ok", text: "Payment verified by server!" });
        await onVerified(data.order);
        onClose();
      }
    } catch {
      setMessage({ type: "error", text: "Network error verifying payment." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center">
      <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-bold text-indigo-700">
              RAZORPAY TEST MODE · UPI
            </span>
            <h2 className="mt-1 text-lg font-bold text-stone-900">
              Pay ₹{order.total_amount}
            </h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-stone-100 text-stone-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 rounded-2xl bg-stone-50 p-3.5 text-sm">
          <div className="flex justify-between text-stone-600">
            <span>Order ID (Idempotent)</span>
            <span className="font-mono text-xs">{order.id}</span>
          </div>
          <div className="mt-1 flex justify-between text-stone-600">
            <span>Razorpay Order</span>
            <span className="font-mono text-xs">{razorpay.razorpayOrderId}</span>
          </div>
          <div className="mt-1 flex justify-between text-stone-600">
            <span>Stock Hold</span>
            <span className="font-semibold text-emerald-700">Reserved for 10 min</span>
          </div>
          <div className="mt-1 flex justify-between text-stone-600">
            <span>Session Timer</span>
            <span className="font-semibold text-indigo-700">Paused during payment</span>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => verifyPayment()}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 py-3.5 text-base font-bold text-white shadow-sm hover:bg-indigo-500 disabled:opacity-50"
        >
          <Smartphone className="h-5 w-5" />
          {busy ? "Verifying with Server..." : `Complete UPI Test Payment (₹${order.total_amount})`}
        </button>

        {/* Anti-cheat & edge-case demo triggers */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => verifyPayment({ simulateDelayed: true })}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            <Clock className="h-3.5 w-3.5" /> Simulate Delayed Bank
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => verifyPayment({ tamperSignature: true })}
            className="flex items-center justify-center gap-1.5 rounded-xl border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Test Fake Screenshot
          </button>
        </div>

        {message && (
          <div
            className={`mt-3 flex items-start gap-2 rounded-xl p-3 text-xs font-medium ${
              message.type === "error"
                ? "bg-red-50 text-red-700"
                : message.type === "warn"
                ? "bg-amber-50 text-amber-800"
                : "bg-emerald-50 text-emerald-700"
            }`}
          >
            {message.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <p className="mt-3 text-center text-[11px] text-stone-400">
          Kitchen ONLY receives your order after server-side HMAC signature confirmation.
        </p>
      </div>
    </div>
  );
}
