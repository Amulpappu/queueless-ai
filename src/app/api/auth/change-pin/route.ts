import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";

const changePinSchema = z.object({
  newPin: z.string().regex(/^\d{4}$/, "New PIN must be exactly 4 digits"),
});

const DISALLOWED_PRODUCTION_PINS = new Set(["0000", "1111", "1234", "2222", "3333", "9999"]);

export async function POST(req: Request) {
  const guard = await requireRoles(["counter", "cook", "service", "owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = changePinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid 4-digit PIN." }, { status: 400 });
    }

    const newPin = parsed.data.newPin;

    if (isSupabaseConfigured()) {
      if (DISALLOWED_PRODUCTION_PINS.has(newPin)) {
        return NextResponse.json(
          { error: "Please choose a non-trivial PIN (cannot be 0000, 1234, 1111, 2222, 3333, or 9999)." },
          { status: 400 }
        );
      }

      const admin = getSupabaseAdmin();
      if (!admin) {
        return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
      }

      // Ensure PIN is unique across all other staff members
      const { data: others } = await admin
        .from("profiles")
        .select("id, pin_hash")
        .neq("role", "customer")
        .neq("id", guard.user.id);

      if (others) {
        for (const row of others) {
          if (row.pin_hash && (await bcrypt.compare(newPin, row.pin_hash))) {
            return NextResponse.json(
              { error: "That 4-digit PIN is already in use by another staff member." },
              { status: 409 }
            );
          }
        }
      }

      const newHash = await bcrypt.hash(newPin, 10);
      const { error } = await admin
        .from("profiles")
        .update({ pin_hash: newHash, must_change_pin: false, updated_at: new Date().toISOString() })
        .eq("id", guard.user.id);

      if (error) {
        return NextResponse.json({ error: "Failed to save new PIN." }, { status: 500 });
      }

      await admin.from("audit_log").insert({
        actor_id: guard.user.id,
        actor_name: guard.user.full_name,
        actor_role: guard.user.role,
        action: "STAFF_PIN_CHANGED",
        order_id: null,
        details: { firstLoginRotation: Boolean(guard.user.must_change_pin) },
      });

      return NextResponse.json({ ok: true });
    }

    // Demo Mode update
    const store = getStore();
    const taken = store.profiles.some(
      (p) => p.role !== "customer" && p.id !== guard.user.id && p.pin === newPin
    );
    if (taken) {
      return NextResponse.json({ error: "PIN already in use by another staff member." }, { status: 409 });
    }

    const me = store.profiles.find((p) => p.id === guard.user.id);
    if (me) {
      me.pin = newPin;
      me.pin_hash = await bcrypt.hash(newPin, 10);
      me.must_change_pin = false;
    }
    addAuditLog(
      store,
      { id: guard.user.id, name: guard.user.full_name, role: guard.user.role },
      "STAFF_PIN_CHANGED",
      null,
      {}
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Failed to change PIN." }, { status: 500 });
  }
}
