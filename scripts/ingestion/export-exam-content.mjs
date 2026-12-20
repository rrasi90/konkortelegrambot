#!/usr/bin/env node
/**
 * مرحلهٔ ۴ — تولید خروجی قطعی و فشرده .jsonl.zst از PostgreSQL.
 * خروجی‌ها snapshot تولیدی هستند و هرگز دستی ویرایش نمی‌شوند.
 * اجرا: node scripts/ingestion/export-exam-content.mjs
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { zstdCompressSync } from 'node:zlib';
import {
  EXPORT_TABLES, getColumnTypes, getNonTimestampColumns, openExamDb, tableCounts, tablePrimaryKeys,
} from './exam-db.mjs';
import {
  abs, EXAM_DB_PATH, EXPORT_MANIFEST_PATH, EXPORT_PATH, sha256Buffer, stableStringify,
} from './exam-consolidation-common.mjs';

export async function exportFromDb(db) {
  const started = performance.now();
  const columnTypes = await getColumnTypes(db, EXPORT_TABLES);
  const pks = await tablePrimaryKeys(db, EXPORT_TABLES);
  const records = [];
  const counts = {};
  const rowsByTable = {};
  for (const table of EXPORT_TABLES) {
    const cols = await getNonTimestampColumns(db, table);
    const orderCols = (pks[table]?.length ? pks[table] : cols.slice(0, 2)).filter((c) => cols.includes(c));
    const orderSql = orderCols.map((c) => `"${c}"`).join(', ');
    const { rows } = await db.query(`select ${cols.map((c) => `"${c}"`).join(', ')} from "${table}"${orderSql ? ` order by ${orderSql}` : ''}`);
    rowsByTable[table] = rows;
    counts[table] = rows.length;
    for (const row of rows) records.push({ table, data: row });
  }
  const header = {
    __type: 'header', format: 'ael-exam-content-jsonl', schema_version: '1.0.0',
    encoding: 'utf-8', ordering: 'table-declared-order-then-primary-key',
  };
  const lines = [stableStringify(header)];
  for (const rec of records) lines.push(stableStringify({ __type: 'record', table: rec.table, data: rec.data }));
  const jsonlBuffer = Buffer.from(`${lines.join('\n')}\n`, 'utf8');
  const fingerprint = sha256Buffer(jsonlBuffer);
  const compressed = zstdCompressSync(jsonlBuffer);
  const compressedSha = sha256Buffer(compressed);
  const finished = performance.now();
  return {
    jsonlBuffer,
    compressed,
    fingerprint,
    compressedSha,
    counts,
    rowsByTable,
    columnTypes,
    totalRecords: records.length,
    timingsMs: { export: Math.round(finished - started) },
  };
}

export async function runExport({ write = true } = {}) {
  const db = await openExamDb(EXAM_DB_PATH);
  try {
    const result = await exportFromDb(db);
    const { rows: [dbInfo] } = await db.query('select version() as version, current_database() as database');
    let dbSizeBytes = null;
    try {
      const { rows: [size] } = await db.query('select pg_database_size(current_database())::bigint as size');
      dbSizeBytes = Number(size.size);
    } catch { /* optional */ }
    const manifest = {
      schemaVersion: '1.0.0',
      format: 'JSONL + Zstandard (jsonl.zst)',
      encoding: 'utf-8',
      generated_at: new Date().toISOString(),
      export_version: 'exam-content-export@1.0.0',
      generator: 'scripts/ingestion/export-exam-content.mjs',
      source_database: { engine: dbInfo.version, database: dbInfo.database, storage: EXAM_DB_PATH, schema_migration: '0036_exam_content_consolidation.sql' },
      artifact: {
        path: EXPORT_PATH,
        compression: 'zstd',
        sha256_compressed: result.compressedSha,
        bytes_compressed: result.compressed.length,
        sha256_uncompressed_jsonl: result.fingerprint,
        bytes_uncompressed_jsonl: result.jsonlBuffer.length,
      },
      dataset_fingerprint: result.fingerprint,
      schema_version: 'exam-content-1.0.0',
      total_records: result.totalRecords,
      counts: result.counts,
      table_order: EXPORT_TABLES,
      excluded_operational_tables: ['exam_ingestion_runs', 'exam_ingestion_events'],
      exclusion_note: 'جدول‌های اجرای ingest و ستون‌های timestamp برای قطعیت بایت‌به‌بایت حذف شده‌اند؛ manifest تاریخ تولید را نگه می‌دارد.',
      db_size_bytes: dbSizeBytes,
      timings_ms: result.timingsMs,
    };
    if (write) {
      await mkdir(abs('data/exports'), { recursive: true });
      await writeFile(abs(EXPORT_PATH), result.compressed);
      await writeFile(abs(EXPORT_MANIFEST_PATH), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    }
    return { manifest, result };
  } finally {
    await db.close();
  }
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('export-exam-content.mjs')) {
  runExport().then(({ manifest }) => {
    console.log(stableStringify({
      total_records: manifest.total_records,
      bytes_uncompressed_jsonl: manifest.artifact.bytes_uncompressed_jsonl,
      bytes_compressed: manifest.artifact.bytes_compressed,
      dataset_fingerprint: manifest.dataset_fingerprint,
      timings_ms: manifest.timings_ms,
    }));
  }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
