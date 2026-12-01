alter table public.checkout_orders
  drop constraint checkout_orders_status_check,
  add constraint checkout_orders_status_check
    check (status in ('details_saved', 'creating', 'setup_failed', 'pending', 'paid'));
