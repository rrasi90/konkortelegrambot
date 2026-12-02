/**
 * ممیزی درس‌های ۲ تا ۶ — course-stats / islamic-mgmt / strategic-mgmt / marketing / innovation-mgmt
 * نقشهٔ اجرایی v2.0 §3/§12: پوشش کلید سمت سرور، محدودهٔ کلید، توضیح، و اسپات‌چک علمی
 * هر درس (شامل یک تحلیل محاسباتی قابل‌اثبات برای ANOVA).
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CLIENT_BANK_ANSWER_KEYS } from '../../../apps/worker/src/data/client-bank-keys.server.ts';
import { INITIAL_QUESTION_BANK, KNOWLEDGE_NODES } from '../../../src/data/konkorData.ts';

const keyMap = new Map(CLIENT_BANK_ANSWER_KEYS.map((k) => [k.id, k]));

const docxReport = JSON.parse(
  readFileSync(resolve(process.cwd(), 'content/exam-import-staging/arshad-docx-20261128/import-report.json'), 'utf8'),
) as { keyConflicts: { id: string }[]; keylessQuestions: { id: string }[] };
const phdReport = JSON.parse(
  readFileSync(resolve(process.cwd(), 'content/exam-import-staging/phd-docx-20261129/import-report.json'), 'utf8'),
) as { keylessQuestions: { id: string }[] };

const COURSE_NODES: Record<string, string[]> = {
  'course-stats': ['stats.scales', 'stats.anova', 'stats.regression', 'stats.nonparametric'],
  'course-islamic-mgmt': ['bus.islamic_moghimi'],
  'course-strategic-mgmt': ['sm.value_chain', 'sm.rbv', 'sm.portfolio', 'sm.dynamic'],
  'course-marketing': ['mkt.plc', 'mkt.brand', 'mkt.consumer'],
  'course-innovation-mgmt': ['inno.s_curve', 'inno.ambidextrous', 'inno.tidd_4p'],
};

const EXPECTED_COUNTS: Record<string, number> = {
  // شمارش‌ها پس از ورود کامل دفترچه‌های ارشد ۱۱۴۲ (۱۳۹۱ تا ۱۴۰۴) از فایل‌های Word
  // مالک (import:exam-docx) به‌روز شده‌اند؛ نگاشت دقیق مدخل‌های کوری‌شدهٔ قبلی
  // هنگام جایگزینی حفظ می‌شود و بخش تازه با گرهٔ پیش‌فرض درس می‌آید.
  // ۲۲ سؤال این گره به‌دلیل نداشتن کلید معتبر/نیاز به منبع، در quarantine فعال نیستند.
  'course-stats': 20,
  'course-islamic-mgmt': 332,
  'course-strategic-mgmt': 31,
  'course-marketing': 465,
  'course-innovation-mgmt': 28,
};

describe('ممیزی درس‌های ۲ تا ۶ — پوشش بانک سؤال و کلید سمت سرور (v2.0 §3/§12)', () => {
  for (const [cid, nodes] of Object.entries(COURSE_NODES)) {
    describe(cid, () => {
      const qs = INITIAL_QUESTION_BANK.filter((q) => nodes.includes(q.nodeId));

      it('نودهای گراف موجودند و شمار سؤال‌ها مطابق ممیزی است', () => {
        for (const nid of nodes) {
          expect(KNOWLEDGE_NODES.some((n) => n.id === nid), nid).toBe(true);
        }
        expect(qs.length).toBe(EXPECTED_COUNTS[cid]);
      });

      it('پوشش کلید سمت سرور کامل است؛ بی‌کلیدها فقط NEEDS_SOURCE مستند', () => {
        // از ۱۴۰۵/۰۹ مدخل‌های NEEDS_SOURCE (ارشد و دکتری) با ثبت در سند ورود مجازند.
        const missing = qs.filter((q) => !keyMap.has(q.id)).map((q) => q.id);
        const documented = new Set([
          ...docxReport.keylessQuestions,
          ...phdReport.keylessQuestions,
          ...docxReport.keyConflicts,
        ].map((row) => row.id));
        const undocumented = missing.filter((id) => !documented.has(id));
        expect(undocumented).toEqual([]);
      });

      it('کلید در محدودهٔ گزینه‌هاست و explanation سمت سرور دارد', () => {
        for (const q of qs) {
          const key = keyMap.get(q.id);
          if (!key) continue; // NEEDS_SOURCE مستند — در تست قبلی پوشیده شده
          expect(key.correctOption, q.id).toBeGreaterThanOrEqual(0);
          expect(key.correctOption, q.id).toBeLessThan(q.options.length);
          expect((key.explanation ?? '').length, q.id).toBeGreaterThan(20);
        }
      });
    });
  }
});

describe('اسپات‌چک علمی درس‌های ۲ تا ۶ (قفل نتایج ممیزی)', () => {
  it('course-stats: ANOVA یک‌طرفه — F از محاسبهٔ مستقل درست است (SSB=90، df 3/20 → F=5.0)', () => {
    const q = INITIAL_QUESTION_BANK.find((x) => x.id === 'q.stats.anova.1')!;
    const key = keyMap.get('q.stats.anova.1')!;
    // بازمحاسبهٔ مستقل از اعداد صورت سؤال
    const SSB = 210 - 120;
    const F = (SSB / (4 - 1)) / (120 / (24 - 4));
    expect(F).toBe(5.0);
    // گزینهٔ کلید دقیقاً همان F محاسبه‌شده است
    expect(q.options[key.correctOption]).toContain('F = 5.0');
  });

  it('course-islamic-mgmt: عهدنامه مالک اشتر — سازوکار پیشگیرانه = تأمین معاش کافی (استغناء)', () => {
    const q = INITIAL_QUESTION_BANK.find((x) => x.id === 'q.bus.islamic.1')!;
    const key = keyMap.get('q.bus.islamic.1')!;
    expect(key.correctOption).toBe(0);
    expect(q.options[key.correctOption]).toContain('أَسبِغ عَلَیهِمُ الأَرزاق');
    expect(key.explanation).toContain('بیت‌المال');
  });

  it('course-strategic-mgmt: VRIO بارنی — ارزشمند+کمیاب بدون تقلیدناپذیری = مزیت موقت', () => {
    const key = keyMap.get('q.sm.rbv.1')!;
    expect(key.correctOption).toBe(1);
    expect(key.explanation).toContain('مزیت رقابتی موقت');
  });

  it('course-marketing: کاتلر — قیمت بالا + ترفیع بالا = سرشیرگیری سریع', () => {
    const key = keyMap.get('q.mkt.plc.1')!;
    expect(key.correctOption).toBe(0);
    expect(key.explanation).toContain('سرشیرگیری');
  });

  it('course-innovation-mgmt: فاستر — ناپیوستگی S-Curve و واگذاری بازار توسط رهبران قدیمی', () => {
    const key = keyMap.get('q.inno.scurve.1')!;
    expect(key.correctOption).toBe(0);
    expect(key.explanation).toContain('ناپیوستگی');
  });
});
