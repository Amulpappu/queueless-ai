import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth-server";
import { getIstNow } from "@/lib/ai-engine";
import { getDeviceHeartbeatStatus, getStore } from "@/lib/store";

export async function GET() {
  const guard = await requireRoles(["owner"]);
  if (!guard.ok) return guard.response;

  const store = getStore();
  const today = getIstNow().dateStr;

  const todayPaid = store.orders.filter(
    (o) => o.token_date === today && o.payment_status === "paid"
  );
  const allPaid = store.orders.filter((o) => o.payment_status === "paid");

  const todayRevenue = todayPaid.reduce((s, o) => s + o.total_amount, 0);
  const todayCash = todayPaid
    .filter((o) => o.payment_method === "cash")
    .reduce((s, o) => s + o.total_amount, 0);
  const todayUpi = todayPaid
    .filter((o) => o.payment_method === "upi_razorpay")
    .reduce((s, o) => s + o.total_amount, 0);

  // Privacy: Aggregated item counts ONLY (never individual student spending!)
  const itemCountsMap = new Map<
    string,
    { name_en: string; name_ta: string; qty: number; revenue: number }
  >();
  for (const o of allPaid) {
    for (const it of o.items) {
      const cur = itemCountsMap.get(it.menu_item_id) || {
        name_en: it.item_name_en,
        name_ta: it.item_name_ta,
        qty: 0,
        revenue: 0,
      };
      cur.qty += it.quantity;
      cur.revenue += it.locked_unit_price * it.quantity;
      itemCountsMap.set(it.menu_item_id, cur);
    }
  }
  const topItemCounts = Array.from(itemCountsMap.values()).sort((a, b) => b.qty - a.qty);

  // Uncollected & payment_pending orders for owner action
  const uncollectedOrders = store.orders
    .filter((o) => o.order_status === "uncollected" || o.payment_status === "payment_pending")
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 30)
    .map((o) => ({
      id: o.id,
      token_display: o.token_display,
      token_date: o.token_date,
      order_status: o.order_status,
      payment_status: o.payment_status,
      payment_method: o.payment_method,
      total_amount: o.total_amount,
      items: o.items,
      is_simulated: o.is_simulated,
      ready_at: o.ready_at,
    }));

  // Staff list (never return PINs)
  const staffAccounts = store.profiles
    .filter((p) => p.role !== "customer")
    .map((p) => ({
      id: p.id,
      role: p.role,
      full_name: p.full_name,
      email: p.email,
      is_active: p.is_active,
      token_version: p.token_version,
      last_active_at: p.last_active_at,
    }));

  // Customer account list for block/reset ONLY (no spending numbers exposed!)
  const customerAccounts = store.profiles
    .filter((p) => p.role === "customer")
    .map((p) => ({
      id: p.id,
      full_name: p.full_name,
      roll_number: p.roll_number,
      email: p.email,
      is_active: p.is_active,
      created_at: p.created_at,
    }));

  const todayCashReport =
    store.cashReconciliations.find((r) => r.report_date === today) || null;

  return NextResponse.json({
    todayDate: today,
    summary: {
      todayOrdersCount: todayPaid.length,
      todayRevenue,
      todayCash,
      todayUpi,
      total14DayRevenue: allPaid.reduce((s, o) => s + o.total_amount, 0),
      total14DayOrders: allPaid.length,
      uncollectedCount: uncollectedOrders.filter((o) => o.order_status === "uncollected").length,
      hasSimulatedData: store.orders.some((o) => o.is_simulated),
    },
    topItemCounts,
    uncollectedOrders,
    menuItems: store.menuItems.sort((a, b) => a.sort_order - b.sort_order),
    staffAccounts,
    customerAccounts,
    cafeConfig: store.cafeConfig,
    heartbeat: getDeviceHeartbeatStatus(store),
    todayCashReport,
    cashReports: store.cashReconciliations.slice(0, 14),
    auditLog: store.auditLog.slice(0, 100),
  });
}
