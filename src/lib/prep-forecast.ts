import { getIstNow } from "@/lib/ai-engine";
import type { DayOfWeekName, MenuItem, Order, RushSlotKey } from "@/types";

export const RUSH_SLOTS: Array<{
  key: Exclude<RushSlotKey, "other">;
  label: string;
  label_ta: string;
  shortLabel: string;
  start: string;
  end: string;
  prepBefore: string;
  startMin: number;
  endMin: number;
}> = [
  {
    key: "break_1030",
    label: "Break 10:30",
    label_ta: "இடைவேளை 10:30",
    shortLabel: "10:30 Break",
    start: "10:30",
    end: "10:45",
    prepBefore: "10:20",
    startMin: 9 * 60 + 45, // captures pre-break & break window (09:45–11:15)
    endMin: 11 * 60 + 15,
  },
  {
    key: "lunch_1130",
    label: "Lunch 11:30",
    label_ta: "மதிய உணவு 11:30",
    shortLabel: "11:30 Lunch",
    start: "11:30",
    end: "12:15",
    prepBefore: "11:20",
    startMin: 11 * 60 + 16, // 11:16–13:30
    endMin: 13 * 60 + 30,
  },
  {
    key: "break_1445",
    label: "Break 14:45",
    label_ta: "இடைவேளை 14:45",
    shortLabel: "14:45 Break",
    start: "14:45",
    end: "15:00",
    prepBefore: "14:35",
    startMin: 13 * 60 + 31, // 13:31–15:45
    endMin: 15 * 60 + 45,
  },
  {
    key: "after_college_1630",
    label: "After College 16:30",
    label_ta: "கல்லூரி முடிந்தபின் 16:30",
    shortLabel: "16:30 After College",
    start: "16:30",
    end: "18:00",
    prepBefore: "16:20",
    startMin: 15 * 60 + 46, // 15:46–18:30
    endMin: 18 * 60 + 30,
  },
];

export const WORKING_DAYS: DayOfWeekName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const DAY_NAMES: DayOfWeekName[] = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export function classifyOrderSlotAndDay(date = new Date()): {
  tokenDate: string;
  dayOfWeek: DayOfWeekName;
  rushSlot: RushSlotKey;
} {
  const ist = getIstNow(date);
  const dayOfWeek = DAY_NAMES[ist.dayOfWeek] || "Monday";
  const mins = ist.minutesSinceMidnight;

  let rushSlot: RushSlotKey = "other";
  for (const s of RUSH_SLOTS) {
    if (mins >= s.startMin && mins <= s.endMin) {
      rushSlot = s.key;
      break;
    }
  }
  return {
    tokenDate: ist.dateStr,
    dayOfWeek,
    rushSlot,
  };
}

export interface PrepForecastItem {
  menuItemId: string;
  nameEn: string;
  nameTa: string;
  category: string;
  avgQty: number;
  suggestedQty: number;
  weeksSampled: number;
}

export interface SlotPrepForecast {
  slotKey: Exclude<RushSlotKey, "other">;
  slotLabel: string;
  slotLabelTa: string;
  prepBefore: string;
  windowRange: string;
  weeksSampled: number;
  totalSuggestedUnits: number;
  items: PrepForecastItem[];
}

export interface WeeklyDaySummary {
  day: DayOfWeekName;
  shortDay: string;
  avgDailyUnits: number;
  topItems: Array<{
    menuItemId: string;
    nameEn: string;
    avgQty: number;
  }>;
}

export interface KitchenPrepForecastReport {
  targetDay: DayOfWeekName;
  isTodayClosedFallback: boolean;
  generatedAt: string;
  windowDays: number;
  ordersAnalyzed: number;
  hasSimulatedData: boolean;
  nextRushSlotKey: Exclude<RushSlotKey, "other">;
  nextRushLabel: string;
  nextRushPrepBefore: string;
  nextRushTop5: PrepForecastItem[];
  todaySlots: SlotPrepForecast[];
  weeklyChart: WeeklyDaySummary[];
}

