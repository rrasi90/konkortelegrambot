/**
 * AUDIT-DERIVED-01 — سیاست کلید مشتق (استنتاج کور دوپاس با بازبینی متخصص).
 *
 * این تست‌ها سیاست را در چهار نقطه قفل می‌کنند:
 *   ۱) قرارداد: `derived_verified` وضعیت جدا از کلید رسمی است.
 *   ۲) موتور صلاحیت: در آزمون رسمی و کوییز شبانه مسدود و در تمرین با هشدار صریح مجاز است.
 *   ۳) قیف نسخهٔ ۲: دروازهٔ کلید فقط با کلید رسمی منطبق یا `derived_verified` با بازبینی ثبت‌شدهٔ متخصص
 *      سبز می‌شود؛ ردیف موقت، نیازمند بازبینی و بی‌پاسخ قرمز می‌ماند و سؤال معیوب مستند از سنجش خارج می‌شود.
 *   ۴) ممیزی آمادگی و دفتر شاهد: پاسخ استنتاجی هرگز برچسب official نمی‌گیرد و تا ثبت
 *      بازبینی متخصص در انتظار می‌ماند؛ کلیدهای استنتاجی گردشگری به دفتر مشترک وصل‌اند.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { QUESTION_KEY_STATUSES } from '@ael/contracts';
import { evaluateQuestionEligibility, factsFromQuestion } from '@ael/engine';
import type { Question } from '@ael/contracts';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const readJson = (rel: string) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'));

/* ------------------------------------------------------------------ ۱) قرارداد */
describe('قرارداد وضعیت کلید مشتق', () => {
  it('derived_verified یک وضعیت صریح و جدا از verified است', () => {
    expect(QUESTION_KEY_STATUSES).toContain('derived_verified');
    expect(QUESTION_KEY_STATUSES).toContain('verified');
    expect(QUESTION_KEY_STATUSES.filter((status) => status === 'derived_verified')).toHaveLength(1);
    expect('derived_verified').not.toBe('verified');
  });
});

/* ------------------------------------------------------------------ ۲) موتور */
describe('موتور صلاحیت با کلید مشتق تأییدشده', () => {
  const profile = {
    profileVersion: 'profile-v1|master|1405|',
    examLevel: 'master' as const,
    examYear: 1405,
    allowedExamYears: [1405],
  };
  const question = (overrides: Partial<Question> = {}): Question => ({
    id: 'q.derived.1',
    nodeId: 'mb.structure',
    examYear: 1405,
    examLevel: 'master',
    contentOrigin: 'official_booklet',
    text: 'سؤال نمونه',
    options: ['الف', 'ب', 'ج', 'د'],
    correctOption: 1,
    itemVersion: '1',
    verificationStatus: 'verified',
    keyStatus: 'derived_verified',
    ...overrides,
  });

  it('در تمرین با هشدار صریح مجاز است و هشدار کلید تأییدنشده نمی‌گیرد', () => {
    const result = evaluateQuestionEligibility(factsFromQuestion(question()), profile, { activity: 'practice' });
    expect(result.decision).toBe('allowed');
    expect(result.warnings).toContain('answer_key_derived_verified');
    expect(result.warnings).not.toContain('answer_key_unverified');
  });

  it('در آزمون رسمی و کوییز شبانه مانند کلید تأییدنشده مسدود است', () => {
    for (const activity of ['official_exam', 'night_quiz'] as const) {
      const result = evaluateQuestionEligibility(factsFromQuestion(question()), profile, { activity });
      expect(result.decision, activity).toBe('excluded');
      expect(result.reasonCodes, activity).toContain('answer_key_unverified');
    }
  });

  it('کلید رسمی verified همچنان در آزمون رسمی مجاز است', () => {
    const result = evaluateQuestionEligibility(factsFromQuestion(question({ keyStatus: 'verified' })), profile, {
      activity: 'official_exam',
    });
    expect(result.decision).toBe('allowed');
  });

  it('اثر انگشت واقعیت‌ها بین کلید رسمی و کلید مشتق متفاوت است', () => {
    const verified = factsFromQuestion(question({ keyStatus: 'verified' }));
    const derived = factsFromQuestion(question({ keyStatus: 'derived_verified' }));
    expect(derived.factsRevision).not.toBe(verified.factsRevision);
  });
});

/* ------------------------------------------------------------- ۳) قیف نسخهٔ ۲ */
type FixtureQuestion = {
  id: string;
  status: string;
  option: number | null;
  basis: string;
  keyStatus: string;
};

