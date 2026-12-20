#!/usr/bin/env node
/**
 * مرحلهٔ ۳ — بارگذاری idempotent مجموعه‌دادهٔ canonical در PostgreSQL (PGlite).
 * اجرا: node --import tsx scripts/ingestion/load-exam-content.mjs [--reset]
 * در حالت --reset فقط جدول‌های همین پایپ‌لاین خالی و سپس بارگذاری می‌شوند.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { buildExamDataset } from './exam-dataset.mjs';
import {
  applyAllMigrations, getColumnTypes, openExamDb, PK_COLUMNS, TABLE_ORDER, tableCounts, upsertRows,
} from './exam-db.mjs';
import { abs, EXAM_DB_PATH, stableStringify } from './exam-consolidation-common.mjs';

async function main() {
  const reset = process.argv.includes('--reset');
  const t0 = performance.now();
  const dataset = await buildExamDataset();
  const tBuild = performance.now();

  const db = await openExamDb(EXAM_DB_PATH);
  try {
    const migrations = await applyAllMigrations(db);
    const columnTypes = await getColumnTypes(db, [...TABLE_ORDER, 'exam_ingestion_runs', 'exam_ingestion_events']);
    const counts = {};
    await db.transaction(async (tx) => {
      if (reset) {
        await tx.exec(`truncate table ${TABLE_ORDER.slice().reverse().map((t) => `"${t}"`).join(', ')} cascade`);
      }
      for (const table of TABLE_ORDER) {
        const rows = table === 'exam_families' ? dedupeBy(mergeExamFamilies(dataset.rows.exam_families), 'code') : dataset.rows[table] ?? [];
        counts[table] = await upsertRows(tx, table, rows, { columnTypes, conflictCols: PK_COLUMNS[table] });
      }
      const runId = 'run.exam-content-snapshot';
      await upsertRows(tx, 'exam_ingestion_runs', [{
        id: runId, pipeline_version: 'exam-content-pipeline@1.0.0', mode: reset ? 'reset_load' : 'load',
        status: 'completed', started_at: new Date(t0).toISOString(), finished_at: new Date().toISOString(),
        input_counts: {
          manifestFiles: dataset.manifestSummary?.totalFiles ?? null,
          questionBanks: dataset.counts.canonical_questions,
          placements: dataset.counts.placementTotal,
          docxDocuments: 79,
        },
        output_counts: counts,
        errors: [],
      }], { columnTypes, conflictCols: ['id'] });
      const events = [
        ['manifest', `Logical Sources: ${dataset.counts.logical_sources}`],
        ['questions', `Canonical Questions: ${dataset.counts.canonical_questions} / Appearances: ${dataset.counts.question_appearances}`],
        ['topics', `Topics: ${dataset.counts.topics} / QuestionTopics: ${dataset.counts.question_topics}`],
        ['flashcards', `Flashcards: ${dataset.counts.flashcards} / FlashcardTopics: ${dataset.counts.flashcard_topics}`],
        ['quality', `DataQualityIssues: ${dataset.counts.data_quality_issues}`],
      ].map(([stage, message], index) => ({
        id: `evt.exam-content-snapshot.${String(index + 1).padStart(2, '0')}`,
        run_id: runId, stage, level: 'info', message, details: {},
      }));
      await upsertRows(tx, 'exam_ingestion_events', events, { columnTypes, conflictCols: ['id'] });
    });

    const dbCounts = await tableCounts(db, TABLE_ORDER);
    const mismatches = Object.fromEntries(Object.entries(dataset.counts)
      .filter(([k, v]) => typeof v === 'number' && TABLE_ORDER.includes(k) && dbCounts[k] !== v)
      .map(([k, v]) => [k, { expected: v, actual: dbCounts[k] }]));
    const tDone = performance.now();
    const report = {
      schemaVersion: '1.0.0',
      generatedAt: new Date().toISOString(),
      database: EXAM_DB_PATH,
      migrationsApplied: migrations.applied,
      migrationsTotal: migrations.total,
      timingsMs: {
        datasetBuild: Math.round(tBuild - t0),
        databaseLoadAndCounts: Math.round(tDone - tBuild),
        total: Math.round(tDone - t0),
      },
      inputCounts: {
        manifestFiles: dataset.manifestSummary?.totalFiles ?? null,
        totalBytes: dataset.manifestSummary?.totalBytes ?? null,
        bankQuestions: dataset.counts.canonical_questions,
        placementRecords: dataset.counts.placementTotal,
        flashcardsSource: dataset.counts.flashcards,
      },
      loadedCounts: dbCounts,
      datasetCounts: dataset.counts,
      reconciliation: { ok: Object.keys(mismatches).length === 0, mismatches },
      notes: {
        duplicateBankIds: dataset.counts.duplicateBankIds ?? 0,
        unplacedQuestions: dataset.counts.unplacedQuestions ?? 0,
      },
    };
    await mkdir(abs('data/manifests'), { recursive: true });
    await writeFile(abs('data/manifests/ingest-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(stableStringify({ timingsMs: report.timingsMs, reconciliation: report.reconciliation, loadedCounts: report.loadedCounts }));
    if (!report.reconciliation.ok) process.exitCode = 1;
  } finally {
    await db.close();
  }
}

function mergeExamFamilies(rows) {
  const map = new Map();
  for (const r of rows ?? []) if (r?.code && !map.has(r.code)) map.set(r.code, r);
  return [...map.values()];
}

function dedupeBy(rows, key) {
  const map = new Map();
  for (const r of rows) if (!map.has(r[key])) map.set(r[key], r);
  return [...map.values()];
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
