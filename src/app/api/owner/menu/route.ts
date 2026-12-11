import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRoles } from "@/lib/auth-server";
import { addAuditLog, getStore } from "@/lib/store";

const createMenuSchema = z.object({
  name_en: z.string().min(2).max(80),
  name_ta: z.string().min(1).max(80),
  description_en: z.string().max(200).optional(),
  description_ta: z.string().max(200).optional(),
  category: z.enum(["beverages", "snacks", "breakfast", "meals", "bakery"]),
  price: z.number().min(1).max(2000),
  photo_url: z.string().url().optional(),
  prep_time_min: z.number().int().min(1).max(60),
  is_ready_made: z.boolean(),
  daily_stock: z.number().int().min(0).max(2000),
});

const patchMenuSchema = z.object({
  id: z.string().min(1),
  name_en: z.string().min(2).max(80).optional(),
  name_ta: z.string().min(1).max(80).optional(),
  price: z.number().min(1).max(2000).optional(),
  prep_time_min: z.number().int().min(1).max(60).optional(),
  is_ready_made: z.boolean().optional(),
  daily_stock: z.number().int().min(0).max(2000).optional(),
  remaining_stock: z.number().int().min(0).max(2000).optional(),
  is_available: z.boolean().optional(),
  photo_url: z.string().url().optional(),
});

export async function POST(req: Request) {
  const guard = await requireRoles(["owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = createMenuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid menu item fields." }, { status: 400 });
    }

    const store = getStore();
    const id = `menu-${crypto.randomUUID().slice(0, 8)}`;
    const slug = `${parsed.data.name_en.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${id.slice(-4)}`;
    const newItem = {
      id,
      slug,
      name_en: parsed.data.name_en.trim(),
      name_ta: parsed.data.name_ta.trim(),
      description_en: parsed.data.description_en?.trim() || "",
      description_ta: parsed.data.description_ta?.trim() || "",
      category: parsed.data.category,
      price: parsed.data.price,
      photo_url:
        parsed.data.photo_url ||
        "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80",
      prep_time_min: parsed.data.prep_time_min,
      is_ready_made: parsed.data.is_ready_made,
      daily_stock: parsed.data.daily_stock,
      remaining_stock: parsed.data.daily_stock,
      reserved_stock: 0,
      is_available: parsed.data.daily_stock > 0,
      sort_order: store.menuItems.length + 1,
    };

    store.menuItems.push(newItem);
    addAuditLog(
      store,
      { id: guard.user.id, name: guard.user.full_name, role: guard.user.role },
      "MENU_ITEM_CREATED",
      null,
      { name: newItem.name_en, price: newItem.price }
    );

    return NextResponse.json({ ok: true, item: newItem });
  } catch {
    return NextResponse.json({ error: "Failed to add menu item." }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const guard = await requireRoles(["owner"]);
  if (!guard.ok) return guard.response;

  try {
    const body = await req.json();
    const parsed = patchMenuSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid menu update." }, { status: 400 });
    }

    const store = getStore();
    const item = store.menuItems.find((m) => m.id === parsed.data.id);
    if (!item) {
      return NextResponse.json({ error: "Menu item not found." }, { status: 404 });
    }

    const d = parsed.data;
    if (d.name_en !== undefined) item.name_en = d.name_en;
    if (d.name_ta !== undefined) item.name_ta = d.name_ta;
    if (d.price !== undefined) item.price = d.price;
    if (d.prep_time_min !== undefined) item.prep_time_min = d.prep_time_min;
    if (d.is_ready_made !== undefined) item.is_ready_made = d.is_ready_made;
    if (d.daily_stock !== undefined) item.daily_stock = d.daily_stock;
    if (d.remaining_stock !== undefined) item.remaining_stock = d.remaining_stock;
    if (d.is_available !== undefined) item.is_available = d.is_available;
    if (d.photo_url !== undefined) item.photo_url = d.photo_url;

    addAuditLog(
      store,
      { id: guard.user.id, name: guard.user.full_name, role: guard.user.role },
      "MENU_ITEM_UPDATED",
      null,
      { name: item.name_en, price: item.price, stock: item.remaining_stock, available: item.is_available }
    );

    return NextResponse.json({ ok: true, item });
  } catch {
    return NextResponse.json({ error: "Failed to update menu item." }, { status: 500 });
  }
}
