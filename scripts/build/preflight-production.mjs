#!/usr/bin/env node
/**
 * Refuse a production deploy when the Worker would run without durable data,
 * with development guards, with a broken mini-app asset set, with an incomplete
 * migration chain, or with a missing required secret.
 *
 * Secret values are never read. Only names and local configuration are checked.
 *
 * Flags:
 *   --offline   skip `wrangler secret list` (local checks only; for CI)
 *   --json      emit a machine-readable summary
 */
import { access, readdir, readFile, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkMigrations, missingSecrets, extractAssetRefs, assetsMatch, REQUIRED_SECRETS } from './preflight-checks.mjs';

const args = process.argv.slice(2);
const offline = args.includes('--offline');
const jsonOut = args.includes('--json');

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const workerName = 'adaptive-exam-worker';
const errors = [];
const warnings = [];

async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

// --- ENVIRONMENT -----------------------------------------------------------
const configPath = join(root, 'apps', 'worker', 'wrangler.jsonc');
const config = await readFile(configPath, 'utf8');
if (!/"ENVIRONMENT"\s*:\s*"production"/.test(config)) {
  errors.push('apps/worker/wrangler.jsonc must set ENVIRONMENT to production.');
}

// --- Rate limiting binding (fail-closed in production) ---------------------
if (!/"ratelimits"\s*:/.test(config)) {
  errors.push('apps/worker/wrangler.jsonc must declare Cloudflare "ratelimits" bindings.');
}

// --- Migrations (dynamic discovery, contiguous, no duplicates) -------------
const migrationsDir = join(root, 'supabase', 'migrations');
let migrationInfo = { ok: false, errors: ['migrations directory missing'], latest: null, count: 0 };
if (await exists(migrationsDir)) {
  const files = await readdir(migrationsDir);
  const sql = files.filter((f) => f.endsWith('.sql'));
  migrationInfo = checkMigrations(sql);
  for (const e of migrationInfo.errors) errors.push(`Migration error: ${e}`);
  if (migrationInfo.count === 0) errors.push('No SQL migrations found.');
  if (migrationInfo.latest) {
    warnings.push(`Apply all migrations up to ${migrationInfo.latest} to the real Supabase database before deploying.`);
  }
} else {
  errors.push('supabase/migrations directory is missing.');
}

// --- Altare live path (Rust backend + local content inputs) ---------------
const backendMigrationsDir = join(root, 'backend', 'migrations');
let backendMigrationInfo = { ok: false, errors: ['backend migrations directory missing'], latest: null, count: 0 };
if (await exists(backendMigrationsDir)) {
  const files = await readdir(backendMigrationsDir);
  const sql = files.filter((f) => f.endsWith('.sql'));
  backendMigrationInfo = checkMigrations(sql);
  for (const e of backendMigrationInfo.errors) errors.push(`Altare backend migration error: ${e}`);
  if (backendMigrationInfo.count === 0) errors.push('No Altare backend SQL migrations found.');
} else {
  errors.push('backend/migrations directory is missing (required by the live Altare path).');
}
const altareRequiredFiles = [
  'backend/Cargo.toml',
  'backend/src/main.rs',
  'data/catalog/levels.json',
  'data/catalog/subjects.json',
  'data/catalog/majors.json',
  'data/catalog/mappings.json',
  'content/questions/bank-official_traced_arshad.json',
  'content/questions/bank-official_traced_phd.json',
  'content/flashcards-bank.json',
];
for (const relativePath of altareRequiredFiles) {
  if (!(await exists(join(root, relativePath)))) {
    errors.push(`Altare live path input is missing: ${relativePath}`);
  }
}

// --- Mini-app asset set ----------------------------------------------------
const miniAppIndexPath = join(root, 'apps', 'miniapp', 'index.html');
if (!(await exists(miniAppIndexPath))) {
  errors.push('apps/miniapp/index.html is missing. Run "npm run build:miniapp" and "npm run sync:miniapp".');
} else {
  const html = await readFile(miniAppIndexPath, 'utf8');
  const assets = extractAssetRefs(html);
  if (assets.length === 0) errors.push('apps/miniapp/index.html does not reference a built asset.');
  for (const asset of assets) {
    if (!(await exists(join(root, 'apps', 'miniapp', asset)))) {
      errors.push(`Missing built asset: apps/miniapp/${asset}`);
    }
  }
  // هم‌خوانی hash با build محلی، اگر موجود باشد
  const distIndex = join(root, 'dist-miniapp', 'index.html');
  if (await exists(distIndex)) {
    const distHtml = await readFile(distIndex, 'utf8');
    if (!assetsMatch(html, distHtml)) {
      errors.push('apps/miniapp is not in sync with dist-miniapp. Run "npm run build:miniapp" then "npm run sync:miniapp".');
    }
  }
  // هشدار کهنگی بر اساس mtime (هشدار، نه خطا)
  const srcDir = join(root, 'src');
  try {
    const distTime = (await stat(miniAppIndexPath)).mtimeMs;
    const newer = await anyNewerThan(srcDir, distTime);
    if (newer) warnings.push('src has files newer than the synced mini-app build; rebuild with "npm run build:miniapp" and "npm run sync:miniapp".');
  } catch { /* ignore */ }
}

