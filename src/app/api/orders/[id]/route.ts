import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";

const patchSchema = z.object({
  action: z.enum([
    "mark_preparing",
    "mark_ready",
    "verify_pickup_deliver",
    "resolve_pending_paid",
    "refund_order",
    "mark_uncollected",
  ]),
  pickupCode: z.string().optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireRoles(["cook", "counter", "service", "owner"]);
  if (!guard.ok) return guard.response;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid order action." }, { status: 400 });
    }

    const store = getStore();
    const order = store.orders.find((o) => o.id === id);
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const actor = {
      id: guard.user.id,
      name: guard.user.full_name,
      role: guard.user.role,
    };

    switch (parsed.data.action) {
      case "mark_preparing": {
        if (!["cook", "owner"].includes(guard.user.role)) {
          return NextResponse.json({ error: "Only kitchen or owner can start preparing." }, { status: 403 });
        }
        if (order.payment_status !== "paid") {
          return NextResponse.json({ error: "Only PAID orders can be prepared." }, { status: 400 });
        }
        order.order_status = "preparing";
        order.preparing_at = new Date().toISOString();
        addAuditLog(store, actor, "ORDER_PREPARING", order.id, { token: order.token_display });
        break;
      }

      case "mark_ready": {
        if (!["cook", "owner"].includes(guard.user.role)) {
          return NextResponse.json({ error: "Only kitchen or owner can mark ready." }, { status: 403 });
        }
        if (order.payment_status !== "paid") {
          return NextResponse.json({ error: "Only PAID orders can be marked ready." }, { status: 400 });
        }
        order.order_status = "ready";
        order.ready_at = new Date().toISOString();
        if (order.paid_at) {
          order.actual_prep_min = Math.max(
            1,
            Math.round((Date.now() - new Date(order.paid_at).getTime()) / 60000)
          );
        }
        addAuditLog(store, actor, "ORDER_READY", order.id, {
          token: order.token_display,
          actualPrepMin: order.actual_prep_min,
        });
        break;
      }

      case "verify_pickup_deliver": {
        if (!["service", "counter", "owner"].includes(guard.user.role)) {
          return NextResponse.json({ error: "Only service/counter/owner can deliver." }, { status: 403 });
        }
        if (order.pickup_code_used) {
          return NextResponse.json(
            { error: "Pickup code already used and invalidated." },
            { status: 409 }
          );
        }
        if (!parsed.data.pickupCode || parsed.data.pickupCode.trim() !== order.pickup_code) {
          return NextResponse.json(
            { error: "Invalid 4-digit pickup code. Ask the student for their code." },
            { status: 400 }
          );
        }
        order.order_status = "delivered";
        order.pickup_code_used = true; // One-time code dies after delivery
        order.delivered_at = new Date().toISOString();
        addAuditLog(store, actor, "ORDER_DELIVERED", order.id, {
          token: order.token_display,
          verifiedByRole: guard.user.role,
        });
        break;
      }

      case "resolve_pending_paid": {
        if (guard.user.role !== "owner") {
          return NextResponse.json({ error: "Owner required." }, { status: 403 });
        }
        order.payment_status = "paid";
        order.order_status = "paid";
        order.paid_at = new Date().toISOString();
        addAuditLog(store, actor, "PENDING_PAYMENT_RESOLVED_PAID", order.id, {
          token: order.token_display,
        });
        break;
      }

      case "refund_order": {
        if (guard.user.role !== "owner") {
          return NextResponse.json({ error: "Owner required for refunds." }, { status: 403 });
        }
        order.payment_status = "refunded";
        order.order_status = "refunded";
        order.pickup_code_used = true;
        addAuditLog(store, actor, "ORDER_REFUNDED", order.id, {
          token: order.token_display,
          amount: order.total_amount,
        });
        break;
      }

      case "mark_uncollected": {
        if (!["service", "owner"].includes(guard.user.role)) {
          return NextResponse.json({ error: "Service or owner required." }, { status: 403 });
        }
        order.order_status = "uncollected";
        addAuditLog(store, actor, "ORDER_MARKED_UNCOLLECTED", order.id, {
          token: order.token_display,
        });
        break;
      }
    }

    return NextResponse.json({ ok: true, order });
  } catch {
    return NextResponse.json({ error: "Order update failed." }, { status: 500 });
  }
}
