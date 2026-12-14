#!/usr/bin/env node
// Deploys the built site (dist/) to our own Cloudflare account as the "landeo-web" Worker.
// Run `npm run build` first. Needs Wrangler auth (wrangler login, or CLOUDFLARE_API_TOKEN
// + CLOUDFLARE_ACCOUNT_ID in CI) and LANDEO_D1_DATABASE_ID.
//
// The build writes dist/server/wrangler.json for Codex hosting (placeholder D1 id, no
// images binding). We derive a deploy config from it instead of changing the build.
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const source = "dist/server/wrangler.json";
const target = "dist/server/wrangler.deploy.json";
const databaseId = process.env.LANDEO_D1_DATABASE_ID;
if (!databaseId) {
  console.error("LANDEO_D1_DATABASE_ID is not set.");
  process.exit(1);
}

const config = JSON.parse(readFileSync(source, "utf8"));
config.name = "landeo-web";
config.topLevelName = "landeo-web";
config.d1_databases = [{ binding: "DB", database_name: "landeo-support", database_id: databaseId }];
config.images = { binding: "IMAGES" };
config.assets = { ...(config.assets ?? {}), binding: "ASSETS" };
config.workers_dev = true;
// Keep variables set in the Cloudflare dashboard (deploys would otherwise remove them).
config.keep_vars = true;
// Public values the worker also reads at runtime (support chat auth check).
config.vars = {
  ...(config.vars ?? {}),
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
};
if (process.env.LANDEO_ROUTES === "1") {
  config.routes = [
    { pattern: "getlandeo.com", custom_domain: true },
    { pattern: "www.getlandeo.com", custom_domain: true },
  ];
}
writeFileSync(target, JSON.stringify(config, null, 2));

const result = spawnSync("npx", ["wrangler", "deploy", "--config", target], { stdio: "inherit" });
process.exit(result.status ?? 1);
