import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth-server";
import { buildKitchenPrepForecast, WORKING_DAYS } from "@/lib/prep-forecast";
import { getStore } from "@/lib/store";
import type { DayOfWeekName } from "@/types";

export async function GET(req: Request) {
  // Staff-only Prep Forecast API
  const guard = await requireRoles(["cook", "counter", "service", "owner"]);
  if (!guard.ok) return guard.response;

  const store = getStore();
  const url = new URL(req.url);
  const dayParam = url.searchParams.get("day") as DayOfWeekName | null;
  const validDay =
    dayParam && WORKING_DAYS.includes(dayParam) ? dayParam : undefined;

  const report = buildKitchenPrepForecast(
    store.orders,
    store.menuItems,
    new Date(),
    validDay
  );

  return NextResponse.json(report);
}
