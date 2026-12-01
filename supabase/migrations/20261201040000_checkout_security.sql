alter table public.checkout_orders
  add column checkout_token_hash text check (checkout_token_hash ~ '^[a-f0-9]{64}$');

create table public.checkout_request_limits (
  bucket text primary key,
  started_at timestamptz not null,
  hits integer not null
);

create index checkout_request_limits_started_at_idx on public.checkout_request_limits (started_at);
alter table public.checkout_request_limits enable row level security;
revoke all on public.checkout_request_limits from public, anon, authenticated;

create function public.consume_checkout_request(bucket_key text, max_hits integer, window_seconds integer)
returns boolean
language plpgsql security definer
set search_path = ''
as $$
declare
  current_time_at_edge timestamptz := clock_timestamp();
  cutoff timestamptz := current_time_at_edge - make_interval(secs => window_seconds);
  accepted boolean;
begin
  insert into public.checkout_request_limits as limits (bucket, started_at, hits)
    values (bucket_key, current_time_at_edge, 1)
  on conflict (bucket) do update
    set started_at = case when limits.started_at <= cutoff then excluded.started_at else limits.started_at end,
        hits = case when limits.started_at <= cutoff then 1 else limits.hits + 1 end
    where limits.started_at <= cutoff or limits.hits < max_hits
  returning true into accepted;

  if random() < 0.01 then
    delete from public.checkout_request_limits where started_at < current_time_at_edge - interval '1 day';
  end if;
  return coalesce(accepted, false);
end;
$$;

revoke all on function public.consume_checkout_request(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_checkout_request(text, integer, integer) to service_role;
