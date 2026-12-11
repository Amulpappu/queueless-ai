import { NextResponse } from "next/server";
import { requireRoles } from "@/lib/auth-server";
import { getDeviceHeartbeatStatus, getStore } from "@/lib/store";

export async function GET() {
  // /board requires staff login
  const guard = await requireRoles(["cook", "counter", "service", "owner"]);
  if (!guard.ok) return guard.response;

  const store = getStore();
  const preparing = store.orders
    .filter(
      (o) =>
        o.payment_status === "paid" &&
        (o.order_status === "paid" || o.order_status === "preparing")
    )
    .sort((a, b) => new Date(a.paid_at || a.created_at).getTime() - new Date(b.paid_at || b.created_at).getTime())
    .map((o) => ({
      id: o.id,
      token_number: o.token_number,
      token_display: o.token_display,
      estimated_wait_min: o.estimated_wait_min,
      is_express: o.items.every((i) => i.is_ready_made),
    }));

  const ready = store.orders
    .filter((o) => o.payment_status === "paid" && o.order_status === "ready")
    .sort((a, b) => new Date(b.ready_at || b.created_at).getTime() - new Date(a.ready_at || a.created_at).getTime())
    .map((o) => ({
      id: o.id,
      token_number: o.token_number,
      token_display: o.token_display,
      ready_at: o.ready_at,
    }));

  return NextResponse.json({
    preparing,
    ready,
    heartbeat: getDeviceHeartbeatStatus(store),
    updatedAt: new Date().toISOString(),
  });
}
