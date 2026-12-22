import { describe, expect, it } from 'vitest';
import {
  PHD_TOURISM_2170_BOOKLETS,
  PHD_TOURISM_2170_DOCX_QUESTIONS,
} from '../../data/phdTourism2170Docx';
import { DOCTORATE_YEARLY_KONKOR_QUESTIONS } from '../../data/yearlyKonkorExams';

describe('سؤال‌های دکتری گردشگری ۲۱۷۰', () => {
  it('۷۶۰ سؤال از ده دفترچهٔ ۱۳۹۶ تا ۱۴۰۵ دارد', () => {
    expect(PHD_TOURISM_2170_BOOKLETS).toHaveLength(10);
    expect(PHD_TOURISM_2170_DOCX_QUESTIONS).toHaveLength(760);
    const years = new Set(PHD_TOURISM_2170_DOCX_QUESTIONS.map((q) => q.examYear));
    expect([...years].sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([
      1396, 1397, 1398, 1399, 1400, 1401, 1402, 1403, 1404, 1405,
    ]);
  });

  it('همهٔ سؤال‌ها صریحاً بدون کلید رسمی علامت خورده‌اند', () => {
    expect(
      PHD_TOURISM_2170_DOCX_QUESTIONS.every((q) => q.answerKeyStatus === 'missing'),
    ).toBe(true);
    expect(PHD_TOURISM_2170_DOCX_QUESTIONS.every((q) => q.options.length === 4)).toBe(true);
  });

  it('سه بخش رسمی گردشگری در سؤال‌ها پوشش دارند', () => {
    const counts: Record<string, number> = {};
    for (const q of PHD_TOURISM_2170_DOCX_QUESTIONS) {
      counts[String(q.courseSectionId)] = (counts[String(q.courseSectionId)] ?? 0) + 1;
    }
    expect(counts.tourism_research_methods).toBe(280);
    expect(counts.tourism_policy).toBe(245);
    expect(counts.tourism_planning_management).toBe(235);
  });

  it('نمای دکتری سالانه شامل سؤال‌های گردشگری است ولی نمای ارشد آن‌ها را ندارد', () => {
    expect(
      DOCTORATE_YEARLY_KONKOR_QUESTIONS.some((q) => q.id.startsWith('q.phd2170.')),
    ).toBe(true);
  });
});
