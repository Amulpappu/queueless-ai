import crypto from "node:crypto";
import {
  DEFAULT_BELL_TIMETABLE,
  DEFAULT_CAFE_CONFIG,
  DEFAULT_COLLEGE_CALENDAR,
  DEFAULT_EXPECTED_RUSH,
  INITIAL_MENU_ITEMS,
  INITIAL_PROFILES,
  formatTokenDisplay,
  generateTwoWeeksSimulatedOrders,
} from "@/lib/seed-data";
import { getIstNow } from "@/lib/ai-engine";
import { generatePickupCode } from "@/lib/security";
import type {
  AuditLogEntry,
  BellSlot,
  CafeConfig,
  CalendarHoliday,
  CashReconciliation,
  DeviceHeartbeat,
  ExpectedRushWindow,
  Favourite,
  MenuItem,
  Order,
  OrderSession,
  StaffProfileInternal,
  UserRole,
} from "@/types";

interface QrAttempt {
  customer_id: string;
  attempted_at: number;
  success: boolean;
  reason: string;
}

interface PendingOtp {
  roll_number: string;
  email: string;
  full_name: string;
  code: string;
  expires_at: number;
}

export interface InMemoryStore {
  profiles: StaffProfileInternal[];
  menuItems: MenuItem[];
  orders: Order[];
  sessions: OrderSession[];
  favourites: Favourite[];
  auditLog: AuditLogEntry[];
  qrAttempts: QrAttempt[];
  pendingOtps: Map<string, PendingOtp>;
  cafeConfig: CafeConfig;
  bellTimetable: BellSlot[];
  collegeCalendar: CalendarHoliday[];
  expectedRush: ExpectedRushWindow[];
  deviceHeartbeatAt: number;
  deviceToken: string;
  deviceName: string;
  cashReconciliations: CashReconciliation[];
  dailyTokenSeq: Map<string, number>;
  auditSeq: number;
}

declare global {
  // eslint-disable-next-line no-var
  var __queuelessStore: InMemoryStore | undefined;
}

function createInitialStore(): InMemoryStore {
  const orders = generateTwoWeeksSimulatedOrders();
  const today = getIstNow().dateStr;
  const todayMaxToken = orders
    .filter((o) => o.token_date === today)
    .reduce((max, o) => Math.max(max, o.token_number), 28);

  const dailyTokenSeq = new Map<string, number>();
  dailyTokenSeq.set(today, todayMaxToken);

  return {
    profiles: INITIAL_PROFILES.map((p) => ({ ...p })),
    menuItems: INITIAL_MENU_ITEMS.map((m) => ({ ...m })),
    orders,
    sessions: [],
    favourites: [
      {
        id: "fav-demo-1",
        customer_id: "user-student-1",
        fav_type: "item",
        menu_item_id: "menu-masala-tea",
        source_order_id: null,
        label: "Masala Tea",
        created_at: new Date().toISOString(),
      },
      {
        id: "fav-demo-2",
        customer_id: "user-student-1",
        fav_type: "item",
        menu_item_id: "menu-veg-puff",
        source_order_id: null,
        label: "Veg Puff",
        created_at: new Date().toISOString(),
      },
    ],
    auditLog: [
      {
        id: 1,
        actor_id: "staff-owner-1",
        actor_name: "Rajeshwari (Café Owner)",
        actor_role: "owner",
        action: "CAFE_OPENED",
        order_id: null,
        details: { note: "Morning shift initialized · Rathinam Technical Campus" },
        created_at: new Date(Date.now() - 3600000).toISOString(),
      },
      {
        id: 2,
        actor_id: "staff-counter-1",
        actor_name: "Senthil Kumar (Counter)",
        actor_role: "counter",
        action: "CASH_ORDER_ACCEPTED",
        order_id: orders[orders.length - 1]?.id || null,
        details: { amount: 35, method: "cash" },
        created_at: new Date(Date.now() - 120000).toISOString(),
      },
    ],
    qrAttempts: [],
    pendingOtps: new Map(),
    cafeConfig: { ...DEFAULT_CAFE_CONFIG },
    bellTimetable: [...DEFAULT_BELL_TIMETABLE],
    collegeCalendar: [...DEFAULT_COLLEGE_CALENDAR],
    expectedRush: [...DEFAULT_EXPECTED_RUSH],
    deviceHeartbeatAt: Date.now(),
    deviceToken: process.env.CAFE_DEVICE_TOKEN || "rtc-cafe-tablet-01",
    deviceName: "Rathinam Café Counter Tablet #1",
    cashReconciliations: [],
    dailyTokenSeq,
    auditSeq: 3,
  };
}

