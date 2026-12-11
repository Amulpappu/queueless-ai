import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { getStore } from "@/lib/store";
import type { MenuCategory } from "@/types";

export async function GET() {
  const guard = await requireRoles(["customer"]);
  if (!guard.ok) return guard.response;

  const store = getStore();
  const profile = store.profiles.find((p) => p.id === guard.user.id);
  const now = Date.now();
  const weekAgo = now - 7 * 86400000;
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const myPaidOrders = store.orders.filter(
    (o) => o.customer_id === guard.user.id && o.payment_status === "paid"
  );

  let thisWeek = 0;
  let thisMonth = 0;
  const byCategory: Record<MenuCategory, number> = {
    beverages: 0,
    snacks: 0,
    breakfast: 0,
    meals: 0,
    bakery: 0,
  };

  for (const o of myPaidOrders) {
    const ts = new Date(o.created_at).getTime();
    if (ts >= weekAgo) thisWeek += o.total_amount;
    if (ts >= monthStart.getTime()) {
      thisMonth += o.total_amount;
      for (const it of o.items) {
        byCategory[it.category] =
          (byCategory[it.category] || 0) + it.locked_unit_price * it.quantity;
      }
    }
  }

  const monthlyBudget = profile?.monthly_budget ?? null;
  const budgetPct =
    monthlyBudget && monthlyBudget > 0
      ? Math.round((thisMonth / monthlyBudget) * 100)
      : null;

  return NextResponse.json({
    thisWeek: Math.round(thisWeek),
    thisMonth: Math.round(thisMonth),
    totalOrders: myPaidOrders.length,
    byCategory,
    monthlyBudget,
    budgetPct,
    budgetAlert80: budgetPct !== null && budgetPct >= 80,
    hasSimulatedData: myPaidOrders.some((o) => o.is_simulated),
  });
}

const budgetSchema = z.object({
  monthlyBudget: z.number().min(0).max(50000).nullable(),
});

export async function PATCH(req: Request) {
  const guard = await requireRoles(["customer"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = budgetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid budget amount." }, { status: 400 });
    }
    const store = getStore();
    const profile = store.profiles.find((p) => p.id === guard.user.id);
    if (profile) {
      profile.monthly_budget = parsed.data.monthlyBudget;
    }
    return NextResponse.json({ ok: true, monthlyBudget: parsed.data.monthlyBudget });
  } catch {
    return NextResponse.json({ error: "Could not save budget." }, { status: 500 });
  }
}
