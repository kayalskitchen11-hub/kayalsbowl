create index checkout_orders_customer_lookup_idx
  on public.checkout_orders (lower(email), created_at desc, id desc);

create function public.checkout_dashboard_lifetime()
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'customers', count(distinct lower(email)),
    'captured_paise', coalesce(sum(amount_paise) filter (where status = 'paid'), 0)
  )
  from public.checkout_orders;
$$;

create function public.checkout_dashboard_customers(page_number integer, search_query text)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  with totals as (
    select lower(email) as email, count(*) as orders,
      count(*) filter (where status = 'paid') as paid_orders,
      coalesce(sum(amount_paise) filter (where status = 'paid'), 0) as captured_paise
    from public.checkout_orders
    group by lower(email)
  ), latest as (
    select distinct on (lower(email)) lower(email) as email, customer_name, phone, delivery_area, created_at as last_order_at
    from public.checkout_orders
    order by lower(email), created_at desc, id desc
  ), matches as (
    select l.*, t.orders, t.paid_orders, t.captured_paise
    from latest l join totals t using (email)
    where strpos(lower(concat_ws(' ', l.customer_name, l.email, l.phone, l.delivery_area)), lower(search_query)) > 0
      or search_query = ''
  ), page as (
    select * from matches order by last_order_at desc, email
    limit 25 offset ((greatest(1, least(page_number, 10000)) - 1) * 25)
  )
  select jsonb_build_object(
    'customers', coalesce((select jsonb_agg(to_jsonb(page) order by last_order_at desc, email) from page), '[]'::jsonb),
    'count', (select count(*) from matches),
    'pageSize', 25
  );
$$;

revoke all on function public.checkout_dashboard_lifetime() from public, anon, authenticated;
revoke all on function public.checkout_dashboard_customers(integer, text) from public, anon, authenticated;
grant execute on function public.checkout_dashboard_lifetime() to service_role;
grant execute on function public.checkout_dashboard_customers(integer, text) to service_role;

create or replace function public.checkout_dashboard_analytics(period_days integer)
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
    select o.status, o.product,
           (o.created_at at time zone 'Asia/Kolkata')::date as order_day
    from public.checkout_orders as o
    cross join period_window as w
    where o.created_at >= ((w.today - (w.days - 1))::timestamp at time zone 'Asia/Kolkata')
      and o.created_at < ((w.today + 1)::timestamp at time zone 'Asia/Kolkata')
  ),
  totals as (
    select count(*) as total,
           count(*) filter (where status = 'paid') as paid,
           count(*) filter (where status in ('pending', 'details_saved')) as pending,
           count(*) filter (where product = 'bowl') as bowl,
           count(*) filter (where product = 'duo') as duo,
           count(*) filter (where product = 'water') as water
    from matching_orders
  ),
  daily_orders as (
    select order_day, count(*) as total, count(*) filter (where status = 'paid') as paid
    from matching_orders group by order_day
  ),
  daily_earnings as (
    select (o.paid_at at time zone 'Asia/Kolkata')::date as order_day, sum(o.amount_paise) as captured_paise
    from public.checkout_orders o
    cross join period_window w
    where o.status = 'paid'
      and o.paid_at >= ((w.today - (w.days - 1))::timestamp at time zone 'Asia/Kolkata')
      and o.paid_at < ((w.today + 1)::timestamp at time zone 'Asia/Kolkata')
    group by 1
  ),
  trend as (
    select jsonb_agg(
      jsonb_build_object('day', w.today - day_offset, 'total', coalesce(d.total, 0), 'paid', coalesce(d.paid, 0),
        'captured_paise', coalesce(e.captured_paise, 0))
      order by day_offset desc
    ) as daily
    from period_window as w
    cross join lateral generate_series(0, w.days - 1) as day_offset
    left join daily_orders as d on d.order_day = w.today - day_offset
    left join daily_earnings as e on e.order_day = w.today - day_offset
  )
  select jsonb_build_object(
    'total', t.total, 'paid', t.paid, 'pending', t.pending, 'captured_paise', (select coalesce(sum(captured_paise), 0) from daily_earnings),
    'products', jsonb_build_object('bowl', t.bowl, 'duo', t.duo, 'water', t.water),
    'daily', r.daily
  )
  from totals as t cross join trend as r;
$$;
