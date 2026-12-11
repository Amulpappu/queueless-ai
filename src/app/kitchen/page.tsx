"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChefHat,
  Clock,
  Flame,
  Wifi,
  WifiOff,
  Zap,
} from "lucide-react";
import { StaffLoginGate } from "@/components/StaffLoginGate";
import { useApp } from "@/components/AppContext";
import type { Order } from "@/types";

const CACHE_KEY = "qlai_kitchen_orders_cache";
const OFFLINE_QUEUE_KEY = "qlai_kitchen_offline_actions";

interface PendingAction {
  orderId: string;
  action: "mark_preparing" | "mark_ready";
}

export default function KitchenPage() {
  return (
    <StaffLoginGate
      allowedRoles={["cook", "owner"]}
      title="Kitchen Display System"
      subtitle="Paid orders only, oldest first. Express lane for ready-made items."
      defaultDemoRole="cook"
    >
      <KitchenInner />
    </StaffLoginGate>
  );
}

function KitchenInner() {
  const { user, logout } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState<PendingAction[]>([]);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const tick = setInterval(() => setNowMs(Date.now()), 10000);
    return () => clearInterval(tick);
  }, []);

  const syncOfflineActions = useCallback(async () => {
    if (typeof window === "undefined" || !navigator.onLine) return;
    const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
    if (!raw) return;
    const list: PendingAction[] = JSON.parse(raw);
    if (list.length === 0) return;

    const remaining: PendingAction[] = [];
    for (const item of list) {
      try {
        const res = await fetch(`/api/orders/${item.orderId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: item.action }),
        });
        if (!res.ok) remaining.push(item);
      } catch {
        remaining.push(item);
      }
    }
    localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(remaining));
    setPendingSync(remaining);
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      await syncOfflineActions();
      const res = await fetch("/api/orders?scope=kitchen", { cache: "no-store" });
      if (res.ok) {
        const d = await res.json();
        const list: Order[] = d.orders || [];
        setOrders(list);
        setIsOnline(true);
        if (typeof window !== "undefined") {
          localStorage.setItem(CACHE_KEY, JSON.stringify(list));
        }
      }
    } catch {
      setIsOnline(false);
      if (typeof window !== "undefined") {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached) setOrders(JSON.parse(cached));
      }
    }
  }, [syncOfflineActions]);

  useEffect(() => {
    fetchOrders();
    const poll = setInterval(fetchOrders, 5000);
    const onOnline = () => {
      setIsOnline(true);
      fetchOrders();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      clearInterval(poll);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [fetchOrders]);

  async function updateOrder(orderId: string, action: "mark_preparing" | "mark_ready") {
    // Optimistic local update (works offline too!)
    setOrders((prev) =>
      action === "mark_ready"
        ? prev.filter((o) => o.id !== orderId)
        : prev.map((o) =>
            o.id === orderId ? { ...o, order_status: "preparing", preparing_at: new Date().toISOString() } : o
          )
    );

    try {
      const res = await fetch(`/api/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error("offline");
      fetchOrders();
    } catch {
      setIsOnline(false);
      const nextQueue = [...pendingSync, { orderId, action }];
      setPendingSync(nextQueue);
      if (typeof window !== "undefined") {
        localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(nextQueue));
      }
    }
  }

  // Separate EXPRESS lane (all ready-made items: tea, puff, samosa) vs Main Kitchen
  const expressOrders = useMemo(
    () => orders.filter((o) => o.items.length > 0 && o.items.every((i) => i.is_ready_made)),
    [orders]
  );
  const regularOrders = useMemo(
    () => orders.filter((o) => o.items.some((i) => !i.is_ready_made)),
    [orders]
  );

  // Grouped-by-item batch totals for cooks
  const groupedItems = useMemo(() => {
    const map = new Map<string, { name_en: string; name_ta: string; qty: number; readyMade: boolean }>();
    for (const o of orders) {
      for (const it of o.items) {
        const cur = map.get(it.menu_item_id) || {
          name_en: it.item_name_en,
          name_ta: it.item_name_ta,
          qty: 0,
          readyMade: it.is_ready_made,
        };
        cur.qty += it.quantity;
        map.set(it.menu_item_id, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
  }, [orders]);

  function renderOrderCard(o: Order) {
    const elapsedMin = Math.max(
      0,
      Math.floor((nowMs - new Date(o.paid_at || o.created_at).getTime()) / 60000)
    );
    const isOverdue = elapsedMin > o.estimated_wait_min * 1.5;

    return (
      <div
        key={o.id}
        className={`rounded-2xl border-2 p-4 shadow-md transition ${
          isOverdue
            ? "border-red-500 bg-red-950/50"
            : o.order_status === "preparing"
            ? "border-amber-500/70 bg-stone-900"
            : "border-stone-700 bg-stone-900"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="font-mono text-2xl font-black text-white">{o.token_display}</span>
            {o.is_bulk_order && (
              <span className="ml-2 rounded-full bg-purple-600 px-2 py-0.5 text-[10px] font-bold">
                BULK
              </span>
            )}
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold ${
              isOverdue
                ? "bg-red-600 text-white"
                : "bg-stone-800 text-stone-300"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {elapsedMin}m / {o.estimated_wait_min}m est
          </span>
        </div>

        {isOverdue && (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-red-600/30 px-2.5 py-1 text-xs font-bold text-red-200">
            <AlertTriangle className="h-3.5 w-3.5" /> Delayed &gt;1.5× estimate — prioritize!
          </div>
        )}

        <ul className="mt-3 space-y-1.5 border-y border-stone-800 py-3">
          {o.items.map((it) => (
            <li key={it.id} className="flex items-center justify-between text-base font-bold text-stone-100">
              <span>
                <span className="mr-2 inline-block rounded-lg bg-orange-600 px-2 py-0.5 text-sm font-black">
                  {it.quantity}×
                </span>
                {it.item_name_en}
                <span className="ml-1.5 text-xs font-normal text-stone-400">({it.item_name_ta})</span>
              </span>
              {it.is_ready_made && (
                <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                  EXPRESS
                </span>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-3 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={o.order_status === "preparing"}
            onClick={() => updateOrder(o.id, "mark_preparing")}
            className={`flex h-12 items-center justify-center gap-1.5 rounded-xl text-sm font-extrabold transition ${
              o.order_status === "preparing"
                ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40"
                : "bg-amber-500 text-stone-950 hover:bg-amber-400 active:scale-95"
            }`}
          >
            <Flame className="h-4 w-4" />
            {o.order_status === "preparing" ? "PREPARING..." : "PREPARING"}
          </button>
          <button
            type="button"
            onClick={() => updateOrder(o.id, "mark_ready")}
            className="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-extrabold text-white hover:bg-emerald-500 active:scale-95"
          >
            <CheckCircle2 className="h-4 w-4" /> READY
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-950 text-stone-100">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-stone-800 bg-stone-950/95 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="flex items-center gap-1 rounded-full bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> App
          </Link>
          <div className="flex items-center gap-2">
            <ChefHat className="h-6 w-6 text-orange-500" />
            <div>
              <h1 className="text-lg font-extrabold">Kitchen Screen (PAID Orders Only)</h1>
              <p className="text-xs text-stone-400">
                {user?.full_name} · {orders.length} active orders
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              isOnline ? "bg-emerald-500/20 text-emerald-300" : "bg-amber-500/20 text-amber-300"
            }`}
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {isOnline
              ? "Live Sync"
              : `Offline Queue (${pendingSync.length} pending sync)`}
          </span>
          <button
            onClick={logout}
            className="rounded-full bg-stone-800 px-3 py-1.5 text-xs font-semibold text-stone-300"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4">
        {/* Grouped-by-Item Batch Summary */}
        <section className="rounded-2xl border border-stone-800 bg-stone-900 p-4">
          <h2 className="text-xs font-bold uppercase tracking-wider text-stone-400">
            Grouped by Item — Total to Cook Right Now
          </h2>
          {groupedItems.length === 0 ? (
            <p className="mt-2 text-sm text-stone-500">All caught up! No pending items.</p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {groupedItems.map((g) => (
                <div
                  key={g.name_en}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold ${
                    g.readyMade
                      ? "bg-amber-500/15 text-amber-200 ring-1 ring-amber-500/30"
                      : "bg-stone-800 text-white"
                  }`}
                >
                  <span className="rounded-md bg-orange-600 px-2 py-0.5 text-xs font-black text-white">
                    {g.qty}×
                  </span>
                  <span>{g.name_en}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Two-column layout: EXPRESS Lane + Main Cooking Queue */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {/* EXPRESS LANE (ready-made: tea, puff, samosa) */}
          <section className="space-y-3 rounded-3xl border border-amber-500/30 bg-amber-950/20 p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-base font-extrabold text-amber-300">
                <Zap className="h-5 w-5" /> EXPRESS LANE (Ready-Made)
              </h2>
              <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-bold text-amber-200">
                {expressOrders.length}
              </span>
            </div>
            {expressOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-stone-500">No express orders waiting.</p>
            ) : (
              expressOrders.map(renderOrderCard)
            )}
          </section>

          {/* MAIN KITCHEN QUEUE (Oldest First) */}
          <section className="space-y-3 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-white">
                Main Kitchen Queue (Oldest First)
              </h2>
              <span className="rounded-full bg-stone-800 px-2.5 py-0.5 text-xs font-bold text-stone-300">
                {regularOrders.length}
              </span>
            </div>
            {regularOrders.length === 0 ? (
              <div className="rounded-3xl border border-stone-800 bg-stone-900 p-10 text-center text-stone-500">
                No cooked-to-order tickets waiting.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {regularOrders.map(renderOrderCard)}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
