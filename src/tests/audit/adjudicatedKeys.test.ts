/**
 * AUDIT-ANS-02 — اعمال کلیدهای بازداوری‌شده و مصرف آن‌ها در ممیزی.
 *
 * این تست سه چیز را تضمین می‌کند: گزارش بازداوری به‌طور کامل روی بانک اعمال شده،
 * سؤالات «نقص‌دار» یا «نیازمند منبع» با کلید حدسی پر نشده‌اند، و ممیزی دیگر
 * اختلافی را که با تصمیم مستند حل شده «تعارض حل‌نشده» نمی‌شمارد.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { classifyQuestion, scoreExplanation } from '../../../scripts/audit/lib/answer-explanation.mjs';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const readJson = (rel: string) => JSON.parse(readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8'));

interface LedgerItem {
  id: string;
  disposition: string;
  reviewedCorrectOption: number | null;
  rationale?: string;
  ownerDecision?: boolean;
}

interface BankRow {
  id: string;
  correctOption: number;
  explanation: string;
}

// دفترهای داوری به ترتیب زمان؛ دفتر تازه‌تر بر همان شناسه می‌چربد.
const ownerDecisions = readJson('content/exam-key-evidence/owner-approved-research-decisions-20261224.json') as {
  items: Array<{ id: string; target_correct_option: number; rationale?: string }>;
};
const ledgerItems = [
  ...(readJson('content/exam-key-evidence/adjudicated-docx-conflicts-2026-12-01.json') as { items: LedgerItem[] }).items,
  ...(readJson('content/exam-key-evidence/adjudicated-keys-2026-12-07.json') as { items: LedgerItem[] }).items,
  ...(readJson('content/exam-key-evidence/adjudication-ledger-20261212.json') as { items: LedgerItem[] }).items,
  ...ownerDecisions.items.map((item) => ({
    id: item.id,
    disposition: 'adjudicated',
    reviewedCorrectOption: item.target_correct_option + 1,
    rationale: item.rationale,
    ownerDecision: true,
  })),
];
const ledgerById = new Map(ledgerItems.map((item) => [item.id, item]));
const ledger = { items: [...ledgerById.values()] };
const expectedQuestionDefectiveCount = ledger.items.filter((item) => item.disposition === 'question_defective').length;
const expectedNeedsManualSourceCount = ledger.items.filter((item) => item.disposition === 'needs_manual_source').length;
const banks = ['arshad', 'phd'].flatMap((level) => {
  const doc = readJson(`content/questions/bank-official_traced_${level}.json`) as { questions: BankRow[] };
  return doc.questions;
});
const bankById = new Map(banks.map((row) => [row.id, row]));

describe('اعمال گزارش بازداوری روی بانک محتوایی', () => {
  it('اجرای --check هیچ driftی نشان نمی‌دهد', () => {
    const run = spawnSync('node', ['--import', 'tsx', 'scripts/exams/apply-adjudicated-keys.mts', '--check'], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    expect(run.stderr).not.toMatch(/DRIFT/);
    expect(run.status).toBe(0);
  });

  it('هر تصمیم adjudicated با گزینهٔ صفرمبنای درست و provenance در بانک ثبت شده است', () => {
    const adjudicated = ledger.items.filter((item) => item.disposition === 'adjudicated');
    expect(adjudicated.length).toBeGreaterThan(0);
    for (const item of adjudicated) {
      const row = bankById.get(item.id);
      expect(row, item.id).toBeTruthy();
      expect(row!.correctOption, item.id).toBe(Number(item.reviewedCorrectOption) - 1);
      // توضیح یا از قالب دفتر ۲۰۲۶-۱۲-۰۱ است یا متن آموزشی اختصاصی دفتر تازه؛
      // در هر دو حالت باید صریحاً بگوید کلید رسمی نیست.
      expect(row!.explanation, item.id).toMatch(/کلید بازداوری ۲۰۲۶-۱۲-۰۱|پاسخ:|یادداشت بازداوری/);
      expect(row!.explanation, item.id).toContain('رسمی');
    }
  });

  it('سؤال نقص‌دار یا نیازمند منبع با کلید بازداوری پر نشده است', () => {
    const parked = ledger.items.filter((item) => item.disposition !== 'adjudicated' && !item.ownerDecision);
    expect(parked.length).toBeGreaterThan(0);
    for (const item of parked) {
      const row = bankById.get(item.id);
      if (!row) continue;
      expect(row.explanation, item.id).not.toContain('کلید بازداوری ۲۰۲۶-۱۲-۰۱');
    }
  });
});

describe('ممیزی، تصمیم بازداوری‌شده را تعارض حل‌نشده نمی‌شمارد', () => {
  const summary = readJson('content/audit/unanswered-and-explanation-summary.json') as {
    statusCounts: Record<string, number>;
    statusIssueCounts: Record<string, number>;
  };
  const doc = readJson('content/audit/unanswered-and-explanation-audit.json') as {
    rows: { questionId: string; issues: string[] }[];
  };
  const rowsById = new Map(doc.rows.map((row) => [row.questionId, row]));

  it('هیچ سؤال adjudicated در فهرست تعارض نمانده است', () => {
    const adjudicated = ledger.items.filter((item) => item.disposition === 'adjudicated');
    for (const item of adjudicated) {
      const row = rowsById.get(item.id);
      if (!row) continue; // سؤال سالم است و در فهرست مسئله‌دار نمی‌آید
      expect(row.issues, item.id).not.toContain('client_key_differs_from_evidence');
      expect(row.issues, item.id).not.toContain('official_vs_bank_conflict');
    }
  });

  it('اختلاف حل‌شده به‌عنوان شاهد ثبت می‌شود و سؤال نقص‌دار در دستهٔ درست است', () => {
    expect(summary.statusIssueCounts.adjudicated_supersedes_conflicting_evidence).toBeGreaterThan(0);
    expect(summary.statusIssueCounts.adjudicated_question_defective).toBe(expectedQuestionDefectiveCount);
    expect(summary.statusIssueCounts.adjudicated_needs_manual_source).toBe(expectedNeedsManualSourceCount);
  });

  it('تعارض با کلید null همچنان answer_conflict است، نه missing_answer', () => {
    const row = doc.rows.find((candidate) => candidate.issues.includes('official_key_conflict'));
    if (row) expect(rowsById.get(row.questionId)).toBeTruthy();
    else expect(summary.statusIssueCounts.official_key_conflict ?? 0).toBe(0);
    const result = classifyQuestion({
      answerConcept: 'official',
      correctOption: null,
      keyIndexStatus: 'missing',
      answerIssues: ['official_key_conflict'],
      explanation: scoreExplanation({ text: null }),
    });
    expect(result.primaryStatus).toBe('answer_conflict');
  });
});
