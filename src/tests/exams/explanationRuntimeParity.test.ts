import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLIENT_BANK_ANSWER_KEY_BY_ID } from '../../../apps/worker/src/data/client-bank-keys.server';

describe('هم‌ترازی توضیحات بانک رسمی و رجیستری Runtime', () => {
  it('توضیح کامل و اصلاح‌شدهٔ q.k1404.51 در Runtime با بانک برابر است و خطای گردکردن ندارد', () => {
    const bank = JSON.parse(
      readFileSync(join(process.cwd(), 'content/questions/bank-official_traced_arshad.json'), 'utf8'),
    ) as { questions: Array<{ id: string; explanation?: string }> };
    const q51 = bank.questions.find((q) => q.id === 'q.k1404.51');
    const server51 = CLIENT_BANK_ANSWER_KEY_BY_ID.get('q.k1404.51');

    expect(q51?.explanation).toBeTruthy();
    expect(server51?.explanation).toBe(q51?.explanation?.trim());
    expect(server51?.explanation).toContain('۱۷/۰۱۵۶۲۵');
    expect(server51?.explanation).toContain('۱۷/۰');
    expect(server51?.explanation).not.toContain('دقیقاً حدود هفده ممیز یک');
  });

  it('هیچ توضیح خراب دارای ???? از بانک به Runtime نشت نکرده است', () => {
    const phdKey = CLIENT_BANK_ANSWER_KEY_BY_ID.get('q.phd2162.1397.126D.1');
    expect(phdKey?.explanation ?? '').not.toMatch(/\?{4,}/);
  });

  it('گزارش parity صفر تضاد کلید دارد', () => {
    const report = JSON.parse(
      readFileSync(join(process.cwd(), 'content/audit/explanation-runtime-parity.json'), 'utf8'),
    ) as { totals: { keyConflicts: number; exactMatch: number } };
    expect(report.totals.keyConflicts).toBe(0);
    expect(report.totals.exactMatch).toBeGreaterThanOrEqual(6500);
  });
});
