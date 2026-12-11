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

  const [customerName, setCustomerName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [lastIssuedSlip, setLastIssuedSlip] = useState<Order | null>(null);
  const [busyCash, setBusyCash] = useState(false);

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
        text: `Delivered ${foundOrder.token_display} to ${foundOrder.customer_name}. Pickup code invalidated.`,
      });
      setFoundOrder(null);
      setPickupCode("");
    }
  }

  return (
    <div className="min-h-screen bg-[#FBF7F0] text-[#1F2A44]">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#EADFCF] bg-[#FBF7F0] px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/staff"
            className="flex h-9 items-center gap-1 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Staff
          </Link>
          <img src="/brand/QueueLess-Logo-Light.png" alt="QueueLess AI" className="h-8 w-auto" />
          <span className="hidden text-xs text-[#5B6475] sm:inline">
            · Counter ({user?.full_name})
          </span>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-[8px] border border-[#1F2A44] bg-white px-3 py-1.5 text-xs">
            <KeyRound className="h-4 w-4 text-[#1F2A44]" />
            <span className="font-bold text-[#5B6475]">6-Digit Code:</span>
            <span className="font-mono-code text-base font-extrabold tracking-widest text-[#1F2A44]">
              {backupCode}
            </span>
            <span className="font-mono-code text-[11px] text-[#5B6475]">({backupSec}s)</span>
          </div>

          <span className="inline-flex items-center gap-1 rounded-[8px] border border-[#EADFCF] bg-white px-2.5 py-1.5 text-xs font-bold text-[#1F2A44]">
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline ? "Online" : "Offline Slip"}
          </span>

          <button
            onClick={logout}
            className="h-9 rounded-[8px] bg-[#1F2A44] px-3 text-xs font-bold text-[#FBF7F0]"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl grid-cols-1 gap-6 p-4 lg:grid-cols-3">
        <section className="space-y-4 rounded-[12px] border border-[#EADFCF] bg-white p-5 lg:col-span-2">
          <h1 className="flex items-center gap-2 font-heading text-xl text-[#1F2A44]">
            <Banknote className="h-5 w-5" /> New Cash Order (Collect Cash First)
          </h1>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {menuItems.map((m) => {
              const qty = cart[m.id] || 0;
              const available = m.is_available && m.remaining_stock > 0;
              return (
                <div
                  key={m.id}
                  className={`rounded-[12px] border p-3 ${
                    qty > 0
                      ? "border-[#1F2A44] bg-[#FBF7F0]"
                      : "border-[#EADFCF] bg-white"
                  } ${!available ? "opacity-50" : ""}`}
                >
                  <div className="text-sm font-bold text-[#1F2A44]">{m.name_en}</div>
                  <div className="text-xs text-[#5B6475]">
                    ₹{m.price} · Stock: {m.remaining_stock}
                  </div>
                  {available && (
                    <div className="mt-2 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setCart((p) => ({ ...p, [m.id]: Math.max(0, (p[m.id] || 0) - 1) }))
                        }
                        className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-white"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-6 text-center text-sm font-extrabold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => setCart((p) => ({ ...p, [m.id]: (p[m.id] || 0) + 1 }))}
                        className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#1F2A44] text-[#FBF7F0]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleAcceptCash}
            className="grid grid-cols-1 gap-3 border-t border-[#EADFCF] pt-4 sm:grid-cols-3"
          >
            <input
              required
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name *"
              className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3.5 py-2.5 text-sm font-semibold focus:border-[#1F2A44] focus:outline-none"
            />
            <input
              value={rollNo}
              onChange={(e) => setRollNo(e.target.value.toUpperCase())}
              placeholder="Roll No (optional)"
              className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3.5 py-2.5 font-mono-code text-sm uppercase focus:border-[#1F2A44] focus:outline-none"
            />
            {/* ONE primary tea-orange action on counter */}
            <button
              type="submit"
              disabled={busyCash || cartEntries.length === 0}
              className="h-11 rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-50"
            >
              {busyCash ? "Recording..." : `Accept Cash · ₹${cashTotal}`}
            </button>
          </form>

          {lastIssuedSlip && (
            <div className="rounded-[12px] border-2 border-dashed border-[#1F2A44] bg-[#FBF7F0] p-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold uppercase text-[#5B6475]">
                    Cash Paid · Sent to Kitchen
                  </div>
                  <div className="mt-1 font-mono-code text-2xl font-extrabold text-[#1F2A44]">
                    {lastIssuedSlip.token_display}
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-[#1F2A44]">
                    Pickup Code:{" "}
                    <span className="font-mono-code text-lg">{lastIssuedSlip.pickup_code}</span> · ₹
                    {lastIssuedSlip.total_amount}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex h-10 items-center gap-1.5 rounded-[8px] border border-[#1F2A44] bg-white px-3.5 text-xs font-bold text-[#1F2A44]"
                >
                  <Printer className="h-4 w-4" /> Print Slip
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="space-y-4 rounded-[12px] border border-[#EADFCF] bg-white p-5">
          <h2 className="flex items-center gap-2 font-heading text-xl text-[#1F2A44]">
            <Search className="h-5 w-5" /> Verify Pickup Code
          </h2>
          <p className="text-xs text-[#5B6475]">
            Enter the customer&apos;s 4-digit pickup code to confirm items and mark Delivered.
          </p>

          <form onSubmit={lookupPickup} className="space-y-3">
            <input
              required
              maxLength={4}
              value={pickupCode}
              onChange={(e) => setPickupCode(e.target.value.replace(/\D/g, ""))}
              placeholder="0000"
              className="w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-4 py-3 text-center font-mono-code text-2xl font-extrabold tracking-[0.4em] focus:border-[#1F2A44] focus:outline-none"
            />
            <button
              type="submit"
              disabled={pickupCode.length !== 4}
              className="h-11 w-full rounded-[8px] bg-[#1F2A44] text-sm font-bold text-[#FBF7F0] disabled:opacity-40"
            >
              Verify Code
            </button>
          </form>

          {pickupMsg && (
            <div className="rounded-[8px] border border-[#1F2A44] bg-[#FBF7F0] p-3 text-xs font-bold text-[#1F2A44]">
              {pickupMsg.text}
            </div>
          )}

          {foundOrder && (
            <div className="rounded-[12px] border-2 border-[#1F2A44] bg-[#FBF7F0] p-4">
              <div className="font-mono-code text-xs font-bold uppercase text-[#5B6475]">
                {foundOrder.token_display} · {foundOrder.order_status}
              </div>
              <div className="mt-1 font-heading text-lg text-[#1F2A44]">
                {foundOrder.customer_name}
              </div>
              {foundOrder.customer_roll_number && (
                <div className="font-mono-code text-xs text-[#5B6475]">
                  {foundOrder.customer_roll_number}
                </div>
              )}
              <ul className="my-2.5 space-y-1 border-y border-dashed border-[#EADFCF] py-2 text-sm font-bold">
                {foundOrder.items.map((it) => (
                  <li key={it.id}>
                    {it.quantity}× {it.item_name_en}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={confirmDelivered}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[8px] bg-[#1F2A44] text-sm font-bold text-[#FBF7F0]"
              >
                <CheckCircle2 className="h-4 w-4" /> Mark Delivered
              </button>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
