"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Bell, CheckCircle2, Clock, Search } from "lucide-react";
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
    <div className="min-h-screen bg-[#FBF7F0] text-[#1F2A44]">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#EADFCF] bg-[#FBF7F0] px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/staff"
            className="flex h-9 items-center gap-1 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Staff
          </Link>
          <img src="/brand/QueueLess-Logo-Light.png" alt="QueueLess AI" className="h-8 w-auto" />
          <span className="hidden text-xs text-[#5B6475] sm:inline">
            · Service Desk ({user?.full_name}) · {readyOrders.length} ready
          </span>
        </div>
        <button
          onClick={logout}
          className="h-9 rounded-[8px] bg-[#1F2A44] px-3 text-xs font-bold text-[#FBF7F0]"
        >
          Sign Out
        </button>
      </header>

      <main className="mx-auto grid max-w-6xl grid-cols-1 gap-6 p-4 lg:grid-cols-3">
        <section className="space-y-4 rounded-[12px] border border-[#EADFCF] bg-white p-5">
          <h1 className="flex items-center gap-2 font-heading text-xl text-[#1F2A44]">
            <Search className="h-5 w-5" /> Pickup Code Handover
          </h1>
          <p className="text-xs text-[#5B6475]">
            Marking Delivered requires the buyer&apos;s one-time 4-digit pickup code.
          </p>

          <form onSubmit={lookupCode} className="space-y-3">
            <input
              required
              maxLength={4}
              value={pickupCode}
              onChange={(e) => setPickupCode(e.target.value.replace(/\D/g, ""))}
              placeholder="0000"
              className="w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-4 py-3.5 text-center font-mono-code text-3xl font-extrabold tracking-[0.4em] focus:border-[#1F2A44] focus:outline-none"
            />
            <button
              type="submit"
              disabled={pickupCode.length !== 4}
              className="h-12 w-full rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-40"
            >
              Verify Pickup Code
            </button>
          </form>

          {statusMsg && (
            <div className="rounded-[8px] border border-[#1F2A44] bg-[#FBF7F0] p-3 text-xs font-bold text-[#1F2A44]">
              {statusMsg.text}
            </div>
          )}

          {foundOrder && (
            <div className="rounded-[12px] border-2 border-[#1F2A44] bg-[#FBF7F0] p-4">
              <div className="font-mono-code text-xs font-bold uppercase text-[#5B6475]">
                {foundOrder.token_display}
              </div>
              <div className="mt-1 font-heading text-lg text-[#1F2A44]">
                {foundOrder.customer_name}
              </div>
              <ul className="my-2.5 space-y-1 border-y border-dashed border-[#EADFCF] py-2 text-sm font-bold">
                {foundOrder.items.map((it) => (
                  <li key={it.id}>
                    {it.quantity}× {it.item_name_en}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={deliverFound}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-[8px] bg-[#1F2A44] text-sm font-bold text-[#FBF7F0]"
              >
                <CheckCircle2 className="h-4 w-4" /> Confirm Delivered
              </button>
            </div>
          )}
        </section>

        <section className="space-y-4 lg:col-span-2">
          <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
            <h2 className="font-heading text-xl text-[#1F2A44]">
              Ready for Pickup ({readyOrders.length})
            </h2>
            <p className="text-xs text-[#5B6475]">
              Reminder sent at 5 min · Automatically moves to Uncollected after 15 min.
            </p>

            {readyOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#5B6475]">No orders waiting.</p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {readyOrders.map((o) => {
                  const minsReady = o.ready_at
                    ? Math.max(0, Math.floor((nowMs - new Date(o.ready_at).getTime()) / 60000))
                    : 0;
                  return (
                    <div
                      key={o.id}
                      className="rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-4"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-code text-xl font-extrabold text-[#1F2A44]">
                          {o.token_display}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#5B6475]">
                          <Clock className="h-3.5 w-3.5" /> {minsReady}m
                        </span>
                      </div>
                      <div className="mt-1 text-sm font-bold text-[#1F2A44]">{o.customer_name}</div>
                      <div className="mt-1 text-xs text-[#5B6475]">
                        {o.items.map((i) => `${i.quantity}× ${i.item_name_en}`).join(", ")}
                      </div>
                      {minsReady >= 5 && (
                        <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#1F2A44]">
                          <Bell className="h-3.5 w-3.5 text-[#F28C28]" /> 5-min reminder sent
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {uncollected.length > 0 && (
            <div className="rounded-[12px] border border-[#1F2A44] bg-white p-5">
              <h3 className="font-heading text-base text-[#1F2A44]">
                Uncollected (&gt;15 min) — Owner Decides Refund Policy ({uncollected.length})
              </h3>
              <div className="mt-3 space-y-2">
                {uncollected.slice(0, 6).map((o) => (
                  <div
                    key={o.id}
                    className="flex items-center justify-between rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-3 text-xs"
                  >
                    <span className="font-bold">
                      <span className="font-mono-code">{o.token_display}</span> · {o.customer_name}
                    </span>
                    <span className="font-bold">₹{o.total_amount}</span>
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
