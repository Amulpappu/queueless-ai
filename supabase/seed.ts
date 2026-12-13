/**
 * QueueLess AI — Supabase Database Seed Script
 * Run with: npm run seed
 * Reads ./data/*.csv, seeds menu (15 items), staff/customer accounts (hashed PINs),
 * café device registration, and 2 weeks of simulated orders.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";
import {
  INITIAL_MENU_ITEMS,
  INITIAL_PROFILES,
  generateTwoWeeksSimulatedOrders,
} from "../src/lib/seed-data";

function parseCsv(filePath: string): Record<string, string>[] {
  const raw = fs.readFileSync(filePath, "utf-8").trim();
  const lines = raw.split(/\r?\n/);
  if (lines.length < 2) return [];
  const headers = lines[0].split(",").map((h) => h.trim());
  return lines.slice(1).map((line) => {
    const values: string[] = [];
    let current = "";
    let inQuotes = false;
    for (const ch of line) {
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === "," && !inQuotes) {
        values.push(current.trim());
        current = "";
      } else {
        current += ch;
      }
    }
    values.push(current.trim());
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h] = values[i] ?? "";
    });
    return row;
  });
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false },
  });

  const dataDir = path.resolve(process.cwd(), "data");
  console.log("Seeding QueueLess AI from", dataDir);

  // 1. Seed cafe_settings.csv
  const settingsRows = parseCsv(path.join(dataDir, "cafe_settings.csv"));
  for (const row of settingsRows) {
    await supabase.from("cafe_settings").upsert({
      setting: row.setting,
      value: row.value,
      note: row.note || "",
    });
  }
  await supabase.from("cafe_settings").upsert([
    { setting: "cafe_lat", value: process.env.NEXT_PUBLIC_CAFE_LAT || "10.9317", note: "Rathinam Technical Campus Café latitude" },
    { setting: "cafe_lng", value: process.env.NEXT_PUBLIC_CAFE_LNG || "76.9765", note: "Rathinam Technical Campus Café longitude" },
    { setting: "cafe_radius_m", value: process.env.NEXT_PUBLIC_CAFE_RADIUS_METERS || "60", note: "Geofence radius in meters" },
    { setting: "kitchen_capacity", value: "5", note: "Parallel dishes kitchen can prep" },
    { setting: "max_orders_per_slot", value: "45", note: "Order cap per rush slot" },
  ]);

  // 2. Seed bell_timetable.csv
  const timetableRows = parseCsv(path.join(dataDir, "bell_timetable.csv"));
  await supabase.from("bell_timetable").delete().neq("id", 0);
  await supabase.from("bell_timetable").insert(
    timetableRows.map((r) => ({
      start_time: r.start,
      end_time: r.end,
      slot_type: r.type,
      label: r.label,
    }))
  );

  // 3. Seed college_calendar.csv
  const calendarRows = parseCsv(path.join(dataDir, "college_calendar.csv"));
  await supabase.from("college_calendar").upsert(
    calendarRows.map((r) => ({
      cal_date: r.date,
      day_name: r.day,
      day_type: r.type,
      name: r.name,
      expected_crowd: r.expected_crowd,
    }))
  );

  // 4. Seed expected_rush.csv
  const rushRows = parseCsv(path.join(dataDir, "expected_rush.csv"));
  await supabase.from("expected_rush").delete().neq("id", 0);
  await supabase.from("expected_rush").insert(
    rushRows.map((r) => ({
      start_time: r.start,
      end_time: r.end,
      rush_level: r.rush_level,
      reason: r.reason,
    }))
  );

  // 5. Seed Menu Items (15 items)
  const menuMap = new Map<string, string>();
  for (const item of INITIAL_MENU_ITEMS) {
    const { data, error } = await supabase
      .from("menu_items")
      .upsert(
        {
          slug: item.slug,
          name_en: item.name_en,
          name_ta: item.name_ta,
          description_en: item.description_en,
          description_ta: item.description_ta,
          category: item.category,
          price: item.price,
          photo_url: item.photo_url,
          prep_time_min: item.prep_time_min,
          is_ready_made: item.is_ready_made,
          daily_stock: item.daily_stock,
          remaining_stock: item.remaining_stock,
          reserved_stock: 0,
          is_available: item.is_available,
          sort_order: item.sort_order,
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    if (error) console.error("Menu seed error:", item.slug, error.message);
    if (data) menuMap.set(item.id, data.id);
  }

  // 6. Seed Accounts (one per role; staff get random one-time 4-digit PINs, forced change on first login)
  const profileMap = new Map<string, string>();
  const reservedDemoPins = new Set(["1111", "2222", "3333", "9999"]);
  const usedPins = new Set<string>(reservedDemoPins);
  const generatedStaffPins: Array<{ role: string; fullName: string; pin: string }> = [];

  for (const p of INITIAL_PROFILES) {
    let pin_hash: string | null = null;
    let must_change_pin = false;

    if (p.role !== "customer") {
      let randomPin = "";
      do {
        randomPin = String(crypto.randomInt(1000, 10000));
      } while (usedPins.has(randomPin));
      usedPins.add(randomPin);
      pin_hash = await bcrypt.hash(randomPin, 10);
      must_change_pin = true;
      generatedStaffPins.push({ role: p.role, fullName: p.full_name, pin: randomPin });
    }

    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        {
          role: p.role,
          full_name: p.full_name,
          roll_number: p.roll_number,
          email: p.email,
          pin_hash,
          must_change_pin,
          is_active: p.is_active,
          monthly_budget: p.monthly_budget,
        },
        { onConflict: p.roll_number ? "roll_number" : undefined }
      )
      .select("id")
      .single();

    if (error) console.warn("Profile seed note:", p.full_name, error.message);
    if (data) profileMap.set(p.id, data.id);
  }

  console.log("\n=================================================================");
  console.log("ONE-TIME GENERATED STAFF PINs (printed once, never committed):");
  console.log("Each staff member will be forced to change their PIN on 1st login.");
  console.log("=================================================================");
  for (const entry of generatedStaffPins) {
    console.log(`  ${entry.role.toUpperCase().padEnd(8)} | ${entry.fullName.padEnd(28)} | PIN: ${entry.pin}`);
  }
  console.log("=================================================================\n");

  // 7. Seed Café Device
  await supabase.from("cafe_devices").upsert(
    {
      device_token: process.env.CAFE_DEVICE_TOKEN || "rtc-cafe-tablet-01",
      device_name: "Rathinam Café Counter Tablet #1",
      last_heartbeat_at: new Date().toISOString(),
      is_active: true,
    },
    { onConflict: "device_token" }
  );

  // 8. Seed 2 Weeks of Simulated Orders
  const simOrders = generateTwoWeeksSimulatedOrders();
  let inserted = 0;
  for (const o of simOrders) {
    const { data: orderRow, error } = await supabase
      .from("orders")
      .upsert(
        {
          idempotency_key: o.idempotency_key,
          customer_id: o.customer_id ? profileMap.get(o.customer_id) || null : null,
          customer_name: o.customer_name,
          customer_roll_number: o.customer_roll_number,
          token_date: o.token_date,
          order_day_of_week: o.order_day_of_week || null,
          rush_slot: o.rush_slot || null,
          token_number: o.token_number,
          token_display: o.token_display,
          pickup_code: o.pickup_code,
          pickup_code_used: o.pickup_code_used,
          payment_method: o.payment_method,
          payment_status: o.payment_status,
          razorpay_order_id: o.razorpay_order_id,
          razorpay_payment_id: o.razorpay_payment_id,
          order_status: o.order_status,
          is_bulk_order: o.is_bulk_order,
          scheduled_slot: o.scheduled_slot,
          subtotal: o.subtotal,
          total_amount: o.total_amount,
          estimated_wait_min: o.estimated_wait_min,
          actual_prep_min: o.actual_prep_min,
          paid_at: o.paid_at,
          preparing_at: o.preparing_at,
          ready_at: o.ready_at,
          delivered_at: o.delivered_at,
          is_simulated: true,
          created_at: o.created_at,
        },
        { onConflict: "idempotency_key" }
      )
      .select("id")
      .single();

    if (!error && orderRow) {
      inserted++;
      await supabase.from("order_items").insert(
        o.items.map((it) => ({
          order_id: orderRow.id,
          menu_item_id: menuMap.get(it.menu_item_id) || null,
          item_name_en: it.item_name_en,
          item_name_ta: it.item_name_ta,
          category: it.category,
          locked_unit_price: it.locked_unit_price,
          quantity: it.quantity,
          prep_time_min: it.prep_time_min,
          is_ready_made: it.is_ready_made,
        }))
      );
    }
  }

  console.log(`Seed complete! Inserted ${inserted} simulated orders, 15 menu items, CSV tables, and demo accounts.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
