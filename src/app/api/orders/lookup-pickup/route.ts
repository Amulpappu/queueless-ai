import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { getStore } from "@/lib/store";

const lookupSchema = z.object({
  pickupCode: z.string().regex(/^\d{4}$/, "Enter 4-digit pickup code"),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["counter", "service", "owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = lookupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a 4-digit pickup code." }, { status: 400 });
    }

    const store = getStore();
    const order = store.orders.find(
      (o) =>
        o.pickup_code === parsed.data.pickupCode &&
        !o.pickup_code_used &&
        o.payment_status === "paid" &&
        ["paid", "preparing", "ready", "uncollected"].includes(o.order_status)
    );

    if (!order) {
      return NextResponse.json(
        { error: "No active order matches that pickup code (or it was already delivered)." },
        { status: 404 }
      );
    }

    return NextResponse.json({
      ok: true,
      order: {
        id: order.id,
        token_display: order.token_display,
        customer_name: order.customer_name,
        customer_roll_number: order.customer_roll_number,
        order_status: order.order_status,
        payment_method: order.payment_method,
        total_amount: order.total_amount,
        items: order.items,
      },
    });
  } catch {
    return NextResponse.json({ error: "Lookup failed." }, { status: 500 });
  }
}
