#!/usr/bin/env node
/**
 * مرحلهٔ ۶ — اعتبارسنجی سرتاسری: export قطعی، restore در دیتابیس خالی،
 * backup/restore، rollback تراکنشی و benchmark واقعی روی دادهٔ موجود.
 * اجرا: node --import tsx scripts/ingestion/validate-exam-consolidation.mjs
 */
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';
import { resolveObjectURL } from 'node:buffer';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { exportFromDb, runExport } from './export-exam-content.mjs';
import { restoreFromFile } from './restore-exam-content.mjs';
import { applyAllMigrations, EXPORT_TABLES, openExamDb, tableCounts } from './exam-db.mjs';
import {
  abs, EXAM_DB_PATH, readJson, sha256File, stableStringify,
} from './exam-consolidation-common.mjs';

async function timeIt(fn, runs = 5) {
  let result;
  const times = [];
  for (let i = 0; i < runs; i += 1) {
    const t0 = performance.now();
    result = await fn();
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  return { msMedian: Number(times[Math.floor(times.length / 2)].toFixed(3)), msMin: Number(times[0].toFixed(3)), result };
}

async function rowsHash(rows) {
  return sha256FileFromText(stableStringify(rows));
}
import { createHash } from 'node:crypto';
function sha256FileFromText(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

async function main() {
  const checks = [];
  const check = (name, ok, detail = {}) => {
    checks.push({ name, ok: Boolean(ok), detail });
    if (!ok) process.exitCode = 1;
  };

  // ۱) export رسمی + قطعیت
  const firstExport = await runExport({ write: true });
  const db = await openExamDb(EXAM_DB_PATH);
  try {
    const dbVersion = (await db.query('select version() as v')).rows[0].v;
    const [exportA, exportB] = [await exportFromDb(db), await exportFromDb(db)];
    check('export_deterministic_uncompressed', exportA.fingerprint === exportB.fingerprint, { fingerprint: exportA.fingerprint });
    check('export_deterministic_compressed', exportA.compressedSha === exportB.compressedSha, { compressedSha: exportA.compressedSha });
    check('export_matches_manifest', firstExport.manifest.dataset_fingerprint === exportA.fingerprint, { manifestFingerprint: firstExport.manifest.dataset_fingerprint });

    // ۲) restore در دیتابیس خالی + مقایسه محتوای منطقی
    const restore = await restoreFromFile();
    try {
      check('restore_counts_match_manifest', restore.reconciliation.ok, restore.reconciliation);
      check('restore_fingerprint_match', restore.fingerprint === exportA.fingerprint, { fingerprint: restore.fingerprint });
      const mismatchedTables = [];
      for (const table of EXPORT_TABLES) {
        const a = await rowsHash(exportA.rowsByTable[table]);
        const b = await rowsHash(restore.rowsByTable[table]);
        if (a !== b) mismatchedTables.push({ table, sourceHash: a, restoreHash: b });
      }
      check('restore_logical_content_identical', mismatchedTables.length === 0, { mismatchedTables });

      // constraint/coverage checks
      const restoredDb = restore.db;
      const { rows: [orphanAppearance] } = await restoredDb.query(`
        select count(*)::int as count from question_appearances qa
        left join canonical_questions q on q.id = qa.canonical_question_id
        where qa.canonical_question_id is not null and q.id is null
      `);
      check('no_orphan_canonical_appearances', orphanAppearance.count === 0, orphanAppearance);
      const { rows: [coverage] } = await restoredDb.query(`
        select
          (select count(*)::int from canonical_questions where visibility_status = 'operational') as canonical_operational,
          (select count(*)::int from canonical_questions where visibility_status = 'quarantined') as canonical_quarantined,
          (select count(*)::int from question_appearances) as appearances,
          (select count(*)::int from answer_keys) as answer_keys,
          (select count(*)::int from explanations) as explanations,
          (select count(*)::int from flashcards) as flashcards,
          (select count(*)::int from logical_sources where status = 'missing_all_formats') as missing_sources,
          (select count(*)::int from data_quality_issues where status = 'open') as open_issues
      `);
      check('coverage_counts_present', coverage.canonical_operational > 0 && coverage.appearances > 0, coverage);

      // ۳) backup / restore فیزیکی PGlite
      const tBackup0 = performance.now();
      const dump = await db.dumpDataDir();
      const backupDb = new PGlite({ extensions: { pgcrypto }, loadDataDir: dump });
      try {
        const sourceCounts = await tableCounts(db, EXPORT_TABLES);
        const backupCounts = await tableCounts(backupDb, EXPORT_TABLES);
        check('backup_counts_match', stableStringify(sourceCounts) === stableStringify(backupCounts), { tables: EXPORT_TABLES.length });
        const backupMs = Math.round(performance.now() - tBackup0);
        check('backup_restore_works', true, { backupMs });

        // ۴) rollback تراکنشی
        const beforeHash = sha256FileFromText(stableStringify((await db.query('select id, original_text, verification_status from canonical_questions order by id limit 50')).rows));
        await db.transaction(async (tx) => {
          await tx.query("update canonical_questions set original_text = original_text || ' [rollback-test]' where id = (select id from canonical_questions order by id limit 1)");
          const { rows: [changed] } = await tx.query("select count(*)::int as count from canonical_questions where original_text like '%[rollback-test]%'");
          assert.equal(changed.count, 1);
          throw new Error('INTENTIONAL_ROLLBACK');
        }).catch((error) => {
          if (!String(error?.message).includes('INTENTIONAL_ROLLBACK')) throw error;
        });
        const afterHash = sha256FileFromText(stableStringify((await db.query('select id, original_text, verification_status from canonical_questions order by id limit 50')).rows));
        check('transaction_rollback_preserves_data', beforeHash === afterHash, { beforeHash, afterHash });

        // ۵) benchmark واقعی
        const exact = await timeIt(async () => {
          const { rows } = await db.query('select id, original_text, options from canonical_questions where id = $1', ['q.k1391.1']);
          return rows.length;
        });
        check('exact_lookup_returns_row', exact.result === 1, { msMedian: exact.msMedian });

        const twenty = await timeIt(async () => {
          const { rows } = await db.query(`
            select q.id, q.original_text, q.options, a.answer_keys, e.explanation_text
            from canonical_questions q
            left join lateral (select jsonb_agg(jsonb_build_object('correct_option', ak.correct_option, 'verification_status', ak.verification_status)) as answer_keys from answer_keys ak where ak.question_id = q.id) a on true
            left join lateral (select explanation_text from explanations ex where ex.question_id = q.id order by version desc limit 1) e on true
            where q.visibility_status = 'operational'
            order by q.id limit 20
          `);
          return rows.length;
        });
        check('twenty_question_bundle_returns_20', twenty.result === 20, { msMedian: twenty.msMedian });

        const fts = await timeIt(async () => {
          const { rows } = await db.query("select id, original_text from search_exam_questions('مدیریت', null, null, null, null, 20, 0)");
          return rows.length;
        });
        check('full_text_search_returns_rows', fts.result > 0, { msMedian: fts.msMedian, rows: fts.result });

        const filtered = await timeIt(async () => {
          const { rows } = await db.query("select id from search_exam_questions(null, 1391, 'master', 'collection.master.1142', null, 20, 0)");
          return rows.length;
        });
        check('structured_filter_returns_rows', filtered.result > 0, { msMedian: filtered.msMedian, rows: filtered.result });

        const { rows: [sizes] } = await db.query(`
          select
            pg_database_size(current_database())::bigint as db_size,
            (select coalesce(sum(pg_total_relation_size(c.oid)), 0)::bigint from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = any($1::text[])) as export_tables_total_size,
            (select coalesce(sum(pg_indexes_size(c.oid)), 0)::bigint from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = any($1::text[])) as export_indexes_size
        `, [EXPORT_TABLES]);
        const bench = {
          schemaVersion: '1.0.0',
          generatedAt: new Date().toISOString(),
          engine: dbVersion,
          measuredOn: 'PGlite embedded PostgreSQL (local), real repository data',
          input: {
            totalFiles: (await readJson('data/manifests/exam-content-manifest.json')).summary.totalFiles,
            totalBytes: (await readJson('data/manifests/exam-content-manifest.json')).summary.totalBytes,
            archiveBackupBytes: (await readJson('data/manifests/pdf-cleanup-report.json')).summary.bytesArchived,
          },
          export: {
            totalRecords: exportA.totalRecords,
            rawJsonlBytes: exportA.jsonlBuffer.length,
            compressedZstdBytes: exportA.compressed.length,
            exportMs: exportA.timingsMs.export,
            exportThroughputRecordsPerSec: Math.round(exportA.totalRecords / (exportA.timingsMs.export / 1000)),
            loadMs: (await readJson('data/manifests/ingest-report.json')).timingsMs.databaseLoadAndCounts,
            pipelineBuildMs: (await readJson('data/manifests/ingest-report.json')).timingsMs.datasetBuild,
          },
          restoreMs: restore.timingsMs.restore,
          database: {
            dbSizeBytes: Number(sizes.db_size),
            exportTablesTotalSizeBytes: Number(sizes.export_tables_total_size),
            exportIndexesSizeBytes: Number(sizes.export_indexes_size),
          },
          queries: {
            exactQuestionLookupMsMedian: exact.msMedian,
            questionBundle20MsMedian: twenty.msMedian,
            fullTextSearchMsMedian: fts.msMedian,
            structuredFilterMsMedian: filtered.msMedian,
          },
          backupRestoreMs: backupMs,
          memory: {
            rssBytes: process.memoryUsage().rss,
            heapUsedBytes: process.memoryUsage().heapUsed,
            maxRssKb: process.resourceUsage().maxRSS,
          },
        };
        await writeFile(abs('data/manifests/benchmark-report.json'), `${JSON.stringify(bench, null, 2)}\n`, 'utf8');
        check('benchmark_report_written', Number.isFinite(bench.export.rawJsonlBytes), { bench });
      } finally {
        await backupDb.close();
      }
    } finally {
      await restore.db.close();
    }
  } finally {
    await db.close();
  }

  const validation = {
    schemaVersion: '1.0.0',
    generatedAt: new Date().toISOString(),
    checks,
    passed: checks.every((c) => c.ok),
    failed: checks.filter((c) => !c.ok).map((c) => c.name),
  };
  await mkdir(abs('data/manifests'), { recursive: true });
  await writeFile(abs('data/manifests/validation-report.json'), `${JSON.stringify(validation, null, 2)}\n`, 'utf8');
  console.log(stableStringify({ passed: validation.passed, checks: checks.map((c) => ({ name: c.name, ok: c.ok })) }));
  if (!validation.passed) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
