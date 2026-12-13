"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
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
      title="Kitchen Display"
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
    setOrders((prev) =>
      action === "mark_ready"
        ? prev.filter((o) => o.id !== orderId)
        : prev.map((o) =>
            o.id === orderId
              ? { ...o, order_status: "preparing", preparing_at: new Date().toISOString() }
              : o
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

  const expressOrders = useMemo(
    () => orders.filter((o) => o.items.length > 0 && o.items.every((i) => i.is_ready_made)),
    [orders]
  );
  const regularOrders = useMemo(
    () => orders.filter((o) => o.items.some((i) => !i.is_ready_made)),
    [orders]
  );

  const groupedItems = useMemo(() => {
    const map = new Map<
      string,
      { name_en: string; name_ta: string; qty: number; readyMade: boolean }
    >();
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

  function renderTicket(o: Order) {
    const elapsedMin = Math.max(
      0,
      Math.floor((nowMs - new Date(o.paid_at || o.created_at).getTime()) / 60000)
    );
    const isOverdue = elapsedMin > o.estimated_wait_min * 1.5;

    return (
      <div
        key={o.id}
        className={`rounded-[12px] border-2 p-4 ${
          isOverdue
            ? "border-[#B91C1C] bg-[#FEF2F2] text-[#1F2A44]"
            : "border-[#EADFCF] bg-[#FBF7F0] text-[#1F2A44]"
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="font-mono-code text-2xl font-extrabold text-[#1F2A44]">
              #{o.token_number}
            </span>
            <span className="ml-2 font-mono-code text-xs text-[#5B6475]">
              {o.token_display}
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-[8px] px-2 py-1 text-xs font-bold ${
              isOverdue
                ? "bg-[#B91C1C] text-white"
                : "border border-[#EADFCF] bg-white text-[#5B6475]"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {elapsedMin}m / {o.estimated_wait_min}m
          </span>
        </div>

        {isOverdue && (
          <div className="mt-2 flex items-center gap-1.5 text-xs font-bold text-[#B91C1C]">
            <AlertTriangle className="h-3.5 w-3.5" /> Delayed &gt;1.5× estimate
          </div>
        )}

        <ul className="my-3 space-y-1.5 border-y border-dashed border-[#EADFCF] py-3">
          {o.items.map((it) => (
            <li key={it.id} className="flex items-center justify-between text-sm font-bold">
              <span>
                <span className="mr-2 inline-block rounded-[6px] bg-[#1F2A44] px-2 py-0.5 font-mono-code text-xs text-[#FBF7F0]">
                  {it.quantity}×
                </span>
                {it.item_name_en}
                <span className="ml-1.5 text-xs font-normal text-[#5B6475]">
                  ({it.item_name_ta})
                </span>
              </span>
            </li>
          ))}
        </ul>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={o.order_status === "preparing"}
            onClick={() => updateOrder(o.id, "mark_preparing")}
            className={`flex h-11 items-center justify-center gap-1.5 rounded-[8px] border text-xs font-extrabold ${
              o.order_status === "preparing"
                ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                : "border-[#1F2A44] bg-white text-[#1F2A44] hover:bg-[#1F2A44] hover:text-[#FBF7F0]"
            }`}
          >
            <Flame className="h-4 w-4" />
            {o.order_status === "preparing" ? "PREPARING" : "START"}
          </button>
          <button
            type="button"
            onClick={() => updateOrder(o.id, "mark_ready")}
            className="flex h-11 items-center justify-center gap-1.5 rounded-[8px] bg-[#F28C28] text-xs font-extrabold text-[#1F2A44] hover:opacity-95"
          >
            <CheckCircle2 className="h-4 w-4" /> READY
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#1F2A44] text-[#FBF7F0]">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#EADFCF]/20 bg-[#1F2A44] px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            href="/staff"
            className="flex h-9 items-center gap-1 rounded-[8px] border border-[#EADFCF]/25 px-3 text-xs font-bold text-[#FBF7F0]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Staff
          </Link>
          <img
            src="/brand/QueueLess-Logo-Dark.png"
            alt="QueueLess AI"
            className="h-8 w-auto"
          />
          <span className="text-xs text-[#EADFCF]/80">
            Kitchen · {user?.full_name} ({orders.length} active)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/prep-forecast"
            className="flex h-9 items-center rounded-[8px] border border-[#F28C28] px-3 text-xs font-bold text-[#F28C28] hover:bg-[#F28C28] hover:text-[#1F2A44]"
          >
            Prep Forecast
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#EADFCF]/25 px-3 py-1.5 text-xs font-bold text-[#FBF7F0]">
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 text-[#F28C28]" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-[#F28C28]" />
            )}
            {isOnline ? "Live Sync" : `Offline (${pendingSync.length} queued)`}
          </span>
          <button
            onClick={logout}
            className="h-9 rounded-[8px] border border-[#EADFCF]/25 px-3 text-xs font-bold text-[#FBF7F0]"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4">
        <section className="rounded-[12px] border border-[#EADFCF]/25 bg-[#FBF7F0] p-4 text-[#1F2A44]">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#5B6475]">
            Grouped by Item — Cook Now
          </h2>
          {groupedItems.length === 0 ? (
            <p className="mt-2 text-sm text-[#5B6475]">All caught up. No pending items.</p>
          ) : (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {groupedItems.map((g) => (
                <div
                  key={g.name_en}
                  className="flex items-center gap-2 rounded-[8px] border border-[#EADFCF] bg-white px-3 py-2 text-sm font-bold"
                >
                  <span className="rounded-[6px] bg-[#1F2A44] px-2 py-0.5 font-mono-code text-xs text-[#FBF7F0]">
                    {g.qty}×
                  </span>
                  <span>{g.name_en}</span>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <section className="space-y-3 rounded-[12px] border border-[#EADFCF]/25 p-4">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 font-heading text-lg text-[#F28C28]">
                <Zap className="h-4 w-4" /> Express (Ready-Made)
              </h2>
              <span className="font-mono-code text-sm font-bold text-[#EADFCF]">
                {expressOrders.length}
              </span>
            </div>
            {expressOrders.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#EADFCF]/60">No express tickets.</p>
            ) : (
              expressOrders.map(renderTicket)
            )}
          </section>

          <section className="space-y-3 lg:col-span-2">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-lg text-[#FBF7F0]">
                Main Kitchen Queue (Oldest First)
              </h2>
              <span className="font-mono-code text-sm font-bold text-[#EADFCF]">
                {regularOrders.length}
              </span>
            </div>
            {regularOrders.length === 0 ? (
              <div className="rounded-[12px] border border-[#EADFCF]/25 p-10 text-center text-sm text-[#EADFCF]/60">
                No cooked-to-order tickets waiting.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {regularOrders.map(renderTicket)}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
