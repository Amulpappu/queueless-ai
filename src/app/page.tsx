"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bell,
  Clock,
  CloudRain,
  Flame,
  Heart,
  History,
  Languages,
  Lock,
  LogOut,
  Minus,
  Plus,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  Sun,
  User,
  UtensilsCrossed,
  Wallet,
  Zap,
} from "lucide-react";
import { useApp } from "@/components/AppContext";
import { CustomerLoginModal } from "@/components/CustomerLoginModal";
import { QrScannerModal } from "@/components/QrScannerModal";
import { RazorpayTestModal } from "@/components/RazorpayTestModal";
import { t } from "@/lib/i18n";
import type {
  DeviceHeartbeat,
  Favourite,
  MenuCategory,
  MenuItem,
  Order,
  OrderSession,
  PersonalSuggestion,
  RushLevel,
  WeatherInfo,
} from "@/types";

interface StatusPayload {
  demoMode: boolean;
  openStatus: {
    isOpen: boolean;
    reason_en: string;
    reason_ta: string;
    opensAt: string;
    closesAt: string;
    isHoliday: boolean;
    holidayName: string | null;
  };
  rushMeter: {
    level: RushLevel;
    waitMin: number;
    pendingOrders: number;
    reason: string;
    isOverloaded: boolean;
  };
  weather: WeatherInfo;
  heartbeat: DeviceHeartbeat;
  cafeConfig: {
    open_time: string;
    close_time: string;
    working_days: string;
    cafe_lat: number;
    cafe_lng: number;
    cafe_radius_m: number;
  };
  menuItems: MenuItem[];
  orderSession: OrderSession | null;
  personalSuggestion: PersonalSuggestion | null;
}

interface ExpensesPayload {
  thisWeek: number;
  thisMonth: number;
  totalOrders: number;
  byCategory: Record<MenuCategory, number>;
  monthlyBudget: number | null;
  budgetPct: number | null;
  budgetAlert80: boolean;
  hasSimulatedData: boolean;
}

const RUSH_STYLES: Record<RushLevel, string> = {
  LOW: "bg-emerald-100 text-emerald-800 border-emerald-200",
  MEDIUM: "bg-amber-100 text-amber-900 border-amber-200",
  HIGH: "bg-orange-100 text-orange-900 border-orange-300",
  VERY_HIGH: "bg-red-100 text-red-900 border-red-300",
};

