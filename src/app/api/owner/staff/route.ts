import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";

const createStaffSchema = z.object({
  fullName: z.string().min(2).max(80),
  role: z.enum(["counter", "cook", "service", "owner"]),
  pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits"),
  email: z.string().email().optional().or(z.literal("")),
});

const patchAccountSchema = z.object({
  action: z.enum(["toggle_active", "reset_account", "logout_all_devices"]),
  targetId: z.string().optional(),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = createStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Provide staff name, role, and a unique 4-digit PIN." },
        { status: 400 }
      );
    }

    const store = getStore();
    // Ensure PIN is unique across staff (no shared passwords/PINs!)
    const pinTaken = store.profiles.some(
      (p) => p.role !== "customer" && p.pin === parsed.data.pin
    );
    if (pinTaken) {
      return NextResponse.json(
        { error: "That 4-digit PIN is already assigned to another staff member. Choose a unique PIN." },
        { status: 409 }
      );
    }

    const pin_hash = await bcrypt.hash(parsed.data.pin, 10);
    const staff = {
      id: `staff-${crypto.randomUUID().slice(0, 8)}`,
      role: parsed.data.role,
      full_name: parsed.data.fullName.trim(),
      roll_number: null,
      email: parsed.data.email || null,
      pin: parsed.data.pin,
      pin_hash,
      is_active: true,
      monthly_budget: null,
      token_version: 1,
      last_active_at: new Date().toISOString(),
      created_at: new Date().toISOString(),
    };

    store.profiles.push(staff);
    addAuditLog(
      store,
      { id: guard.user.id, name: guard.user.full_name, role: guard.user.role },
      "STAFF_ACCOUNT_CREATED",
      null,
      { staffName: staff.full_name, role: staff.role }
    );

    return NextResponse.json({
      ok: true,
      staff: {
        id: staff.id,
        role: staff.role,
        full_name: staff.full_name,
        email: staff.email,
        is_active: staff.is_active,
      },
    });
  } catch {
    return NextResponse.json({ error: "Could not create staff account." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const guard = await requireRoles(["owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = patchAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid action." }, { status: 400 });
    }

    const store = getStore();
    const actor = { id: guard.user.id, name: guard.user.full_name, role: guard.user.role };

    if (parsed.data.action === "logout_all_devices") {
      // Increment token_version on all staff except current owner so every staff tablet logs out immediately
      for (const p of store.profiles) {
        if (p.role !== "customer" && p.id !== guard.user.id) {
          p.token_version += 1;
        }
      }
      addAuditLog(store, actor, "LOGOUT_ALL_STAFF_DEVICES", null, {
        triggeredBy: guard.user.full_name,
      });
      return NextResponse.json({
        ok: true,
        message: "All other staff devices have been logged out.",
      });
    }

    const target = store.profiles.find((p) => p.id === parsed.data.targetId);
    if (!target) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }
    if (target.id === guard.user.id) {
      return NextResponse.json({ error: "You cannot disable your own owner account." }, { status: 400 });
    }

    if (parsed.data.action === "toggle_active") {
      target.is_active = !target.is_active;
      target.token_version += 1;
      addAuditLog(
        store,
        actor,
        target.is_active ? "ACCOUNT_ENABLED" : "ACCOUNT_DISABLED",
        null,
        { targetName: target.full_name, role: target.role, rollNumber: target.roll_number }
      );
      return NextResponse.json({ ok: true, is_active: target.is_active });
    }

    if (parsed.data.action === "reset_account") {
      target.token_version += 1;
      if (target.role === "customer") {
        // Clear email binding so student can re-verify their roll number with a new email
        target.email = null;
        target.is_active = true;
      }
      addAuditLog(store, actor, "ACCOUNT_RESET", null, {
        targetName: target.full_name,
        rollNumber: target.roll_number,
      });
      return NextResponse.json({ ok: true, message: "Account reset & sessions revoked." });
    }

    return NextResponse.json({ error: "Unsupported action." }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "Account update failed." }, { status: 500 });
  }
}
