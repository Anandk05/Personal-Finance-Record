-- Personal Finance Record — Optional Supabase Cloud Sync Schema
-- Run this in your own Supabase project's SQL Editor to enable two-way sync.

create table if not exists public.transactions (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  date text not null,
  type text not null check (type in ('Expense', 'Income')),
  context text not null,
  category text not null,
  payment_mode text not null check (payment_mode in ('Online', 'Cash')),
  app_method text not null default 'UPI',
  description text not null default '',
  amount numeric(14, 2) not null check (amount >= 0),
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

create index if not exists idx_transactions_user_updated
  on public.transactions (user_id, updated_at desc);

create table if not exists public.savings_goals (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  target_amount numeric(14, 2) not null check (target_amount >= 0),
  saved_amount numeric(14, 2) not null default 0 check (saved_amount >= 0),
  target_date text not null default '',
  notes text not null default '',
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

create index if not exists idx_savings_goals_user_updated
  on public.savings_goals (user_id, updated_at desc);

create table if not exists public.categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  id text not null,
  name text not null,
  context text not null,
  type text not null check (type in ('Expense', 'Income')),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  primary key (user_id, id)
);

create index if not exists idx_categories_user_updated
  on public.categories (user_id, updated_at desc);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  owner_name text not null default 'Personal Finance',
  currency_symbol text not null default '₹',
  contexts jsonb not null default '["Hostel","College","Home"]'::jsonb,
  app_methods jsonb not null default '["UPI","GPay","PhonePe","Paytm","Bank / Card","Cash"]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.transactions enable row level security;
alter table public.savings_goals enable row level security;
alter table public.categories enable row level security;
alter table public.user_settings enable row level security;

-- Lock down table grants so only authenticated users pass to RLS policies
revoke all on table
  public.transactions,
  public.savings_goals,
  public.categories,
  public.user_settings
from anon, authenticated;

grant select, insert, update, delete on table
  public.transactions,
  public.savings_goals,
  public.categories,
  public.user_settings
to authenticated;

create policy transactions_select_own on public.transactions
  for select to authenticated using ((select auth.uid()) = user_id);
create policy transactions_insert_own on public.transactions
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy transactions_update_own on public.transactions
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy transactions_delete_own on public.transactions
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy savings_goals_select_own on public.savings_goals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy savings_goals_insert_own on public.savings_goals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy savings_goals_update_own on public.savings_goals
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy savings_goals_delete_own on public.savings_goals
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy categories_select_own on public.categories
  for select to authenticated using ((select auth.uid()) = user_id);
create policy categories_insert_own on public.categories
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy categories_update_own on public.categories
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy categories_delete_own on public.categories
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy user_settings_select_own on public.user_settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy user_settings_insert_own on public.user_settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy user_settings_update_own on public.user_settings
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy user_settings_delete_own on public.user_settings
  for delete to authenticated using ((select auth.uid()) = user_id);
