import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { getStore } from "@/lib/store";

const addFavSchema = z.object({
  favType: z.enum(["item", "order"]),
  menuItemId: z.string().nullable().optional(),
  sourceOrderId: z.string().nullable().optional(),
  label: z.string().max(100).optional(),
});

export async function GET() {
  const guard = await requireRoles(["customer"]);
  if (!guard.ok) return guard.response;

  const store = getStore();
  const favs = store.favourites.filter((f) => f.customer_id === guard.user.id);
  return NextResponse.json({ favourites: favs });
}

export async function POST(req: Request) {
  const guard = await requireRoles(["customer"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = addFavSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid favourite request." }, { status: 400 });
    }

    const store = getStore();
    // Toggle off if already exists
    const existingIdx = store.favourites.findIndex(
      (f) =>
        f.customer_id === guard.user.id &&
        f.fav_type === parsed.data.favType &&
        (parsed.data.favType === "item"
          ? f.menu_item_id === parsed.data.menuItemId
          : f.source_order_id === parsed.data.sourceOrderId)
    );

    if (existingIdx >= 0) {
      store.favourites.splice(existingIdx, 1);
      return NextResponse.json({
        ok: true,
        removed: true,
        favourites: store.favourites.filter((f) => f.customer_id === guard.user.id),
      });
    }

    store.favourites.push({
      id: `fav-${crypto.randomUUID().slice(0, 8)}`,
      customer_id: guard.user.id,
      fav_type: parsed.data.favType,
      menu_item_id: parsed.data.menuItemId || null,
      source_order_id: parsed.data.sourceOrderId || null,
      label: parsed.data.label || null,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      ok: true,
      removed: false,
      favourites: store.favourites.filter((f) => f.customer_id === guard.user.id),
    });
  } catch {
    return NextResponse.json({ error: "Failed to update favourites." }, { status: 500 });
  }
}
