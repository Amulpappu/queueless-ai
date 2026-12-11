import { NextResponse } from "next/server";
import { z } from "zod";
import { attachSessionCookie } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";
import { isSupabaseConfigured } from "@/lib/supabase";

const demoSchema = z.object({
  role: z.enum(["customer", "counter", "cook", "service", "owner"]),
});

export async function POST(req: Request) {
  if (isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Demo login is disabled when Supabase is configured." },
      { status: 403 }
    );
  }
  try {
    const body = await req.json();
    const parsed = demoSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid demo role." }, { status: 400 });
    }

    const store = getStore();
    const target = store.profiles.find(
      (p) => p.role === parsed.data.role && p.is_active
    );
    if (!target) {
      return NextResponse.json({ error: "No active demo account for this role." }, { status: 404 });
    }

    target.last_active_at = new Date().toISOString();
    if (target.role !== "customer") {
      addAuditLog(
        store,
        { id: target.id, name: target.full_name, role: target.role },
        "DEMO_ROLE_LOGIN",
        null,
        { role: target.role }
      );
    }

    const safeUser = {
      id: target.id,
      role: target.role,
      full_name: target.full_name,
      roll_number: target.roll_number,
      email: target.email,
      is_active: target.is_active,
      monthly_budget: target.monthly_budget,
      token_version: target.token_version,
      last_active_at: target.last_active_at,
      created_at: target.created_at,
    };

    const res = NextResponse.json({ ok: true, user: safeUser });
    return attachSessionCookie(res, safeUser);
  } catch {
    return NextResponse.json({ error: "Demo login failed." }, { status: 500 });
  }
}
