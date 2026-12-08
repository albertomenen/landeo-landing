create table if not exists public.marketing_opt_outs (
  recipient_hash text primary key check (recipient_hash ~ '^[0-9a-f]{64}$'),
  opted_out_at timestamptz not null default now()
);
alter table public.marketing_opt_outs enable row level security;
revoke all on public.marketing_opt_outs from public, anon, authenticated;
grant select, insert, update on public.marketing_opt_outs to service_role;
