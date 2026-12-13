-- Kitchen Prep Forecast: persist day of week and rush slot on every order
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_day_of_week TEXT,
  ADD COLUMN IF NOT EXISTS rush_slot TEXT CHECK (
    rush_slot IS NULL OR rush_slot IN ('break_1030', 'lunch_1130', 'break_1445', 'after_college_1630', 'other')
  );

CREATE INDEX IF NOT EXISTS idx_orders_prep_forecast
  ON public.orders(payment_status, token_date DESC, order_day_of_week, rush_slot);
