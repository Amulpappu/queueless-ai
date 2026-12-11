-- =============================================================================
-- QueueLess AI — Initial Database Schema (Rathinam Technical Campus Café)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Roles enum
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('customer', 'counter', 'cook', 'service', 'owner');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- 1. Profiles (Customers + Staff)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE,
  role user_role NOT NULL DEFAULT 'customer',
  full_name TEXT NOT NULL,
  roll_number TEXT UNIQUE,
  email TEXT,
  pin_hash TEXT, -- 4-digit PIN bcrypt hash (staff only, never exposed to client)
  must_change_pin BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  monthly_budget NUMERIC(10, 2),
  token_version INT NOT NULL DEFAULT 1,
  last_active_at TIMESTAMPTZ DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT roll_number_format CHECK (
    roll_number IS NULL OR roll_number ~* '^RTC[0-9]{4}[A-Z]{2,5}[0-9]{2,4}$'
  )
);

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_roll ON public.profiles(lower(roll_number));
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(lower(email));

-- 2. Menu Items
CREATE TABLE IF NOT EXISTS public.menu_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT UNIQUE NOT NULL,
  name_en TEXT NOT NULL,
  name_ta TEXT NOT NULL,
  description_en TEXT DEFAULT '',
  description_ta TEXT DEFAULT '',
  category TEXT NOT NULL CHECK (category IN ('beverages', 'snacks', 'breakfast', 'meals', 'bakery')),
  price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  photo_url TEXT NOT NULL,
  prep_time_min INT NOT NULL DEFAULT 3 CHECK (prep_time_min >= 1),
  is_ready_made BOOLEAN NOT NULL DEFAULT false,
  daily_stock INT NOT NULL DEFAULT 100 CHECK (daily_stock >= 0),
  remaining_stock INT NOT NULL DEFAULT 100 CHECK (remaining_stock >= 0),
  reserved_stock INT NOT NULL DEFAULT 0 CHECK (reserved_stock >= 0),
  is_available BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Order Sessions (QR / Backup code unlock, valid 10 min, 1 order, pauses during payment)
CREATE TABLE IF NOT EXISTS public.order_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'payment_paused', 'consumed', 'expired', 'revoked')),
  unlock_method TEXT NOT NULL CHECK (unlock_method IN ('qr', 'backup_code')),
  geo_lat DOUBLE PRECISION,
  geo_lng DOUBLE PRECISION,
  geo_distance_m DOUBLE PRECISION,
  geo_verified BOOLEAN NOT NULL DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  paused_at TIMESTAMPTZ,
  consumed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_sessions_customer ON public.order_sessions(customer_id, status);

-- 4. QR Unlock Rate Limiting (max 5 attempts / account / minute)
CREATE TABLE IF NOT EXISTS public.qr_unlock_attempts (
  id BIGSERIAL PRIMARY KEY,
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  attempted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  success BOOLEAN NOT NULL DEFAULT false,
  reason TEXT
);

CREATE INDEX IF NOT EXISTS idx_qr_attempts_rate ON public.qr_unlock_attempts(customer_id, attempted_at DESC);

