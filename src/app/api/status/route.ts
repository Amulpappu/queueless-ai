import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import {
  buildPersonalSuggestion,
  computeLiveRushMeter,
  evaluateCafeOpenStatus,
  getCoimbatoreWeather,
} from "@/lib/ai-engine";
import {
  getActiveCustomerSession,
  getDeviceHeartbeatStatus,
  getStore,
} from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase";

export async function GET() {
  const store = getStore();
  const auth = await getAuthenticatedUser();
  const weather = await getCoimbatoreWeather(
    store.cafeConfig.cafe_lat,
    store.cafeConfig.cafe_lng
  );
  const openStatus = evaluateCafeOpenStatus(store.cafeConfig, store.collegeCalendar);
  const rushMeter = computeLiveRushMeter(
    store.orders,
    store.expectedRush,
    store.cafeConfig,
    weather
  );
  const heartbeat = getDeviceHeartbeatStatus(store);

  const orderSession =
    auth?.user.role === "customer"
      ? getActiveCustomerSession(store, auth.user.id)
      : null;

  const personalSuggestion =
    auth?.user.role === "customer"
      ? buildPersonalSuggestion(auth.user.id, store.orders, store.menuItems)
      : null;

  return NextResponse.json({
    demoMode: !isSupabaseConfigured(),
    openStatus,
    rushMeter,
    weather,
    heartbeat,
    cafeConfig: {
      open_time: store.cafeConfig.open_time,
      close_time: store.cafeConfig.close_time,
      working_days: store.cafeConfig.working_days,
      cafe_lat: store.cafeConfig.cafe_lat,
      cafe_lng: store.cafeConfig.cafe_lng,
      cafe_radius_m: store.cafeConfig.cafe_radius_m,
    },
    menuItems: store.menuItems.sort((a, b) => a.sort_order - b.sort_order),
    orderSession,
    personalSuggestion,
  });
}
