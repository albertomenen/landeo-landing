import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spainTopTechAshbyBoards, spainTopTechGreenhouseBoards, spainTopTechLeverBoards} from '../supabase/functions/_shared/spain-top-tech-boards.ts';
import {spainTopTechSmartRecruitersBoards, spainTopTechWorkableBoards} from '../supabase/functions/_shared/spain-top-tech-extra-boards.ts';

const lists = {greenhouse: spainTopTechGreenhouseBoards, lever: spainTopTechLeverBoards, ashby: spainTopTechAshbyBoards};
const migration = readFileSync(new URL('../supabase/migrations/20261118120000_schedule_spain_top_tech_boards.sql', import.meta.url), 'utf8');
const importer = readFileSync(new URL('../supabase/functions/import-jobs/index.ts', import.meta.url), 'utf8');
const extraMigration = readFileSync(new URL('../supabase/migrations/20261124143000_schedule_spain_top_tech_extra_boards.sql', import.meta.url), 'utf8');

// Tokens each cron shard of one ATS names, in order.
function scheduled(ats) {
  // Greenhouse shards pass `array[...]`; Lever and Ashby pass `'boards', jsonb_build_array(...)`.
  const list = ats === 'greenhouse' ? String.raw`sync_greenhouse_jobs\(array\[([^\]]*)\]` : String.raw`'boards', jsonb_build_array\(([^)]*)\)`;
  return [...migration.matchAll(new RegExp(String.raw`'sync-spain-top-tech-${ats}-[a-z]'[^$]*\$\$[^$]*?${list}`, 'g'))]
    .flatMap((match) => match[1].split(',').map((token) => token.trim().replace(/^'|'$/g, '')));
}

// The original boards hard-coded in import-jobs, e.g. `{ token: "figma", ... }`.
const originalTokens = new Set([...importer.matchAll(/\{\s*token:\s*"([^"]+)"/g)].map((match) => match[1].toLowerCase()));

for (const [ats, boards] of Object.entries(lists)) {
  test(`${ats}: every board is scheduled exactly once`, () => {
    assert.deepEqual([...scheduled(ats)].sort(), boards.map((board) => board.token).sort());
  });
  test(`${ats}: one entry per token, with a company domain`, () => {
    const tokens = boards.map((board) => board.token.toLowerCase());
    assert.equal(new Set(tokens).size, tokens.length);
    for (const board of boards) {
      assert.ok(board.company, board.token);
      assert.match(board.domain, /^[a-z0-9.-]+\.[a-z]{2,}$/, board.token);
      assert.doesNotMatch(board.domain, /greenhouse|lever\.co|ashbyhq/, board.token);
      assert.equal(board.regional, true);
    }
  });
}

test('no Spain top tech board repeats one the importer already loads', () => {
  const overlap = Object.values(lists).flat().filter((board) => originalTokens.has(board.token.toLowerCase()));
  assert.deepEqual(overlap.map((board) => board.token), []);
});

test('Greenhouse shards call the Greenhouse sync; Lever and Ashby name their source', () => {
  assert.equal((migration.match(/sync-spain-top-tech-greenhouse-[a-z]'[^$]*\$\$select public\.sync_greenhouse_jobs\(/g) ?? []).length, migration.match(/'sync-spain-top-tech-greenhouse-[a-z]'/g).length);
  assert.ok(!/sync-spain-top-tech-lever-[a-z]'[^$]*\$\$select public\.sync_job_sources\(array\['(?!Lever)/.test(migration));
  assert.ok(!/sync-spain-top-tech-ashby-[a-z]'[^$]*\$\$select public\.sync_job_sources\(array\['(?!Ashby)/.test(migration));
});

function extraScheduled(ats) {
  return [...extraMigration.matchAll(new RegExp(String.raw`'sync-spain-top-tech-${ats}-[a-z]'[^$]*\$\$[^$]*?'boards', jsonb_build_array\(([^)]*)\)`, 'g'))]
    .flatMap((match) => match[1].split(',').map((token) => token.trim().replace(/^'|'$/g, '')));
}

for (const [ats, boards] of Object.entries({
  smartrecruiters: spainTopTechSmartRecruitersBoards,
  workable: spainTopTechWorkableBoards,
})) {
  test(`${ats}: every extra board is scheduled exactly once`, () => {
    assert.deepEqual(
      extraScheduled(ats).map((token) => token.toLowerCase()).sort(),
      boards.map((board) => board.token.toLowerCase()).sort(),
    );
  });
  test(`${ats}: extra boards are unique and attributed`, () => {
    const tokens = boards.map((board) => board.token.toLowerCase());
    assert.equal(new Set(tokens).size, tokens.length);
    assert.ok(boards.every((board) => board.company && board.spainTopTech && board.regional));
  });
}

test('extra sources are imported and safely deactivated by board', () => {
  assert.match(importer, /name: "SmartRecruiters"/);
  assert.match(importer, /name: "Workable"/);
  assert.match(importer, /closeMissingBoardJobs\(\s*supabase,\s*"smartrecruiters"/);
  assert.match(importer, /closeMissingBoardJobs\(\s*supabase,\s*"workable"/);
});
