import { describe, expect, it } from 'vitest';
import {
  DOCTORATE_YEARLY_KONKOR_QUESTIONS,
  MASTER_YEARLY_KONKOR_QUESTIONS,
  YEARLY_KONKOR_QUESTIONS,
} from '../../data/yearlyKonkorExams';

describe('تفکیک سطح آرشیو سالانه', () => {
  it('هیچ مدخل دکتری در نمای ارشد نمی‌ماند', () => {
    expect(MASTER_YEARLY_KONKOR_QUESTIONS.every((q) => q.examLevel !== 'دکتری')).toBe(true);
    expect(MASTER_YEARLY_KONKOR_QUESTIONS.some((q) => q.id === 'q.phd1403.9')).toBe(false);
  });

  it('نمای دکتری فقط مدخل‌های برچسب‌دار را نگه می‌دارد', () => {
    expect(DOCTORATE_YEARLY_KONKOR_QUESTIONS.every((q) => q.examLevel === 'دکتری')).toBe(true);
    expect(DOCTORATE_YEARLY_KONKOR_QUESTIONS.length).toBeGreaterThan(0);
    const first = DOCTORATE_YEARLY_KONKOR_QUESTIONS[0]!;
    expect(MASTER_YEARLY_KONKOR_QUESTIONS.some((q) => q.id === first.id)).toBe(false);
  });

  it('دو نما کل مجموعه را بدون تکرار و بدون جاافتادن می‌پوشانند', () => {
    const union = [...MASTER_YEARLY_KONKOR_QUESTIONS, ...DOCTORATE_YEARLY_KONKOR_QUESTIONS];
    expect(union.length).toBe(YEARLY_KONKOR_QUESTIONS.length);
    expect(new Set(union.map((q) => q.id)).size).toBe(union.length);
  });
});
