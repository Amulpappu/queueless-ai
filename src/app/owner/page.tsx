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
      subtitle="Full café admin: menu, stock, hours, staff PINs, cash reconciliation, AI insights & audit log."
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

  // Add Menu Item form
  const [newItem, setNewItem] = useState({
    name_en: "",
    name_ta: "",
    category: "snacks" as MenuCategory,
    price: 30,
    prep_time_min: 3,
    is_ready_made: false,
    daily_stock: 60,
  });

  // Add Staff form
  const [newStaff, setNewStaff] = useState({
    fullName: "",
    role: "counter" as "counter" | "cook" | "service" | "owner",
    pin: "",
  });

  // Cash Report form
  const [countedCash, setCountedCash] = useState("");
  const [cashNotes, setCashNotes] = useState("");

  // Settings form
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
      notify("Menu item added!");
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
    notify(offline ? "Simulated café device offline (>2m). Online ordering paused!" : "Heartbeat restored.");
    loadAll();
  }

  return (
    <div className="min-h-screen bg-stone-100 text-stone-900">
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white px-4 py-3">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-1 rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> App
            </Link>
            <div>
              <h1 className="text-lg font-extrabold">Owner Dashboard · Rathinam Café</h1>
              <p className="text-xs text-stone-500">Signed in: {user?.full_name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {dash?.summary.hasSimulatedData && (
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
                Includes Simulated data (2-week demo)
              </span>
            )}
            <button
              onClick={logout}
              className="rounded-full bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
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
                className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                  tab === tItem.id
                    ? "bg-orange-600 text-white"
                    : "bg-stone-100 text-stone-700 hover:bg-stone-200"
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
          <div className="rounded-2xl bg-stone-900 px-4 py-3 text-sm font-semibold text-white">
            {toast}
          </div>
        )}

        {/* TAB 1: OVERVIEW & SALES (Privacy-preserving totals & item counts only) */}
        {tab === "overview" && dash && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <div className="text-xs font-semibold text-stone-500">Today&apos;s Revenue</div>
                <div className="mt-1 text-3xl font-black text-stone-900">
                  ₹{dash.summary.todayRevenue}
                </div>
                <div className="mt-1 text-xs text-stone-500">
                  {dash.summary.todayOrdersCount} paid orders
                </div>
              </div>
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <div className="text-xs font-semibold text-stone-500">Today Cash vs UPI</div>
                <div className="mt-1 text-xl font-black text-emerald-700">
                  Cash ₹{dash.summary.todayCash}
                </div>
                <div className="text-sm font-bold text-indigo-700">
                  UPI ₹{dash.summary.todayUpi}
                </div>
              </div>
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <div className="text-xs font-semibold text-stone-500">14-Day Total (Demo)</div>
                <div className="mt-1 text-3xl font-black text-orange-600">
                  ₹{dash.summary.total14DayRevenue}
                </div>
                <div className="mt-1 text-xs text-stone-500">
                  {dash.summary.total14DayOrders} orders (Simulated data)
                </div>
              </div>
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-stone-500">Café Device Heartbeat</span>
                  <HeartPulse
                    className={`h-4 w-4 ${
                      dash.heartbeat.is_online ? "text-emerald-600" : "text-red-600"
                    }`}
                  />
                </div>
                <div className="mt-1 text-lg font-black">
                  {dash.heartbeat.is_online ? "ONLINE" : "PAUSED (>2m offline)"}
                </div>
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleHeartbeatSimulation(true)}
                    className="rounded-lg bg-red-100 px-2 py-1 text-[11px] font-bold text-red-700"
                  >
                    Simulate Offline
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleHeartbeatSimulation(false)}
                    className="rounded-lg bg-emerald-100 px-2 py-1 text-[11px] font-bold text-emerald-700"
                  >
                    Ping Online
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Aggregated Item Counts ONLY (Privacy enforced) */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-extrabold">Item Sales Totals (Privacy-Safe)</h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                    No Individual Student Data
                  </span>
                </div>
                <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                  {dash.topItemCounts.map((it) => (
                    <div
                      key={it.name_en}
                      className="flex items-center justify-between rounded-xl bg-stone-50 px-3 py-2 text-sm"
                    >
                      <span className="font-semibold">
                        {it.name_en} <span className="text-xs text-stone-400">({it.name_ta})</span>
                      </span>
                      <span className="font-bold">
                        {it.qty} sold · ₹{it.revenue}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Uncollected & Pending Payment Resolution */}
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <h2 className="text-base font-extrabold">
                  Uncollected (&gt;15m) &amp; Pending Payments
                </h2>
                <p className="text-xs text-stone-500">
                  Owner decides refund policy for uncollected orders or resolves delayed bank payments.
                </p>
                <div className="mt-3 max-h-80 space-y-2 overflow-y-auto">
                  {dash.uncollectedOrders.length === 0 ? (
                    <p className="py-8 text-center text-sm text-stone-400">No issues right now.</p>
                  ) : (
                    dash.uncollectedOrders.map((o) => (
                      <div
                        key={o.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-200 p-3 text-xs"
                      >
                        <div>
                          <span className="font-mono font-bold">{o.token_display}</span> · ₹{o.total_amount}{" "}
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 font-bold uppercase text-amber-800">
                            {o.payment_status === "payment_pending"
                              ? "PAYMENT PENDING"
                              : o.order_status}
                          </span>
                        </div>
                        <div className="flex gap-1.5">
                          {o.payment_status === "payment_pending" && (
                            <button
                              type="button"
                              onClick={() => handleOrderAction(o.id, "resolve_pending_paid")}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white"
                            >
                              Mark Paid
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOrderAction(o.id, "refund_order")}
                            className="rounded-lg bg-red-600 px-2.5 py-1 font-bold text-white"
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

        {/* TAB 2: AI INSIGHTS */}
        {tab === "ai" && ai && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-indigo-600 to-orange-600 p-6 text-white">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
                  <Sparkles className="h-3.5 w-3.5" /> QueueLess AI Forecasting Engine
                </div>
                <h2 className="mt-2 text-2xl font-black">How Every AI Feature Works</h2>
                <p className="mt-1 text-sm text-white/85">
                  Powered by Rathinam bell timetable, Nov 2026–Jan 2027 holiday calendar, 14-day order history ({ai.simulatedOrderCount} simulated + {ai.realOrderCount} live), and Open-Meteo Coimbatore weather.
                </p>
              </div>
              <div className="rounded-2xl bg-black/25 px-4 py-3 text-xs">
                <div className="font-bold uppercase text-amber-200">Live Weather Factor</div>
                <div className="mt-0.5 text-sm font-extrabold">{ai.weather.label_en}</div>
                <div className="text-[11px] text-white/75">Source: {ai.weather.source}</div>
              </div>
            </div>

            {/* Batch Prep Suggestions */}
            <section className="rounded-3xl border border-stone-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold">
                  Batch Prep Suggestions (10 min before each rush window)
                </h3>
                {ai.hasSimulatedData && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-800">
                    Simulated data
                  </span>
                )}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                {ai.prepSuggestions.map((ps) => (
                  <div
                    key={ps.slot_label}
                    className="rounded-2xl border border-orange-200 bg-orange-50/50 p-4"
                  >
                    <div className="text-xs font-bold text-orange-700">{ps.slot_label}</div>
                    <div className="mt-1 text-base font-extrabold text-stone-900">
                      {ps.summary_en}
                    </div>
                    <div className="mt-0.5 text-xs text-stone-600">{ps.summary_ta}</div>
                  </div>
                ))}
              </div>
            </section>

            {/* Rush Forecast + Slot Limits + No-Show Learning Table */}
            <section className="rounded-3xl border border-stone-200 bg-white p-5">
              <h3 className="text-base font-extrabold">
                Rush Forecast per Slot · Order Limits · Learned No-Show Rate
              </h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-stone-200 text-stone-500">
                      <th className="py-2 pr-3">Window</th>
                      <th className="py-2 pr-3">Rush Level</th>
                      <th className="py-2 pr-3">Expected Orders</th>
                      <th className="py-2 pr-3">Slot Cap</th>
                      <th className="py-2 pr-3">Honest Wait</th>
                      <th className="py-2">No-Show Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {ai.rushForecast.map((slot) => (
                      <tr key={`${slot.start}-${slot.end}`}>
                        <td className="py-2.5 pr-3 font-bold">
                          {slot.start}–{slot.end}
                          <div className="text-[11px] font-normal text-stone-500">{slot.reason}</div>
                        </td>
                        <td className="py-2.5 pr-3 font-extrabold">{slot.rush_level}</td>
                        <td className="py-2.5 pr-3 font-bold">{slot.expected_orders}</td>
                        <td className="py-2.5 pr-3">
                          {slot.order_limit}{" "}
                          {slot.is_overloaded && (
                            <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-bold text-red-700">
                              OVERLOAD CAP
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-bold">~{slot.estimated_wait_min} min</td>
                        <td className="py-2.5 font-semibold text-amber-800">
                          {slot.no_show_rate_pct}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Transparent Explanations of all 6 AI Features */}
            <section className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {ai.explanations.map((ex) => (
                <div key={ex.id} className="rounded-2xl border border-stone-200 bg-white p-4">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-stone-900">
                    <Activity className="h-4 w-4 text-indigo-600" /> {ex.title}
                  </div>
                  <p className="mt-1.5 rounded-lg bg-stone-50 p-2 font-mono text-[11px] text-stone-700">
                    {ex.formula}
                  </p>
                  <p className="mt-2 text-xs text-stone-600">{ex.detail}</p>
                </div>
              ))}
            </section>
          </div>
        )}

        {/* TAB 3: MENU & DAILY STOCK */}
        {tab === "menu" && dash && (
          <div className="space-y-6">
            <form
              onSubmit={handleAddMenu}
              className="grid grid-cols-1 gap-3 rounded-3xl border border-stone-200 bg-white p-5 sm:grid-cols-4"
            >
              <h2 className="text-base font-extrabold sm:col-span-4">Add New Menu Item</h2>
              <input
                required
                placeholder="Name (English)"
                value={newItem.name_en}
                onChange={(e) => setNewItem({ ...newItem, name_en: e.target.value })}
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
              <input
                required
                placeholder="Name (Tamil / தமிழ்)"
                value={newItem.name_ta}
                onChange={(e) => setNewItem({ ...newItem, name_ta: e.target.value })}
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
              <select
                value={newItem.category}
                onChange={(e) =>
                  setNewItem({ ...newItem, category: e.target.value as MenuCategory })
                }
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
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
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
              <input
                type="number"
                required
                min={1}
                placeholder="Prep min"
                value={newItem.prep_time_min}
                onChange={(e) => setNewItem({ ...newItem, prep_time_min: Number(e.target.value) })}
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
              <input
                type="number"
                required
                min={0}
                placeholder="Daily stock"
                value={newItem.daily_stock}
                onChange={(e) => setNewItem({ ...newItem, daily_stock: Number(e.target.value) })}
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-stone-700">
                <input
                  type="checkbox"
                  checked={newItem.is_ready_made}
                  onChange={(e) => setNewItem({ ...newItem, is_ready_made: e.target.checked })}
                />
                Ready-made (Express lane)
              </label>
              <button
                type="submit"
                className="flex items-center justify-center gap-1 rounded-xl bg-orange-600 py-2.5 text-sm font-bold text-white"
              >
                <Plus className="h-4 w-4" /> Add Item
              </button>
            </form>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {dash.menuItems.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3.5"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={m.photo_url}
                      alt={m.name_en}
                      className="h-14 w-14 rounded-xl object-cover"
                    />
                    <div>
                      <div className="text-sm font-extrabold">
                        {m.name_en} · ₹{m.price}
                      </div>
                      <div className="text-xs text-stone-500">
                        {m.name_ta} · {m.prep_time_min}m · {m.is_ready_made ? "Express" : "Cooked"}
                      </div>
                      <div className="text-xs font-semibold text-stone-600">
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
                          remaining_stock: !m.is_available && m.remaining_stock === 0 ? 50 : m.remaining_stock,
                        })
                      }
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                        m.is_available
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-red-100 text-red-700"
                      }`}
                    >
                      {m.is_available ? "In Stock" : "Sold Out"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateMenuItem(m.id, { remaining_stock: m.remaining_stock + 25, is_available: true })
                      }
                      className="rounded-lg bg-stone-100 px-2.5 py-1 text-[11px] font-semibold text-stone-700"
                    >
                      +25 Stock
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 4: STAFF & CUSTOMER ACCOUNTS */}
        {tab === "staff" && dash && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-red-200 bg-red-50 p-4">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-red-800">
                  <ShieldAlert className="h-4 w-4" /> Security Control: Force Sign-Out
                </div>
                <p className="text-xs text-red-700">
                  Immediately revokes all active sessions on every kitchen, counter, service, and board tablet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleAccountAction("logout_all_devices")}
                className="flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-red-500"
              >
                <LogOut className="h-4 w-4" /> Log Out All Devices
              </button>
            </div>

            <form
              onSubmit={handleCreateStaff}
              className="grid grid-cols-1 gap-3 rounded-3xl border border-stone-200 bg-white p-5 sm:grid-cols-4"
            >
              <h2 className="text-base font-extrabold sm:col-span-4">Create Staff Account (Unique 4-Digit PIN)</h2>
              <input
                required
                placeholder="Staff Full Name"
                value={newStaff.fullName}
                onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
              <select
                value={newStaff.role}
                onChange={(e) =>
                  setNewStaff({
                    ...newStaff,
                    role: e.target.value as "counter" | "cook" | "service" | "owner",
                  })
                }
                className="rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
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
                className="rounded-xl border border-stone-300 px-3 py-2.5 font-mono text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-stone-900 py-2.5 text-sm font-bold text-white"
              >
                Create Staff
              </button>
            </form>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <h3 className="text-base font-extrabold">Staff Accounts</h3>
                <div className="mt-3 space-y-2">
                  {dash.staffAccounts.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-xl bg-stone-50 p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-stone-900">{s.full_name}</div>
                        <div className="uppercase text-stone-500">{s.role}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAccountAction("toggle_active", s.id)}
                        className={`rounded-lg px-3 py-1.5 font-bold ${
                          s.is_active
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {s.is_active ? "Active (Disable)" : "Disabled (Enable)"}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-stone-200 bg-white p-5">
                <h3 className="text-base font-extrabold">
                  Student Accounts (Block / Reset Only — No Spending Shown)
                </h3>
                <div className="mt-3 space-y-2">
                  {dash.customerAccounts.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-xl bg-stone-50 p-3 text-xs"
                    >
                      <div>
                        <div className="font-bold text-stone-900">{c.full_name}</div>
                        <div className="font-mono text-stone-500">
                          {c.roll_number} · {c.email || "Unbound"}
                        </div>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAccountAction("reset_account", c.id)}
                          className="rounded-lg bg-amber-100 px-2.5 py-1.5 font-bold text-amber-900"
                        >
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAccountAction("toggle_active", c.id)}
                          className={`rounded-lg px-2.5 py-1.5 font-bold ${
                            c.is_active ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-800"
                          }`}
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

        {/* TAB 5: DAILY CASH REPORT */}
        {tab === "cash" && dash && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleSaveCashReport}
              className="space-y-4 rounded-3xl border border-stone-200 bg-white p-5"
            >
              <h2 className="text-base font-extrabold">
                Daily Cash Reconciliation ({dash.todayDate})
              </h2>
              <div className="rounded-2xl bg-emerald-50 p-4">
                <div className="text-xs font-semibold text-emerald-700">
                  System Cash Orders Total Today
                </div>
                <div className="text-3xl font-black text-emerald-900">
                  ₹{dash.summary.todayCash}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600">
                  Physical Counter Cash Counted (₹)
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={countedCash}
                  onChange={(e) => setCountedCash(e.target.value)}
                  placeholder={String(dash.summary.todayCash)}
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-3 text-base font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-600">Notes</label>
                <input
                  value={cashNotes}
                  onChange={(e) => setCashNotes(e.target.value)}
                  placeholder="Shift handover notes..."
                  className="mt-1 w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-stone-900 py-3 text-sm font-bold text-white"
              >
                Save Daily Cash Report
              </button>
            </form>

            <div className="rounded-3xl border border-stone-200 bg-white p-5">
              <h3 className="text-base font-extrabold">Recorded Cash Reports</h3>
              <div className="mt-3 space-y-2">
                {dash.cashReports.length === 0 ? (
                  <p className="py-8 text-center text-sm text-stone-400">No reports logged yet.</p>
                ) : (
                  dash.cashReports.map((r) => (
                    <div
                      key={r.report_date}
                      className="rounded-xl border border-stone-200 p-3 text-xs"
                    >
                      <div className="flex justify-between font-bold">
                        <span>{r.report_date}</span>
                        <span
                          className={
                            r.discrepancy === 0 ? "text-emerald-700" : "text-red-700"
                          }
                        >
                          Diff: {r.discrepancy >= 0 ? `+₹${r.discrepancy}` : `-₹${Math.abs(r.discrepancy)}`}
                        </span>
                      </div>
                      <div className="mt-1 text-stone-600">
                        System: ₹{r.system_cash_total} · Counted: ₹{r.counted_cash_total}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: CAFÉ HOURS, LOCATION & RADIUS */}
        {tab === "settings" && cfg && (
          <form
            onSubmit={handleSaveSettings}
            className="grid grid-cols-1 gap-4 rounded-3xl border border-stone-200 bg-white p-5 sm:grid-cols-2"
          >
            <h2 className="text-base font-extrabold sm:col-span-2">
              Café Hours, Geofence Location &amp; Capacity
            </h2>
            <div>
              <label className="block text-xs font-bold text-stone-600">Open Time (IST)</label>
              <input
                type="time"
                value={cfg.open_time}
                onChange={(e) => setCfg({ ...cfg, open_time: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600">Close Time (IST)</label>
              <input
                type="time"
                value={cfg.close_time}
                onChange={(e) => setCfg({ ...cfg, close_time: e.target.value })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600">Café Latitude</label>
              <input
                type="number"
                step="0.0001"
                value={cfg.cafe_lat}
                onChange={(e) => setCfg({ ...cfg, cafe_lat: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600">Café Longitude</label>
              <input
                type="number"
                step="0.0001"
                value={cfg.cafe_lng}
                onChange={(e) => setCfg({ ...cfg, cafe_lng: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600">Geofence Radius (meters)</label>
              <input
                type="number"
                min={10}
                max={500}
                value={cfg.cafe_radius_m}
                onChange={(e) => setCfg({ ...cfg, cafe_radius_m: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-stone-600">Max Orders per Rush Slot</label>
              <input
                type="number"
                min={5}
                max={300}
                value={cfg.max_orders_per_slot}
                onChange={(e) => setCfg({ ...cfg, max_orders_per_slot: Number(e.target.value) })}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-bold text-stone-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={cfg.demo_force_open}
                onChange={(e) => setCfg({ ...cfg, demo_force_open: e.target.checked })}
              />
              Force Café OPEN (useful for after-hours or holiday demos)
            </label>
            <button
              type="submit"
              className="rounded-xl bg-orange-600 py-3 text-sm font-bold text-white sm:col-span-2"
            >
              Save Café Settings
            </button>
          </form>
        )}

        {/* TAB 7: AUDIT LOG */}
        {tab === "audit" && dash && (
          <div className="rounded-3xl border border-stone-200 bg-white p-5">
            <h2 className="text-base font-extrabold">
              Staff Audit Log (Who · What · When · Order ID)
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500">
                    <th className="py-2 pr-3">When</th>
                    <th className="py-2 pr-3">Who</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Order ID</th>
                    <th className="py-2">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {dash.auditLog.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2 pr-3 whitespace-nowrap text-stone-500">
                        {new Date(entry.created_at).toLocaleString("en-IN")}
                      </td>
                      <td className="py-2 pr-3 font-bold">
                        {entry.actor_name}{" "}
                        <span className="uppercase text-stone-400">({entry.actor_role})</span>
                      </td>
                      <td className="py-2 pr-3 font-mono font-bold text-orange-700">
                        {entry.action}
                      </td>
                      <td className="py-2 pr-3 font-mono text-stone-500">
                        {entry.order_id || "—"}
                      </td>
                      <td className="py-2 font-mono text-[11px] text-stone-600">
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
