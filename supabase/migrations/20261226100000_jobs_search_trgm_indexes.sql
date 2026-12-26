-- The jobs feed filters with ilike over title, company, industry, work_mode
-- and location, OR-ed together. Only title and location had trigram indexes,
-- so every such query read the whole table (125k active rows, ~1 GB) and took
-- 3–8 s, close to the 8 s statement timeout of the authenticated role; with
-- several feed queries in parallel, some timed out (HTTP 500 on /app/jobs).
-- With every OR-ed column indexed, Postgres can combine the indexes instead.
create extension if not exists pg_trgm;
create index concurrently if not exists jobs_company_trgm_idx on public.jobs using gin (company gin_trgm_ops);
create index concurrently if not exists jobs_industry_trgm_idx on public.jobs using gin (industry gin_trgm_ops);
create index concurrently if not exists jobs_work_mode_trgm_idx on public.jobs using gin (work_mode gin_trgm_ops);