function writeJsonl(file: string, rows: unknown[]): void {
  writeFileSync(file, rows.length ? `${rows.map((row) => JSON.stringify(row)).join('\n')}\n` : '');
}

function buildFunnelFixture(questions: FixtureQuestion[]) {
  const dir = mkdtempSync(join(tmpdir(), 'ael-funnel-'));
  const staging = join(dir, 'staging');
  mkdirSync(join(staging, 'stage1'), { recursive: true });
  mkdirSync(join(staging, 'stage2'), { recursive: true });
  mkdirSync(join(staging, 'stage3'), { recursive: true });

  writeFileSync(
    join(staging, 'stage1/taxonomy.json'),
    JSON.stringify({
      courses: [
        {
          course_id: 'course.demo',
          section_id: 'demo',
          title: 'درس آزمایشی',
          topics: [{ topic_id: 'demo.t1', title: 'مبحث یک', question_count: questions.length }],
        },
      ],
    }),
  );
  writeJsonl(
    join(staging, 'stage1/occurrences.jsonl'),
    questions.map((q, index) => ({
      course_id: 'course.demo',
      canonical_question_id: q.id,
      field_code: '1142',
      booklet_code: 'B1',
      printed_question_number: index + 1,
      rights_status: 'pending_review',
    })),
  );
  writeJsonl(
    join(staging, 'stage1/question-topics.jsonl'),
    questions.map((q) => ({
      question_id: q.id,
      course_id: 'course.demo',
      topic_id: 'demo.t1',
      assignment_method: 'keyword_rule_classification',
      assignment_confidence: 0.9,
    })),
  );
  writeJsonl(join(staging, 'stage1/flashcards.jsonl'), []);
  writeJsonl(
    join(staging, 'stage2/explanations.jsonl'),
    questions.map((q) => ({
      question_id: q.id,
      adjudication_status: q.status,
      final_answer: { option_id: q.option, basis: q.basis, official_key_status: q.keyStatus },
      reasoning_steps: [],
      option_rationales: [1, 2, 3, 4].map((optionId) => ({
        option_id: optionId,
        classification: q.option == null ? 'unresolved' : optionId === q.option ? 'supported' : 'contradicted',
        rationale: 'دلیل کوتاه',
      })),
      exam_takeaway: '',
      short_rationale: '',
      rights_status: 'pending_review',
      review_required: false,
    })),
  );
  writeFileSync(join(staging, 'stage2/explanation-source-gaps.json'), JSON.stringify({ items: [] }));
  writeJsonl(join(staging, 'stage3/stories.jsonl'), []);
  return { dir, staging };
}

