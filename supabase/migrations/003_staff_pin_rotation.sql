-- Enforce first-login PIN rotation for seeded staff accounts in production
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS must_change_pin BOOLEAN NOT NULL DEFAULT false;
