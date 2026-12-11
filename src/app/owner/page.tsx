"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  Banknote,
  BarChart3,
  Brain,
  ClipboardList,
  HeartPulse,
  LogOut,
  Plus,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  Utensils,
} from "lucide-react";
import { StaffLoginGate } from "@/components/StaffLoginGate";
import { useApp } from "@/components/AppContext";
import type {
  AuditLogEntry,
  CafeConfig,
  CashReconciliation,
  DeviceHeartbeat,
  MenuCategory,
  MenuItem,
  PrepSuggestion,
  RushForecastSlot,
  WeatherInfo,
} from "@/types";

interface OwnerDashboardPayload {
  todayDate: string;
  summary: {
    todayOrdersCount: number;
    todayRevenue: number;
    todayCash: number;
    todayUpi: number;
    total14DayRevenue: number;
    total14DayOrders: number;
    uncollectedCount: number;
    hasSimulatedData: boolean;
  };
  topItemCounts: Array<{ name_en: string; name_ta: string; qty: number; revenue: number }>;
  uncollectedOrders: Array<{
    id: string;
    token_display: string;
    token_date: string;
    order_status: string;
    payment_status: string;
    payment_method: string;
    total_amount: number;
    is_simulated: boolean;
  }>;
  menuItems: MenuItem[];
  staffAccounts: Array<{
    id: string;
    role: string;
    full_name: string;
    email: string | null;
    is_active: boolean;
    last_active_at: string;
  }>;
  customerAccounts: Array<{
    id: string;
    full_name: string;
    roll_number: string | null;
    email: string | null;
    is_active: boolean;
  }>;
  cafeConfig: CafeConfig;
  heartbeat: DeviceHeartbeat;
  todayCashReport: CashReconciliation | null;
  cashReports: CashReconciliation[];
  auditLog: AuditLogEntry[];
}

interface AiInsightsPayload {
  hasSimulatedData: boolean;
  simulatedOrderCount: number;
  realOrderCount: number;
  weather: WeatherInfo;
  waitPrediction: {
    estimatedWaitMin: number;
    pendingCount: number;
    recentDriftFactor: number;
    formulaNote: string;
  };
  rushForecast: RushForecastSlot[];
  prepSuggestions: PrepSuggestion[];
  explanations: Array<{ id: string; title: string; formula: string; detail: string }>;
}

export default function OwnerPage() {
  return (
    <StaffLoginGate
      allowedRoles={["owner"]}
      title="Owner Dashboard & AI Insights"
      subtitle="Menu, stock, café hours, staff PINs, cash report, AI insights & audit log."
      defaultDemoRole="owner"
    >
      <OwnerInner />
    </StaffLoginGate>
  );
}