function runFunnel(
  fixture: { dir: string; staging: string },
  ledgerItems: unknown[],
): { g1: any; report: any } {
  const ledgerPath = join(fixture.dir, `ledger-${Math.random().toString(36).slice(2)}.json`);
  const outPath = join(fixture.dir, `out-${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(ledgerPath, JSON.stringify({ schema_version: 1, items: ledgerItems }));
  const run = spawnSync(
    'node',
    [
      'scripts/audit/lesson-funnel.mjs',
      '--staging',
      fixture.staging,
      '--out',
      outPath,
      '--expert-ledger',
      ledgerPath,
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  expect(run.status, run.stderr).toBe(0);
  const report = JSON.parse(readFileSync(outPath, 'utf8'));
  return { g1: report.courses[0].gates.G1_answer_key, report };
}

const confirmed = (questionId: string, overrides: Record<string, unknown> = {}) => ({
  question_id: questionId,
  decision: 'confirmed',
  reviewer: 'متخصص آزمایشی',
  reviewed_at: '2026-12-26',
  ...overrides,
});

describe('قیف آمادگی نسخهٔ ۲ و دروازهٔ کلید', () => {
  const baseQuestions: FixtureQuestion[] = [
    { id: 'q.k1405.1', status: 'official', option: 2, basis: 'official_key', keyStatus: 'matched' },
    { id: 'q.k1405.2', status: 'derived_verified', option: 3, basis: 'provisional_analysis', keyStatus: 'missing' },
    { id: 'q.k1405.3', status: 'derived_verified', option: 1, basis: 'provisional_analysis', keyStatus: 'missing' },
  ];

  it('بدون بازبینی متخصص، derived_verified دروازه را قرمز نگه می‌دارد', () => {
    const fixture = buildFunnelFixture(baseQuestions);
    try {
      const { g1 } = runFunnel(fixture, []);
      expect(g1.status).toBe('fail');
      expect(g1.metrics.official_matched).toBe(1);
      expect(g1.metrics.derived_verified).toBe(2);
      expect(g1.metrics.derived_verified_expert_confirmed).toBe(0);
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  it('بازبینی ناقص یا بدون نام و تاریخ کافی نیست', () => {
    const fixture = buildFunnelFixture(baseQuestions);
    try {
      const { g1 } = runFunnel(fixture, [
        confirmed('q.k1405.2'),
        confirmed('q.k1405.3', { reviewer: '  ' }),
        confirmed('q.k1405.2', { reviewed_at: '' }),
      ]);
      expect(g1.status).toBe('fail');
      expect(g1.metrics.derived_verified_expert_confirmed).toBe(1);
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  it('با بازبینی ثبت‌شدهٔ همهٔ ردیف‌های استنتاجی، دروازهٔ کلید سبز می‌شود', () => {
    const fixture = buildFunnelFixture(baseQuestions);
    try {
      const { g1 } = runFunnel(fixture, [confirmed('q.k1405.2'), confirmed('q.k1405.3')]);
      expect(g1.status).toBe('pass');
      expect(g1.metrics.derived_verified_expert_confirmed).toBe(2);
      expect(g1.metrics.trusted_answerable_coverage_pct).toBe(100);
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  it('ردیف derived_needs_review حتی با بازبینی هم دروازه را قرمز نگه می‌دارد', () => {
    const fixture = buildFunnelFixture([
      baseQuestions[0],
      { id: 'q.k1405.4', status: 'derived_needs_review', option: 4, basis: 'provisional_analysis', keyStatus: 'missing' },
    ]);
    try {
      const { g1 } = runFunnel(fixture, [confirmed('q.k1405.4')]);
      expect(g1.status).toBe('fail');
      expect(g1.metrics.derived_needs_review).toBe(1);
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });

  it('سؤال معیوب مستند از سنجش خارج می‌شود و دروازه را قرمز نمی‌کند', () => {
    const fixture = buildFunnelFixture([
      baseQuestions[0],
      { id: 'q.k1405.5', status: 'no_correct_option', option: null, basis: 'unresolved', keyStatus: 'missing' },
    ]);
    try {
      const { g1 } = runFunnel(fixture, []);
      expect(g1.status).toBe('pass');
      expect(g1.metrics.documented_defective).toBe(1);
      expect(g1.metrics.missing_answer).toBe(0);
      expect(g1.metrics.trusted_answerable_coverage_pct).toBe(100);
    } finally {
      rmSync(fixture.dir, { recursive: true, force: true });
    }
  });
});

/* --------------------------------------------------- ۴) ممیزی آمادگی و دفتر شاهد */
describe('ممیزی آمادگی و دفتر کلید مشتق', () => {
  const full = readJson('content/audit/question-readiness.json') as {
    rows: Array<{
      questionId: string;
      answer: { concept: string; expertConfirmed?: boolean; issues: string[] };
      eligibility: { officialExam: string; officialExamReasons: string[] };
      releaseStatus: string;
      blockers: string[];
    }>;
  };
  const summary = readJson('content/audit/question-readiness-summary.json') as {
    derivedKeyReview: { confirmed: number; pending: number };
  };
  const derivedRows = full.rows.filter((row) => row.answer.concept === 'derived');

  it('هر ردیف derived فیلد expertConfirmed دارد و شمارش خلاصه با ردیف‌ها می‌خواند', () => {
    expect(derivedRows.length).toBeGreaterThan(0);
    for (const row of derivedRows) {
      expect(typeof row.answer.expertConfirmed, row.questionId).toBe('boolean');
    }
    const confirmedCount = derivedRows.filter((row) => row.answer.expertConfirmed === true).length;
    expect(summary.derivedKeyReview.confirmed).toBe(confirmedCount);
    expect(summary.derivedKeyReview.pending).toBe(derivedRows.length - confirmedCount);
  });

  it('پاسخ استنتاجی بدون بازبینی متخصص هرگز ready نیست و در انتظار می‌ماند', () => {
    for (const row of derivedRows) {
      if (row.answer.expertConfirmed === true) continue;
      expect(row.releaseStatus, row.questionId).not.toBe('ready');
      expect(row.blockers, row.questionId).toContain('derived_key_pending_expert_review');
    }
  });

  it('پاسخ استنتاجی با بازبینی متخصص هم در آزمون رسمی مسدود است', () => {
    for (const row of derivedRows) {
      if (row.answer.expertConfirmed !== true) continue;
      expect(row.eligibility.officialExam, row.questionId).toBe('excluded');
      expect(row.eligibility.officialExamReasons, row.questionId).toContain('answer_key_unverified');
    }
  });

  it('کلیدهای استنتاجی گردشگری به دفتر مشترک وصل‌اند و هیچ‌کدام official نیستند', () => {
    const server = readJson('apps/worker/src/data/exam-derived-keys.json') as {
      keys: Record<string, { correctOption: number; adjudicationStatus?: string; expertReviewed?: boolean }>;
    };
    const evidence = readJson('content/exam-key-evidence/derived-keys.json') as {
      keys: Record<string, { answerOption: number; adjudicationStatus?: string }>;
    };
    expect(Object.keys(server.keys).sort()).toEqual(Object.keys(evidence.keys).sort());

    const staged = readJson('content/exam-import-staging/phd-tourism-2170-20261220/stage2/derived-keys.json') as {
      keys: Array<{ question_id: string; answer: number; adjudication_status: string }>;
    };
    const explanations = readFileSync(
      join(repoRoot, 'content/exam-import-staging/phd-tourism-2170-20261220/stage2/explanations.jsonl'),
      'utf8',
    )
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line))
      .filter((row) => row.adjudication_status === 'independently_verified');

    for (const key of staged.keys) {
      const connected = server.keys[key.question_id];
      expect(connected, key.question_id).toBeTruthy();
      expect(connected!.correctOption, key.question_id).toBe(key.answer - 1);
      expect(connected!.adjudicationStatus, key.question_id).toBe(key.adjudication_status);
      expect(connected!.expertReviewed, key.question_id).toBe(false);
      expect(evidence.keys[key.question_id]?.answerOption, key.question_id).toBe(key.answer);
    }
    for (const row of explanations) {
      const connected = server.keys[row.question_id];
      expect(connected, row.question_id).toBeTruthy();
      expect(connected!.correctOption, row.question_id).toBe(Number(row.final_answer.option_id) - 1);
      expect(connected!.adjudicationStatus, row.question_id).toBe('independently_verified');
      expect(connected!.expertReviewed, row.question_id).toBe(false);
    }
    const tourismStatuses: Record<string, number> = {};
    for (const id of Object.keys(server.keys).filter((key) => key.startsWith('q.phd2170.'))) {
      const status = server.keys[id].adjudicationStatus ?? 'none';
      expect(['derived_verified', 'derived_needs_review', 'independently_verified']).toContain(status);
      tourismStatuses[status] = (tourismStatuses[status] ?? 0) + 1;
    }
    expect(tourismStatuses).toEqual({
      derived_verified: 662,
      derived_needs_review: 64,
      independently_verified: 20,
    });
  });

  it('دفتر بازبینی متخصص خالی است و هیچ بازبینی جعلی ثبت نشده', () => {
    const ledger = readJson('content/exam-key-evidence/expert-review-ledger.json') as {
      items: Array<{ decision?: string; reviewer?: string; reviewed_at?: string }>;
    };
    for (const item of ledger.items) {
      // اگر مالک بعداً ردیف ثبت کرد، ردیف باید هم‌زمان نام بازبین، تاریخ و تصمیم معتبر داشته باشد.
      expect(item.decision).toMatch(/^(confirmed|rejected)$/);
      expect(typeof item.reviewer).toBe('string');
      expect(String(item.reviewer).trim().length).toBeGreaterThan(0);
      expect(typeof item.reviewed_at).toBe('string');
      expect(String(item.reviewed_at).trim().length).toBeGreaterThan(0);
    }
  });
});

/* ------------------------------------------------------- ادعاهای گزارش و نمونه */
describe('ادعاهای گزارش اجرا', () => {
  it('نمونهٔ ۱۰٪ بازاریابی دیگر نشانهٔ official_label_without_match ندارد', () => {
    const sample = readJson('content/audit/marketing-10pct-sample.json') as {
      sample_question_flags: Record<string, number>;
    };
    expect(sample.sample_question_flags.official_label_without_match ?? 0).toBe(0);
  });

  it('قیف بازاریابی همان عدد گزارش را برای دروازهٔ کلید دارد', () => {
    const funnel = readJson('content/audit/lesson-funnel-status.json') as {
      courses: Array<{ section_id: string; gates: { G1_answer_key: { status: string; metrics: Record<string, number> } } }>;
    };
    const marketing = funnel.courses.find((course) => course.section_id === 'marketing');
    expect(marketing).toBeTruthy();
    const g1 = marketing!.gates.G1_answer_key;
    expect(g1.metrics.questions).toBe(446);
    expect(g1.metrics.official_matched).toBe(24);
    expect(g1.metrics.provisional).toBe(422);
    expect(g1.metrics.derived_verified_expert_confirmed).toBe(0);
    expect(g1.status).toBe('fail');
  });
});
