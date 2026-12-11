import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";

const settingsSchema = z.object({
  open_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  close_time: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  working_days: z.string().min(3).max(40).optional(),
  prep_buffer_min: z.number().int().min(1).max(60).optional(),
  cafe_lat: z.number().min(-90).max(90).optional(),
  cafe_lng: z.number().min(-180).max(180).optional(),
  cafe_radius_m: z.number().int().min(10).max(500).optional(),
  kitchen_capacity: z.number().int().min(1).max(30).optional(),
  max_orders_per_slot: z.number().int().min(5).max(300).optional(),
  demo_force_open: z.boolean().optional(),
});

export async function PATCH(req: Request) {
  const guard = await requireRoles(["owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid café settings values." }, { status: 400 });
    }

    const store = getStore();
    Object.assign(store.cafeConfig, parsed.data);

    addAuditLog(
      store,
      { id: guard.user.id, name: guard.user.full_name, role: guard.user.role },
      "CAFE_SETTINGS_UPDATED",
      null,
      parsed.data
    );

    return NextResponse.json({ ok: true, cafeConfig: store.cafeConfig });
  } catch {
    return NextResponse.json({ error: "Failed to save settings." }, { status: 500 });
  }
}
