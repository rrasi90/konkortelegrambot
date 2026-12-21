/**
 * قرارداد واردسازی دفترچهٔ دکتری مدیریت ۲۱۰۷ (۱۳۹۵).
 *
 * این تست‌ها قفل می‌کنند که ۷۵ سؤال از Word رسمی مالک با هویت کامل و سه بخش
 * صریح وارد شده‌اند، هیچ کلید یا توضیح حدسی برایشان ساخته نشده، و گزارش
 * واردسازی با فایل منبع و بخش‌ها reconcile است.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PHD_2107_BOOKLETS,
  PHD_2107_DOCX_QUESTIONS,
} from '../../data/phd2107Docx';

const report = JSON.parse(
  readFileSync(
    join(process.cwd(), 'content', 'exam-import-staging', 'phd-2107-1395-20261221', 'import-report.json'),
    'utf8',
  ),
) as {
  schemaVersion: string;
  totals: Record<string, number>;
  byYear: Array<{
    year: number;
    control: string;
    declared: number;
    parsed: number;
    accepted: number;
    rejected: number;
    keyed: number;
    keyless: number;
    answerKey: { state: string; count: number };
    sections: Array<{ title: string; from: number; to: number; lessonId: string | null }>;
    sourceSha256: string;
  }>;
  keylessQuestions: Array<{ id: string; reason: string }>;
  exceptions: unknown[];
};

const duplicateReview = JSON.parse(
  readFileSync(
    join(process.cwd(), 'content', 'exam-key-evidence', 'phd-2107-duplicate-options-review.json'),
    'utf8',
  ),
) as { schemaVersion: string; items: Array<{ id: string }> };

describe('واردسازی دکتری مدیریت ۲۱۰۷ (۱۳۹۵)', () => {
  it('۷۵ سؤال با شناسهٔ قطعی و هویت کامل دفترچه دارد', () => {
    expect(PHD_2107_DOCX_QUESTIONS).toHaveLength(75);
    const ids = PHD_2107_DOCX_QUESTIONS.map((question) => String(question.id));
    expect(new Set(ids).size).toBe(75);
    const numbers = PHD_2107_DOCX_QUESTIONS.map((question) => question.bookletQuestionNumber).sort(
      (a, b) => Number(a) - Number(b),
    );
    expect(numbers).toEqual(Array.from({ length: 75 }, (_, index) => index + 1));
    for (const question of PHD_2107_DOCX_QUESTIONS) {
      expect(question.id).toMatch(/^q\.phd2107\.1395\.104D\.\d+$/);
      expect(question.examYear).toBe(1395);
      expect(question.examLevel).toBe('دکتری');
      expect(question.options).toHaveLength(4);
      expect(question.options.every((option) => option.trim().length > 0)).toBe(true);
      expect(question.sourceReference).toContain('کلید رسمی در منابع بررسی‌شده در دسترس نیست');
    }
  });

  it('هیچ کلید یا پاسخ حدسی ندارد', () => {
    expect(PHD_2107_DOCX_QUESTIONS.every((question) => question.answerKeyStatus === 'missing')).toBe(true);
    for (const question of PHD_2107_DOCX_QUESTIONS) {
      const raw = question as unknown as Record<string, unknown>;
      expect(raw.correctOption, String(question.id)).toBeUndefined();
      expect(raw.correct_option, String(question.id)).toBeUndefined();
      expect(raw.explanation, String(question.id)).toBeUndefined();
    }
    expect(report.totals.keyed).toBe(0);
    expect(report.totals.keyless).toBe(75);
    expect(report.keylessQuestions).toHaveLength(75);
    expect(report.keylessQuestions.every((row) => row.reason === 'missing_answer_key')).toBe(true);
  });

  it('سه بخش صریح Word را با بازه‌های ۱–۲۵، ۲۶–۵۰ و ۵۱–۷۵ نگه می‌دارد', () => {
    const sectionsFor = (sectionId: string) =>
      PHD_2107_DOCX_QUESTIONS.filter((question) => question.courseSectionId === sectionId).map(
        (question) => Number(question.bookletQuestionNumber),
      );
    const math = sectionsFor('math_stats');
    const management = sectionsFor('management_theories');
    const islamic = sectionsFor('islamic');
    expect(math).toHaveLength(25);
    expect(management).toHaveLength(25);
    expect(islamic).toHaveLength(25);
    expect(Math.min(...math)).toBe(1);
    expect(Math.max(...math)).toBe(25);
    expect(Math.min(...management)).toBe(26);
    expect(Math.max(...management)).toBe(50);
    expect(Math.min(...islamic)).toBe(51);
    expect(Math.max(...islamic)).toBe(75);
    expect(Math.min(...math) + Math.min(...management) + Math.min(...islamic)).toBe(78);
  });

  it('رجیستر دفترچه هویت رسمی را از manifest و SHA-256 منبع حفظ می‌کند', () => {
    expect(PHD_2107_BOOKLETS).toHaveLength(1);
    const booklet = PHD_2107_BOOKLETS[0];
    expect(booklet).toMatchObject({
      year: 1395,
      examSetCode: '2107',
      bookletControlCode: '104D',
      role: 'specialized',
      totalQuestionsInBooklet: 75,
      parsedQuestionParagraphs: 75,
      docxKeyCount: 0,
      declaredVerified: true,
      durationMinutes: 120,
      sourceFile: 'konkor/phd/new/Azmoon_Doktori_Modiriyat_2107_1395_104D.docx',
      sourceSha256: 'd05954c26dba78318624496247121c4e66418fefdeaf8f7588a3f2459b973961',
    });
    expect(booklet.sections.map((section) => section.lessonId)).toEqual([
      'lesson.phd2107.s1',
      'lesson.phd2107.s2',
      'lesson.phd2107.s3',
    ]);
  });

  it('گزارش واردسازی و شاهد تکرار گزینه با منبع reconcile است', () => {
    expect(report.schemaVersion).toBe('phd-2107-import-report-v1');
    expect(report.totals).toMatchObject({
      documents: 1,
      declared: 75,
      parsed: 75,
      accepted: 75,
      rejected: 0,
      keyed: 0,
      keyless: 75,
      incomplete: 0,
      unmapped: 0,
      duplicate_candidates: 0,
    });
    expect(report.exceptions).toEqual([]);
    expect(report.byYear).toHaveLength(1);
    expect(report.byYear[0]).toMatchObject({
      year: 1395,
      control: '104D',
      declared: 75,
      parsed: 75,
      accepted: 75,
      rejected: 0,
      keyed: 0,
      keyless: 75,
      answerKey: { state: 'missing', count: 0 },
      sourceSha256: 'd05954c26dba78318624496247121c4e66418fefdeaf8f7588a3f2459b973961',
    });
    expect(report.byYear[0].sections).toEqual([
      { title: 'روش تحقیق و آمار', from: 1, to: 25, lessonId: 'lesson.phd2107.s1' },
      { title: 'مبانی سازمان و مدیریت', from: 26, to: 50, lessonId: 'lesson.phd2107.s2' },
      { title: 'اصول و مبانی مدیریت از دیدگاه اسلام', from: 51, to: 75, lessonId: 'lesson.phd2107.s3' },
    ]);
    expect(duplicateReview.schemaVersion).toBe('phd-2107-duplicate-options-review-v1');
    expect(duplicateReview.items).toEqual([]);
  });
});
