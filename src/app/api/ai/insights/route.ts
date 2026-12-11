import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth-server";
import {
  buildPrepSuggestions,
  buildRushForecastSlots,
  computeLiveRushMeter,
  getCoimbatoreWeather,
  predictWaitTimeMinutes,
} from "@/lib/ai-engine";
import { getStore } from "@/lib/store";

export async function GET() {
  const guard = await requireRoles(["owner"]);
  if (!guard.ok) return guard.response;

  const store = getStore();
  const weather = await getCoimbatoreWeather(
    store.cafeConfig.cafe_lat,
    store.cafeConfig.cafe_lng
  );
  const waitPrediction = predictWaitTimeMinutes(
    store.orders,
    store.cafeConfig.kitchen_capacity
  );
  const liveRush = computeLiveRushMeter(
    store.orders,
    store.expectedRush,
    store.cafeConfig,
    weather
  );
  const rushForecast = buildRushForecastSlots(
    store.orders,
    store.expectedRush,
    store.bellTimetable,
    store.cafeConfig,
    weather
  );
  const prepSuggestions = buildPrepSuggestions(
    store.orders,
    store.menuItems,
    store.expectedRush,
    store.cafeConfig,
    weather
  );

  const simulatedCount = store.orders.filter((o) => o.is_simulated).length;
  const realCount = store.orders.length - simulatedCount;

  return NextResponse.json({
    hasSimulatedData: simulatedCount > 0,
    simulatedOrderCount: simulatedCount,
    realOrderCount: realCount,
    weather,
    waitPrediction,
    liveRush,
    rushForecast,
    prepSuggestions,
    holidaysUpcoming: store.collegeCalendar.slice(0, 12),
    timetable: store.bellTimetable,
    explanations: [
      {
        id: "wait_time",
        title: "Wait-Time Prediction",
        formula: "Pending prep-minutes ÷ Kitchen capacity × Recent actual/estimated drift ratio",
        detail: waitPrediction.formulaNote,
      },
      {
        id: "rush_forecast",
        title: "Rush Forecast + Weather Boost",
        formula: "Bell timetable + College calendar + Day of week + 14-day order history + Open-Meteo Coimbatore weather",
        detail: `Current weather: ${weather.label_en}. Rain adds +25% predicted tea & snacks demand.`,
      },
      {
        id: "prep_suggestion",
        title: "Batch Prep Guidance",
        formula: `Top items per rush slot scaled to campus volume, scheduled ${store.cafeConfig.prep_buffer_min} min before bell break`,
        detail: prepSuggestions[0]?.summary_en || "Ready for upcoming break.",
      },
      {
        id: "personal_suggestion",
        title: "Personalised 'Your Usual?'",
        formula: "Customer's own frequency-ranked top items (strictly private to each student)",
        detail: "Shown only to the logged-in customer; never exposed to owner or staff.",
      },
      {
        id: "slot_limit",
        title: "Slot Overload Protection",
        formula: `Max ${store.cafeConfig.max_orders_per_slot} orders per slot; honest wait time shown when overloaded`,
        detail: "Prevents kitchen collapse during 11:30–12:15 lunch rush.",
      },
      {
        id: "no_show",
        title: "No-Show / Uncollected Learning",
        formula: "Tracks orders uncollected >15 min after Ready per time slot",
        detail: "Helps owner tune refund policy and lunch-hour reminders.",
      },
    ],
  });
}
