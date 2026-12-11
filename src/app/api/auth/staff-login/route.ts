import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { attachSessionCookie } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";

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

    const safeUser = {
      id: matched.id,
      role: matched.role,
      full_name: matched.full_name,
      roll_number: matched.roll_number,
      email: matched.email,
      is_active: matched.is_active,
      monthly_budget: matched.monthly_budget,
      token_version: matched.token_version,
      last_active_at: matched.last_active_at,
      created_at: matched.created_at,
    };

    const res = NextResponse.json({ ok: true, user: safeUser });
    return attachSessionCookie(res, safeUser);
  } catch {
    return NextResponse.json({ error: "Staff login failed." }, { status: 500 });
  }
}
