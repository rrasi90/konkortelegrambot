#!/usr/bin/env node
/**
 * ابزار مشترک PostgreSQL تعبیه‌شده (PGlite) برای load/export/restore.
 */
import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { abs } from './exam-consolidation-common.mjs';

export const TABLE_ORDER = [
  'exam_families', 'exam_cycles', 'exam_collections', 'exam_collection_cycles',
  'exam_collection_subjects', 'exam_fields', 'exam_collection_bundles',
  'exam_collection_combinations', 'exam_collection_combination_bundles',
  'exam_coefficient_profiles', 'logical_sources', 'source_assets', 'source_asset_aliases',
  'source_evidence', 'topics', 'canonical_questions', 'question_appearances',
  'answer_keys', 'explanations', 'question_topics', 'flashcards', 'flashcard_topics',
  'data_quality_issues',
];

export const PK_COLUMNS = {
  exam_families: ['code'],
  exam_cycles: ['id'],
  exam_collections: ['id'],
  exam_collection_cycles: ['collection_id', 'cycle_id'],
  exam_collection_subjects: ['id'],
  exam_fields: ['id'],
  exam_collection_bundles: ['id'],
  exam_collection_combinations: ['id'],
  exam_collection_combination_bundles: ['combination_id', 'bundle_id'],
  exam_coefficient_profiles: ['id'],
  logical_sources: ['id'],
  source_assets: ['id'],
  source_asset_aliases: ['asset_id', 'alias_path'],
  source_evidence: ['id'],
  topics: ['id'],
  canonical_questions: ['id'],
  question_appearances: ['id'],
  answer_keys: ['id'],
  explanations: ['id'],
  question_topics: ['question_id', 'topic_id', 'relation_kind'],
  flashcards: ['id'],
  flashcard_topics: ['flashcard_id', 'topic_id'],
  data_quality_issues: ['id'],
};

export const EXPORT_TABLES = TABLE_ORDER;

export async function openExamDb(dataDir = null) {
  if (dataDir) await mkdir(path.dirname(abs(dataDir)), { recursive: true });
  return dataDir
    ? new PGlite(abs(dataDir), { extensions: { pgcrypto } })
    : new PGlite({ extensions: { pgcrypto } });
}

