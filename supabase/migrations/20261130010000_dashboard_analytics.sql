create function public.checkout_dashboard_analytics(period_days integer)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with period_window as (
    select (now() at time zone 'Asia/Kolkata')::date as today,
           greatest(1, least(coalesce(period_days, 30), 90)) as days
  ),
  matching_orders as (
    select o.status, o.product, o.amount_paise,
           (o.created_at at time zone 'Asia/Kolkata')::date as order_day
    from public.checkout_orders as o
    cross join period_window as w
    where o.created_at >= ((w.today - (w.days - 1))::timestamp at time zone 'Asia/Kolkata')
      and o.created_at < ((w.today + 1)::timestamp at time zone 'Asia/Kolkata')
  ),
  totals as (
    select count(*) as total,
           count(*) filter (where status = 'paid') as paid,
           count(*) filter (where status = 'pending') as pending,
           coalesce(sum(amount_paise) filter (where status = 'paid'), 0) as captured_paise,
           count(*) filter (where product = 'bowl') as bowl,
           count(*) filter (where product = 'duo') as duo,
           count(*) filter (where product = 'water') as water
    from matching_orders
  ),
  daily_orders as (
    select order_day, count(*) as total, count(*) filter (where status = 'paid') as paid
    from matching_orders group by order_day
  ),
  trend as (
    select jsonb_agg(
      jsonb_build_object('day', w.today - day_offset, 'total', coalesce(d.total, 0), 'paid', coalesce(d.paid, 0))
      order by day_offset desc
    ) as daily
    from period_window as w
    cross join lateral generate_series(0, w.days - 1) as day_offset
    left join daily_orders as d on d.order_day = w.today - day_offset
  )
  select jsonb_build_object(
    'total', t.total, 'paid', t.paid, 'pending', t.pending, 'captured_paise', t.captured_paise,
    'products', jsonb_build_object('bowl', t.bowl, 'duo', t.duo, 'water', t.water),
    'daily', r.daily
  )
  from totals as t cross join trend as r;
$$;

revoke all on function public.checkout_dashboard_analytics(integer) from public, anon, authenticated;
grant execute on function public.checkout_dashboard_analytics(integer) to service_role;
