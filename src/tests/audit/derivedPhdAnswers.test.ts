/**
 * AUDIT-ANS-03 — اعمال ۴۸۰ پاسخ تحلیلی مشتق‌شدهٔ دفترچه‌های دکتری.
 *
 * این تست سه چیز را قفل می‌کند: هر ردیف پاسخ‌دار با همان گزینهٔ صفرمبنا و توضیح
 * ساختاریافته در بانک است؛ ردیف‌های فاقد پاسخ یکتا هیچ کلید حدسی نگرفته‌اند؛ و
 * اجرای دوبارهٔ اسکریپت هیچ drift تولید نمی‌کند.
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../../..', import.meta.url));
const readJson = (rel: string) => JSON.parse(readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8'));

interface LedgerItem {
  id: string;
  answerOption: number | null;
  disposition: 'derived_answer' | 'no_correct_option' | 'multi_answer' | 'unresolved';
  confidenceLevel: 'high' | 'medium' | 'low';
  verificationStatus: string;
}

interface BankRow {
  id: string;
  correctOption?: number;
  explanation?: string;
  verificationStatus?: string;
}

const ledger = readJson('content/exam-key-evidence/derived-phd-answers-2026-12-07.json') as {
  items: LedgerItem[];
  counts: Record<string, number>;
};
const bank = readJson('content/questions/bank-official_traced_phd.json') as { questions: BankRow[] };
const bankById = new Map(bank.questions.map((row) => [row.id, row]));

describe('پاسخ‌های تحلیلی مشتق‌شدهٔ دکتری', () => {
  it('دفتر ثبت ۴۸۰ ردیف را با تفکیک وضعیت نگه می‌دارد', () => {
    expect(ledger.items).toHaveLength(480);
    const count = (disposition: LedgerItem['disposition']) =>
      ledger.items.filter((item) => item.disposition === disposition).length;
    expect(count('derived_answer')).toBe(463);
    expect(count('no_correct_option')).toBe(8);
    expect(count('multi_answer')).toBe(1);
    expect(count('unresolved')).toBe(8);
    expect(ledger.counts.total).toBe(480);
  });

  it('هر ردیف پاسخ‌دار گزینهٔ صفرمبنا و توضیح ساختاریافته دارد', () => {
    for (const item of ledger.items) {
      if (item.disposition !== 'derived_answer' || item.answerOption === null) continue;
      const row = bankById.get(item.id);
      expect(row, item.id).toBeTruthy();
      expect(row!.correctOption, item.id).toBe(item.answerOption - 1);
      expect(row!.verificationStatus, item.id).toBe(item.verificationStatus);
      expect((row!.explanation ?? '').length, item.id).toBeGreaterThan(200);
      expect(row!.explanation, item.id).toContain('استدلال');
      expect(row!.explanation, item.id).toContain('کلید رسمی سازمان سنجش نیست');
    }
  });

  it('ردیف فاقد پاسخ یکتا کلید حدسی نگرفته است', () => {
    for (const item of ledger.items) {
      if (item.disposition === 'derived_answer') continue;
      const row = bankById.get(item.id);
      expect(row, item.id).toBeTruthy();
      expect(row!.correctOption, item.id).toBeUndefined();
      expect(['no_correct_option', 'multi_answer', 'unresolved_after_research']).toContain(
        row!.verificationStatus,
      );
    }
  });

  it('اجرای --check هیچ driftی نشان نمی‌دهد', () => {
    const run = spawnSync('node', ['--import', 'tsx', 'scripts/exams/apply-derived-phd-answers.mts', '--check'], {
      cwd: repoRoot,
      encoding: 'utf8',
    });
    expect(run.stderr).not.toMatch(/DRIFT/);
    expect(run.status).toBe(0);
  });
});
