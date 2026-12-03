alter table public.checkout_orders
  add column delivery_count integer,
  add column subtotal_paise integer,
  add column gst_paise integer,
  add constraint checkout_orders_price_breakdown_check check (
    (delivery_count is null and subtotal_paise is null and gst_paise is null)
    or (delivery_count is not null and subtotal_paise is not null and gst_paise is not null
      and delivery_count > 0 and subtotal_paise > 0 and gst_paise >= 0
      and amount_paise = subtotal_paise + gst_paise)
  );
