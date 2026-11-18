-- Spain top tech boards (supabase/functions/_shared/spain-top-tech-boards.ts),
-- split into shards so no invocation downloads more than ~700 postings. The
-- original Greenhouse shards and the daily Lever / Ashby jobs are unchanged.
--
-- To stop any of these: select cron.unschedule('<job name>');

do $$
declare
  existing_job bigint;
begin
  for existing_job in
    select jobid from cron.job where jobname like 'sync-spain-top-tech-%'
  loop
    perform cron.unschedule(existing_job);
  end loop;
end;
$$;

-- Greenhouse: 66 boards.
select cron.schedule(
  'sync-spain-top-tech-greenhouse-a', '37 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['adyen', 'tcs', 'wundermanthompson']);$$
);
select cron.schedule(
  'sync-spain-top-tech-greenhouse-b', '40 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['affirm', 'carta', 'picsart', 'usinternshipspubliccareerssite', 'zscaler']);$$
);
select cron.schedule(
  'sync-spain-top-tech-greenhouse-c', '43 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['appian', 'block', 'ebury', 'scopely', 'thoughtworks']);$$
);
select cron.schedule(
  'sync-spain-top-tech-greenhouse-d', '46 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['capgeminideutschlandgmbh', 'datavant2', 'grafanalabs', 'netskope', 'platacard', 'proton']);$$
);
select cron.schedule(
  'sync-spain-top-tech-greenhouse-e', '49 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['appsflyer', 'bitpanda', 'clear', 'mozilla', 'networkoptix', 'newrelic', 'ocadogroup', 'seatgeek', 'stubhubinc', 'thetradedesk', 'traderepublicbank', 'xebiacee']);$$
);
select cron.schedule(
  'sync-spain-top-tech-greenhouse-f', '52 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['appfire', 'auctane', 'freenow', 'lucidsoftware', 'n26', 'onespan', 'rti', 'sahajsoftware', 'super', 'taketwo', 'testlio', 'thefork', 'theknotworldwide', 'ultratendency']);$$
);
select cron.schedule(
  'sync-spain-top-tech-greenhouse-g', '55 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['auviknetworks', 'blacklane', 'brainrocketltd', 'creativefabrica', 'feedzai', 'form3', 'goodnotes', 'grover', 'mattermost', 'pandadoc', 'rithum', 'sourcegraph91', 'topsort', 'veriff']);$$
);
select cron.schedule(
  'sync-spain-top-tech-greenhouse-h', '58 */6 * * *',
  $$select public.sync_greenhouse_jobs(array['esw', 'fourthline', 'lob', 'nextroll', 'offerup', 'upwork', 'usc']);$$
);

-- Lever: 20 boards.
select cron.schedule(
  'sync-spain-top-tech-lever-a', '5 5 * * *',
  $$select public.sync_job_sources(array['Lever'], jsonb_build_object('boards', jsonb_build_array('veeva')));$$
);
select cron.schedule(
  'sync-spain-top-tech-lever-b', '10 5 * * *',
  $$select public.sync_job_sources(array['Lever'], jsonb_build_object('boards', jsonb_build_array('agicap', 'deliverect', 'finn', 'happyco', 'lodgify', 'matillion', 'miteksystems-2', 'moonpay', 'rover', 'sonarsource', 'sysdig', 'toptal', 'veepee', 'zimperium')));$$
);
select cron.schedule(
  'sync-spain-top-tech-lever-c', '15 5 * * *',
  $$select public.sync_job_sources(array['Lever'], jsonb_build_object('boards', jsonb_build_array('clarifyhealth', 'latch', 'plexus', 'Smile.io', 'zartis')));$$
);

-- Ashby: 48 boards.
select cron.schedule(
  'sync-spain-top-tech-ashby-a', '20 5 * * *',
  $$select public.sync_job_sources(array['Ashby'], jsonb_build_object('boards', jsonb_build_array('arlo', 'Carwow', 'helpscout', 'kraken.com', 'pennylane', 'perk', 'preply', 'smallpdf', 'teya')));$$
);
select cron.schedule(
  'sync-spain-top-tech-ashby-b', '25 5 * * *',
  $$select public.sync_job_sources(array['Ashby'], jsonb_build_object('boards', jsonb_build_array('backmarket', 'clipboard', 'dandy', 'docebo', 'docplanner', 'genesis', 'joko', 'lendable', 'palo-it', 'quantexa', 'rillet', 'stackfuel', 'toogoodtogo', 'trainline')));$$
);
select cron.schedule(
  'sync-spain-top-tech-ashby-c', '30 5 * * *',
  $$select public.sync_job_sources(array['Ashby'], jsonb_build_object('boards', jsonb_build_array('bynder', 'certifyos', 'datatonic', 'drata', 'hopper', 'loveholidays', 'manychat', 'masabi', 'paddle', 'percona', 'ProvenirInc', 'redpanda-data', 'sitecore', 'taxfix.com')));$$
);
select cron.schedule(
  'sync-spain-top-tech-ashby-d', '35 5 * * *',
  $$select public.sync_job_sources(array['Ashby'], jsonb_build_object('boards', jsonb_build_array('abacum', 'aida', 'ava-labs', 'brainly', 'bumbleinc', 'cloudbees', 'joor', 'kiwi-com', 'quo', 'ria-money-transfer', 'theydo')));$$
);
