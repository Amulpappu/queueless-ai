import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { evaluateCafeOpenStatus, predictWaitTimeMinutes } from "@/lib/ai-engine";
import { classifyOrderSlotAndDay } from "@/lib/prep-forecast";
import { haversineMeters, signDemoRazorpayPayment } from "@/lib/security";
import {
  allocateDailyToken,
  createOrderId,
  generateUniquePickupCode,
  getActiveCustomerSession,
  getDeviceHeartbeatStatus,
  getStore,
} from "@/lib/store";
import type { Order, OrderItem } from "@/types";

const createOrderSchema = z.object({
  idempotencyKey: z.string().min(8),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        quantity: z.number().int().min(1).max(5), // Max 5 of any single item
      })
    )
    .min(1),
  scheduledSlot: z.string().nullable().optional(),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["customer"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid cart items. Max 5 of any single item allowed." },
        { status: 400 }
      );
    }

    const store = getStore();
    const customer = guard.user;

    // 1. Idempotency check: double tap returns the exact same order without double-charging
    const existingByKey = store.orders.find(
      (o) => o.idempotency_key === parsed.data.idempotencyKey && o.customer_id === customer.id
    );
    if (existingByKey) {
      const demoPayId = `pay_demo_${existingByKey.id.slice(-8)}`;
      return NextResponse.json({
        ok: true,
        idempotentReplay: true,
        order: existingByKey,
        razorpay: {
          mode: isLiveRazorpayConfigured() ? "razorpay_test" : "demo_test",
          keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_queueless_demo",
          razorpayOrderId: existingByKey.razorpay_order_id,
          amountPaise: Math.round(existingByKey.total_amount * 100),
          currency: "INR",
          demoPaymentId: demoPayId,
          demoSignature: signDemoRazorpayPayment(existingByKey.razorpay_order_id!, demoPayId),
        },
      });
    }

    // 2. Check Café Open & Device Heartbeat
    const openStatus = evaluateCafeOpenStatus(store.cafeConfig, store.collegeCalendar);
    if (!openStatus.isOpen) {
      return NextResponse.json({ error: openStatus.reason_en }, { status: 403 });
    }
    if (!getDeviceHeartbeatStatus(store).is_online) {
      return NextResponse.json(
        { error: "Online ordering paused – please use the counter" },
        { status: 503 }
      );
    }

    // 3. Require active Order Mode session (unlocked via café QR)
    const session = getActiveCustomerSession(store, customer.id);
    if (!session) {
      return NextResponse.json(
        { error: "Order Mode is locked. Scan the live café QR code first." },
        { status: 403 }
      );
    }

    // 4. Re-check geolocation at payment if provided
    if (
      typeof parsed.data.lat === "number" &&
      typeof parsed.data.lng === "number" &&
      Number.isFinite(parsed.data.lat) &&
      Number.isFinite(parsed.data.lng)
    ) {
      const dist = Math.round(
        haversineMeters(
          parsed.data.lat,
          parsed.data.lng,
          store.cafeConfig.cafe_lat,
          store.cafeConfig.cafe_lng
        )
      );
      if (dist > store.cafeConfig.cafe_radius_m) {
        return NextResponse.json(
          {
            error: `Location check at payment failed (${dist}m from café, limit ${store.cafeConfig.cafe_radius_m}m).`,
          },
          { status: 403 }
        );
      }
    }

    // 5. Enforce max 1 active unpicked order per customer
    const existingActive = store.orders.find(
      (o) =>
        o.customer_id === customer.id &&
        ["awaiting_payment", "paid", "preparing", "ready"].includes(o.order_status)
    );
    if (existingActive) {
      return NextResponse.json(
        { error: `You already have an active order (${existingActive.token_display}).` },
        { status: 409 }
      );
    }

    // 6. Validate stock, lock prices, and reserve stock for 10 min
    const totalQty = parsed.data.items.reduce((s, i) => s + i.quantity, 0);
    const isBulkOrder = totalQty > 10;
    const scheduledSlot = isBulkOrder
      ? parsed.data.scheduledSlot || "Next Scheduled Bulk Slot (+25 min)"
      : null;

    const orderId = createOrderId();
    const orderItems: OrderItem[] = [];
    let subtotal = 0;
    let orderPrepWork = 0;

    for (const reqItem of parsed.data.items) {
      const menu = store.menuItems.find((m) => m.id === reqItem.menuItemId);
      if (!menu || !menu.is_available || menu.remaining_stock < reqItem.quantity) {
        return NextResponse.json(
          {
            error: menu
              ? `${menu.name_en} only has ${menu.remaining_stock} left in stock. Please swap or adjust.`
              : "Selected menu item no longer exists.",
            soldOutItemId: reqItem.menuItemId,
          },
          { status: 409 }
        );
      }

      orderItems.push({
        id: `${orderId}-${crypto.randomUUID().slice(0, 6)}`,
        order_id: orderId,
        menu_item_id: menu.id,
        item_name_en: menu.name_en,
        item_name_ta: menu.name_ta,
        category: menu.category,
        locked_unit_price: menu.price, // Price locked at cart/order creation
        quantity: reqItem.quantity,
        prep_time_min: menu.prep_time_min,
        is_ready_made: menu.is_ready_made,
      });

      subtotal += menu.price * reqItem.quantity;
      orderPrepWork += menu.prep_time_min * reqItem.quantity * (menu.is_ready_made ? 0.4 : 1);
    }

    // Reserve stock for 10 minutes
    for (const oi of orderItems) {
      const menu = store.menuItems.find((m) => m.id === oi.menu_item_id)!;
      menu.remaining_stock -= oi.quantity;
      menu.reserved_stock += oi.quantity;
    }

    // Pause order session timer during payment
    session.status = "payment_paused";
    session.paused_at = new Date().toISOString();

    const waitInfo = predictWaitTimeMinutes(
      store.orders,
      store.cafeConfig.kitchen_capacity,
      orderPrepWork
    );
    const { tokenDate, tokenNumber, tokenDisplay } = allocateDailyToken(store);
    const { dayOfWeek, rushSlot } = classifyOrderSlotAndDay();
    const razorpayOrderId = await createRazorpayOrder(orderId, Math.round(subtotal * 100));

    const newOrder: Order = {
      id: orderId,
      idempotency_key: parsed.data.idempotencyKey,
      customer_id: customer.id,
      customer_name: customer.full_name,
      customer_roll_number: customer.roll_number,
      session_id: session.id,
      token_date: tokenDate,
      order_day_of_week: dayOfWeek,
      rush_slot: rushSlot,
      token_number: tokenNumber,
      token_display: tokenDisplay,
      pickup_code: generateUniquePickupCode(store),
      pickup_code_used: false,
      payment_method: "upi_razorpay",
      payment_status: "created",
      razorpay_order_id: razorpayOrderId,
      razorpay_payment_id: null,
      order_status: "awaiting_payment", // NOT visible to kitchen until server confirms PAID
      is_bulk_order: isBulkOrder,
      scheduled_slot: scheduledSlot,
      subtotal,
      total_amount: subtotal,
      estimated_wait_min: isBulkOrder ? Math.max(25, waitInfo.estimatedWaitMin) : waitInfo.estimatedWaitMin,
      actual_prep_min: null,
      staff_id: null,
      paid_at: null,
      preparing_at: null,
      ready_at: null,
      delivered_at: null,
      reminder_5m_sent: false,
      stock_reserved_until: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      is_simulated: false,
      created_at: new Date().toISOString(),
      items: orderItems,
    };

    store.orders.push(newOrder);

    const demoPayId = `pay_demo_${orderId.slice(-8)}`;
    return NextResponse.json({
      ok: true,
      order: newOrder,
      razorpay: {
        mode: isLiveRazorpayConfigured() ? "razorpay_test" : "demo_test",
        keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "rzp_test_queueless_demo",
        razorpayOrderId,
        amountPaise: Math.round(subtotal * 100),
        currency: "INR",
        demoPaymentId: demoPayId,
        demoSignature: signDemoRazorpayPayment(razorpayOrderId, demoPayId),
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not create order." }, { status: 500 });
  }
}

function isLiveRazorpayConfigured(): boolean {
  const id = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  return Boolean(
    id &&
      secret &&
      id.startsWith("rzp_test_") &&
      !id.includes("xxxx") &&
      !secret.includes("your_razorpay")
  );
}

async function createRazorpayOrder(receipt: string, amountPaise: number): Promise<string> {
  if (!isLiveRazorpayConfigured()) {
    return `order_test_${crypto.randomBytes(6).toString("hex")}`;
  }
  try {
    const auth = Buffer.from(
      `${process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`
    ).toString("base64");
    const res = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: "INR",
        receipt,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.id) return data.id;
    }
  } catch {
    // fallback to test id
  }
  return `order_test_${crypto.randomBytes(6).toString("hex")}`;
}
