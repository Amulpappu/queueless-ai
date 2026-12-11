import type {
  BellSlot,
  CafeConfig,
  CalendarHoliday,
  ExpectedRushWindow,
  MenuItem,
  Order,
  PersonalSuggestion,
  PrepSuggestion,
  RushForecastSlot,
  RushLevel,
  WeatherInfo,
} from "@/types";

// =============================================================================
// Open-Meteo Weather for Coimbatore (Rathinam Technical Campus: 10.9317, 76.9765)
// Free, no API key required. Cached in memory for 15 minutes.
// =============================================================================
let weatherCache: { data: WeatherInfo; fetchedAt: number } | null = null;
const WEATHER_TTL_MS = 15 * 60 * 1000;

export async function getCoimbatoreWeather(
  lat = 10.9317,
  lng = 76.9765
): Promise<WeatherInfo> {
  if (weatherCache && Date.now() - weatherCache.fetchedAt < WEATHER_TTL_MS) {
    return weatherCache.data;
  }

  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,precipitation,weather_code&timezone=Asia%2FKolkata`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);

    if (!res.ok) throw new Error("Open-Meteo HTTP error");
    const json = await res.json();
    const temp = Number(json?.current?.temperature_2m ?? 30);
    const precip = Number(json?.current?.precipitation ?? 0);
    const code = Number(json?.current?.weather_code ?? 0);

    const isRainy = precip > 0.2 || (code >= 51 && code <= 99);
    const isCloudy = !isRainy && code >= 2 && code <= 48;
    const isHot = !isRainy && temp >= 34;

    const data: WeatherInfo = {
      temperature_c: Math.round(temp * 10) / 10,
      precipitation_mm: Math.round(precip * 10) / 10,
      weather_code: code,
      condition: isRainy ? "rainy" : isHot ? "hot" : isCloudy ? "cloudy" : "clear",
      label_en: isRainy
        ? `Rainy (${temp.toFixed(0)}°C) · +25% Tea & Snacks demand`
        : isHot
        ? `Hot (${temp.toFixed(0)}°C) · +15% Cold drinks demand`
        : isCloudy
        ? `Cloudy (${temp.toFixed(0)}°C)`
        : `Clear (${temp.toFixed(0)}°C)`,
      label_ta: isRainy
        ? `மழை (${temp.toFixed(0)}°C) · டீ & சிற்றுண்டி தேவை +25%`
        : isHot
        ? `வெயில் (${temp.toFixed(0)}°C) · குளிர்பான தேவை +15%`
        : isCloudy
        ? `மேகமூட்டம் (${temp.toFixed(0)}°C)`
        : `தெளிவான வானிலை (${temp.toFixed(0)}°C)`,
      tea_snack_boost_pct: isRainy ? 25 : isCloudy ? 8 : 0,
      source: "open-meteo",
    };

    weatherCache = { data, fetchedAt: Date.now() };
    return data;
  } catch {
    const fallback: WeatherInfo = {
      temperature_c: 29,
      precipitation_mm: 0,
      weather_code: 2,
      condition: "cloudy",
      label_en: "Coimbatore 29°C · Pleasant",
      label_ta: "கோவை 29°C · இதமான வானிலை",
      tea_snack_boost_pct: 5,
      source: "fallback",
    };
    return fallback;
  }
}

// =============================================================================
// IST Time Helpers & Café Open/Closed Evaluation
// =============================================================================
export function getIstNow(date = new Date()): {
  dateStr: string;
  hhmm: string;
  minutesSinceMidnight: number;
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map((p) => [p.type, p.value])
  );
  const hour = Number(parts.hour === "24" ? 0 : parts.hour);
  const minute = Number(parts.minute);
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  const hhmm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  // Compute day of week in IST
  const istDay = new Date(`${dateStr}T12:00:00+05:30`).getDay();
  return {
    dateStr,
    hhmm,
    minutesSinceMidnight: hour * 60 + minute,
    dayOfWeek: istDay,
  };
}

export function parseHhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function subtractMinutesHhmm(hhmm: string, mins: number): string {
  const total = Math.max(0, parseHhmmToMin(hhmm) - mins);
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export function evaluateCafeOpenStatus(
  config: CafeConfig,
  holidays: CalendarHoliday[],
  now = new Date()
): {
  isOpen: boolean;
  reason_en: string;
  reason_ta: string;
  opensAt: string;
  closesAt: string;
  isHoliday: boolean;
  holidayName: string | null;
} {
  const ist = getIstNow(now);
  const holiday = holidays.find((h) => h.date === ist.dateStr);
  const openMin = parseHhmmToMin(config.open_time);
  const closeMin = parseHhmmToMin(config.close_time);

  if (config.demo_force_open) {
    return {
      isOpen: true,
      reason_en: `Open now (Demo override · regular hours ${config.open_time}–${config.close_time})`,
      reason_ta: `திறந்துள்ளது (டெமோ நிலை · வழக்கமான நேரம் ${config.open_time}–${config.close_time})`,
      opensAt: config.open_time,
      closesAt: config.close_time,
      isHoliday: Boolean(holiday),
      holidayName: holiday?.name || null,
    };
  }

  if (ist.dayOfWeek === 0 || holiday) {
    const hName = holiday ? holiday.name : "Sunday Holiday";
    return {
      isOpen: false,
      reason_en: `Café closed (${hName}) · opens next working day at ${config.open_time}`,
      reason_ta: `உணவகம் மூடப்பட்டுள்ளது (${hName}) · அடுத்த வேலை நாள் ${config.open_time}-க்கு திறக்கும்`,
      opensAt: config.open_time,
      closesAt: config.close_time,
      isHoliday: true,
      holidayName: hName,
    };
  }

  if (ist.minutesSinceMidnight < openMin) {
    return {
      isOpen: false,
      reason_en: `Café closed · opens ${config.open_time}`,
      reason_ta: `உணவகம் மூடப்பட்டுள்ளது · ${config.open_time}-க்கு திறக்கும்`,
      opensAt: config.open_time,
      closesAt: config.close_time,
      isHoliday: false,
      holidayName: null,
    };
  }

  if (ist.minutesSinceMidnight >= closeMin) {
    return {
      isOpen: false,
      reason_en: `Café closed · opens tomorrow ${config.open_time}`,
      reason_ta: `உணவகம் மூடப்பட்டுள்ளது · நாளை ${config.open_time}-க்கு திறக்கும்`,
      opensAt: config.open_time,
      closesAt: config.close_time,
      isHoliday: false,
      holidayName: null,
    };
  }

  return {
    isOpen: true,
    reason_en: `Open until ${config.close_time}`,
    reason_ta: `${config.close_time} வரை திறந்துள்ளது`,
    opensAt: config.open_time,
    closesAt: config.close_time,
    isHoliday: false,
    holidayName: null,
  };
}

// =============================================================================
// (a) Wait-Time Prediction
//     pending orders * item prep times / kitchen capacity,
//     adjusted by actual recent prep times.
// =============================================================================
export function predictWaitTimeMinutes(
  orders: Order[],
  kitchenCapacity: number,
  newOrderPrepMinutes = 0
): {
  estimatedWaitMin: number;
  pendingCount: number;
  recentDriftFactor: number;
  formulaNote: string;
} {
  const activeQueue = orders.filter(
    (o) =>
      o.payment_status === "paid" &&
      (o.order_status === "paid" || o.order_status === "preparing")
  );

  // Sum weighted prep minutes across pending queue (ready-made items count 0.4x)
  const queuePrepWork = activeQueue.reduce((sum, order) => {
    const orderWork = order.items.reduce(
      (s, it) => s + it.prep_time_min * it.quantity * (it.is_ready_made ? 0.4 : 1),
      0
    );
    return sum + orderWork;
  }, 0);

  // Calibration factor from recent completed orders (actual vs estimated)
  const recentCompleted = orders
    .filter((o) => o.actual_prep_min && o.actual_prep_min > 0 && o.estimated_wait_min > 0)
    .slice(-20);

  let driftFactor = 1.0;
  if (recentCompleted.length > 0) {
    const avgRatio =
      recentCompleted.reduce(
        (acc, o) => acc + (o.actual_prep_min || o.estimated_wait_min) / o.estimated_wait_min,
        0
      ) / recentCompleted.length;
    driftFactor = Math.max(0.75, Math.min(1.6, Math.round(avgRatio * 100) / 100));
  }

  const capacity = Math.max(1, kitchenCapacity);
  const rawMinutes = (queuePrepWork + newOrderPrepMinutes) / capacity;
  const adjusted = Math.max(2, Math.round(rawMinutes * driftFactor));

  return {
    estimatedWaitMin: adjusted,
    pendingCount: activeQueue.length,
    recentDriftFactor: driftFactor,
    formulaNote: `(${Math.round(queuePrepWork)} pending prep-min ÷ ${capacity} kitchen lanes) × ${driftFactor.toFixed(2)} recent actual/est ratio = ~${adjusted} min`,
  };
}

// =============================================================================
// Live Rush Meter (LOW / MEDIUM / HIGH / VERY_HIGH + "~N min wait")
// =============================================================================
export function computeLiveRushMeter(
  orders: Order[],
  rushWindows: ExpectedRushWindow[],
  config: CafeConfig,
  weather: WeatherInfo,
  now = new Date()
): {
  level: RushLevel;
  waitMin: number;
  pendingOrders: number;
  reason: string;
  isOverloaded: boolean;
} {
  const ist = getIstNow(now);
  const wait = predictWaitTimeMinutes(orders, config.kitchen_capacity);

  const activeWindow = rushWindows.find(
    (w) =>
      ist.minutesSinceMidnight >= parseHhmmToMin(w.start) &&
      ist.minutesSinceMidnight <= parseHhmmToMin(w.end)
  );

  const scoreMap: Record<RushLevel, number> = {
    LOW: 1,
    MEDIUM: 2,
    HIGH: 3,
    VERY_HIGH: 4,
  };
  const reverseMap: RushLevel[] = ["LOW", "LOW", "MEDIUM", "HIGH", "VERY_HIGH"];

  let score = activeWindow ? scoreMap[activeWindow.rush_level] : 1;

  // Live queue pressure can elevate rush level
  if (wait.pendingCount >= 12 || wait.estimatedWaitMin >= 15) score = Math.max(score, 4);
  else if (wait.pendingCount >= 7 || wait.estimatedWaitMin >= 10) score = Math.max(score, 3);
  else if (wait.pendingCount >= 3 || wait.estimatedWaitMin >= 5) score = Math.max(score, 2);

  // Weather rain boost elevates rush slightly
  if (weather.condition === "rainy" && score < 4) {
    score = Math.min(4, score + 1);
  }

  const level = reverseMap[score] || "LOW";
  const isOverloaded = wait.pendingCount >= Math.round(config.max_orders_per_slot * 0.8);

  return {
    level,
    waitMin: wait.estimatedWaitMin,
    pendingOrders: wait.pendingCount,
    reason: activeWindow ? activeWindow.reason : "Normal class hours",
    isOverloaded,
  };
}

// =============================================================================
// (b), (e), (f) Rush Forecast per Time Slot + Order Limits + No-Show Rate
// =============================================================================
export function buildRushForecastSlots(
  orders: Order[],
  rushWindows: ExpectedRushWindow[],
  timetable: BellSlot[],
  config: CafeConfig,
  weather: WeatherInfo
): RushForecastSlot[] {
  const weatherFactor = 1 + weather.tea_snack_boost_pct / 100;

  // Group past orders by rush window to compute average volume & no-show rate
  return rushWindows.map((win) => {
    const startMin = parseHhmmToMin(win.start);
    const endMin = parseHhmmToMin(win.end);

    const matchingOrders = orders.filter((o) => {
      const ist = getIstNow(new Date(o.created_at));
      return ist.minutesSinceMidnight >= startMin && ist.minutesSinceMidnight <= endMin;
    });

    const distinctDays = Math.max(1, new Set(matchingOrders.map((o) => o.token_date)).size);
    const avgHistorical = matchingOrders.length / distinctDays;
    const uncollected = matchingOrders.filter((o) => o.order_status === "uncollected").length;
    const noShowPct =
      matchingOrders.length > 0
        ? Math.round((uncollected / matchingOrders.length) * 1000) / 10
        : win.rush_level === "VERY_HIGH"
        ? 5.8
        : 2.5;

    const baseExpected =
      avgHistorical > 0
        ? avgHistorical
        : win.rush_level === "VERY_HIGH"
        ? 42
        : win.rush_level === "HIGH"
        ? 28
        : win.rush_level === "MEDIUM"
        ? 16
        : 8;

    const expectedOrders = Math.round(baseExpected * weatherFactor * 2.2); // scaled for campus size
    const orderLimit = config.max_orders_per_slot;
    const isOverloaded = expectedOrders > orderLimit;
    const estimatedWaitMin = Math.max(
      3,
      Math.round((expectedOrders * 2.2) / Math.max(1, config.kitchen_capacity * 2))
    );

    const matchingBell = timetable.find(
      (b) => parseHhmmToMin(b.start) >= startMin && parseHhmmToMin(b.start) <= endMin
    );

    return {
      start: win.start,
      end: win.end,
      label: matchingBell ? matchingBell.label : win.reason.split(" - ")[0],
      rush_level: win.rush_level,
      expected_orders: expectedOrders,
      estimated_wait_min: estimatedWaitMin,
      order_limit: orderLimit,
      no_show_rate_pct: noShowPct,
      is_overloaded: isOverloaded,
      reason: win.reason,
    };
  });
}

// =============================================================================
// (c) Batch Prep Suggestions ("Prepare 120 tea, 70 samosa before 10:20")
// =============================================================================
export function buildPrepSuggestions(
  orders: Order[],
  menuItems: MenuItem[],
  rushWindows: ExpectedRushWindow[],
  config: CafeConfig,
  weather: WeatherInfo
): PrepSuggestion[] {
  const weatherBoost = 1 + weather.tea_snack_boost_pct / 100;
  const menuById = new Map(menuItems.map((m) => [m.id, m]));

  const keyWindows = rushWindows.filter(
    (w) => w.rush_level === "HIGH" || w.rush_level === "VERY_HIGH" || w.start === "08:30"
  );

  return keyWindows.map((win) => {
    const startMin = parseHhmmToMin(win.start);
    const endMin = parseHhmmToMin(win.end);
    const beforeTime = subtractMinutesHhmm(win.start, config.prep_buffer_min);

    const windowOrders = orders.filter((o) => {
      const ist = getIstNow(new Date(o.created_at));
      return ist.minutesSinceMidnight >= startMin && ist.minutesSinceMidnight <= endMin;
    });

    const days = Math.max(1, new Set(windowOrders.map((o) => o.token_date)).size);
    const qtyByItem = new Map<string, number>();

    for (const o of windowOrders) {
      for (const it of o.items) {
        qtyByItem.set(it.menu_item_id, (qtyByItem.get(it.menu_item_id) || 0) + it.quantity);
      }
    }

    const topItems = Array.from(qtyByItem.entries())
      .map(([menuId, totalQty]) => {
        const m = menuById.get(menuId);
        if (!m) return null;
        const boost =
          m.category === "beverages" || m.category === "snacks" || m.category === "bakery"
            ? weatherBoost
            : 1;
        // Scale daily campus volume (multiplier 8x demo sample) for realistic campus prep guidance
        const recommendedQty = Math.max(10, Math.round((totalQty / days) * 8 * boost));
        return {
          menu_item_id: m.id,
          name_en: m.name_en,
          name_ta: m.name_ta,
          recommended_qty: recommendedQty,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => b.recommended_qty - a.recommended_qty)
      .slice(0, 3);

    const summaryEn =
      topItems.length > 0
        ? `Prepare ${topItems.map((i) => `${i.recommended_qty} ${i.name_en}`).join(", ")} before ${beforeTime}`
        : `Prepare standard batch before ${beforeTime}`;

    const summaryTa =
      topItems.length > 0
        ? `${beforeTime}-க்குள் ${topItems.map((i) => `${i.recommended_qty} ${i.name_ta}`).join(", ")} தயார் செய்க`
        : `${beforeTime}-க்குள் வழக்கமான தயாரிப்பை முடிக்கவும்`;

    return {
      slot_label: `${win.start}–${win.end} (${win.reason.split("(")[0].trim()})`,
      before_time: beforeTime,
      items: topItems,
      summary_en: summaryEn,
      summary_ta: summaryTa,
    };
  });
}

// =============================================================================
// (d) Personal Suggestion ("Your usual? Masala Tea + Veg Puff · ₹35")
// =============================================================================
export function buildPersonalSuggestion(
  customerId: string,
  orders: Order[],
  menuItems: MenuItem[]
): PersonalSuggestion | null {
  const mine = orders.filter(
    (o) => o.customer_id === customerId && o.payment_status === "paid"
  );
  if (mine.length === 0) return null;

  const menuById = new Map(menuItems.map((m) => [m.id, m]));
  const freq = new Map<string, number>();

  for (const o of mine) {
    for (const it of o.items) {
      freq.set(it.menu_item_id, (freq.get(it.menu_item_id) || 0) + it.quantity);
    }
  }

  const topTwo = Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([id]) => menuById.get(id))
    .filter((m): m is MenuItem => Boolean(m && m.is_available && m.remaining_stock > 0));

  if (topTwo.length === 0) return null;

  const items = topTwo.map((m) => ({
    menu_item_id: m.id,
    name_en: m.name_en,
    name_ta: m.name_ta,
    price: m.price,
    quantity: 1,
  }));
  const total = items.reduce((s, i) => s + i.price * i.quantity, 0);

  return {
    title_en: `${items.map((i) => i.name_en).join(" + ")} · ₹${total}`,
    title_ta: `${items.map((i) => i.name_ta).join(" + ")} · ₹${total}`,
    items,
    total_price: total,
    confidence_note: `Based on your ${mine.length} previous orders`,
  };
}
