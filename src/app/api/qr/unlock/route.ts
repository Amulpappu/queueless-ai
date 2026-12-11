import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { evaluateCafeOpenStatus } from "@/lib/ai-engine";
import { haversineMeters, verifyQrOrBackupCode } from "@/lib/security";
import { getDeviceHeartbeatStatus, getStore } from "@/lib/store";
import type { OrderSession } from "@/types";

const unlockSchema = z.object({
  code: z.string().min(6),
  lat: z.number().nullable().optional(),
  lng: z.number().nullable().optional(),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["customer"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = unlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Scan a valid café QR code or enter the 6-digit backup code." },
        { status: 400 }
      );
    }

    const store = getStore();
    const customerId = guard.user.id;
    const now = Date.now();

    // 1. Check Café OPEN / CLOSED
    const openStatus = evaluateCafeOpenStatus(store.cafeConfig, store.collegeCalendar);
    if (!openStatus.isOpen) {
      return NextResponse.json(
        {
          error: openStatus.reason_en,
          error_ta: openStatus.reason_ta,
          closed: true,
        },
        { status: 403 }
      );
    }

    // 2. Check Café Device Heartbeat (missing >2 min pauses online ordering)
    const heartbeat = getDeviceHeartbeatStatus(store);
    if (!heartbeat.is_online) {
      return NextResponse.json(
        {
          error: "Online ordering paused – please use the counter",
          paused: true,
        },
        { status: 503 }
      );
    }

    // 3. Rate limit: max 5 unlock attempts per account per minute
    const oneMinAgo = now - 60_000;
    const recentAttempts = store.qrAttempts.filter(
      (a) => a.customer_id === customerId && a.attempted_at >= oneMinAgo
    );
    if (recentAttempts.length >= 5) {
      return NextResponse.json(
        { error: "Too many unlock attempts (max 5 per minute). Please wait 60 seconds." },
        { status: 429 }
      );
    }

    // 4. Verify rotating QR or 6-digit backup code (accepts current + previous 60s window)
    const verification = verifyQrOrBackupCode(parsed.data.code, now);
    if (!verification.valid || !verification.method) {
      store.qrAttempts.push({
        customer_id: customerId,
        attempted_at: now,
        success: false,
        reason: verification.reason || "Invalid code",
      });
      return NextResponse.json(
        { error: verification.reason || "Invalid or expired QR code." },
        { status: 400 }
      );
    }

    // 5. Optional Geolocation check (within cafe_radius_m, default 60m).
    //    If location is denied (lat/lng null), do NOT block; QR check still applies.
    let geoDistance: number | null = null;
    let geoVerified = false;
    if (
      typeof parsed.data.lat === "number" &&
      typeof parsed.data.lng === "number" &&
      Number.isFinite(parsed.data.lat) &&
      Number.isFinite(parsed.data.lng)
    ) {
      geoDistance = Math.round(
        haversineMeters(
          parsed.data.lat,
          parsed.data.lng,
          store.cafeConfig.cafe_lat,
          store.cafeConfig.cafe_lng
        )
      );
      if (geoDistance > store.cafeConfig.cafe_radius_m) {
        store.qrAttempts.push({
          customer_id: customerId,
          attempted_at: now,
          success: false,
          reason: `Outside geofence (${geoDistance}m > ${store.cafeConfig.cafe_radius_m}m)`,
        });
        return NextResponse.json(
          {
            error: `You appear to be ${geoDistance}m away from the café (must be within ${store.cafeConfig.cafe_radius_m}m). Please order physically at the café.`,
            geoDistance,
          },
          { status: 403 }
        );
      }
      geoVerified = true;
    }

    // 6. Enforce: Only 1 active (unpicked) order per customer
    const existingActive = store.orders.find(
      (o) =>
        o.customer_id === customerId &&
        ["awaiting_payment", "paid", "preparing", "ready"].includes(o.order_status)
    );
    if (existingActive) {
      return NextResponse.json(
        {
          error: `You already have an active order (${existingActive.token_display}). Please pick it up before placing another order.`,
        },
        { status: 409 }
      );
    }

    // Revoke any previous active sessions for this customer
    for (const s of store.sessions) {
      if (s.customer_id === customerId && (s.status === "active" || s.status === "payment_paused")) {
        s.status = "revoked";
      }
    }

    const session: OrderSession = {
      id: `sess-${crypto.randomUUID().slice(0, 12)}`,
      customer_id: customerId,
      status: "active",
      unlock_method: verification.method,
      geo_lat: parsed.data.lat ?? null,
      geo_lng: parsed.data.lng ?? null,
      geo_distance_m: geoDistance,
      geo_verified: geoVerified,
      expires_at: new Date(now + 10 * 60 * 1000).toISOString(), // 10 minutes
      paused_at: null,
      consumed_at: null,
      created_at: new Date(now).toISOString(),
    };

    store.sessions.push(session);
    store.qrAttempts.push({
      customer_id: customerId,
      attempted_at: now,
      success: true,
      reason: `Unlocked via ${verification.method}`,
    });

    return NextResponse.json({ ok: true, session });
  } catch {
    return NextResponse.json({ error: "Failed to unlock order mode." }, { status: 500 });
  }
}