-- 5. Daily Token Sequence Tracker
CREATE TABLE IF NOT EXISTS public.daily_token_counters (
  token_date DATE PRIMARY KEY,
  last_token INT NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION public.next_daily_token(p_date DATE DEFAULT CURRENT_DATE)
RETURNS INT
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_next INT;
BEGIN
  INSERT INTO public.daily_token_counters (token_date, last_token)
  VALUES (p_date, 1)
  ON CONFLICT (token_date)
  DO UPDATE SET last_token = public.daily_token_counters.last_token + 1
  RETURNING last_token INTO v_next;
  RETURN v_next;
END;
$$;

-- 6. Orders
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT UNIQUE NOT NULL,
  customer_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_roll_number TEXT,
  session_id UUID REFERENCES public.order_sessions(id) ON DELETE SET NULL,
  token_date DATE NOT NULL DEFAULT CURRENT_DATE,
  token_number INT NOT NULL,
  token_display TEXT NOT NULL,
  pickup_code TEXT NOT NULL,
  pickup_code_used BOOLEAN NOT NULL DEFAULT false,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('upi_razorpay', 'cash')),
  payment_status TEXT NOT NULL DEFAULT 'created' CHECK (payment_status IN ('created', 'payment_pending', 'paid', 'refunded', 'failed')),
  razorpay_order_id TEXT UNIQUE,
  razorpay_payment_id TEXT UNIQUE,
  order_status TEXT NOT NULL DEFAULT 'awaiting_payment' CHECK (
    order_status IN ('awaiting_payment', 'paid', 'preparing', 'ready', 'delivered', 'uncollected', 'cancelled', 'refunded')
  ),
  is_bulk_order BOOLEAN NOT NULL DEFAULT false,
  scheduled_slot TEXT,
  subtotal NUMERIC(10, 2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
  estimated_wait_min INT NOT NULL DEFAULT 5,
  actual_prep_min INT,
  staff_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  paid_at TIMESTAMPTZ,
  preparing_at TIMESTAMPTZ,
  ready_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  reminder_5m_sent BOOLEAN NOT NULL DEFAULT false,
  stock_reserved_until TIMESTAMPTZ,
  is_simulated BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(order_status, payment_status, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_orders_token_date ON public.orders(token_date, token_number);
CREATE INDEX IF NOT EXISTS idx_orders_pickup_code ON public.orders(pickup_code) WHERE pickup_code_used = false;

-- 7. Order Items (locked prices at cart creation)
CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE SET NULL,
  item_name_en TEXT NOT NULL,
  item_name_ta TEXT NOT NULL,
  category TEXT NOT NULL,
  locked_unit_price NUMERIC(10, 2) NOT NULL,
  quantity INT NOT NULL CHECK (quantity >= 1),
  prep_time_min INT NOT NULL DEFAULT 3,
  is_ready_made BOOLEAN NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- 8. Customer Favourites (item or full order)
CREATE TABLE IF NOT EXISTS public.favourites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  fav_type TEXT NOT NULL CHECK (fav_type IN ('item', 'order')),
  menu_item_id UUID REFERENCES public.menu_items(id) ON DELETE CASCADE,
  source_order_id UUID REFERENCES public.orders(id) ON DELETE CASCADE,
  label TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_favourites_customer ON public.favourites(customer_id);

-- 9. Staff Audit Log (append-only: who, what, when, order_id)
CREATE TABLE IF NOT EXISTS public.audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_log_created ON public.audit_log(created_at DESC);

-- 10. Café Settings & AI Input Tables (from ./data/*.csv)
CREATE TABLE IF NOT EXISTS public.cafe_settings (
  setting TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  note TEXT DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bell_timetable (
  id SERIAL PRIMARY KEY,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  slot_type TEXT NOT NULL,
  label TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.college_calendar (
  cal_date DATE PRIMARY KEY,
  day_name TEXT NOT NULL,
  day_type TEXT NOT NULL,
  name TEXT NOT NULL,
  expected_crowd TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.expected_rush (
  id SERIAL PRIMARY KEY,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  rush_level TEXT NOT NULL CHECK (rush_level IN ('LOW', 'MEDIUM', 'HIGH', 'VERY_HIGH')),
  reason TEXT NOT NULL
);

-- 11. Registered Café Devices (Heartbeat every 60s; missing >2m pauses online ordering)
CREATE TABLE IF NOT EXISTS public.cafe_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_token TEXT UNIQUE NOT NULL,
  device_name TEXT NOT NULL,
  last_heartbeat_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 12. Daily Cash Reconciliation Report
CREATE TABLE IF NOT EXISTS public.daily_cash_reconciliation (
  report_date DATE PRIMARY KEY,
  system_cash_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  counted_cash_total NUMERIC(10, 2) NOT NULL DEFAULT 0,
  discrepancy NUMERIC(10, 2) GENERATED ALWAYS AS (counted_cash_total - system_cash_total) STORED,
  notes TEXT DEFAULT '',
  submitted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 13. Privacy-Preserving Aggregated Views for Owner
-- Owner sees totals and item counts ONLY, never an individual student's spending.
CREATE OR REPLACE VIEW public.owner_daily_sales_summary AS
SELECT
  token_date,
  is_simulated,
  COUNT(*) FILTER (WHERE payment_status = 'paid') AS paid_orders_count,
  COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid'), 0) AS total_revenue,
  COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid' AND payment_method = 'cash'), 0) AS cash_revenue,
  COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid' AND payment_method = 'upi_razorpay'), 0) AS upi_revenue,
  COUNT(*) FILTER (WHERE order_status = 'uncollected') AS uncollected_count
FROM public.orders
GROUP BY token_date, is_simulated;

CREATE OR REPLACE VIEW public.owner_item_sales_summary AS
SELECT
  o.token_date,
  o.is_simulated,
  oi.menu_item_id,
  oi.item_name_en,
  oi.item_name_ta,
  oi.category,
  SUM(oi.quantity) AS total_qty,
  SUM(oi.quantity * oi.locked_unit_price) AS total_sales
FROM public.order_items oi
JOIN public.orders o ON o.id = oi.order_id
WHERE o.payment_status = 'paid'
GROUP BY o.token_date, o.is_simulated, oi.menu_item_id, oi.item_name_en, oi.item_name_ta, oi.category;

-- Enable Supabase Realtime on live tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.orders;
ALTER PUBLICATION supabase_realtime ADD TABLE public.menu_items;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cafe_devices;
