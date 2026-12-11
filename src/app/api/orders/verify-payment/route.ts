import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { verifyRazorpayPaymentSignature } from "@/lib/security";
import { getStore } from "@/lib/store";

const verifySchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
  simulateDelayed: z.boolean().optional(),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["customer"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = verifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Missing payment verification fields." }, { status: 400 });
    }

    const store = getStore();
    const order = store.orders.find(
      (o) => o.id === parsed.data.orderId && o.customer_id === guard.user.id
    );
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (order.payment_status === "paid") {
      return NextResponse.json({ ok: true, order, alreadyPaid: true });
    }

    // Delayed gateway confirmation -> mark "payment_pending" (NEVER "Failed")
    if (parsed.data.simulateDelayed) {
      order.payment_status = "payment_pending";
      return NextResponse.json({
        ok: true,
        pending: true,
        order,
        message:
          "Payment confirmation is delayed. Status set to 'Payment pending' — auto-resolves or auto-refunds. Never pay twice.",
      });
    }

    // CRITICAL: Never trust screenshots or client claims; verify HMAC signature server-side
    const validSig = verifyRazorpayPaymentSignature(
      parsed.data.razorpayOrderId,
      parsed.data.razorpayPaymentId,
      parsed.data.razorpaySignature
    );
    if (!validSig || order.razorpay_order_id !== parsed.data.razorpayOrderId) {
      return NextResponse.json(
        {
          error:
            "Payment signature verification failed. Screenshots or tampered payloads are rejected by the server.",
        },
        { status: 400 }
      );
    }

    // Finalize reserved stock
    for (const oi of order.items) {
      const m = store.menuItems.find((mi) => mi.id === oi.menu_item_id);
      if (m) {
        m.reserved_stock = Math.max(0, m.reserved_stock - oi.quantity);
        if (m.remaining_stock <= 0) m.is_available = false;
      }
    }

    order.payment_status = "paid";
    order.order_status = "paid";
    order.razorpay_payment_id = parsed.data.razorpayPaymentId;
    order.paid_at = new Date().toISOString();
    order.stock_reserved_until = null;

    // REVOKE the order session immediately after order is placed (paid)
    if (order.session_id) {
      const sess = store.sessions.find((s) => s.id === order.session_id);
      if (sess) {
        sess.status = "consumed";
        sess.consumed_at = new Date().toISOString();
      }
    }

    return NextResponse.json({ ok: true, order });
  } catch {
    return NextResponse.json({ error: "Payment verification error." }, { status: 500 });
  }
}
