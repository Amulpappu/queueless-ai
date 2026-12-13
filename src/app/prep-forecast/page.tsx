"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Calendar, ChefHat, Clock, Flame, RefreshCw } from "lucide-react";
import { StaffLoginGate } from "@/components/StaffLoginGate";
import { useApp } from "@/components/AppContext";
import type { KitchenPrepForecastReport } from "@/lib/prep-forecast";
import type { DayOfWeekName } from "@/types";

const DAYS: DayOfWeekName[] = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

export default function PrepForecastPage() {
  return (
    <StaffLoginGate
      allowedRoles={["cook", "counter", "service", "owner"]}
      title="Kitchen Prep Forecast"
      subtitle="Staff-only 4-week demand average per item, rush slot, and day of week."
      defaultDemoRole="cook"
    >
      <PrepForecastInner />
    </StaffLoginGate>
  );
}

function PrepForecastInner() {
  const { user, demoMode, logout } = useApp();
  const [report, setReport] = useState<KitchenPrepForecastReport | null>(null);
  const [selectedDay, setSelectedDay] = useState<DayOfWeekName | "">("");
  const [loading, setLoading] = useState(true);

  const loadForecast = useCallback(async (dayOverride?: DayOfWeekName | "") => {
    setLoading(true);
    try {
      const q = dayOverride ? `?day=${encodeURIComponent(dayOverride)}` : "";
      const res = await fetch(`/api/prep-forecast${q}`, { cache: "no-store" });
      if (res.ok) {
        const data: KitchenPrepForecastReport = await res.json();
        setReport(data);
        if (!dayOverride) setSelectedDay(data.targetDay);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadForecast("");
  }, [loadForecast]);

  const maxWeeklyUnits = Math.max(
    1,
    ...(report?.weeklyChart.map((d) => d.avgDailyUnits) || [1])
  );

  return (
    <div className="min-h-screen bg-[#FBF7F0] text-[#1F2A44]">
      <header className="sticky top-0 z-20 border-b border-[#EADFCF] bg-[#FBF7F0] px-4 py-3">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/staff"
              className="flex h-9 items-center gap-1 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44] hover:border-[#1F2A44]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Staff
            </Link>
            <img src="/brand/QueueLess-Logo-Light.png" alt="QueueLess AI" className="h-8 w-auto" />
            <span className="hidden text-xs text-[#5B6475] sm:inline">
              · Prep Forecast ({user?.full_name})
            </span>
          </div>

          <div className="flex items-center gap-2">
            {(demoMode || report?.hasSimulatedData) && (
              <span className="rounded-[8px] border border-[#1F2A44] bg-white px-2.5 py-1 text-xs font-bold text-[#1F2A44]">
                Demo · 4-week sample data
              </span>
            )}
            <Link
              href="/kitchen"
              className="flex h-9 items-center gap-1.5 rounded-[8px] border border-[#EADFCF] bg-white px-3 text-xs font-bold text-[#1F2A44] hover:border-[#1F2A44]"
            >
              <ChefHat className="h-3.5 w-3.5" /> Kitchen
            </Link>
            <button
              onClick={logout}
              className="h-9 rounded-[8px] bg-[#1F2A44] px-3 text-xs font-bold text-[#FBF7F0]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6">
        {/* Title + Day Selector */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#EADFCF] pb-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#5B6475]">
              Last 4 weeks average · {report?.ordersAnalyzed ?? 0} paid orders analyzed
            </p>
            <h1 className="mt-1 font-heading text-3xl text-[#1F2A44]">
              Kitchen Prep Forecast — {report?.targetDay || "Today"}
            </h1>
            {report?.isTodayClosedFallback && (
              <p className="mt-1 text-xs font-semibold text-[#5B6475]">
                Sunday holiday — showing Monday&apos;s prep plan.
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {DAYS.map((day) => {
              const active = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => {
                    setSelectedDay(day);
                    loadForecast(day);
                  }}
                  className={`h-9 rounded-[8px] border px-3 text-xs font-bold ${
                    active
                      ? "border-[#1F2A44] bg-[#1F2A44] text-[#FBF7F0]"
                      : "border-[#EADFCF] bg-white text-[#5B6475] hover:border-[#1F2A44] hover:text-[#1F2A44]"
                  }`}
                >
                  {day.slice(0, 3)}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => loadForecast(selectedDay)}
              className="flex h-9 w-9 items-center justify-center rounded-[8px] border border-[#EADFCF] bg-white text-[#5B6475] hover:text-[#1F2A44]"
              aria-label="Refresh forecast"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        {/* TOP 5 ITEMS FOR NEXT RUSH (Highlighted Canteen Ticket Card) */}
        {report && (
          <section className="rounded-[12px] border-2 border-[#1F2A44] bg-[#1F2A44] p-6 text-[#FBF7F0]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#EADFCF]/30 pb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#F28C28]">
                  <Flame className="h-4 w-4" /> Next Rush · Top 5 Items to Prepare
                </div>
                <h2 className="mt-1 font-heading text-2xl text-[#FBF7F0]">
                  {report.nextRushLabel}
                </h2>
              </div>
              <div className="rounded-[8px] bg-[#F28C28] px-4 py-2 text-right text-[#1F2A44]">
                <div className="text-[10px] font-extrabold uppercase tracking-wider">
                  Prep Ready Before
                </div>
                <div className="font-mono-code text-xl font-extrabold">
                  {report.nextRushPrepBefore}
                </div>
              </div>
            </div>

            {report.nextRushTop5.length === 0 ? (
              <p className="py-6 text-sm text-[#EADFCF]">No historical items for this slot yet.</p>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {report.nextRushTop5.map((item, idx) => (
                  <div
                    key={item.menuItemId}
                    className="flex flex-col justify-between rounded-[12px] border border-[#EADFCF] bg-[#FBF7F0] p-4 text-[#1F2A44]"
                  >
                    <div>
                      <div className="flex items-center justify-between text-xs font-bold text-[#5B6475]">
                        <span>#{idx + 1}</span>
                        <span>{report.nextRushLabel}</span>
                      </div>
                      <div className="mt-1.5 font-heading text-base leading-snug text-[#1F2A44]">
                        {item.nameEn}
                      </div>
                      <div className="text-xs text-[#5B6475]">{item.nameTa}</div>
                    </div>
                    <div className="mt-3 border-t border-dashed border-[#EADFCF] pt-2.5">
                      <div className="font-mono-code text-2xl font-extrabold text-[#1F2A44]">
                        {item.suggestedQty}
                        <span className="ml-1 font-sans text-xs font-bold text-[#5B6475]">
                          qty
                        </span>
                      </div>
                      <div className="text-[11px] text-[#5B6475]">
                        4-wk avg: {item.avgQty}/slot
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* TODAY'S FORECAST BY RUSH SLOT (Break 10:30, Lunch 11:30, Break 14:45, After College 16:30) */}
        {report && (
          <section className="space-y-3">
            <h2 className="font-heading text-xl text-[#1F2A44]">
              All Rush Slots for {report.targetDay}
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {report.todaySlots.map((slot) => {
                const isNext = slot.slotKey === report.nextRushSlotKey;
                return (
                  <div
                    key={slot.slotKey}
                    className={`rounded-[12px] border bg-white p-5 ${
                      isNext ? "border-2 border-[#1F2A44]" : "border-[#EADFCF]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 border-b border-dashed border-[#EADFCF] pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-heading text-lg text-[#1F2A44]">
                            {slot.slotLabel}
                          </h3>
                          {isNext && (
                            <span className="rounded-[6px] bg-[#1F2A44] px-2 py-0.5 text-[10px] font-bold uppercase text-[#F28C28]">
                              Next
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[#5B6475]">
                          {slot.slotLabelTa} · Window {slot.windowRange}
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="inline-flex items-center gap-1 text-xs font-bold text-[#1F2A44]">
                          <Clock className="h-3.5 w-3.5 text-[#F28C28]" /> Before{" "}
                          <span className="font-mono-code">{slot.prepBefore}</span>
                        </div>
                        <div className="text-[11px] text-[#5B6475]">
                          {slot.weeksSampled} wk sample · {slot.totalSuggestedUnits} units
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-[#EADFCF] text-[#5B6475]">
                            <th className="py-1.5 pr-2">Item</th>
                            <th className="py-1.5 pr-2 text-right">4-Wk Avg</th>
                            <th className="py-1.5 text-right">Prepare Qty</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EADFCF]">
                          {slot.items.slice(0, 7).map((it) => (
                            <tr key={it.menuItemId}>
                              <td className="py-2 pr-2 font-bold text-[#1F2A44]">
                                {it.nameEn}
                                <span className="ml-1.5 font-normal text-[#5B6475]">
                                  ({it.nameTa})
                                </span>
                              </td>
                              <td className="py-2 pr-2 text-right font-mono-code text-[#5B6475]">
                                {it.avgQty}
                              </td>
                              <td className="py-2 text-right font-mono-code text-sm font-extrabold text-[#1F2A44]">
                                {it.suggestedQty}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* WEEKLY CHART: Top-Selling Items per Day (Mon–Sat) */}
        {report && (
          <section className="rounded-[12px] border border-[#EADFCF] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EADFCF] pb-3">
              <div>
                <h2 className="flex items-center gap-2 font-heading text-xl text-[#1F2A44]">
                  <Calendar className="h-5 w-5 text-[#1F2A44]" /> Weekly Top-Selling Items by Day
                </h2>
                <p className="text-xs text-[#5B6475]">
                  Average daily units sold (last 4 weeks) and top 3 items each working day
                </p>
              </div>
              {report.hasSimulatedData && (
                <span className="text-xs font-bold text-[#5B6475]">Demo data (4 weeks)</span>
              )}
            </div>

            <div className="mt-4 space-y-3.5">
              {report.weeklyChart.map((dayRow) => {
                const widthPct = Math.max(
                  8,
                  Math.round((dayRow.avgDailyUnits / maxWeeklyUnits) * 100)
                );
                const isSelected = dayRow.day === report.targetDay;
                return (
                  <div
                    key={dayRow.day}
                    className={`rounded-[8px] border p-3 ${
                      isSelected
                        ? "border-[#1F2A44] bg-[#FBF7F0]"
                        : "border-[#EADFCF] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDay(dayRow.day);
                          loadForecast(dayRow.day);
                        }}
                        className="w-24 text-left font-heading text-sm text-[#1F2A44] hover:underline"
                      >
                        {dayRow.day}
                      </button>
                      <div className="flex-1">
                        <div className="h-5 w-full overflow-hidden rounded-[6px] bg-[#EADFCF]">
                          <div
                            className={`h-full ${
                              isSelected ? "bg-[#F28C28]" : "bg-[#1F2A44]"
                            }`}
                            style={{ width: `${widthPct}%` }}
                          />
                        </div>
                      </div>
                      <div className="w-20 text-right font-mono-code text-xs font-extrabold text-[#1F2A44]">
                        {dayRow.avgDailyUnits} / day
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-2 pl-0 sm:pl-27">
                      {dayRow.topItems.map((top, i) => (
                        <span
                          key={top.menuItemId}
                          className="rounded-[6px] border border-[#EADFCF] bg-white px-2 py-0.5 text-[11px] font-bold text-[#1F2A44]"
                        >
                          {i + 1}. {top.nameEn}{" "}
                          <span className="font-mono-code text-[#5B6475]">({top.avgQty})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
