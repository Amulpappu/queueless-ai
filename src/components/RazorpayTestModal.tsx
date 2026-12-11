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
        setMessage({ type: "ok", text: "Payment verified by server." });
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
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-[#1F2A44]/60 p-3 sm:items-center">
      <div className="w-full max-w-md rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-5 text-[#1F2A44]">
        <div className="flex items-center justify-between border-b border-[#EADFCF] pb-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6475]">
              Razorpay Test Mode · UPI
            </div>
            <h2 className="font-heading text-2xl text-[#1F2A44]">Pay ₹{order.total_amount}</h2>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-white text-[#5B6475]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-1.5 rounded-[8px] border border-[#EADFCF] bg-white p-3.5 text-xs">
          <div className="flex justify-between">
            <span className="text-[#5B6475]">Order ID (Idempotent)</span>
            <span className="font-mono-code font-bold">{order.id}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5B6475]">Razorpay Order</span>
            <span className="font-mono-code font-bold">{razorpay.razorpayOrderId}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5B6475]">Stock Hold</span>
            <span className="font-bold text-[#1F2A44]">Reserved 10 min</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#5B6475]">Session Timer</span>
            <span className="font-bold text-[#1F2A44]">Paused during payment</span>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => verifyPayment()}
          className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-50"
        >
          <Smartphone className="h-4 w-4" />
          {busy ? "Verifying with Server..." : `Complete UPI Test Payment (₹${order.total_amount})`}
        </button>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => verifyPayment({ simulateDelayed: true })}
            className="flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44] hover:border-[#1F2A44]"
          >
            <Clock className="h-3.5 w-3.5" /> Delayed Bank
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => verifyPayment({ tamperSignature: true })}
            className="flex h-10 items-center justify-center gap-1.5 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44] hover:border-[#1F2A44]"
          >
            <ShieldAlert className="h-3.5 w-3.5" /> Fake Screenshot
          </button>
        </div>

        {message && (
          <div className="mt-3 flex items-start gap-2 rounded-[8px] border border-[#1F2A44] bg-white p-3 text-xs font-bold text-[#1F2A44]">
            {message.type === "ok" ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1F2A44]" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#F28C28]" />
            )}
            <span>{message.text}</span>
          </div>
        )}

        <p className="mt-3 text-center text-[11px] text-[#5B6475]">
          Kitchen only receives your order after server HMAC verification.
        </p>
      </div>
    </div>
  );
}
