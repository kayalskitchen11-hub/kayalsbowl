alter table public.checkout_orders
  add column google_sheet_row bigint generated always as identity (start with 2) unique;
