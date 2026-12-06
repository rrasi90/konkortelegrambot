#!/usr/bin/env node
/**
 * Authoritative RLS inventory, measured from a real schema.
 *
 *   node scripts/audit/db-inventory-live.mjs           # write docs/audit/db-inventory-live.json
 *   node scripts/audit/db-inventory-live.mjs --print   # stdout only
 *
 * Why a text grep is not enough:
 *   Several migrations enable RLS inside a `foreach ... execute format(...)` loop
 *   (0019, 0020, 0021, 0022, 0023, 0024, 0025, 0026, 0028, 0029). A text parser that
 *   only greps `alter table ... enable row level security` therefore *under-counts*
 *   coverage and overstates the "tables without RLS" figure (it reported 98; the
 *   measured value is 8).
 *
 * This script applies every migration to an isolated in-memory PostgreSQL (PGlite),
 * then reads pg_class.relrowsecurity and pg_policies. Nothing touches a live project:
 * there is no network access, no connection string and no production data.
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const migrationsDir = join(root, 'supabase', 'migrations');
const mode = process.argv.includes('--print') ? 'print' : 'write';

const files = (await readdir(migrationsDir)).filter((f) => f.endsWith('.sql')).sort();
const migrations = await Promise.all(
  files.map(async (name) => ({ name, text: await readFile(join(migrationsDir, name), 'utf8') })),
);

async function bootstrap(db) {
  // Mirrors scripts/db/db-test-embedded.mjs: Supabase provides these; PGlite does not.
  await db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      created_at timestamptz not null default now()
    );
    create or replace function auth.uid() returns uuid
      language sql stable
      as $$ select nullif(current_setting('ael.uid', true), '')::uuid $$;
  `);
}

const db = new PGlite({ extensions: { pgcrypto } });
let report;
try {
  await bootstrap(db);
  for (const file of migrations) await db.exec(file.text);

  const { rows: rlsRows } = await db.query(`
    select c.relname as name, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls
    from pg_class c
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
    order by c.relname
  `);
  const { rows: policyRows } = await db.query(`
    select tablename, policyname, cmd, roles::text as roles, qual, with_check
    from pg_policies where schemaname = 'public'
    order by tablename, policyname
  `);
  const { rows: funcRows } = await db.query(`
    select p.proname as name,
           p.prosecdef as security_definer,
           pg_get_function_identity_arguments(p.oid) as args,
           coalesce(p.proconfig, array[]::text[]) as config,
           has_function_privilege('anon', p.oid, 'EXECUTE') as anon_exec,
           has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_exec,
           has_function_privilege('service_role', p.oid, 'EXECUTE') as service_role_exec
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f'
    order by p.proname
  `);
  const { rows: grantRows } = await db.query(`
    select table_name, privilege_type, grantee
    from information_schema.role_table_grants
    where table_schema = 'public'
    order by table_name, grantee, privilege_type
  `);

  const policiesByTable = new Map();
  for (const p of policyRows) {
    if (!policiesByTable.has(p.tablename)) policiesByTable.set(p.tablename, []);
    policiesByTable.get(p.tablename).push({
      name: p.policyname,
      cmd: p.cmd,
      roles: p.roles,
      qual: p.qual,
      withCheck: p.with_check,
    });
  }

  const tables = rlsRows.map((t) => ({
    name: t.name,
    rls: t.rls,
    forceRls: t.force_rls,
    policies: policiesByTable.get(t.name) ?? [],
  }));

  const withoutRls = tables.filter((t) => !t.rls).map((t) => t.name);
  const rlsNoPolicy = tables.filter((t) => t.rls && t.policies.length === 0).map((t) => t.name);
  const anonGrants = grantRows.filter((g) => g.grantee === 'anon');
  const authenticatedGrants = grantRows.filter((g) => g.grantee === 'authenticated');

  report = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    source: 'scripts/audit/db-inventory-live.mjs',
    basis: 'all supabase/migrations applied to an isolated in-memory PGlite instance; measured from pg_class/pg_policies',
    migrationCount: migrations.length,
    latestMigration: files.at(-1) ?? null,
    tables: {
      total: tables.length,
      withRls: tables.length - withoutRls.length,
      withoutRls: withoutRls.length,
      rlsWithoutPolicy: rlsNoPolicy,
      withoutRlsList: withoutRls,
    },
    policies: {
      total: policyRows.length,
      byTable: Object.fromEntries([...policiesByTable].map(([k, v]) => [k, v.length])),
      details: policyRows.map((p) => ({
        table: p.tablename,
        name: p.policyname,
        cmd: p.cmd,
        roles: p.roles,
        qual: p.qual,
        withCheck: p.with_check,
      })),
    },
    functions: {
      total: funcRows.length,
      securityDefiner: funcRows
        .filter((f) => f.security_definer)
        .map((f) => ({
          name: f.name,
          args: f.args,
          anonExecute: f.anon_exec,
          authenticatedExecute: f.authenticated_exec,
          serviceRoleExecute: f.service_role_exec,
          searchPathSet: (f.config ?? []).some((c) => String(c).startsWith('search_path=')),
        })),
    },
    publicPolicies: policyRows
      .filter((p) => p.qual === 'true' && /(^|\{)(anon|public)(\}|,)/.test(p.roles ?? ''))
      .map((p) => `${p.tablename}.${p.policyname}`),
    grants: {
      total: grantRows.length,
      anon: anonGrants.length,
      authenticated: authenticatedGrants.length,
      anonTables: [...new Set(anonGrants.map((g) => g.table_name))].sort(),
      authenticatedTables: [...new Set(authenticatedGrants.map((g) => g.table_name))].sort(),
    },
    notes: [
      'A table without RLS is not automatically exposed: access can still be limited to service_role via grants and to SECURITY DEFINER functions.',
      'A table with RLS but no policy is default-deny for anon/authenticated.',
      'This output is measured, not curated; the per-table verdict belongs in docs/audit/DB_RLS_INVENTORY_FA.md.',
    ],
  };
} finally {
  await db.close();
}

if (mode === 'print') {
  console.log(JSON.stringify(report, null, 2));
} else {
  const outDir = join(root, 'docs', 'audit');
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, 'db-inventory-live.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('wrote docs/audit/db-inventory-live.json');
  console.log(
    JSON.stringify(
      {
        migrations: report.migrationCount,
        tables: report.tables.total,
        withRls: report.tables.withRls,
        withoutRls: report.tables.withoutRls,
        policies: report.policies.total,
        rlsWithoutPolicy: report.tables.rlsWithoutPolicy.length,
        securityDefinerFunctions: report.functions.securityDefiner.length,
        securityDefinerOpenToAnon: report.functions.securityDefiner.filter((f) => f.anonExecute).length,
        securityDefinerWithoutSearchPath: report.functions.securityDefiner.filter((f) => !f.searchPathSet).length,
        anonGrantedTables: report.grants.anonTables.length,
      },
      null,
      2,
    ),
  );
}
