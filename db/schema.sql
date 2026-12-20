-- Dukaan Bill production schema (Neon Postgres)
-- Run once in Neon SQL Editor, or: psql "$DATABASE_URL" -f db/schema.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS shops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  owner_phone TEXT NOT NULL UNIQUE CHECK (char_length(owner_phone) BETWEEN 10 AND 15),
  password_hash TEXT NOT NULL,
  shop_type TEXT NOT NULL DEFAULT 'Mobile Repair'
    CHECK (shop_type IN ('Mobile Repair', 'Restaurant', 'Pharmacy')),
  address TEXT NOT NULL DEFAULT '',
  plan TEXT NOT NULL DEFAULT 'trial' CHECK (plan IN ('trial', 'paid', 'expired')),
  trial_ends_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '2 days'),
  plan_expires_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'blocked')),
  tax_percent NUMERIC(5,2) NOT NULL DEFAULT 0 CHECK (tax_percent >= 0 AND tax_percent <= 100),
  paper_size TEXT NOT NULL DEFAULT 'Thermal 80mm'
    CHECK (paper_size IN ('Thermal 58mm', 'Thermal 80mm', 'A5', 'A4')),
  footer TEXT NOT NULL DEFAULT 'Shukriya! Dobara tashreef layein.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  category TEXT NOT NULL DEFAULT 'General'
    CHECK (category IN ('Repair', 'Accessories', 'Food', 'Drinks', 'Medicine', 'General')),
  rate INTEGER NOT NULL DEFAULT 0 CHECK (rate >= 0),
  is_default BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  bill_no BIGSERIAL,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  imei TEXT NOT NULL DEFAULT '',
  problem TEXT NOT NULL DEFAULT '',
  warranty_days INTEGER NOT NULL DEFAULT 0 CHECK (warranty_days >= 0),
  status TEXT NOT NULL DEFAULT 'Received'
    CHECK (status IN ('Received', 'In Repair', 'Ready', 'Delivered')),
  subtotal INTEGER NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount INTEGER NOT NULL DEFAULT 0 CHECK (discount >= 0),
  tax_amount INTEGER NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total INTEGER NOT NULL DEFAULT 0 CHECK (total >= 0),
  paid INTEGER NOT NULL DEFAULT 0 CHECK (paid >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bill_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1 CHECK (qty > 0),
  rate INTEGER NOT NULL DEFAULT 0 CHECK (rate >= 0)
);

CREATE TABLE IF NOT EXISTS payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  bill_id UUID NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL CHECK (amount > 0),
  note TEXT NOT NULL DEFAULT 'Payment mili',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS admin_actions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  action TEXT NOT NULL,
  shop_id UUID REFERENCES shops(id) ON DELETE SET NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Heavy-traffic indexes
CREATE INDEX IF NOT EXISTS idx_shops_phone ON shops(owner_phone);
CREATE INDEX IF NOT EXISTS idx_shops_status_plan ON shops(status, plan);
CREATE INDEX IF NOT EXISTS idx_shops_plan_expiry ON shops(plan_expires_at);
CREATE INDEX IF NOT EXISTS idx_shops_trial_ends ON shops(trial_ends_at);
CREATE INDEX IF NOT EXISTS idx_services_shop ON services(shop_id, category);
CREATE INDEX IF NOT EXISTS idx_bills_shop_created ON bills(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_bills_shop_status ON bills(shop_id, status);
CREATE INDEX IF NOT EXISTS idx_bill_items_bill ON bill_items(bill_id);
CREATE INDEX IF NOT EXISTS idx_payments_shop_created ON payments(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_actions_created ON admin_actions(created_at DESC);

-- ===== Separate Admin Panel additions (admin-panel/ app, same Neon DB) =====
-- Subscription/package payments recorded when admin renews a shop package.
CREATE TABLE IF NOT EXISTS subscription_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  amount INTEGER NOT NULL DEFAULT 1500 CHECK (amount >= 0),
  method TEXT NOT NULL DEFAULT 'manual',
  note TEXT NOT NULL DEFAULT '',
  period_start TIMESTAMPTZ NOT NULL DEFAULT now(),
  period_end TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sub_payments_shop_created ON subscription_payments(shop_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sub_payments_created ON subscription_payments(created_at DESC);

-- Audit log: every admin login attempt + action (actor + IP).
ALTER TABLE admin_actions ADD COLUMN IF NOT EXISTS actor TEXT NOT NULL DEFAULT 'admin';
ALTER TABLE admin_actions ADD COLUMN IF NOT EXISTS ip TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_admin_actions_action_created ON admin_actions(action, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_admin_actions_shop ON admin_actions(shop_id, created_at DESC);

-- Track shop last login for admin shop detail / active shops.
ALTER TABLE shops ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS idx_shops_created ON shops(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shops_last_login ON shops(last_login_at DESC);

-- ===== Shop-type default services fix =====
-- Default items are seeded per shop_type (Mobile Repair / Restaurant /
-- Pharmacy) and flagged is_default so a shop-type change in Settings can
-- swap the default catalog while keeping owner-added custom items.
-- Safe to re-run on an existing database (the app also self-migrates).
ALTER TABLE services ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE services DROP CONSTRAINT IF EXISTS services_category_check;
ALTER TABLE services ADD CONSTRAINT services_category_check
  CHECK (category IN ('Repair', 'Accessories', 'Food', 'Drinks', 'Medicine', 'General'));
