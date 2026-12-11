"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Clock,
  CloudRain,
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
  Sun,
  User,
  UtensilsCrossed,
  Wallet,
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

const RUSH_DOTS_COUNT: Record<RushLevel, number> = {
  LOW: 2,
  MEDIUM: 5,
  HIGH: 8,
  VERY_HIGH: 10,
};

function formatComeAtIst(baseIso: string | null, addMin: number): string {
  const baseMs = baseIso ? new Date(baseIso).getTime() : Date.now();
  const target = new Date(baseMs + addMin * 60_000);
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(target);
}

/** Simple drawing of a queue: row of 10 person dots (few = calm, many = busy). */
function QueueDots({ filledCount, closed }: { filledCount: number; closed: boolean }) {
  return (
    <div className="flex items-end gap-1.5" aria-hidden="true">
      {Array.from({ length: 10 }).map((_, idx) => {
        const active = !closed && idx < filledCount;
        return (
          <svg
            key={idx}
            width="14"
            height="22"
            viewBox="0 0 14 22"
            fill="none"
            className="shrink-0"
          >
            <circle
              cx="7"
              cy="5"
              r="3.2"
              fill={active ? "#1F2A44" : "#EADFCF"}
            />
            <path
              d="M2.2 19C2.2 14.5 4.2 11.5 7 11.5C9.8 11.5 11.8 14.5 11.8 19"
              stroke={active ? "#1F2A44" : "#EADFCF"}
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </svg>
        );
      })}
    </div>
  );
}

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
    Boolean(
      activeSession &&
        (activeSession.status === "active" || activeSession.status === "payment_paused")
    );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const qrParam = params.get("qr");
    if (qrParam) {
      setUrlQrCode(qrParam);
      setQrOpen(true);
    }
  }, []);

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
      showToast(
        `Order ${activeOrder.token_display} is READY! Pickup code: ${activeOrder.pickup_code}`
      );
      if (typeof window !== "undefined" && "Notification" in window) {
        if (Notification.permission === "granted") {
          new Notification("QueueLess AI · Order Ready!", {
            body: `Token ${activeOrder.token_display} is ready. Pickup code: ${activeOrder.pickup_code}`,
          });
        }
      }
    }
  }, [activeOrder, showToast]);

  useEffect(() => {
    if (!isOrderMode && Object.keys(cart).length > 0) {
      setCart({});
      setCartOpen(false);
    }
  }, [isOrderMode, cart]);

  const menuItems = statusData?.menuItems || [];
  const expressItems = useMemo(
    () => menuItems.filter((m) => m.is_ready_made && m.is_available && m.remaining_stock > 0),
    [menuItems]
  );
  const filteredMenu = useMemo(
    () =>
      category === "all"
        ? menuItems
        : menuItems.filter((m) => m.category === category),
    [menuItems, category]
  );

  const favItemIds = useMemo(
    () =>
      new Set(
        favourites
          .filter((f) => f.fav_type === "item" && f.menu_item_id)
          .map((f) => f.menu_item_id!)
      ),
    [favourites]
  );

  const favOrderIds = useMemo(
    () =>
      new Set(
        favourites
          .filter((f) => f.fav_type === "order" && f.source_order_id)
          .map((f) => f.source_order_id!)
      ),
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
      const next = Math.max(0, Math.min(5, current + delta));
      if (current + delta > 5) {
        showToast("Max 5 of any single item per order.");
      }
      const copyCart = { ...prev };
      if (next === 0) delete copyCart[menuItemId];
      else copyCart[menuItemId] = next;
      return copyCart;
    });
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

    if (
      typeof window !== "undefined" &&
      "Notification" in window &&
      Notification.permission === "default"
    ) {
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

  const sessionSecondsLeft = useMemo(() => {
    if (!activeSession) return 0;
    return Math.max(
      0,
      Math.floor((new Date(activeSession.expires_at).getTime() - nowMs) / 1000)
    );
  }, [activeSession, nowMs]);

  const formatMmSs = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

  const isClosed = Boolean(statusData && !statusData.openStatus.isOpen);
  const rushLevel = statusData?.rushMeter.level || "LOW";

  const navItems = [
    { id: "menu" as const, label: copy.menu, icon: UtensilsCrossed },
    { id: "orders" as const, label: copy.myOrders, icon: History },
    { id: "favourites" as const, label: copy.favourites, icon: Heart },
    { id: "expenses" as const, label: copy.expenses, icon: Wallet },
  ];

  return (
    <div className="min-h-screen bg-[#FBF7F0] pb-24 text-[#1F2A44] md:pb-12">
      {/* Offline Heartbeat Banner (missing > 2 min) */}
      {statusData && !statusData.heartbeat.is_online && (
        <div className="border-b border-[#EADFCF] bg-[#1F2A44] px-4 py-2 text-center text-xs font-bold text-[#F28C28]">
          <AlertTriangle className="mr-1.5 inline h-4 w-4" />
          {copy.onlinePausedBanner}
        </div>
      )}

      {/* Top Navigation Bar (Desktop nav tabs included here; mobile uses bottom bar) */}
      <header className="sticky top-0 z-30 border-b border-[#EADFCF] bg-[#FBF7F0]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <div className="flex items-center gap-3">
            <img
              src="/brand/QueueLess-Logo-Light.png"
              alt="QueueLess AI"
              className="hidden h-9 w-auto sm:block"
            />
            <div className="flex items-center gap-2 sm:hidden">
              <img
                src="/brand/QueueLess-Icon.svg"
                alt="QueueLess AI"
                className="h-9 w-9"
              />
              <div>
                <div className="font-heading text-lg leading-tight text-[#1F2A44]">
                  {copy.appName}
                </div>
                <div className="text-[11px] text-[#5B6475]">Rathinam Café</div>
              </div>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main navigation">
            {navItems.map((nav) => {
              const Icon = nav.icon;
              const active = tab === nav.id;
              return (
                <button
                  key={nav.id}
                  type="button"
                  onClick={() => setTab(nav.id)}
                  className={`flex h-10 items-center gap-2 rounded-[8px] px-3.5 text-sm font-bold transition ${
                    active
                      ? "bg-[#1F2A44] text-[#FBF7F0]"
                      : "text-[#5B6475] hover:bg-white hover:text-[#1F2A44]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {nav.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {/* Tamil / English Language Toggle */}
            <button
              type="button"
              onClick={toggleLang}
              className="flex h-10 items-center gap-1.5 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44] hover:border-[#1F2A44]"
              aria-label="Toggle Tamil or English"
            >
              <Languages className="h-4 w-4 text-[#5B6475]" />
              {lang === "en" ? "தமிழ்" : "EN"}
            </button>

            {user ? (
              <button
                type="button"
                onClick={logout}
                className="flex h-10 items-center gap-1.5 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44] hover:border-[#1F2A44]"
                title="Sign Out"
              >
                <User className="h-3.5 w-3.5 text-[#5B6475]" />
                <span className="max-w-[92px] truncate font-mono-code text-[11px]">
                  {user.roll_number || user.role.toUpperCase()}
                </span>
                <LogOut className="h-3.5 w-3.5 text-[#5B6475]" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setLoginOpen(true)}
                className="h-10 rounded-[8px] bg-[#1F2A44] px-4 text-xs font-bold text-[#FBF7F0] hover:opacity-90"
              >
                {copy.signIn}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content: Desktop 2-column (Left status/rush/scan + Right 3-col menu), Mobile 1-column */}
      <main className="mx-auto max-w-6xl px-4 pt-5">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* LEFT COLUMN: Café Status + Queue Rush Meter + Scan Card + Canteen Paper Ticket */}
          <aside className="w-full space-y-4 lg:sticky lg:top-20 lg:w-[340px] lg:shrink-0">
            {/* Café Status + Queue Drawing Rush Meter */}
            <section className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6475]">
                    {copy.campusName}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`h-2.5 w-2.5 rounded-full ${
                        isClosed ? "bg-[#5B6475]" : "bg-[#F28C28]"
                      }`}
                    />
                    <h2 className="font-heading text-lg text-[#1F2A44]">
                      {isClosed ? copy.cafeClosed : copy.cafeOpen}
                    </h2>
                  </div>
                  <p className="mt-0.5 text-xs text-[#5B6475]">
                    {statusData?.cafeConfig.open_time || "08:30"} –{" "}
                    {statusData?.cafeConfig.close_time || "18:00"} · Mon–Sat
                  </p>
                </div>

                <button
                  type="button"
                  onClick={fetchAll}
                  className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] text-[#5B6475] hover:text-[#1F2A44]"
                  aria-label="Refresh status"
                >
                  <RefreshCw className="h-4 w-4" />
                </button>
              </div>

              {/* Queue Drawing Rush Meter (NOT a chip!) */}
              <div className="mt-4 border-t border-[#EADFCF] pt-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6475]">
                  {copy.rushMeter}
                </div>

                <div className="mt-2.5">
                  <QueueDots
                    filledCount={RUSH_DOTS_COUNT[rushLevel]}
                    closed={isClosed}
                  />
                </div>

                {isClosed && statusData ? (
                  <p className="mt-2.5 font-heading text-base text-[#1F2A44]">
                    {lang === "ta"
                      ? `மூடப்பட்டுள்ளது · ${statusData.openStatus.opensAt}-க்கு திறக்கும்`
                      : `Closed · opens ${statusData.openStatus.opensAt}`}
                  </p>
                ) : (
                  <>
                    <p className="mt-2.5 font-heading text-base text-[#1F2A44]">
                      {copy.rushLabels[rushLevel]} · ~{statusData?.rushMeter.waitMin ?? 4}{" "}
                      {copy.min}
                    </p>
                    <p className="mt-0.5 text-xs text-[#5B6475]">
                      {statusData?.rushMeter.reason || "Regular class hours"}
                    </p>
                  </>
                )}

                {statusData?.weather && (
                  <div className="mt-3 flex items-center gap-1.5 border-t border-[#EADFCF] pt-2.5 text-xs text-[#5B6475]">
                    {statusData.weather.condition === "rainy" ? (
                      <CloudRain className="h-3.5 w-3.5 shrink-0 text-[#1F2A44]" />
                    ) : (
                      <Sun className="h-3.5 w-3.5 shrink-0 text-[#1F2A44]" />
                    )}
                    <span>
                      {lang === "ta" ? statusData.weather.label_ta : statusData.weather.label_en}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Scan QR / Order Mode Card (ONLY primary tea-orange button on screen) */}
            {isOrderMode ? (
              <section className="rounded-[12px] border border-[#1F2A44] bg-[#1F2A44] p-5 text-[#FBF7F0]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-heading text-base">
                    <QrCode className="h-4 w-4 text-[#F28C28]" />
                    {copy.orderMode}
                  </div>
                  <span className="font-mono-code text-sm font-bold text-[#F28C28]">
                    {activeSession?.status === "payment_paused"
                      ? "PAUSED"
                      : formatMmSs(sessionSecondsLeft)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#EADFCF]">
                  {activeSession?.status === "payment_paused"
                    ? copy.paymentPaused
                    : `${copy.sessionExpiresIn} ${formatMmSs(sessionSecondsLeft)} · 1 order`}
                </p>

                {cartCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    className="mt-4 flex h-11 w-full items-center justify-between rounded-[8px] bg-[#F28C28] px-4 text-sm font-extrabold text-[#1F2A44] hover:opacity-95"
                  >
                    <span className="flex items-center gap-2">
                      <ShoppingBag className="h-4 w-4" /> {copy.yourCart} ({cartCount})
                    </span>
                    <span>₹{cartTotal}</span>
                  </button>
                )}
              </section>
            ) : (
              <section className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#5B6475]">
                  <Lock className="h-3.5 w-3.5" /> {copy.normalMode}
                </div>
                <p className="mt-1.5 text-sm text-[#5B6475]">
                  Browse menu and live queue anywhere. Scan the café counter QR to unlock ordering.
                </p>
                {/* ONE primary tea-orange action */}
                <button
                  type="button"
                  onClick={() => {
                    if (!user || user.role !== "customer") setLoginOpen(true);
                    else setQrOpen(true);
                  }}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-[8px] bg-[#F28C28] px-4 text-sm font-extrabold text-[#1F2A44] hover:opacity-95 active:scale-[0.99]"
                >
                  <QrCode className="h-4 w-4" /> {copy.scanToOrder}
                </button>
              </section>
            )}

            {/* CANTEEN PAPER TICKET (Active Order) */}
            {activeOrder && (
              <section className="overflow-hidden rounded-[12px] border-2 border-[#1F2A44] bg-[#FBF7F0] p-5">
                <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#5B6475]">
                  <span>Rathinam Canteen Ticket</span>
                  <span className="text-[#1F2A44]">
                    {activeOrder.payment_status === "payment_pending"
                      ? "Payment pending"
                      : activeOrder.order_status.replace("_", " ")}
                  </span>
                </div>

                {/* Huge Mono Token Number + Come At Time */}
                <div className="mt-3 text-center">
                  <div className="font-mono-code text-5xl font-extrabold tracking-tight text-[#1F2A44]">
                    #{activeOrder.token_number}
                  </div>
                  <div className="mt-1 font-mono-code text-xs text-[#5B6475]">
                    {activeOrder.token_display}
                  </div>

                  {activeOrder.order_status === "ready" ? (
                    <div className="mt-3 rounded-[8px] bg-[#1F2A44] px-3 py-2 text-xs font-bold text-[#F28C28]">
                      Ready now — collect at Service Desk
                      {activeOrder.reminder_5m_sent && " (5-min reminder)"}
                    </div>
                  ) : activeOrder.payment_status === "payment_pending" ? (
                    <div className="mt-3 rounded-[8px] border border-[#EADFCF] bg-white px-3 py-2 text-xs font-bold text-[#1F2A44]">
                      Payment pending — do not pay twice
                    </div>
                  ) : (
                    <div className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-[#1F2A44]">
                      <Clock className="h-4 w-4 text-[#F28C28]" />
                      Come at{" "}
                      <span className="font-mono-code">
                        {formatComeAtIst(activeOrder.paid_at, activeOrder.estimated_wait_min)}
                      </span>
                    </div>
                  )}
                </div>

                {/* Perforated Dashed Ticket Tear Line */}
                <div className="ticket-perf my-5" />

                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6475]">
                      {copy.pickupCode}
                    </div>
                    <div className="font-mono-code text-2xl font-extrabold tracking-[0.2em] text-[#1F2A44]">
                      {activeOrder.pickup_code}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6475]">
                      Total Paid
                    </div>
                    <div className="font-heading text-xl text-[#1F2A44]">
                      ₹{activeOrder.total_amount}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </aside>

          {/* RIGHT COLUMN: Menu / Orders / Favourites / Expenses */}
          <div className="min-w-0 flex-1 space-y-5">
            {/* TAB 1: MENU */}
            {tab === "menu" && (
              <>
                {/* Personal AI Suggestion ("Your usual?") */}
                {statusData?.personalSuggestion && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#EADFCF] bg-white p-4">
                    <div>
                      <div className="flex items-center gap-1.5 text-xs font-bold text-[#5B6475]">
                        <Sparkles className="h-3.5 w-3.5 text-[#1F2A44]" /> {copy.yourUsual}
                      </div>
                      <div className="mt-0.5 font-heading text-base text-[#1F2A44]">
                        {lang === "ta"
                          ? statusData.personalSuggestion.title_ta
                          : statusData.personalSuggestion.title_en}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addBundleToCart(statusData.personalSuggestion!.items)}
                      className="h-10 rounded-[8px] border border-[#1F2A44] bg-white px-4 text-xs font-bold text-[#1F2A44] hover:bg-[#1F2A44] hover:text-[#FBF7F0]"
                    >
                      {isOrderMode ? "+ Add usual" : "Scan QR"}
                    </button>
                  </div>
                )}

                {/* Express Items Row: "Ready in 2 min" (replaces Express badges on menu cards) */}
                {expressItems.length > 0 && (
                  <section className="rounded-[12px] border border-[#EADFCF] bg-white p-4">
                    <div className="flex items-center justify-between">
                      <h2 className="font-heading text-base text-[#1F2A44]">
                        {copy.readyIn2Min}
                      </h2>
                      <span className="text-xs text-[#5B6475]">No cooking wait</span>
                    </div>
                    <div className="mt-3 flex gap-2.5 overflow-x-auto pb-1">
                      {expressItems.map((item) => {
                        const qty = cart[item.id] || 0;
                        return (
                          <div
                            key={item.id}
                            className="flex w-44 shrink-0 items-center justify-between gap-2 rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] p-2.5"
                          >
                            <div className="min-w-0">
                              <div className="truncate text-xs font-bold text-[#1F2A44]">
                                {lang === "ta" ? item.name_ta : item.name_en}
                              </div>
                              <div className="text-xs text-[#5B6475]">₹{item.price}</div>
                            </div>
                            {isOrderMode && (
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.id, 1)}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] bg-[#1F2A44] text-xs font-bold text-[#FBF7F0]"
                                aria-label={`Add ${item.name_en}`}
                              >
                                {qty > 0 ? qty : <Plus className="h-3.5 w-3.5" />}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Category Tabs (8px corners, fewer pills) */}
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {(["all", "beverages", "snacks", "bakery", "breakfast", "meals"] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`h-10 shrink-0 rounded-[8px] border px-3.5 text-xs font-bold transition ${
                          category === cat
                            ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                            : "border-[#EADFCF] bg-white text-[#5B6475] hover:border-[#1F2A44] hover:text-[#1F2A44]"
                        }`}
                      >
                        {copy.categories[cat]}
                      </button>
                    )
                  )}
                </div>

                {/* 3-Column Menu Grid on Desktop, 1-Column on Mobile */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredMenu.map((item) => {
                    const inStock = item.is_available && item.remaining_stock > 0;
                    const qty = cart[item.id] || 0;
                    const isFav = favItemIds.has(item.id);
                    return (
                      <article
                        key={item.id}
                        className={`flex flex-col overflow-hidden rounded-[12px] border border-[#EADFCF] bg-white ${
                          inStock ? "" : "opacity-60 grayscale"
                        }`}
                      >
                        <div className="relative h-36 w-full bg-[#EADFCF]">
                          <img
                            src={item.photo_url}
                            alt={item.name_en}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                          {/* Show ONLY "Sold out" when sold out. No "In Stock" or "Express" badges. */}
                          {!inStock && (
                            <span className="absolute left-2.5 top-2.5 rounded-[8px] bg-[#1F2A44] px-2.5 py-1 text-[11px] font-bold text-[#FBF7F0]">
                              {copy.soldOut}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => toggleFavourite("item", item.id, item.name_en)}
                            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] text-[#1F2A44]"
                            aria-label="Favourite item"
                          >
                            <Heart
                              className={`h-4 w-4 ${
                                isFav ? "fill-[#F28C28] text-[#F28C28]" : "text-[#5B6475]"
                              }`}
                            />
                          </button>
                        </div>

                        <div className="flex flex-1 flex-col justify-between p-3.5">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-heading text-base leading-snug text-[#1F2A44]">
                                {lang === "ta" ? item.name_ta : item.name_en}
                              </h3>
                              <div className="font-heading text-base text-[#1F2A44]">
                                ₹{item.price}
                              </div>
                            </div>
                            <p className="mt-1 text-xs text-[#5B6475]">
                              {lang === "ta" ? item.description_ta : item.description_en}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between border-t border-[#EADFCF] pt-2.5">
                            <span className="text-xs font-semibold text-[#5B6475]">
                              ~{item.prep_time_min} {copy.min}
                            </span>

                            {/* STRICT NORMAL MODE RULE: NO cart or order button unless Order Mode is unlocked */}
                            {isOrderMode && inStock && (
                              <div>
                                {qty === 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => updateCartQty(item.id, 1)}
                                    className="flex h-9 items-center gap-1 rounded-[8px] bg-[#1F2A44] px-3 text-xs font-bold text-[#FBF7F0] hover:opacity-90"
                                  >
                                    <Plus className="h-3.5 w-3.5" /> {copy.addToCart}
                                  </button>
                                ) : (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => updateCartQty(item.id, -1)}
                                      className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] text-[#1F2A44]"
                                      aria-label="Decrease"
                                    >
                                      <Minus className="h-3.5 w-3.5" />
                                    </button>
                                    <span className="w-5 text-center text-xs font-extrabold text-[#1F2A44]">
                                      {qty}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateCartQty(item.id, 1)}
                                      className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#1F2A44] text-[#FBF7F0]"
                                      aria-label="Increase"
                                    >
                                      <Plus className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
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
                  <h2 className="font-heading text-xl text-[#1F2A44]">{copy.myOrders}</h2>
                  {orders.some((o) => o.is_simulated) && (
                    <span className="text-xs font-bold text-[#5B6475]">
                      {copy.simulatedBadge}
                    </span>
                  )}
                </div>

                {!user ? (
                  <div className="rounded-[12px] border border-[#EADFCF] bg-white p-6 text-center">
                    <p className="text-sm text-[#5B6475]">
                      Sign in to view your private order history.
                    </p>
                    <button
                      type="button"
                      onClick={() => setLoginOpen(true)}
                      className="mt-3 h-10 rounded-[8px] bg-[#1F2A44] px-5 text-xs font-bold text-[#FBF7F0]"
                    >
                      {copy.signIn}
                    </button>
                  </div>
                ) : orders.length === 0 ? (
                  <div className="rounded-[12px] border border-[#EADFCF] bg-white p-6 text-center text-sm text-[#5B6475]">
                    No orders yet.
                  </div>
                ) : (
                  orders.slice(0, 25).map((o) => (
                    <div
                      key={o.id}
                      className="rounded-[12px] border border-[#EADFCF] bg-white p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-mono-code text-sm font-bold text-[#1F2A44]">
                            {o.token_display}
                          </span>
                          <span className="ml-2 text-xs text-[#5B6475]">
                            {new Date(o.created_at).toLocaleString("en-IN", {
                              dateStyle: "medium",
                              timeStyle: "short",
                            })}
                          </span>
                        </div>
                        <span className="text-xs font-bold uppercase text-[#5B6475]">
                          {o.order_status}
                        </span>
                      </div>

                      <div className="mt-2 text-sm text-[#1F2A44]">
                        {o.items
                          .map(
                            (it) =>
                              `${it.quantity}× ${lang === "ta" ? it.item_name_ta : it.item_name_en}`
                          )
                          .join(", ")}
                      </div>

                      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EADFCF] pt-2.5 text-xs">
                        <div className="font-bold text-[#1F2A44]">
                          ₹{o.total_amount} ·{" "}
                          <span className="font-normal text-[#5B6475]">
                            {o.payment_method === "cash" ? "Cash" : "UPI"}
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
                            className="flex h-9 items-center gap-1 rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-2.5 font-bold text-[#1F2A44]"
                          >
                            <Heart
                              className={`h-3.5 w-3.5 ${
                                favOrderIds.has(o.id) ? "fill-[#F28C28] text-[#F28C28]" : ""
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
                            className={`h-9 rounded-[8px] px-3 font-bold ${
                              isOrderMode
                                ? "bg-[#1F2A44] text-[#FBF7F0]"
                                : "border border-[#EADFCF] bg-[#FBF7F0] text-[#5B6475]"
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
                <h2 className="font-heading text-xl text-[#1F2A44]">{copy.favourites}</h2>
                {!isOrderMode && (
                  <div className="rounded-[12px] border border-[#EADFCF] bg-white p-3.5 text-xs font-semibold text-[#5B6475]">
                    One-tap add unlocks after scanning the café QR.
                  </div>
                )}
                {!user ? (
                  <div className="rounded-[12px] border border-[#EADFCF] bg-white p-6 text-center">
                    <button
                      type="button"
                      onClick={() => setLoginOpen(true)}
                      className="h-10 rounded-[8px] bg-[#1F2A44] px-5 text-xs font-bold text-[#FBF7F0]"
                    >
                      {copy.signIn}
                    </button>
                  </div>
                ) : favourites.length === 0 ? (
                  <div className="rounded-[12px] border border-[#EADFCF] bg-white p-6 text-center text-sm text-[#5B6475]">
                    Tap the heart icon on any item or order to save it here.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {favourites.map((fav) => {
                      const item = fav.menu_item_id
                        ? menuItems.find((m) => m.id === fav.menu_item_id)
                        : null;
                      const ord = fav.source_order_id
                        ? orders.find((o) => o.id === fav.source_order_id)
                        : null;
                      return (
                        <div
                          key={fav.id}
                          className="flex items-center justify-between gap-3 rounded-[12px] border border-[#EADFCF] bg-white p-4"
                        >
                          <div>
                            <div className="text-[11px] font-bold uppercase text-[#5B6475]">
                              {fav.fav_type === "item" ? "Item" : "Saved Order"}
                            </div>
                            <div className="mt-0.5 font-heading text-base text-[#1F2A44]">
                              {item
                                ? lang === "ta"
                                  ? item.name_ta
                                  : item.name_en
                                : fav.label || "Saved Combo"}
                            </div>
                            {item && (
                              <div className="text-xs text-[#5B6475]">₹{item.price}</div>
                            )}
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
                            className="h-9 rounded-[8px] bg-[#1F2A44] px-3.5 text-xs font-bold text-[#FBF7F0] disabled:bg-[#EADFCF] disabled:text-[#5B6475]"
                          >
                            {isOrderMode ? "+ Add" : "Scan QR"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB 4: EXPENSES */}
            {tab === "expenses" && (
              <section className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-heading text-xl text-[#1F2A44]">{copy.expenses}</h2>
                  {expenses?.hasSimulatedData && (
                    <span className="text-xs font-bold text-[#5B6475]">
                      {copy.simulatedBadge}
                    </span>
                  )}
                </div>

                {!user ? (
                  <div className="rounded-[12px] border border-[#EADFCF] bg-white p-6 text-center">
                    <p className="text-sm text-[#5B6475]">
                      Sign in to see your private weekly and monthly spending.
                    </p>
                    <button
                      type="button"
                      onClick={() => setLoginOpen(true)}
                      className="mt-3 h-10 rounded-[8px] bg-[#1F2A44] px-5 text-xs font-bold text-[#FBF7F0]"
                    >
                      {copy.signIn}
                    </button>
                  </div>
                ) : (
                  <>
                    {expenses?.budgetAlert80 && (
                      <div className="flex items-center gap-2 rounded-[12px] border border-[#1F2A44] bg-[#1F2A44] p-4 text-sm font-bold text-[#FBF7F0]">
                        <AlertTriangle className="h-5 w-5 shrink-0 text-[#F28C28]" />
                        {copy.budgetAlert80} ({expenses.budgetPct}%)
                      </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-[12px] border border-[#EADFCF] bg-white p-4">
                        <div className="text-xs font-semibold text-[#5B6475]">This Week</div>
                        <div className="mt-1 font-heading text-2xl text-[#1F2A44]">
                          ₹{expenses?.thisWeek ?? 0}
                        </div>
                      </div>
                      <div className="rounded-[12px] border border-[#EADFCF] bg-white p-4">
                        <div className="text-xs font-semibold text-[#5B6475]">This Month</div>
                        <div className="mt-1 font-heading text-2xl text-[#1F2A44]">
                          ₹{expenses?.thisMonth ?? 0}
                        </div>
                        {expenses?.budgetPct !== null && expenses?.monthlyBudget && (
                          <div className="mt-1 text-xs text-[#5B6475]">
                            {expenses.budgetPct}% of ₹{expenses.monthlyBudget} budget
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="rounded-[12px] border border-[#EADFCF] bg-white p-4">
                      <h3 className="font-heading text-base text-[#1F2A44]">
                        Spending by Category (This Month)
                      </h3>
                      <div className="mt-3 space-y-2.5">
                        {(
                          ["beverages", "snacks", "bakery", "breakfast", "meals"] as MenuCategory[]
                        ).map((cat) => {
                          const amt = expenses?.byCategory?.[cat] || 0;
                          const maxAmt = Math.max(
                            1,
                            ...Object.values(expenses?.byCategory || { a: 1 })
                          );
                          const pct = Math.round((amt / maxAmt) * 100);
                          return (
                            <div key={cat}>
                              <div className="flex justify-between text-xs font-bold text-[#1F2A44]">
                                <span>{copy.categories[cat]}</span>
                                <span>₹{Math.round(amt)}</span>
                              </div>
                              <div className="mt-1 h-2 w-full overflow-hidden rounded-[4px] bg-[#EADFCF]">
                                <div
                                  className="h-full bg-[#1F2A44]"
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <form
                      onSubmit={saveMonthlyBudget}
                      className="rounded-[12px] border border-[#EADFCF] bg-white p-4"
                    >
                      <label className="block text-xs font-bold text-[#1F2A44]">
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
                          className="w-full rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0] px-3 py-2.5 text-sm font-semibold text-[#1F2A44] focus:border-[#1F2A44] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="rounded-[8px] bg-[#1F2A44] px-4 text-xs font-bold text-[#FBF7F0]"
                        >
                          Save
                        </button>
                      </div>
                    </form>
                  </>
                )}
              </section>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Floating Cart Bar (Order Mode Only) */}
      {isOrderMode && cartCount > 0 && (
        <div className="fixed bottom-18 left-0 right-0 z-30 px-4 md:hidden">
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="mx-auto flex w-full max-w-md items-center justify-between rounded-[8px] bg-[#F28C28] px-4 py-3.5 text-[#1F2A44] shadow-md"
          >
            <div className="flex items-center gap-2 font-bold">
              <ShoppingBag className="h-4 w-4" />
              <span>
                {copy.yourCart} ({cartCount})
              </span>
            </div>
            <span className="font-heading text-lg">₹{cartTotal}</span>
          </button>
        </div>
      )}

      {/* Cart Drawer Modal (Order Mode Only) */}
      {isOrderMode && cartOpen && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-[#1F2A44]/60 p-3 sm:items-center">
          <div className="w-full max-w-md rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-5">
            <div className="flex items-center justify-between border-b border-[#EADFCF] pb-3">
              <h2 className="font-heading text-xl text-[#1F2A44]">{copy.yourCart}</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="rounded-[8px] border border-[#EADFCF] bg-white px-3 py-1 text-xs font-bold text-[#1F2A44]"
              >
                Close
              </button>
            </div>

            {isBulkCart && (
              <div className="mt-3 rounded-[8px] border border-[#EADFCF] bg-white p-2.5 text-xs font-bold text-[#1F2A44]">
                {copy.bulkNotice}
              </div>
            )}

            <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
              {cartEntries.map(({ item, qty }) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-[8px] border border-[#EADFCF] bg-white p-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[#1F2A44]">
                      {lang === "ta" ? item.name_ta : item.name_en}
                    </div>
                    <div className="text-xs text-[#5B6475]">
                      ₹{item.price} × {qty} = ₹{item.price * qty}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, -1)}
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-[#FBF7F0]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-5 text-center text-sm font-bold">{qty}</span>
                    <button
                      type="button"
                      onClick={() => updateCartQty(item.id, 1)}
                      className="flex h-8 w-8 items-center justify-center rounded-[8px] bg-[#1F2A44] text-[#FBF7F0]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#EADFCF] pt-3">
              <span className="text-sm font-bold text-[#5B6475]">Total</span>
              <span className="font-heading text-2xl text-[#1F2A44]">₹{cartTotal}</span>
            </div>

            <button
              type="button"
              disabled={placingOrder || cartCount === 0}
              onClick={handleCheckout}
              className="mt-4 h-12 w-full rounded-[8px] bg-[#F28C28] text-sm font-extrabold text-[#1F2A44] hover:opacity-95 disabled:opacity-50"
            >
              {placingOrder ? "Reserving Stock..." : copy.placeOrder}
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar (hidden on desktop) */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-[#EADFCF] bg-[#FBF7F0] md:hidden">
        <div className="grid grid-cols-4">
          {navItems.map((nav) => {
            const Icon = nav.icon;
            const active = tab === nav.id;
            return (
              <button
                key={nav.id}
                type="button"
                onClick={() => setTab(nav.id)}
                className={`flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-bold ${
                  active ? "text-[#1F2A44]" : "text-[#5B6475]"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${active ? "text-[#F28C28]" : "text-[#5B6475]"}`}
                />
                {nav.label}
              </button>
            );
          })}
        </div>
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed left-1/2 top-20 z-50 w-[90%] max-w-md -translate-x-1/2 rounded-[8px] bg-[#1F2A44] px-4 py-3 text-center text-sm font-bold text-[#FBF7F0]">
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
