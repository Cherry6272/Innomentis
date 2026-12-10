-- ============================================================================
-- INNOMENTIS ROBOTICS STORE — PRODUCTION SUPABASE SCHEMA & RLS POLICIES
-- Run this script once in your Supabase Project -> SQL Editor
-- ============================================================================

-- 1. ORDERS TABLE
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_id text unique not null,
  user_id uuid references auth.users(id) on delete set null,
  customer_name text not null,
  guardian_name text,
  email text not null,
  phone text not null,
  school text,
  address text not null,
  city text not null,
  state text not null,
  pincode text not null,
  subtotal numeric(10, 2) default 0,
  shipping_fee numeric(10, 2) default 0,
  total_amount numeric(10, 2) not null check (total_amount > 0),
  transaction_id text not null,
  payment_screenshot text,
  payment_status text not null default 'Payment Verification Pending',
  order_status text not null default 'Payment Verification Pending',
  rejection_reason text default '',
  tracking_number text default '',
  courier_name text default '',
  items jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz default now()
);

-- Safely add new columns if public.orders already existed from an earlier setup
alter table public.orders add column if not exists user_id uuid references auth.users(id) on delete set null;
alter table public.orders add column if not exists subtotal numeric(10, 2) default 0;
alter table public.orders add column if not exists shipping_fee numeric(10, 2) default 0;
alter table public.orders add column if not exists tracking_number text default '';
alter table public.orders add column if not exists courier_name text default '';
alter table public.orders add column if not exists updated_at timestamptz default now();

create index if not exists idx_orders_order_id on public.orders (order_id);
create index if not exists idx_orders_email on public.orders (lower(email));
create index if not exists idx_orders_transaction_id on public.orders (lower(transaction_id));
create index if not exists idx_orders_created_at on public.orders (created_at desc);

-- 2. STORE SETTINGS TABLE (UPI ID, Receiver Name, Shipping Thresholds)
create table if not exists public.store_settings (
  id text primary key default 'default',
  upi_id text not null default 'innomentis@upi',
  upi_name text not null default 'Innomentis Robotics',
  support_email text not null default 'contact@innomentis.in',
  support_phone text not null default '+91 90350 79177 / +91 78924 09038',
  free_shipping_threshold numeric(10, 2) default 0,
  shipping_fee numeric(10, 2) default 0,
  updated_at timestamptz default now()
);

insert into public.store_settings (id, upi_id, upi_name, support_email, support_phone)
values ('default', 'innomentis@upi', 'Innomentis Robotics', 'contact@innomentis.in', '+91 90350 79177 / +91 78924 09038')
on conflict (id) do nothing;

-- 3. PRODUCTS INVENTORY TABLE (Live Stock, Price & Image Overrides)
create table if not exists public.products (
  id text primary key,
  sku text unique not null,
  name text not null,
  category text not null,
  price numeric(10, 2) not null check (price >= 0),
  availability text not null default 'In Stock',
  stock_count integer default 25,
  image_url text default '',
  updated_at timestamptz default now()
);

alter table public.products add column if not exists image_url text default '';

-- Seed / sync the 10 official Innomentis kits (adjust prices anytime from Admin -> Inventory & Pricing)
insert into public.products (id, sku, name, category, price, availability, stock_count, image_url) values
  ('prod-kit-01', 'INM-KIT-001', 'Electric Car Model Kit (Beginner)', 'Beginner', 799, 'In Stock', 25, 'images/products/electric-car-kit.svg'),
  ('prod-kit-02', 'INM-KIT-002', 'Solar-Powered Car Kit (Beginner)', 'Beginner', 899, 'In Stock', 25, 'images/products/solar-car-kit.svg'),
  ('prod-kit-03', 'INM-KIT-003', 'Line Follower Robot Kit (Intermediate)', 'Intermediate', 1899, 'In Stock', 25, 'images/products/line-follower-kit.svg'),
  ('prod-kit-04', 'INM-KIT-004', 'Obstacle Avoiding Robot Kit (Intermediate)', 'Intermediate', 2199, 'In Stock', 25, 'images/products/obstacle-avoiding-kit.svg'),
  ('prod-kit-05', 'INM-KIT-005', 'Bluetooth-Controlled Robot Car (Intermediate)', 'Intermediate', 1999, 'In Stock', 25, 'images/products/bluetooth-car-kit.svg'),
  ('prod-kit-06', 'INM-KIT-006', 'Smart Dustbin Kit (Intermediate)', 'Intermediate', 1599, 'In Stock', 25, 'images/products/smart-dustbin-kit.svg'),
  ('prod-kit-07', 'INM-KIT-007', 'Automatic Plant Watering Kit (Intermediate)', 'Intermediate', 1799, 'In Stock', 25, 'images/products/plant-watering-kit.svg'),
  ('prod-kit-08', 'INM-KIT-008', 'Smart Home Model Kit (Intermediate)', 'Intermediate', 2299, 'In Stock', 25, 'images/products/smart-home-kit.svg'),
  ('prod-kit-09', 'INM-KIT-009', 'Mini Arcade Game Console (Intermediate)', 'Intermediate', 2499, 'In Stock', 25, 'images/products/mini-arcade-console.svg'),
  ('prod-kit-10', 'INM-KIT-010', 'Electronic Security Alarm Kit (Beginner–Intermediate)', 'Beginner–Intermediate', 1199, 'In Stock', 25, 'images/products/security-alarm-kit.svg')
