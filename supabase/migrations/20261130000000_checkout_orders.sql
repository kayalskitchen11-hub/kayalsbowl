create table public.checkout_orders (
  id uuid primary key,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  customer_name text not null check (char_length(customer_name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  phone text check (char_length(phone) <= 24),
  delivery_address text not null check (char_length(delivery_address) between 8 and 400),
  product text not null check (product in ('bowl', 'water', 'duo')),
  frequency text not null check (frequency in ('weekly', 'fortnightly')),
  fruits text[] not null default '{}',
  amount_paise integer not null check (amount_paise > 0),
  currency text not null default 'INR' check (currency = 'INR'),
  status text not null default 'creating' check (status in ('creating', 'setup_failed', 'pending', 'paid')),
  razorpay_order_id text unique,
  razorpay_payment_id text unique,
  check (product <> 'water' or cardinality(fruits) = 0),
  check (status not in ('pending', 'paid') or razorpay_order_id is not null),
  check (status <> 'paid' or (paid_at is not null and razorpay_payment_id is not null))
);

create index checkout_orders_created_at_idx on public.checkout_orders (created_at desc, id desc);
create index checkout_orders_status_created_at_idx on public.checkout_orders (status, created_at desc, id desc);

alter table public.checkout_orders enable row level security;
revoke all on public.checkout_orders from public, anon, authenticated;
grant select, insert, update on public.checkout_orders to service_role;

create function public.checkout_dashboard_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'paid', count(*) filter (where status = 'paid'),
    'pending', count(*) filter (where status = 'pending'),
    'captured_paise', coalesce(sum(amount_paise) filter (where status = 'paid'), 0)
  )
  from public.checkout_orders;
$$;

revoke all on function public.checkout_dashboard_summary() from public, anon, authenticated;
grant execute on function public.checkout_dashboard_summary() to service_role;
