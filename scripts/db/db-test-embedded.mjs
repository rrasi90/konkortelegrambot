#!/usr/bin/env node
/** Fresh apply, ledger replay, content drift, and backup/restore in an isolated in-memory PostgreSQL. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';

const migrations = await readSql('migrations');
const seeds = await readSql('seeds');
const seedTables = ['knowledge_nodes', 'questions', 'skills', 'exam_packs', 'node_dependencies', 'exam_pack_questions'];
const hash = (content) => createHash('sha256').update(content).digest('hex');

async function readSql(directory) {
  const base = new URL(`../../supabase/${directory}/`, import.meta.url);
  const files = (await readdir(base)).filter((name) => name.endsWith('.sql')).sort();
  return Promise.all(files.map(async (name) => ({
    name,
    text: await readFile(new URL(name, base), 'utf8'),
  })));
}

/**
 * Supabase-compatible surface that migrations legitimately depend on.
 *
 * Migration 0031 has a foreign key to auth.users and policies calling auth.uid().
 * In production those exist in Supabase; the embedded test database starts empty,
 * so the harness recreates just enough schema and the claim-reading auth.uid()
 * instead of deleting the real referential integrity from the migration.
 */
async function bootstrapSupabaseEnvironment(db) {
  await db.exec(`
    create schema if not exists auth;
    create table if not exists auth.users (
      id uuid primary key default gen_random_uuid(),
      email text,
      created_at timestamptz not null default now()
    );
    -- Same shape as the raw-PostgreSQL shim in 0001_init.sql: the uid comes from
    -- the ael.uid session setting, which is how RLS isolation is exercised here.
    create or replace function auth.uid() returns uuid
      language sql stable
      as $$ select nullif(current_setting('ael.uid', true), '')::uuid $$;
  `);
}

async function applyMigrations(db, files) {
  await db.exec(`
    create schema if not exists ael_test_meta;
    create table if not exists ael_test_meta.migrations (
      name text primary key,
      checksum text not null
    );
  `);
  let applied = 0;
  for (const file of files) {
    const checksum = hash(file.text);
    const changed = await db.transaction(async (tx) => {
      await tx.exec('lock table ael_test_meta.migrations in share row exclusive mode');
      const { rows: [record] } = await tx.query(
        'select checksum from ael_test_meta.migrations where name = $1', [file.name],
      );
      if (record) {
        assert.equal(record.checksum, checksum, `Applied migration changed: ${file.name}`);
        return false;
      }
      await tx.exec(file.text);
      await tx.query('insert into ael_test_meta.migrations values ($1, $2)', [file.name, checksum]);
      return true;
    });
    if (changed) applied += 1;
  }
  return applied;
}

async function snapshot(db) {
  const { rows: policies } = await db.query(`
    select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
    from pg_policies where schemaname = 'public' order by 1, 2, 3
  `);
  const { rows: rls } = await db.query(`
    select relname, relrowsecurity, relforcerowsecurity
    from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')
    order by relname
  `);
  const { rows: ledger } = await db.query('select * from ael_test_meta.migrations order by name');
  const content = {};
  for (const table of seedTables) {
    const { rows } = await db.query(
      `select to_jsonb(t)::text as value from public.${table} t order by to_jsonb(t)::text collate "C"`,
    );
    content[table] = { count: rows.length, hash: hash(JSON.stringify(rows)) };
  }
  return { policies, rls, ledger, content };
}

function withoutPsqlCommands(text) {
  // SQL fixtures use psql's \set to stop on errors. exec already rejects errors.
  return text.replace(/^\\set ON_ERROR_STOP on\s*$/gm, '');
}

