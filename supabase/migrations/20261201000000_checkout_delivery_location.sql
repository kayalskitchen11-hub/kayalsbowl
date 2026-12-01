alter table public.checkout_orders
  add column delivery_area text check (delivery_area in ('Vandalur', 'Ambattur', 'Avadi', 'Madhuravoyal')),
  add column delivery_latitude double precision,
  add column delivery_longitude double precision,
  add constraint checkout_orders_delivery_pin_check check (
    (delivery_latitude is null and delivery_longitude is null)
    or (delivery_area is not null and delivery_latitude is not null and delivery_longitude is not null
      and delivery_latitude between -90 and 90 and delivery_longitude between -180 and 180)
  );
