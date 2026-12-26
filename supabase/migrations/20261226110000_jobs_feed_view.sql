-- The feed's ilike filters could not use any index on public.jobs: with row
-- level security on, Postgres must apply the policy (status = 'active') before
-- any non-leakproof operator such as ilike, so every feed query read the whole
-- table (125k active rows, ~1 GB) and took 3–8 s against the 8 s statement
-- timeout of the authenticated role (HTTP 500 on /app/jobs).
--
-- This view exposes exactly what the "active jobs are readable" policy already
-- allows (active rows) and only the card columns the feed selects. It runs
-- with its owner's rights, so the trigram indexes are used: the same
-- role + remote query went from 2.8–7.9 s to ~6 ms.
create or replace view public.jobs_feed
with (security_invoker = false) as
select id, external_id, source, company, title, summary, location, work_mode,
  salary_min, salary_max, contract_type, seniority, industry, apply_mode,
  published_at, metadata, application_capability, application_provider, status
from public.jobs
where status = 'active';

revoke all on public.jobs_feed from public;
grant select on public.jobs_feed to anon, authenticated;