export default function CustomerAppPage() {
  const { lang, toggleLang, user, orderSession, demoMode, refreshAuth, logout } = useApp();
  const copy = t(lang);

  const [tab, setTab] = useState<"menu" | "orders" | "favourites" | "expenses">("menu");
  const [category, setCategory] = useState<"all" | MenuCategory>("all");
  const [statusData, setStatusData] = useState<StatusPayload | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [favourites, setFavourites] = useState<Favourite[]>([]);
  const [expenses, setExpenses] = useState<ExpensesPayload | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>("");

  const [loginOpen, setLoginOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [urlQrCode, setUrlQrCode] = useState<string | null>(null);

  const [checkoutOrder, setCheckoutOrder] = useState<Order | null>(null);
  const [checkoutRzp, setCheckoutRzp] = useState<{
    mode: "razorpay_test" | "demo_test";
    keyId: string;
    razorpayOrderId: string;
    amountPaise: number;
    currency: string;
    demoPaymentId: string;
    demoSignature: string;
  } | null>(null);
  const [rzpOpen, setRzpOpen] = useState(false);

  const [placingOrder, setPlacingOrder] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [budgetInput, setBudgetInput] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const notifiedOrderRef = useRef<Set<string>>(new Set());

  const activeSession = statusData?.orderSession || orderSession;
  const isOrderMode =
    user?.role === "customer" &&
    Boolean(activeSession && (activeSession.status === "active" || activeSession.status === "payment_paused"));

  // Parse ?qr= from URL if student scanned a QR link directly
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qrParam = params.get("qr");
    if (qrParam) {
      setUrlQrCode(qrParam);
      setQrOpen(true);
    }
  }, []);

  // 1-second tick for Order Mode 10-min countdown
  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 4000);
  }, []);

  const fetchAll = useCallback(async () => {
    try {
      const statusRes = await fetch("/api/status", { cache: "no-store" });
      if (statusRes.ok) {
        const sData: StatusPayload = await statusRes.json();
        setStatusData(sData);
      }

      if (user?.role === "customer") {
        const [ordRes, favRes, expRes] = await Promise.all([
          fetch("/api/orders", { cache: "no-store" }),
          fetch("/api/customer/favourites", { cache: "no-store" }),
          fetch("/api/customer/expenses", { cache: "no-store" }),
        ]);
        if (ordRes.ok) {
          const d = await ordRes.json();
          setOrders(d.orders || []);
        }
        if (favRes.ok) {
          const d = await favRes.json();
          setFavourites(d.favourites || []);
        }
        if (expRes.ok) {
          const d: ExpensesPayload = await expRes.json();
          setExpenses(d);
          if (d.monthlyBudget !== null) setBudgetInput(String(d.monthlyBudget));
        }
      } else {
        setOrders([]);
        setFavourites([]);
        setExpenses(null);
      }
    } catch {
      // keep existing UI on weak signal
    }
  }, [user]);

  useEffect(() => {
    fetchAll();
    const poll = setInterval(fetchAll, 8000);
    return () => clearInterval(poll);
  }, [fetchAll]);

  // Browser notification when active order becomes READY + 5-min reminder
  const activeOrder = useMemo(
    () =>
      orders.find((o) =>
        ["awaiting_payment", "paid", "preparing", "ready"].includes(o.order_status)
      ) || null,
    [orders]
  );

  useEffect(() => {
    if (!activeOrder) return;
    if (activeOrder.order_status === "ready" && !notifiedOrderRef.current.has(activeOrder.id)) {
      notifiedOrderRef.current.add(activeOrder.id);
      showToast(`Order ${activeOrder.token_display} is READY! Pickup code: ${activeOrder.pickup_code}`);
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted") {
          new Notification("QueueLess AI · Order Ready!", {
            body: `Token ${activeOrder.token_display} is ready. Pickup code: ${activeOrder.pickup_code}`,
          });
        }
      }
    }
  }, [activeOrder, showToast]);

  // Clear cart if order mode expires or is revoked
  useEffect(() => {
    if (!isOrderMode && Object.keys(cart).length > 0) {
      setCart({});
      setCartOpen(false);
    }
  }, [isOrderMode, cart]);

  const menuItems = statusData?.menuItems || [];
  const filteredMenu = useMemo(
    () =>
      category === "all"
        ? menuItems
        : menuItems.filter((m) => m.category === category),
    [menuItems, category]
  );

  const favItemIds = useMemo(
    () => new Set(favourites.filter((f) => f.fav_type === "item" && f.menu_item_id).map((f) => f.menu_item_id!)),
    [favourites]
  );

  const favOrderIds = useMemo(
    () => new Set(favourites.filter((f) => f.fav_type === "order" && f.source_order_id).map((f) => f.source_order_id!)),
    [favourites]
  );

  const cartEntries = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => {
        const item = menuItems.find((m) => m.id === id);
        return item ? { item, qty } : null;
      })
      .filter((x): x is { item: MenuItem; qty: number } => Boolean(x));
  }, [cart, menuItems]);

  const cartCount = cartEntries.reduce((s, e) => s + e.qty, 0);
  const cartTotal = cartEntries.reduce((s, e) => s + e.item.price * e.qty, 0);
  const isBulkCart = cartCount > 10;

  function updateCartQty(menuItemId: string, delta: number) {
    if (!isOrderMode) {
      showToast(copy.cartLocked);
      return;
    }
    setCart((prev) => {
      const current = prev[menuItemId] || 0;
      const next = Math.max(0, Math.min(5, current + delta)); // Max 5 of any single item
      if (current + delta > 5) {
        showToast("Max 5 of any single item per order.");
      }
      const copyCart = { ...prev };
      if (next === 0) delete copyCart[menuItemId];
      else copyCart[menuItemId] = next;
      return copyCart;
    });
    // Reset idempotency key when cart changes
    setIdempotencyKey(`idem-${crypto.randomUUID()}`);
  }

  function addBundleToCart(items: Array<{ menu_item_id: string; quantity: number }>) {
    if (!isOrderMode) {
      setQrOpen(true);
      showToast("Scan Café QR first to unlock Order Mode.");
      return;
    }
    setCart((prev) => {
      const next = { ...prev };
      for (const it of items) {
        const m = menuItems.find((x) => x.id === it.menu_item_id);
        if (m && m.is_available && m.remaining_stock > 0) {
          next[m.id] = Math.min(5, (next[m.id] || 0) + it.quantity);
        }
      }
      return next;
    });
    setIdempotencyKey(`idem-${crypto.randomUUID()}`);
    setCartOpen(true);
    showToast("Added to your cart!");
  }

  async function toggleFavourite(
    favType: "item" | "order",
    targetId: string,
    label: string
  ) {
    if (!user || user.role !== "customer") {
      setLoginOpen(true);
      return;
    }
    const res = await fetch("/api/customer/favourites", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        favType,
        menuItemId: favType === "item" ? targetId : null,
        sourceOrderId: favType === "order" ? targetId : null,
        label,
      }),
    });
    if (res.ok) {
      const d = await res.json();
      setFavourites(d.favourites || []);
    }
  }

  async function handleCheckout() {
    if (!isOrderMode || cartEntries.length === 0 || placingOrder) return;
    setPlacingOrder(true);
    const key = idempotencyKey || `idem-${crypto.randomUUID()}`;
    if (!idempotencyKey) setIdempotencyKey(key);

    // Ask browser notification permission for ready alert
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }

    try {
      const res = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idempotencyKey: key,
          items: cartEntries.map((e) => ({ menuItemId: e.item.id, quantity: e.qty })),
          scheduledSlot: isBulkCart ? "Next Bulk Slot (+25 min)" : null,
          lat: demoMode ? statusData?.cafeConfig.cafe_lat : null,
          lng: demoMode ? statusData?.cafeConfig.cafe_lng : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not start payment.");
      } else {
        setCheckoutOrder(data.order);
        setCheckoutRzp(data.razorpay);
        setRzpOpen(true);
        await fetchAll();
      }
    } catch {
      showToast("Weak signal — please tap again (safe idempotent retry).");
    } finally {
      setPlacingOrder(false);
    }
  }

  async function saveMonthlyBudget(e: React.FormEvent) {
    e.preventDefault();
    const val = budgetInput.trim() === "" ? null : Number(budgetInput);
    const res = await fetch("/api/customer/expenses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ monthlyBudget: val }),
    });
    if (res.ok) {
      showToast("Monthly budget saved.");
      fetchAll();
    }
  }

  // Remaining seconds on 10-min Order Session
  const sessionSecondsLeft = useMemo(() => {
    if (!activeSession) return 0;
    return Math.max(
      0,
      Math.floor((new Date(activeSession.expires_at).getTime() - nowMs) / 1000)
    );
  }, [activeSession, nowMs]);

  const formatMmSs = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  return (
    <div className="min-h-screen bg-stone-50 pb-28">
      {/* Offline Heartbeat Banner (missing > 2 min) */}
      {statusData && !statusData.heartbeat.is_online && (
        <div className="bg-red-600 px-4 py-2.5 text-center text-sm font-bold text-white">
          <AlertTriangle className="mr-1.5 inline h-4 w-4" />
          {copy.onlinePausedBanner}
        </div>
      )}

      {/* Top Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-600 text-white shadow-sm">
                <UtensilsCrossed className="h-4 w-4" />
              </span>
              <span className="text-lg font-extrabold tracking-tight text-stone-900">
                {copy.appName}
              </span>
              {demoMode && (
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-800">
                  Demo
                </span>
              )}
            </div>
            <p className="text-[11px] font-medium text-stone-500">{copy.campusName}</p>
          </div>

          <div className="flex items-center gap-2">
            {/* Tamil / English Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="flex h-10 items-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3 text-xs font-bold text-stone-800 hover:bg-stone-100"
              aria-label="Toggle Tamil or English"
            >
              <Languages className="h-4 w-4 text-orange-600" />
              {lang === "en" ? "தமிழ்" : "EN"}
            </button>

            {user ? (
              <button
                type="button"
                onClick={logout}
                className="flex h-10 items-center gap-1.5 rounded-full bg-stone-900 px-3 text-xs font-semibold text-white"
                title="Sign Out"
              >
                <User className="h-3.5 w-3.5" />
                <span className="max-w-[72px] truncate">
                  {user.roll_number || user.role.toUpperCase()}
                </span>
                <LogOut className="h-3.5 w-3.5 text-stone-400" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="h-10 rounded-full bg-orange-600 px-4 text-xs font-bold text-white shadow-sm hover:bg-orange-500"
              >
                {copy.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        {/* Live Café Status + Rush Meter Card */}
        <section className="rounded-3xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
                  statusData?.openStatus.isOpen
                    ? "bg-emerald-100 text-emerald-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    statusData?.openStatus.isOpen ? "bg-emerald-500" : "bg-red-500"
                  }`}
                />
                {statusData?.openStatus.isOpen ? copy.cafeOpen : copy.cafeClosed}
              </span>
              <span className="text-xs font-medium text-stone-500">
                {statusData?.cafeConfig.open_time || "08:30"} –{" "}
                {statusData?.cafeConfig.close_time || "18:00"} (Mon–Sat)
              </span>
            </div>

            {statusData?.weather && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-800">
                {statusData.weather.condition === "rainy" ? (
                  <CloudRain className="h-3.5 w-3.5" />
                ) : (
                  <Sun className="h-3.5 w-3.5" />
                )}
                {lang === "ta" ? statusData.weather.label_ta : statusData.weather.label_en}
              </span>
            )}
          </div>

          {!statusData?.openStatus.isOpen && statusData?.openStatus && (
            <p className="mt-2 text-xs font-semibold text-red-700">
              {lang === "ta"
                ? statusData.openStatus.reason_ta
                : statusData.openStatus.reason_en}
            </p>
          )}

          {/* Live Rush Meter (shows CLOSED · opens <time> when closed; rush level + wait ONLY when open) */}
          <div className="mt-3 flex items-center justify-between rounded-2xl bg-stone-50 p-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-stone-500">
                {copy.rushMeter}
              </div>
              {statusData && !statusData.openStatus.isOpen ? (
                <div className="mt-1">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-100 px-2.5 py-1 text-xs font-extrabold text-red-900">
                    {lang === "ta"
                      ? `மூடப்பட்டுள்ளது · ${statusData.openStatus.opensAt}-க்கு திறக்கும்`
                      : `CLOSED · opens ${statusData.openStatus.opensAt}`}
                  </span>
                </div>
              ) : (
                <>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-0.5 text-xs font-extrabold ${
                        RUSH_STYLES[statusData?.rushMeter.level || "LOW"]
                      }`}
                    >
                      <Flame className="h-3.5 w-3.5" />
                      {copy.rushLabels[statusData?.rushMeter.level || "LOW"]}
                    </span>
                    <span className="text-sm font-bold text-stone-800">
                      ~{statusData?.rushMeter.waitMin ?? 4} {copy.min} wait
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-stone-500">
                    {statusData?.rushMeter.reason || "Normal campus hours"}
                  </p>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={fetchAll}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-stone-600 shadow-xs ring-1 ring-stone-200 hover:bg-stone-100"
              aria-label="Refresh status"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>

          {/* NORMAL MODE vs ORDER MODE Banner */}
          {isOrderMode ? (
            <div className="mt-3 flex items-center justify-between rounded-2xl bg-emerald-600 px-4 py-3 text-white">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-extrabold">
                  <QrCode className="h-4 w-4" /> {copy.orderMode}
                </div>
                <p className="text-xs text-emerald-100">
                  {activeSession?.status === "payment_paused"
                    ? copy.paymentPaused
                    : `${copy.sessionExpiresIn} ${formatMmSs(sessionSecondsLeft)} · 1 order`}
                </p>
              </div>
              <span className="rounded-xl bg-white/20 px-3 py-1 font-mono text-sm font-bold">
                {activeSession?.status === "payment_paused"
                  ? "PAUSED"
                  : formatMmSs(sessionSecondsLeft)}
              </span>
            </div>
          ) : (
            <div className="mt-3 flex flex-col gap-2.5 rounded-2xl border border-orange-200 bg-orange-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-orange-900">
                  <Lock className="h-3.5 w-3.5" /> {copy.normalMode}
                </div>
                <p className="mt-0.5 text-xs text-orange-800/80">
                  Browse menu, live rush & expenses anywhere. Scan café QR at counter to order.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!user || user.role !== "customer") setLoginOpen(true);
                  else setQrOpen(true);
                }}
                className="flex h-11 shrink-0 items-center justify-center gap-2 rounded-2xl bg-orange-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-orange-500 active:scale-[0.98]"
              >
                <QrCode className="h-4 w-4" /> {copy.scanToOrder}
              </button>
            </div>
          )}
        </section>

        {/* Active Order Live Tracker */}
        {activeOrder && (
          <section className="rounded-3xl border-2 border-orange-300 bg-gradient-to-br from-orange-50 to-amber-50 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-orange-800">
                <Bell className="h-4 w-4 animate-bounce" /> {copy.activeOrder}
              </span>
              <span className="rounded-full bg-orange-600 px-3 py-0.5 text-xs font-bold uppercase text-white">
                {activeOrder.payment_status === "payment_pending"
                  ? "PAYMENT PENDING"
                  : activeOrder.order_status.replace("_", " ")}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-white p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-stone-500">{copy.token}</div>
                <div className="text-xl font-black text-stone-900">{activeOrder.token_display}</div>
              </div>
              <div className="rounded-2xl bg-white p-3 shadow-xs">
                <div className="text-[11px] font-semibold text-stone-500">{copy.pickupCode}</div>
                <div className="font-mono text-2xl font-black tracking-widest text-orange-600">
                  {activeOrder.pickup_code}
                </div>
              </div>
            </div>

            {activeOrder.payment_status === "payment_pending" ? (
              <p className="mt-2.5 rounded-xl bg-amber-100 p-2.5 text-xs font-semibold text-amber-900">
                Payment confirmation delayed by bank. Do NOT pay again — auto-resolves or auto-refunds.
              </p>
            ) : (
              <div className="mt-2.5 flex items-center justify-between text-xs font-semibold text-stone-700">
                <span>
                  <Clock className="mr-1 inline h-3.5 w-3.5 text-orange-600" />
                  AI Est. Wait: ~{activeOrder.estimated_wait_min} min
                </span>
                <span>Total: ₹{activeOrder.total_amount}</span>
              </div>
            )}

            {activeOrder.order_status === "ready" && (
              <div className="mt-2.5 rounded-xl bg-emerald-600 p-2.5 text-center text-xs font-bold text-white">
                Your order is READY! Show pickup code {activeOrder.pickup_code} at the Service Desk.
                {activeOrder.reminder_5m_sent && " (5-min reminder — please collect soon!)"}
              </div>
            )}
          </section>
        )}

        {/* TAB 1: MENU */}
        {tab === "menu" && (
          <>
            {/* Personal AI Suggestion ("Your usual?") */}
            {statusData?.personalSuggestion && (
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-3.5">
                <div>
                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-800">
                    <Sparkles className="h-3.5 w-3.5" /> {copy.yourUsual}
                  </div>
                  <div className="mt-0.5 text-sm font-extrabold text-stone-900">
                    {lang === "ta"
                      ? statusData.personalSuggestion.title_ta
                      : statusData.personalSuggestion.title_en}
                  </div>
                  <div className="text-[11px] text-indigo-700/80">
                    {statusData.personalSuggestion.confidence_note}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => addBundleToCart(statusData.personalSuggestion!.items)}
                  className={`h-10 shrink-0 rounded-xl px-3.5 text-xs font-bold ${
                    isOrderMode
                      ? "bg-indigo-600 text-white hover:bg-indigo-500"
                      : "bg-white text-indigo-700 ring-1 ring-indigo-200"
                  }`}
                >
                  {isOrderMode ? "+ One-Tap Add" : "Scan QR"}
                </button>
              </div>
            )}

            {/* Category Filter Pills */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(["all", "beverages", "snacks", "bakery", "breakfast", "meals"] as const).map(
                (cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`h-10 shrink-0 rounded-full px-4 text-xs font-bold transition ${
                      category === cat
                        ? "bg-stone-900 text-white"
                        : "bg-white text-stone-700 ring-1 ring-stone-200 hover:bg-stone-100"
                    }`}
                  >
                    {copy.categories[cat]}
                  </button>
                )
              )}
            </div>

            {/* Menu Grid with Photos */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredMenu.map((item) => {
                const inStock = item.is_available && item.remaining_stock > 0;
                const qty = cart[item.id] || 0;
                const isFav = favItemIds.has(item.id);
                return (
                  <article
                    key={item.id}
                    className={`overflow-hidden rounded-3xl border bg-white shadow-xs transition ${
                      inStock ? "border-stone-200" : "border-stone-200 opacity-70"
                    }`}
                  >
                    <div className="relative h-36 w-full bg-stone-200">
                      <img
                        src={item.photo_url}
                        alt={item.name_en}
                        loading="lazy"
                        className="h-full w-full object-cover"
                      />
                      <div className="absolute left-2.5 top-2.5 flex gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold shadow-xs ${
                            inStock
                              ? "bg-emerald-600 text-white"
                              : "bg-stone-900/90 text-white"
                          }`}
                        >
                          {inStock ? copy.inStock : copy.soldOut}
                        </span>
                        {item.is_ready_made && inStock && (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-stone-950">
                            <Zap className="h-3 w-3" /> {copy.expressItem}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFavourite("item", item.id, item.name_en)}
                        className="absolute right-2.5 top-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-stone-600 shadow-xs"
                        aria-label="Favourite item"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            isFav ? "fill-red-500 text-red-500" : "text-stone-600"
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-extrabold text-stone-900">
                            {lang === "ta" ? item.name_ta : item.name_en}
                          </h3>
                          <p className="text-[11px] font-medium text-stone-400">
                            {lang === "ta" ? item.name_en : item.name_ta} · ~{item.prep_time_min} min
                          </p>
                        </div>
                        <div className="text-lg font-black text-stone-900">₹{item.price}</div>
                      </div>

                      <p className="mt-1 line-clamp-2 text-xs text-stone-600">
                        {lang === "ta" ? item.description_ta : item.description_en}
                      </p>

                      {/* STRICT NORMAL MODE RULE: NO cart or order button unless Order Mode is unlocked */}
                      {isOrderMode && inStock && (
                        <div className="mt-3 flex items-center justify-end">
                          {qty === 0 ? (
                            <button
                              type="button"
                              onClick={() => updateCartQty(item.id, 1)}
                              className="flex h-10 items-center gap-1.5 rounded-xl bg-orange-600 px-4 text-sm font-bold text-white hover:bg-orange-500 active:scale-95"
                            >
                              <Plus className="h-4 w-4" /> {copy.addToCart}
                            </button>
                          ) : (
                            <div className="flex items-center gap-2 rounded-xl bg-orange-50 p-1 ring-1 ring-orange-200">
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.id, -1)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg bg-white text-orange-700 shadow-xs"
                                aria-label="Decrease"
                              >
                                <Minus className="h-4 w-4" />
                              </button>
                              <span className="w-6 text-center text-sm font-extrabold text-orange-900">
                                {qty}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.id, 1)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-600 text-white shadow-xs"
                                aria-label="Increase"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}

        {/* TAB 2: ORDER HISTORY */}
        {tab === "orders" && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-stone-900">{copy.myOrders}</h2>
              {orders.some((o) => o.is_simulated) && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  {copy.simulatedBadge}
                </span>
              )}
            </div>

            {!user ? (
              <div className="rounded-3xl border border-stone-200 bg-white p-6 text-center">
                <p className="text-sm text-stone-600">Sign in to view your private order history.</p>
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="mt-3 rounded-2xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white"
                >
                  {copy.signIn}
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="rounded-3xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
                No orders yet.
              </div>
            ) : (
              orders.slice(0, 25).map((o) => (
                <div
                  key={o.id}
                  className="rounded-2xl border border-stone-200 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-mono text-sm font-extrabold text-stone-900">
                        {o.token_display}
                      </span>
                      <span className="ml-2 text-xs text-stone-500">
                        {new Date(o.created_at).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </span>
                    </div>
                    <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-stone-700">
                      {o.order_status}
                    </span>
                  </div>

                  <div className="mt-2 text-sm text-stone-700">
                    {o.items.map((it) => `${it.quantity}× ${lang === "ta" ? it.item_name_ta : it.item_name_en}`).join(", ")}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-stone-100 pt-2.5 text-xs">
                    <div className="font-bold text-stone-900">
                      ₹{o.total_amount} ·{" "}
                      <span className="font-medium text-stone-500">
                        {o.payment_method === "cash" ? "Cash" : "UPI (Razorpay)"}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          toggleFavourite(
                            "order",
                            o.id,
                            o.items.map((i) => i.item_name_en).join(" + ")
                          )
                        }
                        className="flex h-9 items-center gap-1 rounded-xl bg-stone-100 px-2.5 font-semibold text-stone-700 hover:bg-stone-200"
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${
                            favOrderIds.has(o.id) ? "fill-red-500 text-red-500" : ""
                          }`}
                        />
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          addBundleToCart(
                            o.items.map((i) => ({
                              menu_item_id: i.menu_item_id,
                              quantity: i.quantity,
                            }))
                          )
                        }
                        className={`h-9 rounded-xl px-3 font-bold ${
                          isOrderMode
                            ? "bg-orange-600 text-white"
                            : "bg-stone-100 text-stone-500"
                        }`}
                      >
                        {copy.orderAgain}
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* TAB 3: FAVOURITES */}
        {tab === "favourites" && (
          <section className="space-y-3">
            <h2 className="text-lg font-extrabold text-stone-900">{copy.favourites}</h2>
            {!isOrderMode && (
              <div className="rounded-2xl bg-orange-50 p-3 text-xs font-semibold text-orange-800">
                One-tap add to cart unlocks once you scan the café QR (Order Mode).
              </div>
            )}
            {!user ? (
              <div className="rounded-3xl border border-stone-200 bg-white p-6 text-center">
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="rounded-2xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white"
                >
                  {copy.signIn}
                </button>
              </div>
            ) : favourites.length === 0 ? (
              <div className="rounded-3xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
                Tap the heart icon on any item or past order to save it here.
              </div>
            ) : (
              favourites.map((fav) => {
                const item = fav.menu_item_id
                  ? menuItems.find((m) => m.id === fav.menu_item_id)
                  : null;
                const ord = fav.source_order_id
                  ? orders.find((o) => o.id === fav.source_order_id)
                  : null;
                return (
                  <div
                    key={fav.id}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-3.5"
                  >
                    <div>
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-bold uppercase text-stone-600">
                        {fav.fav_type === "item" ? "Item" : "Saved Order"}
                      </span>
                      <div className="mt-1 text-sm font-extrabold text-stone-900">
                        {item
                          ? lang === "ta"
                            ? item.name_ta
                            : item.name_en
                          : fav.label || "Saved Combo"}
                      </div>
                      {item && <div className="text-xs text-stone-500">₹{item.price}</div>}
                    </div>
                    <button
                      type="button"
                      disabled={!isOrderMode}
                      onClick={() => {
                        if (item) addBundleToCart([{ menu_item_id: item.id, quantity: 1 }]);
                        else if (ord)
                          addBundleToCart(
                            ord.items.map((i) => ({
                              menu_item_id: i.menu_item_id,
                              quantity: i.quantity,
                            }))
                          );
                      }}
                      className="h-10 rounded-xl bg-orange-600 px-4 text-xs font-bold text-white disabled:bg-stone-200 disabled:text-stone-500"
                    >
                      {isOrderMode ? "+ Add" : "Order Mode Only"}
                    </button>
                  </div>
                );
              })
            )}
          </section>
        )}

        {/* TAB 4: EXPENSES TRACKER */}
        {tab === "expenses" && (
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-stone-900">{copy.expenses}</h2>
              {expenses?.hasSimulatedData && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                  {copy.simulatedBadge}
                </span>
              )}
            </div>

            {!user ? (
              <div className="rounded-3xl border border-stone-200 bg-white p-6 text-center">
                <p className="text-sm text-stone-600">
                  Sign in to see your private weekly/monthly café spending. The café owner never sees your individual spending.
                </p>
                <button
                  type="button"
                  onClick={() => setLoginOpen(true)}
                  className="mt-3 rounded-2xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white"
                >
                  {copy.signIn}
                </button>
              </div>
            ) : (
              <>
                {expenses?.budgetAlert80 && (
                  <div className="flex items-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-sm font-bold text-amber-900">
                    <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                    {copy.budgetAlert80} ({expenses.budgetPct}%)
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-3xl border border-stone-200 bg-white p-4">
                    <div className="text-xs font-semibold text-stone-500">This Week</div>
                    <div className="mt-1 text-2xl font-black text-stone-900">
                      ₹{expenses?.thisWeek ?? 0}
                    </div>
                  </div>
                  <div className="rounded-3xl border border-stone-200 bg-white p-4">
                    <div className="text-xs font-semibold text-stone-500">This Month</div>
                    <div className="mt-1 text-2xl font-black text-orange-600">
                      ₹{expenses?.thisMonth ?? 0}
                    </div>
                    {expenses?.budgetPct !== null && expenses?.monthlyBudget && (
                      <div className="mt-1 text-[11px] font-semibold text-stone-500">
                        {expenses.budgetPct}% of ₹{expenses.monthlyBudget} budget
                      </div>
                    )}
                  </div>
                </div>

                {/* Category Breakdown Chart */}
                <div className="rounded-3xl border border-stone-200 bg-white p-4">
                  <h3 className="text-sm font-bold text-stone-800">Spending by Category (This Month)</h3>
                  <div className="mt-3 space-y-2.5">
                    {(["beverages", "snacks", "bakery", "breakfast", "meals"] as MenuCategory[]).map(
                      (cat) => {
                        const amt = expenses?.byCategory?.[cat] || 0;
                        const maxAmt = Math.max(
                          1,
                          ...Object.values(expenses?.byCategory || { a: 1 })
                        );
                        const pct = Math.round((amt / maxAmt) * 100);
                        return (
                          <div key={cat}>
                            <div className="flex justify-between text-xs font-semibold text-stone-700">
                              <span>{copy.categories[cat]}</span>
                              <span>₹{Math.round(amt)}</span>
                            </div>
                            <div className="mt-1 h-2.5 w-full overflow-hidden rounded-full bg-stone-100">
                              <div
                                className="h-full rounded-full bg-orange-500 transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      }
                    )}
                  </div>
                </div>

                {/* Optional Monthly Budget Setting */}
                <form
                  onSubmit={saveMonthlyBudget}
                  className="rounded-3xl border border-stone-200 bg-white p-4"
                >
                  <label className="block text-xs font-bold text-stone-700">
                    Optional Monthly Budget (₹) — alerts at 80%
                  </label>
                  <div className="mt-2 flex gap-2">
                    <input
                      type="number"
                      min={0}
                      max={50000}
                      value={budgetInput}
                      onChange={(e) => setBudgetInput(e.target.value)}
                      placeholder="e.g. 1500"
                      className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm font-semibold focus:border-orange-500 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="rounded-xl bg-stone-900 px-4 text-xs font-bold text-white"
                    >
                      Save
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        )}

        {/* Staff / Café Portal Quick Links */}
        <footer className="rounded-3xl border border-stone-200 bg-white p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-stone-500">
            <Store className="h-3.5 w-3.5" /> Staff & Café Portals (PIN Protected)
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {[
              { href: "/qr-display", label: "QR Display" },
              { href: "/kitchen", label: "Kitchen" },
              { href: "/counter", label: "Counter (Cash)" },
              { href: "/service", label: "Service Desk" },
              { href: "/board", label: "TV Token Board" },
              { href: "/owner", label: "Owner + AI Insights" },
            ].map((p) => (
              <Link
                key={p.href}
                href={p.href}
                className="rounded-xl bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200"
              >
                {p.label}
              </Link>
            ))}
          </div>
        </footer>
      </main>

      {/* ORDER MODE Floating Cart Bar (ONLY visible in Order Mode when items > 0) */}
      {isOrderMode && cartCount > 0 && (
        <div className="fixed bottom-20 left-0 right-0 z-30 px-4">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-2xl items-center justify-between rounded-2xl bg-stone-900 px-4 py-3.5 text-white shadow-xl"
          >
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-orange-600 text-sm font-black">
                {cartCount}
              </span>
              <span className="text-sm font-bold">{copy.yourCart}</span>
            </div>
            <div className="flex items-center gap-2 text-base font-black">
              ₹{cartTotal} <ShoppingBag className="h-4 w-4 text-orange-400" />
            </div>
          </button>
        </div>
      )}

      {/* Cart Drawer Modal (Order Mode Only) */}
      {isOrderMode && cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 p-3 sm:items-center">
          <div className="w-full max-w-md rounded-3xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-stone-900">{copy.yourCart}</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-full bg-stone-100 px-3 py-1 text-xs font-bold text-stone-600"
              >
                Close
              </button>
            </div>

            {isBulkCart && (
              <div className="mt-2 rounded-xl bg-amber-50 p-2.5 text-xs font-semibold text-amber-800">
                {copy.bulkNotice}
              </div>
            )}

            <div className="mt-3 max-h-60 space-y-2.5 overflow-y-auto">
              {cartEntries.map(({ item, qty }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-2xl bg-stone-50 p-3"
                >
                  <div>
                    <div className="text-sm font-bold text-stone-900">
                      {lang === "ta" ? item.name_ta : item.name_en}
                    </div>
                    <div className="text-xs text-stone-500">
                      ₹{item.price} × {qty} = ₹{item.price * qty} (price locked)
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-white ring-1 ring-stone-200"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center text-sm font-bold">{qty}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-600 text-white"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-stone-200 pt-3">
              <span className="text-sm font-bold text-stone-600">Total to Pay</span>
              <span className="text-xl font-black text-stone-900">₹{cartTotal}</span>
            </div>

            <button
              type="button"
              disabled={placingOrder || cartCount === 0}
              onClick={handleCheckout}
              className="mt-4 w-full rounded-2xl bg-orange-600 py-3.5 text-base font-extrabold text-white shadow-sm hover:bg-orange-500 disabled:opacity-50"
            >
              {placingOrder ? "Reserving Stock..." : copy.placeOrder}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto grid max-w-2xl grid-cols-4">
          {[
            { id: "menu", label: copy.menu, icon: UtensilsCrossed },
            { id: "orders", label: copy.myOrders, icon: History },
            { id: "favourites", label: copy.favourites, icon: Heart },
            { id: "expenses", label: copy.expenses, icon: Wallet },
          ].map((nav) => {
            const Icon = nav.icon;
            const active = tab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setTab(nav.id as typeof tab)}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold ${
                  active ? "text-orange-600" : "text-stone-500"
                }`}
              >
                <Icon className="h-5 w-5" />
                {nav.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed left-1/2 top-20 z-50 w-[90%] max-w-md -translate-x-1/2 rounded-2xl bg-stone-900 px-4 py-3 text-center text-sm font-semibold text-white shadow-xl">
          {toast}
        </div>
      )}

      {/* Modals */}
      <CustomerLoginModal open={loginOpen} onClose={() => setLoginOpen(false)} />
      <QrScannerModal
        open={qrOpen}
        initialQrCode={urlQrCode}
        cafeLat={statusData?.cafeConfig.cafe_lat || 10.9317}
        cafeLng={statusData?.cafeConfig.cafe_lng || 76.9765}
        onClose={() => setQrOpen(false)}
        onUnlocked={async () => {
          await refreshAuth();
          await fetchAll();
          showToast("Order Mode unlocked for 10 minutes!");
        }}
      />
      <RazorpayTestModal
        open={rzpOpen}
        order={checkoutOrder}
        razorpay={checkoutRzp}
        onClose={() => setRzpOpen(false)}
        onVerified={async () => {
          setCart({});
          setCartOpen(false);
          setIdempotencyKey("");
          await refreshAuth();
          await fetchAll();
          setTab("orders");
        }}
      />
    </div>
  );
}
