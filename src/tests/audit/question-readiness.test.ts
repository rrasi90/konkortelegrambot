/**
 * AUDIT-RDY-01 — قرارداد خروجی ممیزی آمادگی سؤال.
 *
 * این تست روی داده‌های تولیدشده اجرا می‌شود و قواعدی را تضمین می‌کند که در
 * گزارش و release gate به آن‌ها استناد شده است: چهار مفهوم پاسخ یکی نمی‌شوند،
 * ردیف بدون شاهد «official» نیست، حقوق هرگز حدس زده نمی‌شود، orphan وارد
 * رجیستری نمی‌شود و ابزار deterministic است.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ELIGIBILITY_REASON_CODES } from '@ael/engine';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const readJson = (rel: string) =>
  JSON.parse(readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8'));

interface AuditRow {
  questionId: string;
  present: string[];
  record: { status: string; usagePolicy: string; lifecycleStatus: string | null } | null;
  source: { kind: string; grade: string; hasReference: boolean; hasLocator: boolean } | null;
  answer: {
    concept: 'official' | 'derived' | 'unverified' | 'unknown' | 'invalid';
    correctOption: number | null;
    optionCount: number | null;
    keyIndex: string;
    served: boolean;
    evidence: string[];
    issues: string[];
  };
  mapping: { nodeId: string | null; chapterMapStatus: string; issues: string[] };
  rights: { rightsStatus: string | null; decision: string };
  eligibility: {
    practice: string;
    practiceReasons: string[];
    officialExam: string;
    officialExamReasons: string[];
    clientBundle: string;
  };
  releaseStatus: 'ready' | 'pending_review' | 'blocked' | 'unknown';
  blockers: string[];
}

const full = readJson('content/audit/question-readiness.json') as {
  schema: string;
  rows: AuditRow[];
  orphanKeys: { key: string; id: string }[];
};
const summary = readJson('content/audit/question-readiness-summary.json') as {
  schema: string;
  totals: Record<string, number>;
  answerConcepts: Record<string, number>;
  releaseGate: {
    decision: string;
    gates: { id: string; measured: number; threshold: number; status: string }[];
  };
  routes: { failed: string[] };
  rightsVocabulary: { contract: string[]; observed: (string | null)[]; unrecognized: string[] };
  orphans: { total: number; entries: { key: string }[] };
};

const reasonCodeSet = new Set<string>(ELIGIBILITY_REASON_CODES);

describe('question readiness audit output', () => {
  it('یک ردیف برای هر شناسه دارد و مجموع با فهرست ردیف‌ها می‌خواند', () => {
    expect(full.schema).toBe('question-readiness-rows-v1');
    expect(summary.schema).toBe('question-readiness-audit-v1');
    expect(summary.totals.auditedQuestions).toBe(full.rows.length);
    const ids = full.rows.map((row) => row.questionId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('پنج مفهوم پاسخ را جدا نگه می‌دارد و official بدون شاهد نیست', () => {
    const concepts = new Set(['official', 'derived', 'unverified', 'unknown', 'invalid']);
    for (const row of full.rows) {
      expect(concepts.has(row.answer.concept)).toBe(true);
      if (row.answer.concept === 'official') {
        expect(row.answer.evidence.length).toBeGreaterThan(0);
        // شاهد فعلی «کلید رسمی» است؛ اگر خود رکورد منبع اولیه نداشته باشد،
        // ادعای official بودن پاسخ کافی نیست و باید صریحاً pending شود.
        if (row.source?.grade !== 'primary') {
          expect(row.blockers).toContain('official_answer_non_primary_source');
          expect(row.releaseStatus).not.toBe('ready');
        }
      }
      if (row.answer.concept === 'derived') {
        expect(row.answer.evidence.length).toBeGreaterThan(0);
      }
      if (row.answer.concept === 'unknown') {
        expect(row.answer.correctOption).toBeNull();
      }
      if (row.answer.concept === 'invalid') {
        expect(row.answer.correctOption).toBeNull();
        expect(row.answer.issues).toContain('adjudicated_question_defective');
      }
    }
    expect(summary.answerConcepts.official).toBeGreaterThan(0);
  });

  it('اندیس کلید و وابستگی‌هایش با هم سازگارند', () => {
    for (const row of full.rows) {
      if (row.answer.keyIndex === 'valid') {
        expect(row.answer.correctOption).not.toBeNull();
        expect(row.answer.optionCount).not.toBeNull();
        expect(row.answer.correctOption!).toBeGreaterThanOrEqual(0);
        expect(row.answer.correctOption!).toBeLessThan(row.answer.optionCount!);
      }
      if (row.answer.keyIndex === 'out_of_range') {
        expect(row.answer.issues).toContain('key_out_of_range');
      }
      if (row.answer.keyIndex === 'missing') {
        expect(row.answer.correctOption).toBeNull();
      }
    }
  });

  it('حقوق را حدس نمی‌زند و ردیف بدون حقوق روشن هرگز ready نیست', () => {
    const recognized = new Set([
      'unknown',
      'restricted',
      'licensed',
      'original_ael',
      'pending_review',
      'denied',
      'public_domain',
      'owner_attested_permission',
    ]);
    for (const row of full.rows) {
      if (row.rights.rightsStatus === null) expect(row.rights.decision).toBe('unknown');
      else expect(recognized.has(row.rights.rightsStatus)).toBe(true);
      if (row.rights.decision === 'cleared') {
        expect(['licensed', 'original_ael', 'public_domain', 'owner_attested_permission']).toContain(
          row.rights.rightsStatus,
        );
      } else {
        expect(row.releaseStatus).not.toBe('ready');
      }
    }
  });

  it('قرارداد مسیر واقعی و واژگان حقوق را کنترل می‌کند', () => {
    expect(summary.routes.failed).toEqual([]);
    expect(summary.rightsVocabulary.unrecognized).toEqual([]);
    expect(summary.releaseGate.gates.map((gate) => gate.id)).toContain('G9_route_contract');
    const routeGate = summary.releaseGate.gates.find((gate) => gate.id === 'G9_route_contract');
    expect(routeGate?.status).toBe('pass');
  });

  it('ready فقط وقتی است که همهٔ gateهای سؤال بگذرند', () => {
    for (const row of full.rows.filter((candidate) => candidate.releaseStatus === 'ready')) {
      expect(row.answer.concept).toBe('official');
      expect(row.answer.keyIndex).toBe('valid');
      expect(row.rights.decision).toBe('cleared');
      expect(row.eligibility.practice).toBe('allowed');
      expect(row.eligibility.officialExam).toBe('allowed');
      expect(row.mapping.issues).toEqual([]);
      expect(row.blockers).toEqual([]);
    }
  });

  it('blocked همیشه دلیل دارد و reason codeهای موتور شناخته‌شده‌اند', () => {
    for (const row of full.rows) {
      if (row.releaseStatus === 'blocked') expect(row.blockers.length).toBeGreaterThan(0);
      for (const code of [...row.eligibility.practiceReasons, ...row.eligibility.officialExamReasons]) {
        expect(reasonCodeSet.has(code)).toBe(true);
      }
    }
  });

  it('orphanها هرگز ردیف سؤال نمی‌سازند و کلیدشان قابل‌ردیابی است', () => {
    const rowIds = new Set(full.rows.map((row) => row.questionId));
    expect(summary.orphans.total).toBe(full.orphanKeys.length);
    for (const orphan of full.orphanKeys) {
      expect(orphan.key.startsWith('orphan:')).toBe(true);
      expect(orphan.key.endsWith(`:${orphan.id}`)).toBe(true);
      expect(rowIds.has(orphan.id)).toBe(false);
    }
  });

  it('release gate فقط با اندازه‌گیری صفر pass می‌شود', () => {
    for (const gate of summary.releaseGate.gates) {
      if (gate.measured > gate.threshold) expect(gate.status).not.toBe('pass');
    }
    if (summary.releaseGate.gates.some((gate) => gate.measured > gate.threshold)) {
      expect(summary.releaseGate.decision).not.toBe('releasable');
    }
  });

  it('خروجی ابزار deterministic است', () => {
    const run = () =>
      spawnSync('node', ['--import', 'tsx', 'scripts/audit/question-readiness.mjs', '--print'], {
        cwd: repoRoot,
        encoding: 'utf8',
        maxBuffer: 64 * 1024 * 1024,
      });
    const first = run();
    const second = run();
    expect(first.stdout.length).toBeGreaterThan(1000);
    expect(first.stdout).toBe(second.stdout);
    expect(second.stderr).not.toMatch(/TypeError|ReferenceError/);
  }, 300_000);
});
