-- Expand the attributed Spanish Top Tech Companies import with the official
-- SmartRecruiters and Workable public feeds. Small daily shards keep each Edge
-- Function invocation within its request, memory and statement-time limits.

do $$
declare
  existing_job bigint;
begin
  for existing_job in
    select jobid from cron.job
    where jobname like 'sync-spain-top-tech-smartrecruiters-%'
       or jobname like 'sync-spain-top-tech-workable-%'
  loop
    perform cron.unschedule(existing_job);
  end loop;
end;
$$;

select cron.schedule(
  'sync-spain-top-tech-smartrecruiters-a', '2 6 * * *',
  $$select public.sync_job_sources(array['SmartRecruiters'], jsonb_build_object('boards', jsonb_build_array('AFRY', 'ALTEN', 'BoschGroup', 'CheckPointSoftwareTechnologies2', 'Cint')));$$
);
select cron.schedule(
  'sync-spain-top-tech-smartrecruiters-b', '7 6 * * *',
  $$select public.sync_job_sources(array['SmartRecruiters'], jsonb_build_object('boards', jsonb_build_array('DeliveryHero', 'Devoteam', 'ecovadis', 'Experian', 'housingcom')));$$
);
select cron.schedule(
  'sync-spain-top-tech-smartrecruiters-c', '12 6 * * *',
  $$select public.sync_job_sources(array['SmartRecruiters'], jsonb_build_object('boards', jsonb_build_array('IFS1', 'Inetum2', 'lastminutecom', 'libertymutual', 'Mirantis')));$$
);
select cron.schedule(
  'sync-spain-top-tech-smartrecruiters-d', '17 6 * * *',
  $$select public.sync_job_sources(array['SmartRecruiters'], jsonb_build_object('boards', jsonb_build_array('ni', 'Nagarro1', 'Nexthink', 'NielsenIQ', 'oneclick-ui')));$$
);
select cron.schedule(
  'sync-spain-top-tech-smartrecruiters-e', '22 6 * * *',
  $$select public.sync_job_sources(array['SmartRecruiters'], jsonb_build_object('boards', jsonb_build_array('sii', 'SopraSteria1', 'Sportradar', 'SQLI1', 'T-SystemsIberia')));$$
);
select cron.schedule(
  'sync-spain-top-tech-smartrecruiters-f', '27 6 * * *',
  $$select public.sync_job_sources(array['SmartRecruiters'], jsonb_build_object('boards', jsonb_build_array('Talan', 'Ubisoft2', 'Version1', 'X')));$$
);

select cron.schedule(
  'sync-spain-top-tech-workable-a', '32 6 * * *',
  $$select public.sync_job_sources(array['Workable'], jsonb_build_object('boards', jsonb_build_array('applus', 'arcelormittal', 'bmat', 'loopme', 'civica')));$$
);
select cron.schedule(
  'sync-spain-top-tech-workable-b', '37 6 * * *',
  $$select public.sync_job_sources(array['Workable'], jsonb_build_object('boards', jsonb_build_array('claranet', 'cloudlinux-1', 'codurance', 'derivco', 'dnv')));$$
);
select cron.schedule(
  'sync-spain-top-tech-workable-c', '42 6 * * *',
  $$select public.sync_job_sources(array['Workable'], jsonb_build_object('boards', jsonb_build_array('exoticca', 'frontiersmedia', 'global-payments', 'huggingface', 'iav-automotive-engineering')));$$
);
select cron.schedule(
  'sync-spain-top-tech-workable-d', '47 6 * * *',
  $$select public.sync_job_sources(array['Workable'], jsonb_build_object('boards', jsonb_build_array('ingrammicro', 'intetics-2', 'kantox', 'kingmakers', 'libertexgroup')));$$
);
select cron.schedule(
  'sync-spain-top-tech-workable-e', '52 6 * * *',
  $$select public.sync_job_sources(array['Workable'], jsonb_build_object('boards', jsonb_build_array('newstore', 'omnipresent', 'plainconcepts', 'power-factors', 'pricehubble')));$$
);
select cron.schedule(
  'sync-spain-top-tech-workable-f', '57 6 * * *',
  $$select public.sync_job_sources(array['Workable'], jsonb_build_object('boards', jsonb_build_array('qorvo', 'spglobal', 'tyk-technologies', 'unit4', 'virtusa')));$$
);