export function buildKitchenPrepForecast(
  orders: Order[],
  menuItems: MenuItem[],
  now = new Date(),
  requestedDay?: DayOfWeekName
): KitchenPrepForecastReport {
  const istNow = getIstNow(now);
  const actualToday = DAY_NAMES[istNow.dayOfWeek] || "Monday";
  const isSunday = actualToday === "Sunday";
  const targetDay: DayOfWeekName =
    requestedDay && WORKING_DAYS.includes(requestedDay)
      ? requestedDay
      : isSunday
      ? "Monday"
      : actualToday;

  // Last 4 weeks (28 days) of PAID orders
  const cutoffMs = now.getTime() - 28 * 86400_000;
  const recentPaid = orders.filter((o) => {
    if (o.payment_status !== "paid") return false;
    const ts = new Date(o.created_at).getTime();
    return ts >= cutoffMs && ts <= now.getTime() + 86400_000;
  });

  const menuMap = new Map(menuItems.map((m) => [m.id, m]));

  // Index orders by (dayOfWeek -> rushSlot -> distinct dates & item totals)
  type Bucket = {
    dates: Set<string>;
    itemTotals: Map<string, number>;
  };
  const byDaySlot = new Map<string, Bucket>();
  const byDayAll = new Map<DayOfWeekName, Bucket>();

  for (const d of WORKING_DAYS) {
    byDayAll.set(d, { dates: new Set(), itemTotals: new Map() });
  }

  for (const o of recentPaid) {
    const classified =
      o.order_day_of_week && o.rush_slot
        ? { dayOfWeek: o.order_day_of_week, rushSlot: o.rush_slot }
        : classifyOrderSlotAndDay(new Date(o.created_at));

    const day = classified.dayOfWeek;
    const slot = classified.rushSlot;

    if (WORKING_DAYS.includes(day)) {
      const dayBucket = byDayAll.get(day)!;
      dayBucket.dates.add(o.token_date);
      for (const it of o.items) {
        dayBucket.itemTotals.set(
          it.menu_item_id,
          (dayBucket.itemTotals.get(it.menu_item_id) || 0) + it.quantity
        );
      }
    }

    if (slot !== "other") {
      const key = `${day}|${slot}`;
      let bucket = byDaySlot.get(key);
      if (!bucket) {
        bucket = { dates: new Set(), itemTotals: new Map() };
        byDaySlot.set(key, bucket);
      }
      bucket.dates.add(o.token_date);
      for (const it of o.items) {
        bucket.itemTotals.set(
          it.menu_item_id,
          (bucket.itemTotals.get(it.menu_item_id) || 0) + it.quantity
        );
      }
    }
  }

  // Build per-slot forecast for targetDay
  const todaySlots: SlotPrepForecast[] = RUSH_SLOTS.map((slot) => {
    const bucket = byDaySlot.get(`${targetDay}|${slot.key}`);
    const weeksSampled = bucket ? bucket.dates.size : 0;
    const divisor = Math.max(1, weeksSampled);

    const items: PrepForecastItem[] = [];
    if (bucket) {
      for (const [menuItemId, totalQty] of bucket.itemTotals.entries()) {
        const m = menuMap.get(menuItemId);
        if (!m) continue;
        const avgQty = Math.round((totalQty / divisor) * 10) / 10;
        // Suggested quantity rounds up with a small 10% buffer (min 1)
        const suggestedQty = Math.max(1, Math.ceil(avgQty * 1.1));
        items.push({
          menuItemId: m.id,
          nameEn: m.name_en,
          nameTa: m.name_ta,
          category: m.category,
          avgQty,
          suggestedQty,
          weeksSampled,
        });
      }
    }

    items.sort((a, b) => b.suggestedQty - a.suggestedQty || b.avgQty - a.avgQty);

    return {
      slotKey: slot.key,
      slotLabel: slot.label,
      slotLabelTa: slot.label_ta,
      prepBefore: slot.prepBefore,
      windowRange: `${slot.start}–${slot.end}`,
      weeksSampled,
      totalSuggestedUnits: items.reduce((s, it) => s + it.suggestedQty, 0),
      items,
    };
  });

  // Determine the next upcoming rush slot based on current IST time
  let nextSlot = todaySlots[0];
  if (!isSunday && (!requestedDay || requestedDay === actualToday)) {
    const upcoming = RUSH_SLOTS.find((s) => istNow.minutesSinceMidnight <= s.endMin);
    if (upcoming) {
      nextSlot = todaySlots.find((s) => s.slotKey === upcoming.key) || todaySlots[0];
    }
  }

  // Build weekly chart of top-selling items per day (Mon–Sat)
  const weeklyChart: WeeklyDaySummary[] = WORKING_DAYS.map((day) => {
    const bucket = byDayAll.get(day)!;
    const daysCount = Math.max(1, bucket.dates.size);
    const sorted = Array.from(bucket.itemTotals.entries())
      .map(([menuItemId, totalQty]) => {
        const m = menuMap.get(menuItemId);
        return m
          ? {
              menuItemId: m.id,
              nameEn: m.name_en,
              avgQty: Math.round((totalQty / daysCount) * 10) / 10,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.avgQty - a.avgQty);

    const avgDailyUnits = Math.round(sorted.reduce((s, it) => s + it.avgQty, 0));

    return {
      day,
      shortDay: day.slice(0, 3),
      avgDailyUnits,
      topItems: sorted.slice(0, 3),
    };
  });

  return {
    targetDay,
    isTodayClosedFallback: isSunday && !requestedDay,
    generatedAt: now.toISOString(),
    windowDays: 28,
    ordersAnalyzed: recentPaid.length,
    hasSimulatedData: recentPaid.some((o) => o.is_simulated),
    nextRushSlotKey: nextSlot.slotKey,
    nextRushLabel: nextSlot.slotLabel,
    nextRushPrepBefore: nextSlot.prepBefore,
    nextRushTop5: nextSlot.items.slice(0, 5),
    todaySlots,
    weeklyChart,
  };
}
