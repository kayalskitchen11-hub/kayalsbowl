alter table public.checkout_orders
  drop constraint checkout_orders_frequency_check,
  add constraint checkout_orders_frequency_check
    check (frequency in ('trial', 'weekly', 'monthly', 'fortnightly'));