on conflict (id) do update set
  sku = excluded.sku,
  name = excluded.name,
  category = excluded.category,
  image_url = coalesce(nullif(public.products.image_url, ''), excluded.image_url);

-- 4. ADMIN HELPER FUNCTION
create or replace function public.is_store_admin()
returns boolean
language sql
stable
as $$
  select
    coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
    or coalesce((auth.jwt() -> 'user_metadata' ->> 'role') = 'admin', false)
    or lower(coalesce(auth.jwt() ->> 'email', '')) in ('contact@innomentis.in', 'admin@innomentis.in');
$$;

-- 5. ENABLE ROW LEVEL SECURITY (RLS)
alter table public.orders enable row level security;
alter table public.store_settings enable row level security;
alter table public.products enable row level security;

-- Drop old policies if re-running script
drop policy if exists "Public can create pending orders" on public.orders;
drop policy if exists "Order lookup by order_id or owner or admin" on public.orders;
drop policy if exists "Authenticated customers can create pending orders" on public.orders;
drop policy if exists "Customers view own orders and admins view all" on public.orders;
drop policy if exists "Admins can update orders" on public.orders;
drop policy if exists "Admins can delete orders" on public.orders;

-- Orders: Only signed-in customers can place an order, strictly under their own user_id and pending status
create policy "Authenticated customers can create pending orders"
on public.orders
for insert
to authenticated
with check (
  auth.uid() is not null
  and (user_id is null or user_id = auth.uid())
  and payment_status = 'Payment Verification Pending'
  and order_status = 'Payment Verification Pending'
  and total_amount > 0
);

-- Orders: Admins see all orders; signed-in customers see ONLY their own orders
create policy "Customers view own orders and admins view all"
on public.orders
for select
to authenticated
using (
  public.is_store_admin()
  or user_id = auth.uid()
  or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
);

-- Orders: Only verified admins can verify payments or change order status
create policy "Admins can update orders"
on public.orders
for update
to authenticated
using (public.is_store_admin())
with check (public.is_store_admin());

-- Store Settings: Public read, Admin write
drop policy if exists "Public can read store settings" on public.store_settings;
drop policy if exists "Admins can manage store settings" on public.store_settings;

create policy "Public can read store settings"
on public.store_settings
for select
to anon, authenticated
using (true);

create policy "Admins can manage store settings"
on public.store_settings
for all
to authenticated
using (public.is_store_admin())
with check (public.is_store_admin());

-- Products: Public read, Admin write
drop policy if exists "Public can read products" on public.products;
drop policy if exists "Admins can manage products" on public.products;

create policy "Public can read products"
on public.products
for select
to anon, authenticated
using (true);

create policy "Admins can manage products"
on public.products
for all
to authenticated
using (public.is_store_admin())
with check (public.is_store_admin());

-- 6. STOREFRONT FUNNEL EVENTS TABLE (Real-Time Analytics)
create table if not exists public.store_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('product_view', 'add_to_cart', 'checkout_started', 'order_placed')),
  product_id text default '',
  product_name text default '',
  page_path text default '',
  session_id text default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_store_events_created_at on public.store_events (created_at desc);
create index if not exists idx_store_events_type on public.store_events (event_type);

alter table public.store_events enable row level security;

drop policy if exists "Public can log storefront events" on public.store_events;
drop policy if exists "Admins can read storefront events" on public.store_events;

create policy "Public can log storefront events"
on public.store_events
for insert
to anon, authenticated
with check (event_type in ('product_view', 'add_to_cart', 'checkout_started', 'order_placed'));

create policy "Admins can read storefront events"
on public.store_events
for select
to authenticated
using (public.is_store_admin());

-- 7. ENABLE SUPABASE REALTIME FOR ORDERS & STORE EVENTS
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
  ) then
    alter publication supabase_realtime add table public.orders;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'store_events'
  ) then
    alter publication supabase_realtime add table public.store_events;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'products'
  ) then
    alter publication supabase_realtime add table public.products;
  end if;
end $$;

-- ============================================================================
-- AFTER RUNNING THIS SQL:
-- 1. Go to Supabase Dashboard -> Authentication -> Users -> "Add user"
-- 2. Create your admin user with email: contact@innomentis.in (or admin@innomentis.in)
--    and a strong password.
-- 3. (Recommended) Optionally set raw_app_meta_data = '{"role": "admin"}'
--    on that user for strict role-based verification.
-- ============================================================================
  