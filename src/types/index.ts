export type UserRole = "customer" | "counter" | "cook" | "service" | "owner";

export type Language = "en" | "ta";

export type RushLevel = "LOW" | "MEDIUM" | "HIGH" | "VERY_HIGH";

export type RushSlotKey =
  | "break_1030"
  | "lunch_1130"
  | "break_1445"
  | "after_college_1630"
  | "other";

export type DayOfWeekName =
  | "Sunday"
  | "Monday"
  | "Tuesday"
  | "Wednesday"
  | "Thursday"
  | "Friday"
  | "Saturday";

export type MenuCategory = "beverages" | "snacks" | "breakfast" | "meals" | "bakery";

export type PaymentMethod = "upi_razorpay" | "cash";

export type PaymentStatus = "created" | "payment_pending" | "paid" | "refunded" | "failed";

export type OrderStatus =
  | "awaiting_payment"
  | "paid"
  | "preparing"
  | "ready"
  | "delivered"
  | "uncollected"
  | "cancelled"
  | "refunded";

export interface Profile {
  id: string;
  role: UserRole;
  full_name: string;
  roll_number: string | null;
  email: string | null;
  is_active: boolean;
  must_change_pin?: boolean;
  monthly_budget: number | null;
  token_version: number;
  last_active_at: string;
  created_at: string;
}

export interface StaffProfileInternal extends Profile {
  pin?: string; // Only used in demo mode; in Supabase stored as bcrypt pin_hash
  pin_hash?: string;
}

export interface MenuItem {
  id: string;
  slug: string;
  name_en: string;
  name_ta: string;
  description_en: string;
  description_ta: string;
  category: MenuCategory;
  price: number;
  photo_url: string;
  prep_time_min: number;
  is_ready_made: boolean;
  daily_stock: number;
  remaining_stock: number;
  reserved_stock: number;
  is_available: boolean;
  sort_order: number;
}

export interface OrderSession {
  id: string;
  customer_id: string;
  status: "active" | "payment_paused" | "consumed" | "expired" | "revoked";
  unlock_method: "qr" | "backup_code";
  geo_lat: number | null;
  geo_lng: number | null;
  geo_distance_m: number | null;
  geo_verified: boolean;
  expires_at: string;
  paused_at: string | null;
  consumed_at: string | null;
  created_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  menu_item_id: string;
  item_name_en: string;
  item_name_ta: string;
  category: MenuCategory;
  locked_unit_price: number;
  quantity: number;
  prep_time_min: number;
  is_ready_made: boolean;
}

export interface Order {
  id: string;
  idempotency_key: string;
  customer_id: string | null;
  customer_name: string;
  customer_roll_number: string | null;
  session_id: string | null;
  token_date: string;
  order_day_of_week?: DayOfWeekName;
  rush_slot?: RushSlotKey;
  token_number: number;
  token_display: string;
  pickup_code: string;
  pickup_code_used: boolean;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  order_status: OrderStatus;
  is_bulk_order: boolean;
  scheduled_slot: string | null;
  subtotal: number;
  total_amount: number;
  estimated_wait_min: number;
  actual_prep_min: number | null;
  staff_id: string | null;
  paid_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  delivered_at: string | null;
  reminder_5m_sent: boolean;
  stock_reserved_until: string | null;
  is_simulated: boolean;
  created_at: string;
  items: OrderItem[];
}

export interface Favourite {
  id: string;
  customer_id: string;
  fav_type: "item" | "order";
  menu_item_id: string | null;
  source_order_id: string | null;
  label: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: number;
  actor_id: string | null;
  actor_name: string;
  actor_role: UserRole;
  action: string;
  order_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface BellSlot {
  start: string;
  end: string;
  type: string;
  label: string;
}

export interface CalendarHoliday {
  date: string;
  day: string;
  type: string;
  name: string;
  expected_crowd: string;
}

export interface ExpectedRushWindow {
  start: string;
  end: string;
  rush_level: RushLevel;
  reason: string;
}

export interface CafeConfig {
  open_time: string;
  close_time: string;
  working_days: string;
  prep_buffer_min: number;
  cafe_lat: number;
  cafe_lng: number;
  cafe_radius_m: number;
  kitchen_capacity: number;
  max_orders_per_slot: number;
  demo_force_open: boolean;
}

export interface DeviceHeartbeat {
  device_token: string;
  device_name: string;
  last_heartbeat_at: string;
  is_online: boolean;
  seconds_since_heartbeat: number;
}

export interface CashReconciliation {
  report_date: string;
  system_cash_total: number;
  counted_cash_total: number;
  discrepancy: number;
  notes: string;
  submitted_by_name: string | null;
  updated_at: string;
}

export interface WeatherInfo {
  temperature_c: number;
  precipitation_mm: number;
  weather_code: number;
  condition: "clear" | "cloudy" | "rainy" | "hot";
  label_en: string;
  label_ta: string;
  tea_snack_boost_pct: number;
  source: "open-meteo" | "fallback";
}

export interface RushForecastSlot {
  start: string;
  end: string;
  label: string;
  rush_level: RushLevel;
  expected_orders: number;
  estimated_wait_min: number;
  order_limit: number;
  no_show_rate_pct: number;
  is_overloaded: boolean;
  reason: string;
}

export interface PrepSuggestion {
  slot_label: string;
  before_time: string;
  items: Array<{
    menu_item_id: string;
    name_en: string;
    name_ta: string;
    recommended_qty: number;
  }>;
  summary_en: string;
  summary_ta: string;
}

export interface PersonalSuggestion {
  title_en: string;
  title_ta: string;
  items: Array<{
    menu_item_id: string;
    name_en: string;
    name_ta: string;
    price: number;
    quantity: number;
  }>;
  total_price: number;
  confidence_note: string;
}
