import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { attachSessionCookie } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";
import { getSupabaseAdmin, isSupabaseConfigured } from "@/lib/supabase";
import type { Profile } from "@/types";

const pinSchema = z.object({
  pin: z.string().regex(/^\d{4}$/, "Enter a 4-digit staff PIN"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = pinSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Please enter a valid 4-digit PIN." }, { status: 400 });
    }

    // PRODUCTION / SUPABASE MODE:
    // Demo PINs (1111/2222/3333/9999) NEVER work here; authenticate strictly against
    // bcrypt-hashed pin_hash rows in Supabase profiles.
    if (isSupabaseConfigured()) {
      const admin = getSupabaseAdmin();
      if (!admin) {
        return NextResponse.json({ error: "Database unavailable." }, { status: 503 });
      }

      const { data: staffRows, error } = await admin
        .from("profiles")
        .select(
          "id, role, full_name, roll_number, email, pin_hash, must_change_pin, is_active, monthly_budget, token_version, last_active_at, created_at"
        )
        .neq("role", "customer");

      if (error || !staffRows) {
        return NextResponse.json({ error: "Unable to verify staff PIN." }, { status: 500 });
      }

      let matched = null;
      for (const row of staffRows) {
        if (row.pin_hash && (await bcrypt.compare(parsed.data.pin, row.pin_hash))) {
          matched = row;
          break;
        }
      }

      if (!matched) {
        return NextResponse.json({ error: "Invalid 4-digit staff PIN." }, { status: 401 });
      }
      if (!matched.is_active) {
        return NextResponse.json(
          { error: "This staff account is disabled. Contact the café owner." },
          { status: 403 }
        );
      }

      const nowIso = new Date().toISOString();
      await admin.from("profiles").update({ last_active_at: nowIso }).eq("id", matched.id);
      await admin.from("audit_log").insert({
        actor_id: matched.id,
        actor_name: matched.full_name,
        actor_role: matched.role,
        action: "STAFF_PIN_LOGIN",
        order_id: null,
        details: { role: matched.role, mustChangePin: Boolean(matched.must_change_pin) },
      });

      const safeUser: Profile = {
        id: matched.id,
        role: matched.role,
        full_name: matched.full_name,
        roll_number: matched.roll_number,
        email: matched.email,
        is_active: matched.is_active,
        must_change_pin: Boolean(matched.must_change_pin),
        monthly_budget: matched.monthly_budget,
        token_version: matched.token_version,
        last_active_at: nowIso,
        created_at: matched.created_at,
      };

      const res = NextResponse.json({
        ok: true,
        user: safeUser,
        mustChangePin: Boolean(matched.must_change_pin),
      });
      return attachSessionCookie(res, safeUser);
    }

    // DEMO MODE ONLY (when Supabase keys are not set)
    const store = getStore();
    const staffMembers = store.profiles.filter((p) => p.role !== "customer");

    let matched = null;
    for (const staff of staffMembers) {
      if (staff.pin && staff.pin === parsed.data.pin) {
        matched = staff;
        break;
      }
      if (staff.pin_hash && (await bcrypt.compare(parsed.data.pin, staff.pin_hash))) {
        matched = staff;
        break;
      }
    }

    if (!matched) {
      return NextResponse.json({ error: "Invalid 4-digit staff PIN." }, { status: 401 });
    }
    if (!matched.is_active) {
      return NextResponse.json(
        { error: "This staff account is disabled. Contact the café owner." },
        { status: 403 }
      );
    }

    matched.last_active_at = new Date().toISOString();
    addAuditLog(
      store,
      { id: matched.id, name: matched.full_name, role: matched.role },
      "STAFF_PIN_LOGIN",
      null,
      { role: matched.role }
    );

    const safeUser: Profile = {
      id: matched.id,
      role: matched.role,
      full_name: matched.full_name,
      roll_number: matched.roll_number,
      email: matched.email,
      is_active: matched.is_active,
      must_change_pin: Boolean(matched.must_change_pin),
      monthly_budget: matched.monthly_budget,
      token_version: matched.token_version,
      last_active_at: matched.last_active_at,
      created_at: matched.created_at,
    };

    const res = NextResponse.json({
      ok: true,
      user: safeUser,
      mustChangePin: Boolean(matched.must_change_pin),
    });
    return attachSessionCookie(res, safeUser);
  } catch {
    return NextResponse.json({ error: "Staff login failed." }, { status: 500 });
  }
}
