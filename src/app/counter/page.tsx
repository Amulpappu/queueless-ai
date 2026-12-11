"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  KeyRound,
  Minus,
  Plus,
  Printer,
  Search,
  Wifi,
  WifiOff,
} from "lucide-react";
import { StaffLoginGate } from "@/components/StaffLoginGate";
import { useApp } from "@/components/AppContext";
import type { MenuItem, Order } from "@/types";

const OFFLINE_CASH_KEY = "qlai_counter_offline_cash_orders";

export default function CounterPage() {
  return (
    <StaffLoginGate
      allowedRoles={["counter", "owner"]}
      title="Counter POS (Cash + Pickup)"
      subtitle="Accept cash orders (collect cash FIRST), verify pickup codes, and share the live 6-digit backup code."
      defaultDemoRole="counter"
    >
      <CounterInner />
    </StaffLoginGate>
  );
}

function CounterInner() {
  const { user, logout } = useApp();
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [backupCode, setBackupCode] = useState("------");
  const [backupSec, setBackupSec] = useState(60);
  const [isOnline, setIsOnline] = useState(true);

  // Cash order form
  const [customerName, setCustomerName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [lastIssuedSlip, setLastIssuedSlip] = useState<Order | null>(null);
  const [busyCash, setBusyCash] = useState(false);

  // Pickup verification
  const [pickupCode, setPickupCode] = useState("");
  const [foundOrder, setFoundOrder] = useState<Order | null>(null);
  const [pickupMsg, setPickupMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const [statusRes, qrRes] = await Promise.all([
        fetch("/api/status", { cache: "no-store" }),
        fetch("/api/qr/current", { cache: "no-store" }),
      ]);
      if (statusRes.ok) {
        const s = await statusRes.json();
        setMenuItems(s.menuItems || []);
        setIsOnline(true);
      }
      if (qrRes.ok) {
        const q = await qrRes.json();
        setBackupCode(q.backupCode);
        setBackupSec(q.secondsRemaining);
      }
    } catch {
      setIsOnline(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const poll = setInterval(loadData, 15_000);
    return () => clearInterval(poll);
  }, [loadData]);

  useEffect(() => {
    const tick = setInterval(() => {
      setBackupSec((s) => {
        if (s <= 1) {
          loadData();
          return 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(tick);
  }, [loadData]);

  const cartEntries = Object.entries(cart)
    .filter(([, q]) => q > 0)
    .map(([id, qty]) => ({ item: menuItems.find((m) => m.id === id)!, qty }))
    .filter((x) => Boolean(x.item));

  const cashTotal = cartEntries.reduce((s, e) => s + e.item.price * e.qty, 0);

  async function handleAcceptCash(e: React.FormEvent) {
    e.preventDefault();
    if (cartEntries.length === 0 || !customerName.trim()) return;
    setBusyCash(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerRollNumber: rollNo.trim() || null,
        items: cartEntries.map((e) => ({ menuItemId: e.item.id, quantity: e.qty })),
      };
      const res = await fetch("/api/orders/cash", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Could not create cash order.");
      } else {
        setLastIssuedSlip(data.order);
        setCart({});
        setCustomerName("");
        setRollNo("");
        loadData();
      }
    } catch {
      // Offline paper-slip token fallback!
      setIsOnline(false);
      const offlineSeq = Math.floor(100 + Math.random() * 899);
      const offlineSlip = {
        id: `offline-${Date.now()}`,
        token_display: `PAPER #${offlineSeq}`,
        pickup_code: String(1000 + Math.floor(Math.random() * 9000)),
        customer_name: customerName.trim(),
        total_amount: cashTotal,
      } as Order;
      const existing = JSON.parse(localStorage.getItem(OFFLINE_CASH_KEY) || "[]");
      existing.push({ ...offlineSlip, cartEntries });
      localStorage.setItem(OFFLINE_CASH_KEY, JSON.stringify(existing));
      setLastIssuedSlip(offlineSlip);
      setCart({});
    } finally {
      setBusyCash(false);
    }
  }

  async function lookupPickup(e: React.FormEvent) {
    e.preventDefault();
    setPickupMsg(null);
    setFoundOrder(null);
    const res = await fetch("/api/orders/lookup-pickup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pickupCode: pickupCode.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPickupMsg({ type: "err", text: data.error || "Code not found." });
    } else {
      setFoundOrder(data.order);
    }
  }

  async function confirmDelivered() {
    if (!foundOrder) return;
    const res = await fetch(`/api/orders/${foundOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify_pickup_deliver", pickupCode: pickupCode.trim() }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPickupMsg({ type: "err", text: data.error || "Delivery failed." });
    } else {
      setPickupMsg({
        type: "ok",
        text: `Delivered ${foundOrder.token_display} to ${foundOrder.customer_name}! Pickup code invalidated.`,
      });
      setFoundOrder(null);
      setPickupCode("");
    }
  }

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> App
          </Link>
          <div>
            <h1 className="text-lg font-extrabold">Counter Console (Cash &amp; Handover)</h1>
            <p className="text-xs text-stone-500">Staff: {user?.full_name}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Live 6-Digit Backup Code for broken cameras / power cuts */}
          <div className="flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-1.5">
            <KeyRound className="h-4 w-4 text-amber-700" />
            <div className="text-xs">
              <span className="font-semibold text-amber-800">Live 6-Digit Code: </span>
              <span className="font-mono text-base font-black tracking-widest text-stone-900">
                {backupCode}
              </span>
              <span className="ml-1.5 text-[11px] text-amber-700">({backupSec}s)</span>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
              isOnline ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-800"
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? "Online" : "Offline Slip Mode"}
          </span>

          <button
            onClick={logout}
            className="rounded-full bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-4 lg:grid-cols-3">
        {/* LEFT 2 COLS: New Cash Order Form */}
        <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-extrabold">
              <Banknote className="h-5 w-5 text-emerald-600" /> New Cash Order (Collect Cash FIRST)
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {menuItems.map((m) => {
              const qty = cart[m.id] || 0;
              const available = m.is_available && m.remaining_stock > 0;
              return (
                <div
                  key={m.id}
                  className={`rounded-2xl border p-3 ${
                    qty > 0 ? "border-orange-400 bg-orange-50/50" : "border-stone-200"
                  } ${!available ? "opacity-50" : ""}`}
                >
                  <div className="text-sm font-bold text-stone-900">{m.name_en}</div>
                  <div className="text-xs text-stone-500">₹{m.price} · Stock: {m.remaining_stock}</div>
                  {available && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((p) => ({ ...p, [m.id]: Math.max(0, (p[m.id] || 0) - 1) }))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-stone-100"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-extrabold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setCart((p) => ({ ...p, [m.id]: (p[m.id] || 0) + 1 }))}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAcceptCash} className="grid grid-cols-1 gap-3 border-t border-stone-200 pt-4 sm:grid-cols-3">
            <input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name *"
              className="rounded-xl border border-stone-300 px-3.5 py-3 text-sm font-medium focus:border-orange-500 focus:outline-none"
            />
            <input
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value.toUpperCase())}
              placeholder="Roll No (optional)"
              className="rounded-xl border border-stone-300 px-3.5 py-3 font-mono text-sm uppercase focus:border-orange-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={busyCash || cartEntries.length === 0}
              className="rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white shadow-sm hover:bg-emerald-500 disabled:opacity-50"
            >
              {busyCash ? "Recording..." : `Accept Cash · ₹${cashTotal}`}
            </button>
          </form>

          {/* Issued Cash Order Token / Slip */}
          {lastIssuedSlip && (
            <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold uppercase text-emerald-700">
                    Cash Paid · Sent to Kitchen
                  </div>
                  <div className="mt-1 text-2xl font-black text-stone-900">
                    Token: {lastIssuedSlip.token_display}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-stone-700">
                    Pickup Code:{" "}
                    <span className="font-mono text-lg text-orange-600">
                      {lastIssuedSlip.pickup_code}
                    </span>{" "}
                    · ₹{lastIssuedSlip.total_amount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-stone-800 shadow-xs ring-1 ring-stone-200"
                >
                  <Printer className="h-4 w-4" /> Print Slip
                </button>
              </div>
            </div>
          )}
        </section>

        {/* RIGHT COL: Pickup Code Verification */}
        <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Search className="h-5 w-5 text-orange-600" /> Verify Pickup Code
          </h2>
          <p className="text-xs text-stone-500">
            Enter the customer&apos;s 4-digit pickup code to inspect items and mark Delivered.
          </p>

          <form onSubmit={lookupPickup} className="space-y-3">
            <input
              required
              maxLength={4}
              value={pickupCode}
              onChange={(e) => setPickupCode(e.target.value.replace(/\D/g, ""))}
              placeholder="4-digit code"
              className="w-full rounded-2xl border border-stone-300 px-4 py-3.5 text-center font-mono text-2xl font-black tracking-[0.4em] focus:border-orange-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={pickupCode.length !== 4}
              className="w-full rounded-2xl bg-stone-900 py-3 text-sm font-bold text-white disabled:opacity-40"
            >
              Verify Code
            </button>
          </form>

          {pickupMsg && (
            <div
              className={`rounded-xl p-3 text-xs font-semibold ${
                pickupMsg.type === "ok"
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {pickupMsg.text}
            </div>
          )}

          {foundOrder && (
            <div className="rounded-2xl border-2 border-orange-300 bg-orange-50/70 p-4">
              <div className="text-xs font-bold uppercase text-orange-700">
                {foundOrder.token_display} · {foundOrder.order_status.toUpperCase()}
              </div>
              <div className="mt-1 text-lg font-extrabold text-stone-900">
                {foundOrder.customer_name}
              </div>
              {foundOrder.customer_roll_number && (
                <div className="font-mono text-xs text-stone-500">
                  {foundOrder.customer_roll_number}
                </div>
              )}
              <ul className="mt-2.5 space-y-1 border-y border-orange-200 py-2 text-sm font-semibold">
                {foundOrder.items.map((it) => (
                  <li key={it.id}>
                    {it.quantity}× {it.item_name_en}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={confirmDelivered}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" /> Mark Delivered (Expire Code)
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
