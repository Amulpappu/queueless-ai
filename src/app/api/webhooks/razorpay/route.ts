import { NextResponse } from "next/server";
import { verifyRazorpayWebhookSignature } from "@/lib/security";
import { getStore } from "@/lib/store";

export async function POST(req: Request) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-razorpay-signature") || "";

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
  }

  try {
    const event = JSON.parse(rawBody);
    const paymentEntity = event?.payload?.payment?.entity;
    const rzpOrderId = paymentEntity?.order_id;
    const rzpPaymentId = paymentEntity?.id;

    if (!rzpOrderId) return NextResponse.json({ ok: true });

    const store = getStore();
    const order = store.orders.find((o) => o.razorpay_order_id === rzpOrderId);
    if (!order) return NextResponse.json({ ok: true });

    if (event.event === "payment.captured" && order.payment_status !== "paid") {
      order.payment_status = "paid";
      order.order_status = "paid";
      order.razorpay_payment_id = rzpPaymentId;
      order.paid_at = new Date().toISOString();
      order.stock_reserved_until = null;

      for (const oi of order.items) {
        const m = store.menuItems.find((mi) => mi.id === oi.menu_item_id);
        if (m) m.reserved_stock = Math.max(0, m.reserved_stock - oi.quantity);
      }
      if (order.session_id) {
        const sess = store.sessions.find((s) => s.id === order.session_id);
        if (sess) {
          sess.status = "consumed";
          sess.consumed_at = new Date().toISOString();
        }
      }
    } else if (event.event === "refund.processed") {
      order.payment_status = "refunded";
      order.order_status = "refunded";
    }

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Webhook parse error" }, { status: 400 });
  }
}
