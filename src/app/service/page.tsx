"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, CheckCircle2, Clock, PackageCheck, Search } from "lucide-react";
import { StaffLoginGate } from "@/components/StaffLoginGate";
import { useApp } from "@/components/AppContext";
import type { Order } from "@/types";

export default function ServicePage() {
  return (
    <StaffLoginGate
      allowedRoles={["service", "owner"]}
      title="Service Desk (Ready Orders & Handover)"
      subtitle="Verify the buyer's 4-digit pickup code before marking Delivered."
      defaultDemoRole="service"
    >
      <ServiceInner />
    </StaffLoginGate>
  );
}

function ServiceInner() {
  const { user, logout } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [pickupCode, setPickupCode] = useState("");
  const [foundOrder, setFoundOrder] = useState<Order | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/orders?scope=service", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        setOrders(d.orders || []);
      }
    } catch {
      // ignore offline
    }
  }, []);

  useEffect(() => {
    loadOrders();
    const poll = setInterval(loadOrders, 5000);
    const tick = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [loadOrders]);

  async function lookupCode(e: React.FormEvent) {
    e.preventDefault();
    setStatusMsg(null);
    setFoundOrder(null);
    const res = await fetch("/api/orders/lookup-pickup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pickupCode: pickupCode.trim() }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg({ type: "err", text: d.error || "Invalid pickup code." });
    } else {
      setFoundOrder(d.order);
    }
  }

  async function deliverFound() {
    if (!foundOrder) return;
    const res = await fetch(`/api/orders/${foundOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "verify_pickup_deliver", pickupCode: pickupCode.trim() }),
    });
    const d = await res.json();
    if (!res.ok) {
      setStatusMsg({ type: "err", text: d.error || "Could not mark delivered." });
    } else {
      setStatusMsg({
        type: "ok",
        text: `Delivered ${foundOrder.token_display} (${foundOrder.customer_name}). One-time code invalidated.`,
      });
      setFoundOrder(null);
      setPickupCode("");
      loadOrders();
    }
  }

  const readyOrders = orders.filter((o) => o.order_status === "ready");
  const uncollected = orders.filter((o) => o.order_status === "uncollected");

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-stone-200 bg-white px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> App
          </Link>
          <div className="flex items-center gap-2">
            <PackageCheck className="h-6 w-6 text-emerald-600" />
            <div>
              <h1 className="text-lg font-extrabold">Service Desk</h1>
              <p className="text-xs text-stone-500">
                {user?.full_name} · {readyOrders.length} ready for pickup
              </p>
            </div>
          </div>
        </div>
        <button
          onClick={logout}
          className="rounded-full bg-stone-900 px-3 py-1.5 text-xs font-semibold text-white"
        >
          Sign Out
        </button>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-4 lg:grid-cols-3">
        {/* Pickup Code Verification (Required for Delivered) */}
        <section className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5">
          <h2 className="flex items-center gap-2 text-lg font-extrabold">
            <Search className="h-5 w-5 text-orange-600" /> Pickup Code Handover
          </h2>
          <p className="text-xs text-stone-500">
            Marking &quot;Delivered&quot; strictly requires the buyer&apos;s one-time 4-digit pickup code.
          </p>

          <form onSubmit={lookupCode} className="space-y-3">
            <input
              required
              maxLength={4}
              value={pickupCode}
              onChange={(e) => setPickupCode(e.target.value.replace(/\D/g, ""))}
              placeholder="0000"
              className="w-full rounded-2xl border border-stone-300 px-4 py-4 text-center font-mono text-3xl font-black tracking-[0.4em] focus:border-emerald-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={pickupCode.length !== 4}
              className="w-full rounded-2xl bg-stone-900 py-3.5 text-sm font-bold text-white disabled:opacity-40"
            >
              Verify Pickup Code
            </button>
          </form>

          {statusMsg && (
            <div
              className={`rounded-xl p-3 text-xs font-semibold ${
                statusMsg.type === "ok"
                  ? "bg-emerald-50 text-emerald-800"
                  : "bg-red-50 text-red-700"
              }`}
            >
              {statusMsg.text}
            </div>
          )}

          {foundOrder && (
            <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4">
              <div className="text-xs font-bold uppercase text-emerald-700">
                {foundOrder.token_display}
              </div>
              <div className="mt-1 text-lg font-extrabold">{foundOrder.customer_name}</div>
              <ul className="mt-2 space-y-1 border-y border-emerald-200 py-2 text-sm font-semibold">
                {foundOrder.items.map((it) => (
                  <li key={it.id}>
                    {it.quantity}× {it.item_name_en}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={deliverFound}
                className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-3 text-sm font-extrabold text-white hover:bg-emerald-500"
              >
                <CheckCircle2 className="h-4 w-4" /> Confirm Delivered
              </button>
            </div>
          )}
        </section>

        {/* Ready Orders List */}
        <section className="space-y-4 lg:col-span-2">
          <div className="rounded-3xl border border-stone-200 bg-white p-5">
            <h2 className="text-lg font-extrabold text-emerald-700">
              Ready for Pickup ({readyOrders.length})
            </h2>
            <p className="text-xs text-stone-500">
              Reminder sent at 5 min · Automatically moves to Uncollected after 15 min.
            </p>

            {readyOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-400">No orders waiting for pickup.</p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {readyOrders.map((o) => {
                  const minsReady = o.ready_at
                    ? Math.max(0, Math.floor((nowMs - new Date(o.ready_at).getTime()) / 60000))
                    : 0;
                  return (
                    <div
                      key={o.id}
                      className={`rounded-2xl border p-4 ${
                        minsReady >= 5
                          ? "border-amber-300 bg-amber-50/60"
                          : "border-emerald-200 bg-emerald-50/40"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xl font-black">{o.token_display}</span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-stone-700">
                          <Clock className="h-3.5 w-3.5" /> {minsReady}m waiting
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-bold text-stone-800">{o.customer_name}</div>
                      <div className="mt-1 text-xs text-stone-600">
                        {o.items.map((i) => `${i.quantity}× ${i.item_name_en}`).join(", ")}
                      </div>
                      {minsReady >= 5 && (
                        <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-amber-800">
                          <Bell className="h-3.5 w-3.5" /> 5-min reminder sent
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {uncollected.length > 0 && (
            <div className="rounded-3xl border border-red-200 bg-red-50/60 p-5">
              <h3 className="text-base font-extrabold text-red-800">
                Uncollected (&gt;15 min) — Owner Decides Refund Policy ({uncollected.length})
              </h3>
              <div className="mt-3 space-y-2">
                {uncollected.slice(0, 6).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-xl bg-white p-3 text-xs"
                  >
                    <span className="font-bold">
                      {o.token_display} · {o.customer_name}
                    </span>
                    <span className="font-semibold text-red-700">₹{o.total_amount}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