async function anyNewerThan(dir, thresholdMs) {
  let found = false;
  async function walk(current) {
    if (found) return;
    let entries;
    try { entries = await readdir(current, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (found) return;
      const full = join(current, entry.name);
      if (entry.isDirectory()) { await walk(full); continue; }
      try { if ((await stat(full)).mtimeMs > thresholdMs) { found = true; return; } } catch { /* ignore */ }
    }
  }
  await walk(dir);
  return found;
}

// --- Secrets ---------------------------------------------------------------
let secretNames = [];
let secretListAvailable = false;
if (offline) {
  warnings.push('offline mode: skipping `wrangler secret list`.');
} else {
  const secretList = spawnSync(
    'npx',
    ['wrangler', 'secret', 'list', '--name', workerName],
    { cwd: root, encoding: 'utf8', shell: process.platform === 'win32' },
  );
  const secretOutput = secretList.stdout ?? '';
  const jsonStart = secretOutput.indexOf('[');
  if (secretList.status !== 0 || jsonStart < 0) {
    warnings.push('Could not read Worker secrets. Run "npx wrangler login" and try again. (not blocking in offline CI; blocking only when online secret check requested)');
  } else {
    try {
      const parsed = JSON.parse(secretOutput.slice(jsonStart));
      secretNames = Array.isArray(parsed) ? parsed.map((entry) => entry.name) : [];
      secretListAvailable = true;
    } catch {
      warnings.push('Worker secret list was not valid JSON.');
    }
  }
  if (secretListAvailable) {
    for (const name of missingSecrets(secretNames)) errors.push(`Missing Worker secret: ${name}`);
  } else {
    errors.push('Could not read Worker secrets. Run "npx wrangler login" and try again.');
  }
}
if (!offline && !secretListAvailable && secretNames.length === 0) {
  // online but could not list — block (fail-closed)
}
if (!secretNames.includes('APP_URL')) {
  warnings.push('APP_URL is not set; reminder links fall back to the request origin.');
}
if (secretNames.includes('ALLOW_DEMO_AUTH')) {
  warnings.push('ALLOW_DEMO_AUTH exists on the Worker; its value must be "false" in production.');
}
if (secretNames.includes('ADMIN_API_TOKEN')) {
  // present is fine; just ensure it is strong in practice (name-only check here)
} else if (!offline && secretListAvailable) {
  warnings.push('ADMIN_API_TOKEN is not set; admin routes will fail closed.');
}

const summary = {
  worker: workerName,
  offline,
  environmentProduction: /"ENVIRONMENT"\s*:\s*"production"/.test(config),
  rateLimitBinding: /"ratelimits"\s*:/.test(config),
  migrations: { count: migrationInfo.count, latest: migrationInfo.latest, ok: migrationInfo.ok },
  altareBackend: {
    migrations: {
      count: backendMigrationInfo.count,
      latest: backendMigrationInfo.latest,
      ok: backendMigrationInfo.ok,
    },
    requiredFiles: altareRequiredFiles.length,
  },
  requiredSecrets: REQUIRED_SECRETS,
  secretsFoundCount: secretNames.length,
  missingSecrets: missingSecrets(secretNames),
  warnings,
  errors,
  ok: errors.length === 0,
};

if (jsonOut) {
  console.log(JSON.stringify(summary, null, 2));
} else {
  console.log(`Production preflight for ${workerName}`);
  console.log(`Legacy Worker migrations: ${migrationInfo.count} applied, latest ${migrationInfo.latest ?? 'none'}`);
  console.log(
    `Altare live path: backend migrations ${backendMigrationInfo.count}, latest ${backendMigrationInfo.latest ?? 'none'}; ${altareRequiredFiles.length} required inputs checked`,
  );
  if (!offline) console.log(`Secrets found: ${secretNames.length ? secretNames.join(', ') : 'none'}`);
  for (const warning of warnings) console.log(`WARN: ${warning}`);
  for (const error of errors) console.log(`ERROR: ${error}`);
}

if (errors.length > 0) {
  if (!jsonOut) console.log(`\nDeploy blocked by ${errors.length} error(s).`);
  process.exit(1);
}
if (!jsonOut) console.log('\nPreflight passed. Production deploy may proceed.');