function OwnerInner() {
  const { user, logout } = useApp();
  const [tab, setTab] = useState<
    "overview" | "ai" | "menu" | "staff" | "cash" | "settings" | "audit"
  >("overview");
  const [dash, setDash] = useState<OwnerDashboardPayload | null>(null);
  const [ai, setAi] = useState<AiInsightsPayload | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [newItem, setNewItem] = useState({
    name_en: "",
    name_ta: "",
    category: "snacks" as MenuCategory,
    price: 30,
    prep_time_min: 3,
    is_ready_made: false,
    daily_stock: 60,
  });

  const [newStaff, setNewStaff] = useState({
    fullName: "",
    role: "counter" as "counter" | "cook" | "service" | "owner",
    pin: "",
  });

  const [countedCash, setCountedCash] = useState("");
  const [cashNotes, setCashNotes] = useState("");
  const [cfg, setCfg] = useState<CafeConfig | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 4000);
  };

  const loadAll = useCallback(async () => {
    const [dRes, aRes] = await Promise.all([
      fetch("/api/owner/dashboard", { cache: "no-store" }),
      fetch("/api/ai/insights", { cache: "no-store" }),
    ]);
    if (dRes.ok) {
      const d: OwnerDashboardPayload = await dRes.json();
      setDash(d);
      setCfg((prev) => prev || d.cafeConfig);
    }
    if (aRes.ok) {
      setAi(await aRes.json());
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleOrderAction(orderId: string, action: "refund_order" | "resolve_pending_paid") {
    const res = await fetch(`/api/orders/${orderId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    if (res.ok) {
      notify(action === "refund_order" ? "Order refunded." : "Pending payment resolved as PAID.");
      loadAll();
    }
  }

  async function handleAddMenu(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/owner/menu", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newItem),
    });
    if (res.ok) {
      notify("Menu item added.");
      setNewItem({
        name_en: "",
        name_ta: "",
        category: "snacks",
        price: 30,
        prep_time_min: 3,
        is_ready_made: false,
        daily_stock: 60,
      });
      loadAll();
    }
  }

  async function updateMenuItem(id: string, patch: Partial<MenuItem>) {
    const res = await fetch("/api/owner/menu", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...patch }),
    });
    if (res.ok) {
      notify("Menu updated.");
      loadAll();
    }
  }

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/owner/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newStaff),
    });
    const d = await res.json();
    if (!res.ok) notify(d.error || "Failed.");
    else {
      notify(`Created ${newStaff.role} account.`);
      setNewStaff({ fullName: "", role: "counter", pin: "" });
      loadAll();
    }
  }

  async function handleAccountAction(
    action: "toggle_active" | "reset_account" | "logout_all_devices",
    targetId?: string
  ) {
    const res = await fetch("/api/owner/staff", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, targetId }),
    });
    const d = await res.json();
    if (res.ok) {
      notify(d.message || "Account updated.");
      loadAll();
    }
  }

  async function handleSaveCashReport(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/owner/cash-report", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ countedCashTotal: Number(countedCash), notes: cashNotes }),
    });
    if (res.ok) {
      notify("Daily cash report saved.");
      loadAll();
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!cfg) return;
    const res = await fetch("/api/owner/settings", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cfg),
    });
    if (res.ok) {
      notify("Café settings saved.");
      loadAll();
    }
  }

  async function toggleHeartbeatSimulation(offline: boolean) {
    await fetch("/api/heartbeat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(offline ? { simulateOffline: true } : {}),
    });
    notify(
      offline ? "Simulated café device offline (>2m). Online ordering paused." : "Heartbeat restored."
    );
    loadAll();
  }

  return (
    <div className="min-h-screen bg-[#FBF7F0] text-[#1F2A44]">
      <header className="sticky top-0 z-20 border-b border-[#EADFCF] bg-[#FBF7F0] px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/staff"
              className="flex h-9 items-center gap-1 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Staff
            </Link>
            <img src="/brand/QueueLess-Logo-Light.png" alt="QueueLess AI" className="h-8 w-auto" />
            <span className="hidden text-xs text-[#5B6475] sm:inline">
              · Owner ({user?.full_name})
            </span>
          </div>

          <button
            onClick={logout}
            className="h-9 rounded-[8px] bg-[#1F2A44] px-3.5 text-xs font-bold text-[#FBF7F0]"
          >
            Sign Out
          </button>
        </div>

        <div className="mx-auto mt-3 flex max-w-7xl gap-1.5 overflow-x-auto pb-1">
          {[
            { id: "overview", label: "Sales & Uncollected", icon: BarChart3 },
            { id: "ai", label: "AI Insights", icon: Brain },
            { id: "menu", label: "Menu & Stock", icon: Utensils },
            { id: "staff", label: "Staff & Accounts", icon: Users },
            { id: "cash", label: "Cash Report", icon: Banknote },
            { id: "settings", label: "Café Hours & GPS", icon: Settings },
            { id: "audit", label: "Audit Log", icon: ClipboardList },
          ].map((tItem) => {
            const Icon = tItem.icon;
            return (
              <button
                key={tItem.id}
                type="button"
                onClick={() => setTab(tItem.id as typeof tab)}
                className={`flex h-9 shrink-0 items-center gap-1.5 rounded-[8px] border px-3 text-xs font-bold transition ${
                  tab === tItem.id
                    ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                    : "border-[#EADFCF] bg-white text-[#5B6475] hover:border-[#1F2A44] hover:text-[#1F2A44]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {tItem.label}
              </button>
            );
          })}
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 p-4">
        {toast && (
          <div className="rounded-[8px] bg-[#1F2A44] px-4 py-3 text-sm font-bold text-[#FBF7F0]">
            {toast}
          </div>
        )}

        {tab === "overview" && dash && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <div className="text-xs font-bold text-[#5B6475]">Today&apos;s Revenue</div>
                <div className="mt-1 font-heading text-3xl text-[#1F2A44]">
                  ₹{dash.summary.todayRevenue}
                </div>
                <div className="mt-1 text-xs text-[#5B6475]">
                  {dash.summary.todayOrdersCount} paid orders
                </div>
              </div>
              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <div className="text-xs font-bold text-[#5B6475]">Today Cash vs UPI</div>
                <div className="mt-1 font-heading text-xl text-[#1F2A44]">
                  Cash ₹{dash.summary.todayCash}
                </div>
                <div className="text-sm font-bold text-[#5B6475]">
                  UPI ₹{dash.summary.todayUpi}
                </div>
              </div>
              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <div className="text-xs font-bold text-[#5B6475]">14-Day Total</div>
                <div className="mt-1 font-heading text-3xl text-[#1F2A44]">
                  ₹{dash.summary.total14DayRevenue}
                </div>
                <div className="mt-1 text-xs text-[#5B6475]">
                  {dash.summary.total14DayOrders} orders (Simulated data)
                </div>
              </div>
              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#5B6475]">Café Device</span>
                  <HeartPulse className="h-4 w-4 text-[#F28C28]" />
                </div>
                <div className="mt-1 font-heading text-lg text-[#1F2A44]">
                  {dash.heartbeat.is_online ? "Online" : "Paused (>2m offline)"}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleHeartbeatSimulation(true)}
                    className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-2.5 py-1 text-[11px] font-bold text-[#1F2A44]"
                  >
                    Simulate Offline
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHeartbeatSimulation(false)}
                    className="rounded-[8px] bg-[#1F2A44] px-2.5 py-1 text-[11px] font-bold text-[#FBF7F0]"
                  >
                    Ping Online
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="font-heading text-lg text-[#1F2A44]">
                    Item Sales Totals (Privacy-Safe)
                  </h2>
                  <span className="text-[11px] font-bold text-[#5B6475]">
                    No individual student data
                  </span>
                </div>
                <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                  {dash.topItemCounts.map((it) => (
                    <div
                      key={it.name_en}
                      className="flex items-center justify-between rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
                    >
                      <span className="font-bold">
                        {it.name_en}{" "}
                        <span className="text-xs font-normal text-[#5B6475]">({it.name_ta})</span>
                      </span>
                      <span className="font-bold">
                        {it.qty} sold · ₹{it.revenue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <h2 className="font-heading text-lg text-[#1F2A44]">
                  Uncollected (&gt;15m) &amp; Pending Payments
                </h2>
                <p className="text-xs text-[#5B6475]">
                  Decide refund policy for uncollected orders or resolve delayed bank confirmations.
                </p>
                <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                  {dash.uncollectedOrders.length === 0 ? (
                    <p className="py-8 text-center text-sm text-[#5B6475]">No issues right now.</p>
                  ) : (
                    dash.uncollectedOrders.map((o) => (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-3 text-xs"
                      >
                        <div>
                          <span className="font-mono-code font-bold">{o.token_display}</span> · ₹
                          {o.total_amount} ·{" "}
                          <span className="font-bold uppercase text-[#5B6475]">
                            {o.payment_status === "payment_pending"
                              ? "Payment pending"
                              : o.order_status}
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          {o.payment_status === "payment_pending" && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(o.id, "resolve_pending_paid")}
                              className="rounded-[8px] bg-[#1F2A44] px-2.5 py-1 font-bold text-[#FBF7F0]"
                            >
                              Mark Paid
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOrderAction(o.id, "refund_order")}
                            className="rounded-[8px] border border-[#1F2A44] bg-white px-2.5 py-1 font-bold text-[#1F2A44]"
                          >
                            Refund
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "ai" && ai && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#1F2A44] p-6 text-[#FBF7F0]">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#F28C28]">
                  <Sparkles className="h-3.5 w-3.5" /> QueueLess AI Forecasting
                </div>
                <h2 className="mt-1 font-heading text-2xl">How Every AI Feature Works</h2>
                <p className="mt-1 text-sm text-[#EADFCF]">
                  Bell timetable + Nov 2026–Jan 2027 calendar + 14-day order history ({ai.simulatedOrderCount} simulated + {ai.realOrderCount} live) + Open-Meteo Coimbatore weather.
                </p>
              </div>
              <div className="rounded-[8px] border border-[#EADFCF]/25 px-4 py-3 text-xs">
                <div className="font-bold uppercase text-[#F28C28]">Live Weather</div>
                <div className="mt-0.5 text-sm font-bold">{ai.weather.label_en}</div>
                <div className="text-[11px] text-[#EADFCF]/75">Source: {ai.weather.source}</div>
              </div>
            </div>

            <section className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-heading text-lg text-[#1F2A44]">
                  Batch Prep Suggestions (10 min before each rush window)
                </h3>
                {ai.hasSimulatedData && (
                  <span className="text-xs font-bold text-[#5B6475]">Simulated data</span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {ai.prepSuggestions.map((ps) => (
                  <div
                    key={ps.slot_label}
                    className="rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-4"
                  >
                    <div className="text-xs font-bold text-[#5B6475]">{ps.slot_label}</div>
                    <div className="mt-1 font-heading text-base text-[#1F2A44]">
                      {ps.summary_en}
                    </div>
                    <div className="mt-0.5 text-xs text-[#5B6475]">{ps.summary_ta}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
              <h3 className="font-heading text-lg text-[#1F2A44]">
                Rush Forecast · Slot Limits · Learned No-Show Rate
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#EADFCF] text-[#5B6475]">
                      <th className="py-2 pr-3">Window</th>
                      <th className="py-2 pr-3">Rush Level</th>
                      <th className="py-2 pr-3">Expected Orders</th>
                      <th className="py-2 pr-3">Slot Cap</th>
                      <th className="py-2 pr-3">Honest Wait</th>
                      <th className="py-2">No-Show Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EADFCF]">
                    {ai.rushForecast.map((slot) => (
                      <tr key={`${slot.start}-${slot.end}`}>
                        <td className="py-2.5 pr-3 font-bold">
                          {slot.start}–{slot.end}
                          <div className="text-[11px] font-normal text-[#5B6475]">{slot.reason}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-extrabold">{slot.rush_level}</td>
                        <td className="py-2.5 pr-3 font-bold">{slot.expected_orders}</td>
                        <td className="py-2.5 pr-3">
                          {slot.order_limit}{" "}
                          {slot.is_overloaded && (
                            <span className="rounded-[6px] bg-[#1F2A44] px-1.5 py-0.5 text-[10px] font-bold text-[#F28C28]">
                              CAP
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-bold">~{slot.estimated_wait_min} min</td>
                        <td className="py-2.5 font-bold text-[#5B6475]">
                          {slot.no_show_rate_pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {ai.explanations.map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-[12px] border border-[#EADFCF] bg-white p-4"
                >
                  <div className="flex items-center gap-1.5 font-heading text-base text-[#1F2A44]">
                    <Activity className="h-4 w-4 text-[#F28C28]" /> {ex.title}
                  </div>
                  <p className="mt-1.5 rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-2 text-[11px] text-[#1F2A44]">
                    {ex.formula}
                  </p>
                  <p className="mt-2 text-xs text-[#5B6475]">{ex.detail}</p>
                </div>
              ))}
            </section>
          </div>
        )}

        {tab === "menu" && dash && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddMenu}
              className="grid grid-cols-1 gap-3 rounded-[12px] border border-[#EADFCF] bg-white p-5 sm:grid-cols-4"
            >
              <h2 className="font-heading text-lg text-[#1F2A44] sm:col-span-4">
                Add New Menu Item
              </h2>
              <input
                required
                placeholder="Name (English)"
                value={newItem.name_en}
                onChange={(e) => setNewItem({ ...newItem, name_en: e.target.value })}
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
              <input
                required
                placeholder="Name (Tamil / தமிழ்)"
                value={newItem.name_ta}
                onChange={(e) => setNewItem({ ...newItem, name_ta: e.target.value })}
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
              <select
                value={newItem.category}
                onChange={(e) =>
                  setNewItem({ ...newItem, category: e.target.value as MenuCategory })
                }
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              >
                <option value="beverages">Beverages</option>
                <option value="snacks">Snacks</option>
                <option value="bakery">Bakery</option>
                <option value="breakfast">Breakfast</option>
                <option value="meals">Meals</option>
              </select>
              <input
                type="number"
                required
                min={1}
                placeholder="Price ₹"
                value={newItem.price}
                onChange={(e) => setNewItem({ ...newItem, price: Number(e.target.value) })}
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={1}
                placeholder="Prep min"
                value={newItem.prep_time_min}
                onChange={(e) => setNewItem({ ...newItem, prep_time_min: Number(e.target.value) })}
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                min={0}
                placeholder="Daily stock"
                value={newItem.daily_stock}
                onChange={(e) => setNewItem({ ...newItem, daily_stock: Number(e.target.value) })}
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-[#1F2A44]">
                <input
                  type="checkbox"
                  checked={newItem.is_ready_made}
                  onChange={(e) => setNewItem({ ...newItem, is_ready_made: e.target.checked })}
                />
                Ready-made (2 min)
              </label>
              <button
                type="submit"
                className="flex h-10 items-center justify-center gap-1 rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44]"
              >
                <Plus className="h-4 w-4" /> Add Item
              </button>
            </form>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {dash.menuItems.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-[12px] border border-[#EADFCF] bg-white p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={m.photo_url}
                      alt={m.name_en}
                      className="h-14 w-14 rounded-[8px] object-cover"
                    />
                    <div>
                      <div className="text-sm font-bold">
                        {m.name_en} · ₹{m.price}
                      </div>
                      <div className="text-xs text-[#5B6475]">
                        {m.name_ta} · {m.prep_time_min}m · {m.is_ready_made ? "Ready in 2m" : "Cooked"}
                      </div>
                      <div className="text-xs font-bold text-[#1F2A44]">
                        Stock: {m.remaining_stock} / {m.daily_stock}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        updateMenuItem(m.id, {
                          is_available: !m.is_available,
                          remaining_stock:
                            !m.is_available && m.remaining_stock === 0 ? 50 : m.remaining_stock,
                        })
                      }
                      className={`rounded-[8px] px-2.5 py-1 text-xs font-bold ${
                        m.is_available
                          ? "border border-[#EADFCF] bg-[#FBF7F0] text-[#1F2A44]"
                          : "bg-[#1F2A44] text-[#FBF7F0]"
                      }`}
                    >
                      {m.is_available ? "Available" : "Sold out"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMenuItem(m.id, {
                          remaining_stock: m.remaining_stock + 25,
                          is_available: true,
                        })
                      }
                      className="rounded-[8px] border border-[#EADFCF] bg-white px-2.5 py-1 text-[11px] font-bold text-[#5B6475]"
                    >
                      +25 Stock
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "staff" && dash && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] bg-[#1F2A44] p-4 text-[#FBF7F0]">
              <div>
                <div className="flex items-center gap-1.5 font-heading text-base">
                  <ShieldAlert className="h-4 w-4 text-[#F28C28]" /> Force Sign-Out All Devices
                </div>
                <p className="text-xs text-[#EADFCF]">
                  Revokes all active sessions on every kitchen, counter, service, and board tablet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAccountAction("logout_all_devices")}
                className="flex h-10 items-center gap-1.5 rounded-[8px] bg-[#F28C28] px-4 text-xs font-extrabold text-[#1F2A44]"
              >
                <LogOut className="h-4 w-4" /> Log Out All Devices
              </button>
            </div>

            <form
              onSubmit={handleCreateStaff}
              className="grid grid-cols-1 gap-3 rounded-[12px] border border-[#EADFCF] bg-white p-5 sm:grid-cols-4"
            >
              <h2 className="font-heading text-lg text-[#1F2A44] sm:col-span-4">
                Create Staff Account (Unique 4-Digit PIN)
              </h2>
              <input
                required
                placeholder="Staff Full Name"
                value={newStaff.fullName}
                onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
              <select
                value={newStaff.role}
                onChange={(e) =>
                  setNewStaff({
                    ...newStaff,
                    role: e.target.value as "counter" | "cook" | "service" | "owner",
                  })
                }
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              >
                <option value="counter">Counter</option>
                <option value="cook">Cook (Kitchen)</option>
                <option value="service">Service Desk</option>
                <option value="owner">Owner</option>
              </select>
              <input
                required
                maxLength={4}
                placeholder="4-digit PIN"
                value={newStaff.pin}
                onChange={(e) =>
                  setNewStaff({ ...newStaff, pin: e.target.value.replace(/\D/g, "") })
                }
                className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 font-mono-code text-sm"
              />
              <button
                type="submit"
                className="h-10 rounded-[8px] bg-[#1F2A44] text-sm font-bold text-[#FBF7F0]"
              >
                Create Staff
              </button>
            </form>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <h3 className="font-heading text-base text-[#1F2A44]">Staff Accounts</h3>
                <div className="mt-3 space-y-2">
                  {dash.staffAccounts.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#1F2A44]">{s.full_name}</div>
                        <div className="uppercase text-[#5B6475]">{s.role}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAccountAction("toggle_active", s.id)}
                        className={`rounded-[8px] px-3 py-1.5 font-bold ${
                          s.is_active
                            ? "border border-[#EADFCF] bg-white text-[#1F2A44]"
                            : "bg-[#1F2A44] text-[#FBF7F0]"
                        }`}
                      >
                        {s.is_active ? "Active (Disable)" : "Disabled (Enable)"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <h3 className="font-heading text-base text-[#1F2A44]">
                  Student Accounts (Block / Reset Only)
                </h3>
                <div className="mt-3 space-y-2">
                  {dash.customerAccounts.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-[#1F2A44]">{c.full_name}</div>
                        <div className="font-mono-code text-[#5B6475]">
                          {c.roll_number} · {c.email || "Unbound"}
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAccountAction("reset_account", c.id)}
                          className="rounded-[8px] border border-[#EADFCF] bg-white px-2.5 py-1.5 font-bold text-[#1F2A44]"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAccountAction("toggle_active", c.id)}
                          className="rounded-[8px] bg-[#1F2A44] px-2.5 py-1.5 font-bold text-[#FBF7F0]"
                        >
                          {c.is_active ? "Block" : "Unblock"}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === "cash" && dash && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleSaveCashReport}
              className="space-y-4 rounded-[12px] border border-[#EADFCF] bg-white p-5"
            >
              <h2 className="font-heading text-lg text-[#1F2A44]">
                Daily Cash Reconciliation ({dash.todayDate})
              </h2>
              <div className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-4">
                <div className="text-xs font-bold text-[#5B6475]">
                  System Cash Orders Total Today
                </div>
                <div className="font-heading text-3xl text-[#1F2A44]">
                  ₹{dash.summary.todayCash}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1F2A44]">
                  Physical Counter Cash Counted (₹)
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  placeholder={String(dash.summary.todayCash)}
                  className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3.5 py-2.5 text-base font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1F2A44]">Notes</label>
                <input
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  placeholder="Shift handover notes..."
                  className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="h-11 w-full rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44]"
              >
                Save Daily Cash Report
              </button>
            </form>

            <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
              <h3 className="font-heading text-lg text-[#1F2A44]">Recorded Cash Reports</h3>
              <div className="mt-3 space-y-2">
                {dash.cashReports.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#5B6475]">No reports logged yet.</p>
                ) : (
                  dash.cashReports.map((r) => (
                    <div
                      key={r.report_date}
                      className="rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-3 text-xs"
                    >
                      <div className="flex justify-between font-bold">
                        <span>{r.report_date}</span>
                        <span>
                          Diff:{" "}
                          {r.discrepancy >= 0
                            ? `+₹${r.discrepancy}`
                            : `-₹${Math.abs(r.discrepancy)}`}
                        </span>
                      </div>
                      <div className="mt-1 text-[#5B6475]">
                        System: ₹{r.system_cash_total} · Counted: ₹{r.counted_cash_total}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {tab === "settings" && cfg && (
          <form
            onSubmit={handleSaveSettings}
            className="grid grid-cols-1 gap-4 rounded-[12px] border border-[#EADFCF] bg-white p-5 sm:grid-cols-2"
          >
            <h2 className="font-heading text-lg text-[#1F2A44] sm:col-span-2">
              Café Hours, Geofence Location &amp; Capacity
            </h2>
            <div>
              <label className="block text-xs font-bold text-[#5B6475]">Open Time (IST)</label>
              <input
                type="time"
                value={cfg.open_time}
                onChange={(e) => setCfg({ ...cfg, open_time: e.target.value })}
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5B6475]">Close Time (IST)</label>
              <input
                type="time"
                value={cfg.close_time}
                onChange={(e) => setCfg({ ...cfg, close_time: e.target.value })}
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5B6475]">Café Latitude</label>
              <input
                type="number"
                step="0.0001"
                value={cfg.cafe_lat}
                onChange={(e) => setCfg({ ...cfg, cafe_lat: Number(e.target.value) })}
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5B6475]">Café Longitude</label>
              <input
                type="number"
                step="0.0001"
                value={cfg.cafe_lng}
                onChange={(e) => setCfg({ ...cfg, cafe_lng: Number(e.target.value) })}
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5B6475]">
                Geofence Radius (meters)
              </label>
              <input
                type="number"
                min={10}
                max={500}
                value={cfg.cafe_radius_m}
                onChange={(e) => setCfg({ ...cfg, cafe_radius_m: Number(e.target.value) })}
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5B6475]">
                Max Orders per Rush Slot
              </label>
              <input
                type="number"
                min={5}
                max={300}
                value={cfg.max_orders_per_slot}
                onChange={(e) => setCfg({ ...cfg, max_orders_per_slot: Number(e.target.value) })}
                className="mt-1 w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-[#1F2A44] sm:col-span-2">
              <input
                type="checkbox"
                checked={cfg.demo_force_open}
                onChange={(e) => setCfg({ ...cfg, demo_force_open: e.target.checked })}
              />
              Force Café OPEN (useful for after-hours or holiday demos)
            </label>
            <button
              type="submit"
              className="h-11 rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] sm:col-span-2"
            >
              Save Café Settings
            </button>
          </form>
        )}

        {tab === "audit" && dash && (
          <div className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
            <h2 className="font-heading text-lg text-[#1F2A44]">
              Staff Audit Log (Who · What · When · Order ID)
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#EADFCF] text-[#5B6475]">
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">Who</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Order ID</th>
                    <th className="py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EADFCF]">
                  {dash.auditLog.map((entry) => (
                    <tr key={entry.id}>
                      <td className="whitespace-nowrap py-2 pr-3 text-[#5B6475]">
                        {new Date(entry.created_at).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 pr-3 font-bold">
                        {entry.actor_name}{" "}
                        <span className="uppercase text-[#5B6475]">({entry.actor_role})</span>
                      </td>
                      <td className="py-2 pr-3 font-mono-code font-bold text-[#1F2A44]">
                        {entry.action}
                      </td>
                      <td className="py-2 pr-3 font-mono-code text-[#5B6475]">
                        {entry.order_id || "—"}
                      </td>
                      <td className="py-2 font-mono-code text-[11px] text-[#5B6475]">
                        {JSON.stringify(entry.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
