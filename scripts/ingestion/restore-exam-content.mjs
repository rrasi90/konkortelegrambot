#!/usr/bin/env node
/**
 * مرحلهٔ ۵ — بازسازی یک دیتابیس خالی از فایل .jsonl.zst و بررسی تطبیق.
 * اجرا: node --import tsx scripts/ingestion/restore-exam-content.mjs
 */
import { readFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { zstdDecompressSync } from 'node:zlib';
import {
  applyAllMigrations, EXPORT_TABLES, getColumnTypes, openExamDb, PK_COLUMNS, TABLE_ORDER,
  tableCounts, upsertRows,
} from './exam-db.mjs';
import {
  abs, EXPORT_MANIFEST_PATH, EXPORT_PATH, readJson, sha256Buffer, stableStringify,
} from './exam-consolidation-common.mjs';

export async function restoreFromFile({ dbPath = null, verifyManifest = true } = {}) {
  const started = performance.now();
  const manifest = verifyManifest ? await readJson(EXPORT_MANIFEST_PATH) : null;
  const compressed = await readFile(abs(EXPORT_PATH));
  if (manifest && sha256Buffer(compressed) !== manifest.artifact.sha256_compressed) {
    throw new Error('export compressed sha256 mismatch');
  }
  const raw = zstdDecompressSync(compressed);
  const fingerprint = sha256Buffer(raw);
  if (manifest && fingerprint !== manifest.dataset_fingerprint) {
    throw new Error('export dataset fingerprint mismatch');
  }
  const lines = raw.toString('utf8').split('\n').filter((l) => l.trim().length > 0);
  const header = JSON.parse(lines[0]);
  if (header.__type !== 'header' || header.format !== 'ael-exam-content-jsonl') {
    throw new Error('invalid export header');
  }
  const rowsByTable = Object.fromEntries(EXPORT_TABLES.map((t) => [t, []]));
  for (const line of lines.slice(1)) {
    const rec = JSON.parse(line);
    if (rec.__type !== 'record' || !rowsByTable[rec.table]) {
      throw new Error(`invalid record in export: ${line.slice(0, 120)}`);
    }
    rowsByTable[rec.table].push(rec.data);
  }
  const db = await openExamDb(dbPath);
  try {
    const migrations = await applyAllMigrations(db);
    const columnTypes = await getColumnTypes(db, [...TABLE_ORDER, 'exam_ingestion_runs', 'exam_ingestion_events']);
    await db.transaction(async (tx) => {
      for (const table of EXPORT_TABLES) {
        await upsertRows(tx, table, rowsByTable[table], { columnTypes, conflictCols: PK_COLUMNS[table] });
      }
    });
    const counts = await tableCounts(db, EXPORT_TABLES);
    const manifestCounts = manifest?.counts ?? null;
    const mismatches = manifestCounts
      ? Object.fromEntries(Object.entries(manifestCounts).filter(([table, count]) => counts[table] !== count))
      : {};
    const finished = performance.now();
    return {
      db, migrations, counts, rowsByTable, fingerprint, compressedBytes: compressed.length,
      uncompressedBytes: raw.length, totalRecords: lines.length - 1,
      reconciliation: { ok: Object.keys(mismatches).length === 0, mismatches },
      timingsMs: { restore: Math.round(finished - started) },
      manifest,
    };
  } catch (error) {
    await db.close();
    throw error;
  }
}

if (process.argv[1]?.endsWith('restore-exam-content.mjs')) {
  restoreFromFile().then(async (result) => {
    console.log(stableStringify({
      totalRecords: result.totalRecords,
      counts: result.counts,
      reconciliation: result.reconciliation,
      timingsMs: result.timingsMs,
      fingerprint: result.fingerprint,
    }));
    await result.db.close();
    if (!result.reconciliation.ok) process.exitCode = 1;
  }).catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
