import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { getIstNow } from "@/lib/ai-engine";
import { addAuditLog, getStore } from "@/lib/store";

const cashReportSchema = z.object({
  countedCashTotal: z.number().min(0).max(1000000),
  notes: z.string().max(300).optional(),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["owner", "counter"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = cashReportSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid counted cash amount." }, { status: 400 });
    }

    const store = getStore();
    const today = getIstNow().dateStr;
    const systemCashTotal = store.orders
      .filter(
        (o) =>
          o.token_date === today &&
          o.payment_status === "paid" &&
          o.payment_method === "cash"
      )
      .reduce((s, o) => s + o.total_amount, 0);

    const record = {
      report_date: today,
      system_cash_total: systemCashTotal,
      counted_cash_total: parsed.data.countedCashTotal,
      discrepancy: parsed.data.countedCashTotal - systemCashTotal,
      notes: parsed.data.notes?.trim() || "",
      submitted_by_name: guard.user.full_name,
      updated_at: new Date().toISOString(),
    };

    const idx = store.cashReconciliations.findIndex((r) => r.report_date === today);
    if (idx >= 0) store.cashReconciliations[idx] = record;
    else store.cashReconciliations.unshift(record);

    addAuditLog(
      store,
      { id: guard.user.id, name: guard.user.full_name, role: guard.user.role },
      "DAILY_CASH_RECONCILED",
      null,
      {
        date: today,
        systemCash: systemCashTotal,
        countedCash: parsed.data.countedCashTotal,
        discrepancy: record.discrepancy,
      }
    );

    return NextResponse.json({ ok: true, report: record });
  } catch {
    return NextResponse.json({ error: "Failed to save cash report." }, { status: 500 });
  }
}