const db = new PGlite({ extensions: { pgcrypto } });
let restored;
try {
  const { rows: [version] } = await db.query('select version()');
  console.log(version.version);
  await bootstrapSupabaseEnvironment(db);
  assert.equal(await applyMigrations(db, migrations), migrations.length);
  for (const seed of seeds) await db.exec(seed.text);
  console.log(`FRESH_PASS migrations=${migrations.length} seeds=${seeds.length}`);

  const before = await snapshot(db);
  assert.equal(await applyMigrations(db, migrations), 0);
  for (const seed of seeds) await db.exec(seed.text);
  assert.deepEqual(await snapshot(db), before, 'Migration or seed replay changed the database');
  console.log(`LEDGER_REPLAY_PASS skipped=${migrations.length} policy_count=${before.policies.length} hashed_tables=${seedTables.length}`);

  await assert.rejects(
    applyMigrations(db, [{ ...migrations[0], text: migrations[0].text + '\n-- altered checksum\n' }]),
    /Applied migration changed/,
  );
  await assert.rejects(
    applyMigrations(db, [{ name: 'fixture_atomicity.sql', text: 'create table ael_atomicity_fixture(id int); select 1 / 0;' }]),
    /division by zero/,
  );
  const { rows: [atomicity] } = await db.query(`
    select to_regclass('public.ael_atomicity_fixture') is null
      and not exists (select 1 from ael_test_meta.migrations where name = 'fixture_atomicity.sql') as clean
  `);
  assert.equal(atomicity.clean, true);
  console.log('LEDGER_CHECKSUM_AND_ATOMICITY_CONTROLS_PASS');

  // تاریخچهٔ انتخاب درس نباید با غیرفعال‌کردن یا فعال‌کردن دوباره از دست برود.
  await db.exec('begin');
  try {
    const userId = '11111111-1111-1111-1111-111111111111';
    await db.query('insert into auth.users (id) values ($1)', [userId]);
    const { rows: [first] } = await db.query(
      `insert into public.learning_course_selections (user_id, exam_level, sub_group_id, course_id)
       values ($1, 'master', '1142', 'financial_management')
       returning id, selected_at, is_active`,
      [userId],
    );
    await db.query(
      `update public.learning_course_selections
          set is_active = false, deactivated_at = now()
        where user_id = $1 and course_id = 'financial_management'`,
      [userId],
    );
    const { rows: [reactivated] } = await db.query(
      `insert into public.learning_course_selections (user_id, exam_level, sub_group_id, course_id)
       values ($1, 'master', '1142', 'financial_management')
       on conflict (user_id, exam_level, sub_group_id, course_id)
       do update set is_active = true, deactivated_at = null
       returning id, selected_at, is_active`,
      [userId],
    );
    assert.equal(reactivated.id, first.id);
    assert.equal(
      new Date(reactivated.selected_at).toISOString(),
      new Date(first.selected_at).toISOString(),
    );
    assert.equal(reactivated.is_active, true);
    const { rows: [keeping] } = await db.query(
      'select count(*)::int as rows from public.learning_course_selections where user_id = $1',
      [userId],
    );
    assert.equal(keeping.rows, 1);
    console.log('COURSE_SELECTION_HISTORY_PASS deactivate_reactivate_keeps_row');
  } finally {
    await db.exec('rollback');
  }

  await db.exec('begin');
  try {
    await db.exec(`
      alter policy read_nodes on public.knowledge_nodes using (false);
      update public.questions set question_text = 'A19 test drift' where id = 'demo-q-001';
    `);
    const drift = await snapshot(db);
    assert.notDeepEqual(drift.policies, before.policies);
    assert.equal(drift.content.questions.count, before.content.questions.count);
    assert.notEqual(drift.content.questions.hash, before.content.questions.hash);
  } finally {
    await db.exec('rollback');
  }
  assert.deepEqual(await snapshot(db), before);
  console.log('POLICY_AND_SAME_COUNT_CONTENT_DRIFT_CONTROLS_PASS');

  for (const file of await readSql('tests')) {
    if (!file.name.endsWith('.test.sql')) continue;
    await db.exec(withoutPsqlCommands(file.text));
    console.log('INTEGRITY_PASS', file.name);
  }

  const backupState = await snapshot(db);
  restored = new PGlite({ extensions: { pgcrypto }, loadDataDir: await db.dumpDataDir() });
  assert.deepEqual(await snapshot(restored), backupState);
  assert.equal(await applyMigrations(restored, migrations), 0);
  console.log('BACKUP_RESTORE_PASS matching_rows_policies_and_ledger');
} finally {
  if (restored) await restored.close();
  await db.close();
}
