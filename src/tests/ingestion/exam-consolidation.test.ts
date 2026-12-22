import { describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, existsSync } from 'node:fs';
import {
  appearanceIdFor,
  deterministicUuid,
  isExcludedRepoPath,
} from '../../../scripts/ingestion/exam-consolidation-common.mjs';
import {
  applyAllMigrations,
  archiveStaleRows,
  getColumnTypes,
  openExamDb,
  upsertRows,
} from '../../../scripts/ingestion/exam-db.mjs';
import { buildExamDataset } from '../../../scripts/ingestion/exam-dataset.mjs';

const tempDbPath = `.ael-work/test-db/consolidation-${process.pid}.pglite`;

describe('exam consolidation pipeline — health checks', () => {
  it('exclusion فقط بر اساس مسیر نسبی کامل است و content/sources/manifests حذف نمی‌شود', () => {
    const exclude = ['data/manifests', 'data/exports', 'data/source-archive', 'uploads', '.ael-work'];
    expect(isExcludedRepoPath('content/sources/manifests/source.jsonl', exclude)).toBe(false);
    expect(isExcludedRepoPath('content/sources/exports/booklet.docx', exclude)).toBe(false);
    expect(isExcludedRepoPath('data/manifests/exam-content-manifest.json', exclude)).toBe(true);
    expect(isExcludedRepoPath('data/exports/exam-content.jsonl.zst', exclude)).toBe(true);
    expect(isExcludedRepoPath('uploads/user.docx', exclude)).toBe(true);
  });

  it('شناسهٔ appearance از هویت کامل حضور ساخته می‌شود و حضورهای مختلف یک سؤال یکی نمی‌شوند', () => {
    const base = {
      questionId: 'q.canonical.1',
      examSetCode: '2170',
      bookletControlCode: '134F',
      bookletQuestionNumber: 7,
      examEditionId: 'edition.doctorate.2170.1396',
    };
    const a = appearanceIdFor({ ...base, examYear: 1396 });
    const b = appearanceIdFor({ ...base, examYear: 1397, bookletControlCode: '134E' });
    const c = appearanceIdFor({ ...base, examYear: 1396 });
    expect(a).toBe(c);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('دیتاست canonical گردشگری ۲۱۷۰ را با appearanceهای یکتا و بدون کلید حدسی می‌سازد', async () => {
    const dataset = await buildExamDataset();
    const tourismQuestions = dataset.rows.canonical_questions.filter((q: { id: string }) => q.id.startsWith('q.phd2170.'));
    expect(tourismQuestions).toHaveLength(760);
    const tourismAppearances = dataset.rows.question_appearances.filter((a: { canonical_question_id: string }) =>
      String(a.canonical_question_id).startsWith('q.phd2170.'),
    );
    expect(tourismAppearances).toHaveLength(760);
    expect(new Set(dataset.rows.question_appearances.map((a: { id: string }) => a.id)).size).toBe(
      dataset.rows.question_appearances.length,
    );
    expect(new Set(tourismAppearances.map((a: { id: string }) => a.id)).size).toBe(760);
    expect(tourismQuestions.every((q: { correct_option: unknown }) => q.correct_option == null)).toBe(true);
    expect(dataset.rows.answer_keys.some((k: { question_id: string }) => String(k.question_id).startsWith('q.phd2170.'))).toBe(false);
    expect(dataset.rows.explanations.some((e: { question_id: string }) => String(e.question_id).startsWith('q.phd2170.'))).toBe(false);
    expect(existsSync('content/sources/manifests')).toBe(true);
  });

  it('دیتاست canonical مدیریت ۲۱۰۷ را با appearanceهای یکتا و بدون کلید حدسی می‌سازد', async () => {
    const dataset = await buildExamDataset();
    const questions2107 = dataset.rows.canonical_questions.filter((q: { id: string }) =>
      String(q.id).startsWith('q.phd2107.'),
    );
    expect(questions2107).toHaveLength(75);
    expect(questions2107.every((q: { correct_option: unknown }) => q.correct_option == null)).toBe(true);
    expect(questions2107.every((q: { answer_state: string }) => q.answer_state === 'missing')).toBe(true);
    expect(
      questions2107.every(
        (q: { metadata?: { examYear?: number; courseSectionId?: string } }) =>
          q.metadata?.examYear === 1395 &&
          ['math_stats', 'management_theories', 'islamic'].includes(String(q.metadata?.courseSectionId)),
      ),
    ).toBe(true);
    const appearances2107 = dataset.rows.question_appearances.filter((a: { canonical_question_id: string }) =>
      String(a.canonical_question_id).startsWith('q.phd2107.'),
    );
    expect(appearances2107).toHaveLength(75);
    expect(new Set(appearances2107.map((a: { id: string }) => a.id)).size).toBe(75);
    expect(
      appearances2107.every(
        (a: { exam_set_code?: string; booklet_control_code?: string }) =>
          a.exam_set_code === '2107' && a.booklet_control_code === '104D',
      ),
    ).toBe(true);
    expect(
      dataset.rows.answer_keys.some((k: { question_id: string }) =>
        String(k.question_id).startsWith('q.phd2107.'),
      ),
    ).toBe(false);
    expect(
      dataset.rows.explanations.some((e: { question_id: string }) =>
        String(e.question_id).startsWith('q.phd2107.'),
      ),
    ).toBe(false);
  });

  it('upsert شمارش دقیق می‌دهد، stale را آرشیو می‌کند و legacy appearance را حفظ می‌کند', async () => {
    const db = await openExamDb(null);
    try {
      await applyAllMigrations(db);
      const columnTypes = await getColumnTypes(db, [
        'canonical_questions', 'question_appearances', 'exam_ingestion_runs',
        'exam_ingestion_events', 'exam_content_stale_archive',
      ]);
      const q = {
        id: 'q.test.1', original_text: 'متن یک', normalized_text: 'متن یک',
        content_fingerprint: 'fp1', options: ['الف', 'ب'], answer_state: 'missing',
        visibility_status: 'operational', rights_status: 'owner_attested_permission',
        verification_status: 'provisional',
      };
      const first = await upsertRows(db, 'canonical_questions', [q], { columnTypes, conflictCols: ['id'] });
      expect(first).toMatchObject({ attempted: 1, inserted: 1, updated: 0, unchanged: 0, rejected: 0 });
      const second = await upsertRows(db, 'canonical_questions', [q], { columnTypes, conflictCols: ['id'] });
      expect(second).toMatchObject({ attempted: 1, inserted: 0, updated: 0, unchanged: 1, rejected: 0 });
      const changed = await upsertRows(db, 'canonical_questions', [{ ...q, original_text: 'متن دو', normalized_text: 'متن دو' }], { columnTypes, conflictCols: ['id'] });
      expect(changed).toMatchObject({ attempted: 1, inserted: 0, updated: 1, unchanged: 0, rejected: 0 });

      await upsertRows(db, 'exam_ingestion_runs', [{
        id: 'run.test.1', pipeline_version: 'test', mode: 'load', status: 'completed', input_counts: {}, output_counts: {}, errors: [],
      }], { columnTypes, conflictCols: ['id'] });

      const appA = {
        id: appearanceIdFor({ questionId: 'q.test.1', examYear: 1396, examSetCode: '2170', bookletControlCode: '134F', bookletQuestionNumber: 1 }),
        question_id: null, canonical_question_id: 'q.test.1', exam_year: 1396, exam_set_code: '2170',
        booklet_control_code: '134F', question_number: 1, collection_id: null, placement_status: 'single_lesson',
      };
      const appB = {
        ...appA,
        id: appearanceIdFor({ questionId: 'q.test.1', examYear: 1397, examSetCode: '2170', bookletControlCode: '134E', bookletQuestionNumber: 1 }),
        exam_year: 1397, booklet_control_code: '134E',
      };
      const apps = await upsertRows(db, 'question_appearances', [appA, appB], { columnTypes, conflictCols: ['id'] });
      expect(apps).toMatchObject({ attempted: 2, inserted: 2, updated: 0, unchanged: 0 });
      expect(appA.id).not.toBe(appB.id);
      const legacyId = deterministicUuid('test:legacy-appearance');
      await db.query(
        "insert into knowledge_nodes (id, track, course, chapter, topic) values ('legacy.node', 'business', 'bus', 'ch', 'topic') on conflict do nothing",
      );
      await db.query(
        "insert into questions (id, node_id, question_text, options, correct_option) values ('legacy-q', 'legacy.node', 'legacy text', '[]'::jsonb, 0)",
      );
      await db.query(
        "insert into question_appearances (id, question_id, canonical_question_id, exam_year) values ($1, 'legacy-q', null, 1396)",
        [legacyId],
      );

      const archived = await archiveStaleRows(db, 'question_appearances', [appA], 'run.test.1', {
        columnTypes, conflictCols: ['id'], scopeWhere: 'canonical_question_id is not null',
      });
      expect(archived).toBe(1);
      const { rows: remaining } = (await db.query('select id, canonical_question_id, question_id from question_appearances order by id')) as {
        rows: Array<{ id: string; canonical_question_id: string | null; question_id: string | null }>;
      };
      expect(remaining.map((r: { id: string }) => r.id).sort()).toEqual([appA.id, legacyId].sort());
      expect(remaining.some((r: { question_id: string | null }) => r.question_id === 'legacy-q')).toBe(true);
      const { rows: archivedRows } = (await db.query('select table_name, row_key from exam_content_stale_archive')) as {
        rows: Array<{ table_name: string; row_key: string }>;
      };
      expect(archivedRows).toHaveLength(1);
      expect(archivedRows[0].row_key).toContain(appB.id);
    } finally {
      await db.close();
    }
  }, 20000);

  it('search_exam_questions فقط محتوای publishable را برمی‌گرداند و metadata همان appearance فیلترشده است', async () => {
    const db = await openExamDb(null);
    try {
      await applyAllMigrations(db);
      const columnTypes = await getColumnTypes(db, ['canonical_questions', 'question_appearances', 'question_topics']);
      await upsertRows(db, 'canonical_questions', [
        {
          id: 'q.pub.1', original_text: 'سؤال منتشرشدنی مدیریت', normalized_text: 'سؤال منتشرشدنی مدیریت',
          content_fingerprint: 'fppub', options: [], answer_state: 'present',
          visibility_status: 'operational', rights_status: 'owner_attested_permission',
          verification_status: 'verified', explanation_text: 'توضیح محرمانه',
        },
        {
          id: 'q.pending.1', original_text: 'سؤال حقوق نامشخص', normalized_text: 'سؤال حقوق نامشخص',
          content_fingerprint: 'fppend', options: [], answer_state: 'missing',
          visibility_status: 'operational', rights_status: 'pending_review', verification_status: 'provisional',
        },
      ], { columnTypes, conflictCols: ['id'] });
      await upsertRows(db, 'question_appearances', [
        {
          id: deterministicUuid('test:app.pub.1396'), question_id: null, canonical_question_id: 'q.pub.1',
          exam_year: 1396, exam_level: 'doctorate', exam_set_code: '2170', booklet_control_code: '134F',
          question_number: 3, collection_id: null, placement_status: 'single_lesson', primary_lesson_id: 'lesson.a',
        },
        {
          id: deterministicUuid('test:app.pub.1397'), question_id: null, canonical_question_id: 'q.pub.1',
          exam_year: 1397, exam_level: 'doctorate', exam_set_code: '2170', booklet_control_code: '134E',
          question_number: 4, collection_id: null, placement_status: 'single_lesson', primary_lesson_id: 'lesson.b',
        },
      ], { columnTypes, conflictCols: ['id'] });

      const { rows: byYear } = (await db.query(
        "select * from search_exam_questions(null, 1397, null, null, null, 20, 0)",
      )) as { rows: Array<Record<string, unknown>> };
      expect(byYear).toHaveLength(1);
      expect(byYear[0].id).toBe('q.pub.1');
      expect(byYear[0].exam_year).toBe(1397);
      expect(byYear[0].booklet_code).toBe('134E');
      expect(byYear[0].question_number).toBe(4);
      expect(byYear[0].primary_topic_id).toBe('lesson.b');
      expect('explanation_text' in byYear[0]).toBe(false);

      const { rows: all } = (await db.query("select * from search_exam_questions(null, null, null, null, null, 20, 0)")) as {
        rows: Array<{ id: string }>;
      };
      expect(all.map((r) => r.id)).toEqual(['q.pub.1']);

      const { rows: rls } = (await db.query(
        "select relname, relrowsecurity from pg_class where relname in ('canonical_questions','answer_keys','question_appearances') order by relname",
      )) as { rows: Array<{ relname: string; relrowsecurity: boolean }> };
      expect(rls.every((r) => r.relrowsecurity)).toBe(true);
      const { rows: policies } = (await db.query(
        "select count(*)::int as count from pg_policies where tablename in ('canonical_questions','answer_keys','question_appearances')",
      )) as { rows: Array<{ count: number }> };
      expect(policies[0].count).toBe(0);
    } finally {
      await db.close();
    }
  }, 20000);

  it('--reset در محیط production fail-closed رد می‌شود', () => {
    const result = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/ingestion/load-exam-content.mjs', '--reset'], {
      cwd: process.cwd(),
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', EXAM_DB_PATH: `.ael-work/test-db/should-not-reset-${process.pid}.pglite` },
    });
    expect(result.status).not.toBe(0);
    expect(String(result.stderr)).toContain('RESET_REFUSED');
    expect(existsSync(tempDbPath)).toBe(false);
  });

  it('report واردسازی گردشگری با فایل‌های Word و شمارش‌ها reconcile است', () => {
    const report = JSON.parse(
      readFileSync('content/exam-import-staging/phd-tourism-2170-20261220/import-report.json', 'utf8'),
    );
    expect(report.totals).toMatchObject({
      documents: 10, declared: 760, parsed: 760, accepted: 760,
      rejected: 0, keyless: 760, keyed: 0, incomplete: 0, unmapped: 0,
    });
    const expected: Record<number, { control: string; count: number }> = {
      1396: { control: '134F', count: 80 }, 1397: { control: '134E', count: 80 },
      1398: { control: '533A', count: 80 }, 1399: { control: '133E', count: 80 },
      1400: { control: '333A', count: 80 }, 1401: { control: '133F', count: 80 },
      1402: { control: '333F', count: 70 }, 1403: { control: '623C', count: 70 },
      1404: { control: '823A', count: 70 }, 1405: { control: '623A', count: 70 },
    };
    for (const [year, info] of Object.entries(expected)) {
      const row = report.byYear.find((r: { year: number }) => r.year === Number(year));
      expect(row, year).toBeTruthy();
      expect(row.control).toBe(info.control);
      expect(row.declared).toBe(info.count);
      expect(row.parsed).toBe(info.count);
      expect(row.accepted).toBe(info.count);
      expect(row.rejected).toBe(0);
      expect(row.keyed).toBe(0);
      expect(row.keyless).toBe(info.count);
      expect(row.accepted + row.rejected + Number(row.quarantined ?? 0)).toBe(row.parsed);
      expect(row.sections.map((s: { lessonId: string | null }) => s.lessonId).filter(Boolean)).toHaveLength(3);
    }
    for (const source of report.sourceFiles) {
      const filePath = `konkor/phd/new/${source.sourceFile.split('/').pop()}`;
      expect(existsSync(filePath), filePath).toBe(true);
      const sha = createHash('sha256').update(readFileSync(filePath)).digest('hex');
      expect(sha).toBe(source.sha256);
      expect(source.identity.examSetCode).toBe('2170');
    }
  });

  it('report واردسازی مدیریت ۲۱۰۷ با فایل Word مالک و بخش‌های سه‌گانه reconcile است', () => {
    const report = JSON.parse(
      readFileSync('content/exam-import-staging/phd-2107-1395-20261221/import-report.json', 'utf8'),
    );
    expect(report.totals).toMatchObject({
      documents: 1, declared: 75, parsed: 75, accepted: 75,
      rejected: 0, keyless: 75, keyed: 0, incomplete: 0, unmapped: 0,
      duplicate_candidates: 0,
    });
    const row = report.byYear.find((r: { year: number }) => r.year === 1395);
    expect(row).toBeTruthy();
    expect(row.control).toBe('104D');
    expect(row.declared).toBe(75);
    expect(row.parsed).toBe(75);
    expect(row.accepted).toBe(75);
    expect(row.keyed).toBe(0);
    expect(row.keyless).toBe(75);
    expect(row.answerKey).toMatchObject({ state: 'missing', count: 0 });
    expect(row.sections).toEqual([
      { title: 'روش تحقیق و آمار', from: 1, to: 25, lessonId: 'lesson.phd2107.s1' },
      { title: 'مبانی سازمان و مدیریت', from: 26, to: 50, lessonId: 'lesson.phd2107.s2' },
      { title: 'اصول و مبانی مدیریت از دیدگاه اسلام', from: 51, to: 75, lessonId: 'lesson.phd2107.s3' },
    ]);
    expect(report.keylessQuestions).toHaveLength(75);
    expect(report.exceptions).toEqual([]);
    for (const source of report.sourceFiles) {
      const filePath = `konkor/phd/new/${source.sourceFile.split('/').pop()}`;
      expect(existsSync(filePath), filePath).toBe(true);
      const sha = createHash('sha256').update(readFileSync(filePath)).digest('hex');
      expect(sha).toBe(source.sha256);
      expect(source.identity.examSetCode).toBe('2107');
      expect(source.identity.examYear).toBe(1395);
      expect(source.identity.bookletControlCode).toBe('104D');
    }
  });
});