export async function bootstrapSupabaseEnvironment(db) {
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

async function readMigrations() {
  const dir = abs('supabase/migrations');
  const names = (await readdir(dir)).filter((n) => n.endsWith('.sql')).sort();
  return Promise.all(names.map(async (name) => ({ name, text: await readFile(path.join(dir, name), 'utf8') })));
}

export async function applyAllMigrations(db) {
  await bootstrapSupabaseEnvironment(db);
  await db.exec(`
    create schema if not exists ael_test_meta;
    create table if not exists ael_test_meta.migrations (
      name text primary key,
      checksum text not null
    );
  `);
  const migrations = await readMigrations();
  let applied = 0;
  for (const file of migrations) {
    const checksum = createHash('sha256').update(file.text).digest('hex');
    const { rows: [existing] } = await db.query('select checksum from ael_test_meta.migrations where name = $1', [file.name]);
    if (existing) {
      if (existing.checksum !== checksum) throw new Error(`Applied migration changed: ${file.name}`);
      continue;
    }
    await db.transaction(async (tx) => {
      await tx.exec(file.text);
      await tx.query('insert into ael_test_meta.migrations values ($1, $2)', [file.name, checksum]);
    });
    applied += 1;
  }
  return { applied, total: migrations.length };
}

export async function getColumnTypes(db, tables = TABLE_ORDER) {
  const { rows } = await db.query(`
    select table_name, column_name, data_type, udt_name
    from information_schema.columns
    where table_schema = 'public'
    order by table_name, ordinal_position
  `);
  const map = new Map();
  for (const table of tables) map.set(table, new Map());
  for (const r of rows) {
    if (!map.has(r.table_name)) continue;
    map.get(r.table_name).set(r.column_name, { dataType: r.data_type, udtName: r.udt_name });
  }
  return map;
}

function normalizeParam(value, colInfo) {
  if (value === undefined) return null;
  if (value === null) return null;
  if (colInfo?.dataType === 'jsonb' || colInfo?.dataType === 'json') return JSON.stringify(value);
  if (colInfo?.dataType === 'ARRAY') return Array.isArray(value) ? value : [];
  return value;
}

/**
 * @param {any} db
 * @param {string} table
 * @param {Record<string, unknown>[]} rows
 * @param {{ columnTypes?: Map<string, Map<string, string>> | null, conflictCols?: string[] | null }} [options]
 */
export async function upsertRows(db, table, rows, { columnTypes = null, conflictCols = null } = {}) {
  const attempted = rows?.length ?? 0;
  if (!rows || rows.length === 0) {
    return { table, attempted: 0, inserted: 0, updated: 0, unchanged: 0, rejected: 0 };
  }
  const cols = [];
  const seen = new Set();
  for (const row of rows) for (const k of Object.keys(row)) if (!seen.has(k)) { seen.add(k); cols.push(k); }
  const pk = conflictCols ?? PK_COLUMNS[table] ?? ['id'];
  const info = columnTypes?.get(table);
  const maxRows = Math.max(1, Math.floor(25000 / (cols.length + 1)));
  let inserted = 0;
  let updated = 0;
  let rejected = 0;
  for (let offset = 0; offset < rows.length; offset += maxRows) {
    const batch = rows.slice(offset, offset + maxRows);
    const params = [];
    const placeholders = [];
    for (const row of batch) {
      if (!row || typeof row !== 'object') {
        rejected += 1;
        continue;
      }
      const ph = cols.map((col) => {
        params.push(normalizeParam(row[col], info?.get(col)));
        return `$${params.length}`;
      });
      placeholders.push(`(${ph.join(', ')})`);
    }
    if (placeholders.length === 0) continue;
    const colSql = cols.map((c) => `"${c}"`).join(', ');
    const updateCols = cols.filter((c) => !pk.includes(c));
    const conflictSql = updateCols.length
      ? `do update set ${updateCols.map((c) => `"${c}" = excluded."${c}"`).join(', ')} ` +
        `where (${cols.map((c) => `"${table}"."${c}"`).join(', ')}) is distinct from ` +
        `(${cols.map((c) => `excluded."${c}"`).join(', ')})`
      : 'do nothing';
    const result = await db.query(
      `insert into "${table}" (${colSql}) values ${placeholders.join(', ')} ` +
        `on conflict (${pk.map((c) => `"${c}"`).join(', ')}) ${conflictSql} ` +
        'returning (xmax = 0) as inserted',
      params,
    );
    for (const row of result.rows ?? []) {
      if (row.inserted) inserted += 1;
      else updated += 1;
    }
  }
  return {
    table,
    attempted,
    inserted,
    updated,
    unchanged: attempted - inserted - updated - rejected,
    rejected,
  };
}

/**
 * حذف تراکنشی ردیف‌های stale پایپ‌لاین با آرشیو قابل‌بازیابی.
 * برای question_appearances فقط ردیف‌های مدل canonical (canonical_question_id not null)
 * مدیریت می‌شوند تا ردیف‌های قدیمی question_id دست‌نخورده بمانند.
 */
/**
 * @param {any} db
 * @param {string} table
 * @param {Record<string, unknown>[]} incomingRows
 * @param {string} runId
 * @param {{ columnTypes?: Map<string, Map<string, string>> | null, conflictCols?: string[] | null, scopeWhere?: string | null }} [options]
 */
export async function archiveStaleRows(db, table, incomingRows, runId, { columnTypes = null, conflictCols = null, scopeWhere = null } = {}) {
  const pk = conflictCols ?? PK_COLUMNS[table] ?? ['id'];
  const rowKeyOf = (row) => JSON.stringify(pk.map((c) => row[c] ?? null));
  const incomingKeys = new Set((incomingRows ?? []).map(rowKeyOf));
  const selectCols = pk.map((c) => `"${c}"`).join(', ');
  const scope = scopeWhere ? ` where ${scopeWhere}` : '';
  const { rows: existing } = await db.query(
    `select ${selectCols}, to_jsonb(t) as __row from "${table}" t${scope}`,
  );
  const stale = existing.filter((row) => !incomingKeys.has(rowKeyOf(row)));
  if (stale.length === 0) return 0;
  const maxRows = 500;
  for (let offset = 0; offset < stale.length; offset += maxRows) {
    const batch = stale.slice(offset, offset + maxRows);
    const params = [];
    const tuples = batch.map((row) => {
      const ph = pk.map((c) => {
        params.push(row[c]);
        return `$${params.length}`;
      });
      return `(${ph.join(', ')})`;
    });
    await db.query(
      `delete from "${table}" where (${selectCols}) in (${tuples.join(', ')})${scope.replace(' where ', ' and ')}`,
      params,
    );
    const archiveRows = batch.map((row) => ({
      run_id: runId,
      table_name: table,
      row_key: rowKeyOf(row),
      row_data: row.__row,
    }));
    await upsertRows(db, 'exam_content_stale_archive', archiveRows, {
      columnTypes,
      conflictCols: ['run_id', 'table_name', 'row_key'],
    });
  }
  return stale.length;
}

export async function tableCounts(db, tables = TABLE_ORDER) {
  const out = {};
  for (const t of tables) {
    const { rows: [r] } = await db.query(`select count(*)::int as count from "${t}"`);
    out[t] = r.count;
  }
  return out;
}

export async function tablePrimaryKeys(db, tables = EXPORT_TABLES) {
  const out = {};
  for (const t of tables) {
    const { rows } = await db.query(`
      select a.attname as column_name
      from pg_index i
      join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
      where i.indrelid = $1::regclass and i.indisprimary
      order by array_position(i.indkey, a.attnum)
    `, [`public."${t}"`]);
    out[t] = rows.map((r) => r.column_name);
  }
  return out;
}

export async function getNonTimestampColumns(db, table) {
  const { rows } = await db.query(`
    select column_name, data_type
    from information_schema.columns
    where table_schema = 'public' and table_name = $1
    order by ordinal_position
  `, [table]);
  return rows.filter((r) => !['timestamp without time zone', 'timestamp with time zone'].includes(r.data_type)).map((r) => r.column_name);
}
