#!/usr/bin/env node
/**
 * مرحلهٔ ۳ — بارگذاری idempotent مجموعه‌دادهٔ canonical در PostgreSQL (PGlite).
 * اجرا: node --import tsx scripts/ingestion/load-exam-content.mjs [--reset]
 * --reset فقط روی دیتابیس محلی/آزمایشی مجاز است و در برابر محیط production
 * یا URL دیتابیس راه دور fail-closed عمل می‌کند.
 */
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { buildExamDataset } from './exam-dataset.mjs';
import {
  applyAllMigrations, archiveStaleRows, getColumnTypes, openExamDb, PK_COLUMNS, TABLE_ORDER,
  tableCounts, upsertRows,
} from './exam-db.mjs';
import { abs, EXAM_DB_PATH, stableStringify } from './exam-consolidation-common.mjs';

const RESET_SCOPE = {
  question_appearances: 'canonical_question_id is not null',
};

function assertResetAllowed(dbPath) {
  const nodeEnv = String(process.env.NODE_ENV ?? '').toLowerCase();
  const remoteUrl = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || process.env.POSTGRES_URL || process.env.PGHOST;
  const normalized = String(dbPath).replace(/\\/g, '/');
  const localOnly =
    normalized === EXAM_DB_PATH ||
    normalized.startsWith('.ael-work/') ||
    normalized.startsWith('tmp/') ||
    normalized.includes('/tmp/') ||
    normalized.startsWith('data/test-');
  if (nodeEnv === 'production' || nodeEnv === 'prod' || remoteUrl || !localOnly) {
    throw new Error(
      'RESET_REFUSED: --reset فقط برای دیتابیس محلی/آزمایشی مجاز است ' +
        `(NODE_ENV=${nodeEnv || 'unset'}, remoteUrl=${Boolean(remoteUrl)}, path=${normalized})`,
    );
  }
}

async function main() {
  const reset = process.argv.includes('--reset');
  const dbPath = process.env.EXAM_DB_PATH || EXAM_DB_PATH;
  if (reset) assertResetAllowed(dbPath);
  const t0 = performance.now();
  const wallStart = Date.now();
  const dataset = await buildExamDataset();
  const tBuild = performance.now();

  const db = await openExamDb(dbPath);
  try {
    const migrations = await applyAllMigrations(db);
    const columnTypes = await getColumnTypes(db, [
      ...TABLE_ORDER, 'exam_ingestion_runs', 'exam_ingestion_events', 'exam_content_stale_archive',
    ]);
    const counts = {};
    const upsertStats = {};
    const staleArchived = {};
    const runId = `run.${new Date(wallStart).toISOString().replace(/[:.]/g, '-')}.${randomUUID().slice(0, 8)}`;

    await db.transaction(async (tx) => {
      if (reset) {
        await tx.exec(`truncate table ${TABLE_ORDER.slice().reverse().map((t) => `"${t}"`).join(', ')} cascade`);
      }
      await upsertRows(tx, 'exam_ingestion_runs', [{
        id: runId, pipeline_version: 'exam-content-pipeline@1.2.0', mode: reset ? 'reset_load' : 'load',
        status: 'running', started_at: new Date(wallStart).toISOString(), finished_at: null,
        input_counts: {}, output_counts: {}, errors: [],
      }], { columnTypes, conflictCols: ['id'] });

      for (const table of TABLE_ORDER) {
        const rows = table === 'exam_families' ? dedupeBy(mergeExamFamilies(dataset.rows.exam_families), 'code') : dataset.rows[table] ?? [];
        staleArchived[table] = await archiveStaleRows(tx, table, rows, runId, {
          columnTypes, conflictCols: PK_COLUMNS[table], scopeWhere: RESET_SCOPE[table] ?? null,
        });
        upsertStats[table] = await upsertRows(tx, table, rows, { columnTypes, conflictCols: PK_COLUMNS[table] });
        counts[table] = await tableCounts(tx, [table]).then((c) => c[table]);
      }

      await upsertRows(tx, 'exam_ingestion_runs', [{
        id: runId, pipeline_version: 'exam-content-pipeline@1.2.0', mode: reset ? 'reset_load' : 'load',
        status: 'completed', started_at: new Date(wallStart).toISOString(), finished_at: new Date().toISOString(),
        input_counts: {
          manifestFiles: dataset.manifestSummary?.totalFiles ?? null,
          questionBanks: dataset.counts.canonical_questions,
          placements: dataset.counts.placementTotal,
          docxDocuments: dataset.counts.docxDocuments ?? null,
        },
        output_counts: { ...counts, staleArchived },
        errors: [],
      }], { columnTypes, conflictCols: ['id'] });
      const events = [
        ['manifest', `Logical Sources: ${dataset.counts.logical_sources}`],
        ['questions', `Canonical Questions: ${dataset.counts.canonical_questions} / Appearances: ${dataset.counts.question_appearances}`],
        ['topics', `Topics: ${dataset.counts.topics} / QuestionTopics: ${dataset.counts.question_topics}`],
        ['flashcards', `Flashcards: ${dataset.counts.flashcards} / FlashcardTopics: ${dataset.counts.flashcard_topics}`],
        ['quality', `DataQualityIssues: ${dataset.counts.data_quality_issues}`],
        ['stale', `Stale rows archived: ${Object.values(staleArchived).reduce((a, b) => a + b, 0)}`],
      ].map(([stage, message], index) => ({
        id: `${runId}.evt.${String(index + 1).padStart(2, '0')}`,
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
      schemaVersion: '1.2.0',
      generatedAt: new Date().toISOString(),
      runId,
      database: dbPath,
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
        docxDocuments: dataset.counts.docxDocuments ?? null,
      },
      loadedCounts: dbCounts,
      datasetCounts: dataset.counts,
      upsertStats,
      staleArchived,
      reconciliation: {
        ok: Object.keys(mismatches).length === 0,
        mismatches,
        staleRowsArchived: Object.values(staleArchived).reduce((a, b) => a + b, 0),
      },
      notes: {
        duplicateBankIds: dataset.counts.duplicateBankIds ?? 0,
        unplacedQuestions: dataset.counts.unplacedQuestions ?? 0,
        reset,
      },
    };
    await mkdir(abs('data/manifests'), { recursive: true });
    await writeFile(abs('data/manifests/ingest-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    console.log(stableStringify({ runId, timingsMs: report.timingsMs, reconciliation: report.reconciliation, loadedCounts: report.loadedCounts }));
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
  console.error(String(error?.message ?? error));
  process.exit(1);
});
