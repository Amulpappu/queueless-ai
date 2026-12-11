-- =============================================================================
-- QueueLess AI — Row Level Security (RLS) Policies
-- =============================================================================

-- Helper functions to inspect current authenticated profile role
CREATE OR REPLACE FUNCTION public.current_profile_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT id FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT role FROM public.profiles WHERE auth_user_id = auth.uid() LIMIT 1;
$$;

-- Enable RLS on EVERY table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_unlock_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_token_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.favourites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafe_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bell_timetable ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expected_rush ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cafe_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_cash_reconciliation ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- 1. profiles: Customers only read/update their own profile. Owner manages staff.
-- -----------------------------------------------------------------------------
CREATE POLICY "profiles_select_own" ON public.profiles
  FOR SELECT USING (auth_user_id = auth.uid() OR public.current_user_role() = 'owner');

CREATE POLICY "profiles_update_own" ON public.profiles
  FOR UPDATE USING (auth_user_id = auth.uid())
  WITH CHECK (auth_user_id = auth.uid() AND role = 'customer');

CREATE POLICY "profiles_owner_manage" ON public.profiles
  FOR ALL USING (public.current_user_role() = 'owner');

-- -----------------------------------------------------------------------------
-- 2. menu_items: Public read, owner/counter/cook can update stock, owner manages all.
-- -----------------------------------------------------------------------------
CREATE POLICY "menu_items_public_read" ON public.menu_items
  FOR SELECT USING (true);

CREATE POLICY "menu_items_owner_write" ON public.menu_items
  FOR ALL USING (public.current_user_role() = 'owner');

-- -----------------------------------------------------------------------------
-- 3. order_sessions: Customers see/manage ONLY their own sessions.
-- -----------------------------------------------------------------------------
CREATE POLICY "sessions_select_own" ON public.order_sessions
  FOR SELECT USING (customer_id = public.current_profile_id());

CREATE POLICY "sessions_insert_own" ON public.order_sessions
  FOR INSERT WITH CHECK (customer_id = public.current_profile_id());

CREATE POLICY "sessions_update_own" ON public.order_sessions
  FOR UPDATE USING (customer_id = public.current_profile_id());

-- -----------------------------------------------------------------------------
-- 4. qr_unlock_attempts: Customers read/insert own only (enforced by API/service role).
-- -----------------------------------------------------------------------------
CREATE POLICY "qr_attempts_own" ON public.qr_unlock_attempts
  FOR SELECT USING (customer_id = public.current_profile_id());

-- -----------------------------------------------------------------------------
-- 5. orders:
--    - Customers read ONLY their own orders.
--    - Kitchen (cook) / Counter / Service read active PAID orders only.
--    - Owner reads aggregated views (privacy: individual student spending not exposed).
-- -----------------------------------------------------------------------------
CREATE POLICY "orders_customer_select_own" ON public.orders
  FOR SELECT USING (customer_id = public.current_profile_id());

CREATE POLICY "orders_staff_select_paid" ON public.orders
  FOR SELECT USING (
    public.current_user_role() IN ('cook', 'counter', 'service')
    AND payment_status = 'paid'
  );

CREATE POLICY "orders_staff_update_status" ON public.orders
  FOR UPDATE USING (
    public.current_user_role() IN ('cook', 'counter', 'service', 'owner')
    AND payment_status = 'paid'
  );

-- -----------------------------------------------------------------------------
-- 6. order_items: Mirrors orders visibility
-- -----------------------------------------------------------------------------
CREATE POLICY "order_items_customer_own" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.customer_id = public.current_profile_id()
    )
  );

CREATE POLICY "order_items_staff_paid" ON public.order_items
  FOR SELECT USING (
    public.current_user_role() IN ('cook', 'counter', 'service')
    AND EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND o.payment_status = 'paid'
    )
  );

-- -----------------------------------------------------------------------------
-- 7. favourites: Strictly customer-owned
-- -----------------------------------------------------------------------------
CREATE POLICY "favourites_customer_all" ON public.favourites
  FOR ALL USING (customer_id = public.current_profile_id())
  WITH CHECK (customer_id = public.current_profile_id());

-- -----------------------------------------------------------------------------
-- 8. audit_log: Staff can insert, ONLY Owner can read. No updates/deletes.
-- -----------------------------------------------------------------------------
CREATE POLICY "audit_log_owner_read" ON public.audit_log
  FOR SELECT USING (public.current_user_role() = 'owner');

CREATE POLICY "audit_log_staff_insert" ON public.audit_log
  FOR INSERT WITH CHECK (public.current_user_role() IN ('counter', 'cook', 'service', 'owner'));

-- -----------------------------------------------------------------------------
-- 9. Public read reference tables (cafe_settings, timetable, calendar, rush)
-- -----------------------------------------------------------------------------
CREATE POLICY "cafe_settings_read" ON public.cafe_settings FOR SELECT USING (true);
CREATE POLICY "cafe_settings_owner_write" ON public.cafe_settings FOR ALL USING (public.current_user_role() = 'owner');

CREATE POLICY "bell_timetable_read" ON public.bell_timetable FOR SELECT USING (true);
CREATE POLICY "bell_timetable_owner_write" ON public.bell_timetable FOR ALL USING (public.current_user_role() = 'owner');

CREATE POLICY "college_calendar_read" ON public.college_calendar FOR SELECT USING (true);
CREATE POLICY "college_calendar_owner_write" ON public.college_calendar FOR ALL USING (public.current_user_role() = 'owner');

CREATE POLICY "expected_rush_read" ON public.expected_rush FOR SELECT USING (true);
CREATE POLICY "expected_rush_owner_write" ON public.expected_rush FOR ALL USING (public.current_user_role() = 'owner');

-- -----------------------------------------------------------------------------
-- 10. cafe_devices & daily_cash_reconciliation
-- -----------------------------------------------------------------------------
CREATE POLICY "cafe_devices_read" ON public.cafe_devices FOR SELECT USING (true);
CREATE POLICY "cafe_devices_staff_write" ON public.cafe_devices FOR ALL USING (public.current_user_role() IN ('owner', 'counter'));

CREATE POLICY "cash_recon_owner_counter" ON public.daily_cash_reconciliation
  FOR ALL USING (public.current_user_role() IN ('owner', 'counter'));
