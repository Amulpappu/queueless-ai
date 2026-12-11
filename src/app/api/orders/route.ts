import { NextResponse } from "next/server";
import { getAuthenticatedUser } from "@/lib/auth-server";
import { getIstNow } from "@/lib/ai-engine";
import { getStore } from "@/lib/store";

export async function GET(req: Request) {
  const auth = await getAuthenticatedUser();
  if (!auth) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const store = getStore();
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope") || auth.user.role;
  const today = getIstNow().dateStr;

  // Customer: strictly ONLY their own orders
  if (auth.user.role === "customer") {
    const mine = store.orders
      .filter((o) => o.customer_id === auth.user.id)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return NextResponse.json({ orders: mine });
  }

  // Kitchen: ONLY PAID orders in paid/preparing state, oldest first
  if (scope === "kitchen" || auth.user.role === "cook") {
    const queue = store.orders
      .filter(
        (o) =>
          o.payment_status === "paid" &&
          (o.order_status === "paid" || o.order_status === "preparing")
      )
      .sort((a, b) => new Date(a.paid_at || a.created_at).getTime() - new Date(b.paid_at || b.created_at).getTime());
    return NextResponse.json({ orders: queue });
  }

  // Service desk: ready, uncollected, and today's delivered orders
  if (scope === "service" || auth.user.role === "service") {
    const readyList = store.orders
      .filter(
        (o) =>
          o.payment_status === "paid" &&
          (o.order_status === "ready" ||
            o.order_status === "uncollected" ||
            (o.order_status === "delivered" && o.token_date === today))
      )
      .sort((a, b) => new Date(a.ready_at || a.created_at).getTime() - new Date(b.ready_at || b.created_at).getTime());
    return NextResponse.json({ orders: readyList });
  }

  // Counter: today's PAID orders (for pickup verification & cash history)
  if (scope === "counter" || auth.user.role === "counter") {
    const todayOrders = store.orders
      .filter((o) => o.payment_status === "paid" && o.token_date === today)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    return NextResponse.json({ orders: todayOrders });
  }

  // Owner: uncollected orders + payment_pending orders (privacy: no individual student spending history)
  const ownerActionOrders = store.orders
    .filter(
      (o) =>
        o.order_status === "uncollected" ||
        o.payment_status === "payment_pending" ||
        (o.token_date === today && ["paid", "preparing", "ready"].includes(o.order_status))
    )
    .map((o) => ({
      ...o,
      customer_id: null, // Mask customer_id for privacy
    }))
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return NextResponse.json({ orders: ownerActionOrders });
}
