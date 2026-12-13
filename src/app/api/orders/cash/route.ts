import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { predictWaitTimeMinutes } from "@/lib/ai-engine";
import { classifyOrderSlotAndDay } from "@/lib/prep-forecast";
import {
  addAuditLog,
  allocateDailyToken,
  createOrderId,
  generateUniquePickupCode,
  getStore,
} from "@/lib/store";
import type { Order, OrderItem } from "@/types";

const cashOrderSchema = z.object({
  customerName: z.string().min(1).max(80),
  customerRollNumber: z.string().max(30).nullable().optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1),
  offlineSlipToken: z.string().optional(),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["counter", "owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = cashOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter customer name and at least one item." }, { status: 400 });
    }

    const store = getStore();
    const orderId = createOrderId();
    const orderItems: OrderItem[] = [];
    let subtotal = 0;
    let prepWork = 0;

    for (const reqItem of parsed.data.items) {
      const m = store.menuItems.find((mi) => mi.id === reqItem.menuItemId);
      if (!m || m.remaining_stock < reqItem.quantity) {
        return NextResponse.json(
          { error: m ? `${m.name_en} out of stock.` : "Invalid item." },
          { status: 409 }
        );
      }
      orderItems.push({
        id: `${orderId}-${crypto.randomUUID().slice(0, 6)}`,
        order_id: orderId,
        menu_item_id: m.id,
        item_name_en: m.name_en,
        item_name_ta: m.name_ta,
        category: m.category,
        locked_unit_price: m.price,
        quantity: reqItem.quantity,
        prep_time_min: m.prep_time_min,
        is_ready_made: m.is_ready_made,
      });
      subtotal += m.price * reqItem.quantity;
      prepWork += m.prep_time_min * reqItem.quantity * (m.is_ready_made ? 0.4 : 1);
    }

    // Deduct stock immediately (cash already received before tapping Accept)
    for (const oi of orderItems) {
      const m = store.menuItems.find((mi) => mi.id === oi.menu_item_id)!;
      m.remaining_stock = Math.max(0, m.remaining_stock - oi.quantity);
      if (m.remaining_stock === 0) m.is_available = false;
    }

    const waitInfo = predictWaitTimeMinutes(store.orders, store.cafeConfig.kitchen_capacity, prepWork);
    const { tokenDate, tokenNumber, tokenDisplay } = allocateDailyToken(store);
    const { dayOfWeek, rushSlot } = classifyOrderSlotAndDay();
    const totalQty = orderItems.reduce((s, i) => s + i.quantity, 0);

    const newOrder: Order = {
      id: orderId,
      idempotency_key: `cash-${orderId}`,
      customer_id: null,
      customer_name: parsed.data.customerName.trim(),
      customer_roll_number: parsed.data.customerRollNumber?.trim().toUpperCase() || null,
      session_id: null,
      token_date: tokenDate,
      order_day_of_week: dayOfWeek,
      rush_slot: rushSlot,
      token_number: tokenNumber,
      token_display: parsed.data.offlineSlipToken || tokenDisplay,
      pickup_code: generateUniquePickupCode(store),
      pickup_code_used: false,
      payment_method: "cash",
      payment_status: "paid",
      razorpay_order_id: null,
      razorpay_payment_id: null,
      order_status: "paid",
      is_bulk_order: totalQty > 10,
      scheduled_slot: totalQty > 10 ? "Scheduled Bulk Slot (+25 min)" : null,
      subtotal,
      total_amount: subtotal,
      estimated_wait_min: waitInfo.estimatedWaitMin,
      actual_prep_min: null,
      staff_id: guard.user.id,
      paid_at: new Date().toISOString(),
      preparing_at: null,
      ready_at: null,
      delivered_at: null,
      reminder_5m_sent: false,
      stock_reserved_until: null,
      is_simulated: false,
      created_at: new Date().toISOString(),
      items: orderItems,
    };

    store.orders.push(newOrder);
    addAuditLog(
      store,
      { id: guard.user.id, name: guard.user.full_name, role: guard.user.role },
      "CASH_ORDER_ACCEPTED",
      newOrder.id,
      {
        token: newOrder.token_display,
        amount: newOrder.total_amount,
        customerName: newOrder.customer_name,
      }
    );

    return NextResponse.json({ ok: true, order: newOrder });
  } catch {
    return NextResponse.json({ error: "Failed to record cash order." }, { status: 500 });
  }
}