export function getStore(): InMemoryStore {
  if (!globalThis.__queuelessStore) {
    globalThis.__queuelessStore = createInitialStore();
  }
  runHousekeeping(globalThis.__queuelessStore);
  return globalThis.__queuelessStore;
}

/**
 * Automatic housekeeping on every store access:
 * 1. Expire order sessions past expires_at (unless paused during payment).
 * 2. Release reserved stock for expired awaiting_payment orders (>10 min).
 * 3. Move orders ready for >15 minutes into "uncollected" status.
 * 4. Flag 5-minute reminder for ready orders.
 */
function runHousekeeping(store: InMemoryStore) {
  const now = Date.now();

  // 1. Sessions expiry
  for (const s of store.sessions) {
    if (s.status === "active" && new Date(s.expires_at).getTime() <= now) {
      s.status = "expired";
    }
  }

  // 2. Stock reservation release + Ready order reminders & 15-min uncollected rule
  for (const o of store.orders) {
    if (
      o.order_status === "awaiting_payment" &&
      o.stock_reserved_until &&
      new Date(o.stock_reserved_until).getTime() <= now
    ) {
      // Release reserved stock
      for (const it of o.items) {
        const m = store.menuItems.find((mi) => mi.id === it.menu_item_id);
        if (m) {
          m.reserved_stock = Math.max(0, m.reserved_stock - it.quantity);
          m.remaining_stock += it.quantity;
        }
      }
      o.stock_reserved_until = null;
      if (o.payment_status === "created") {
        o.order_status = "cancelled";
      }
    }

    if (o.order_status === "ready" && o.ready_at) {
      const minsReady = (now - new Date(o.ready_at).getTime()) / 60000;
      if (minsReady >= 5 && !o.reminder_5m_sent) {
        o.reminder_5m_sent = true;
      }
      if (minsReady >= 15) {
        o.order_status = "uncollected";
      }
    }
  }
}

export function addAuditLog(
  store: InMemoryStore,
  actor: { id: string | null; name: string; role: UserRole },
  action: string,
  orderId: string | null = null,
  details: Record<string, unknown> = {}
) {
  store.auditLog.unshift({
    id: store.auditSeq++,
    actor_id: actor.id,
    actor_name: actor.name,
    actor_role: actor.role,
    action,
    order_id: orderId,
    details,
    created_at: new Date().toISOString(),
  });
  if (store.auditLog.length > 500) {
    store.auditLog.length = 500;
  }
}

export function allocateDailyToken(store: InMemoryStore): {
  tokenDate: string;
  tokenNumber: number;
  tokenDisplay: string;
} {
  const tokenDate = getIstNow().dateStr;
  const next = (store.dailyTokenSeq.get(tokenDate) || 0) + 1;
  store.dailyTokenSeq.set(tokenDate, next);
  return {
    tokenDate,
    tokenNumber: next,
    tokenDisplay: formatTokenDisplay(tokenDate, next),
  };
}

export function getDeviceHeartbeatStatus(store: InMemoryStore): DeviceHeartbeat {
  const seconds = Math.max(0, Math.floor((Date.now() - store.deviceHeartbeatAt) / 1000));
  return {
    device_token: store.deviceToken,
    device_name: store.deviceName,
    last_heartbeat_at: new Date(store.deviceHeartbeatAt).toISOString(),
    is_online: seconds <= 120, // Missing for 2 min pauses online ordering
    seconds_since_heartbeat: seconds,
  };
}

export function getActiveCustomerSession(
  store: InMemoryStore,
  customerId: string
): OrderSession | null {
  return (
    store.sessions.find(
      (s) =>
        s.customer_id === customerId &&
        (s.status === "active" || s.status === "payment_paused")
    ) || null
  );
}

export function createOrderId(): string {
  return `ord-${crypto.randomUUID().slice(0, 12)}`;
}

export function generateUniquePickupCode(store: InMemoryStore): string {
  const activeCodes = new Set(
    store.orders
      .filter((o) => !o.pickup_code_used && ["paid", "preparing", "ready"].includes(o.order_status))
      .map((o) => o.pickup_code)
  );
  for (let i = 0; i < 20; i++) {
    const code = generatePickupCode();
    if (!activeCodes.has(code)) return code;
  }
  return generatePickupCode();
}
