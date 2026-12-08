/**
 * AUDIT-ANS-01 — طبقه‌بندی پاسخ و کیفیت توضیح آموزشی.
 *
 * این تست هم منطق خالص (`scripts/audit/lib/answer-explanation.mjs`) را با fixtureهای
 * کوچک می‌سنجد و هم قرارداد خروجی تولیدشده را کنترل می‌کند: یک سؤال دقیقاً یک وضعیت
 * اصلی دارد، شمارش‌ها با فهرست ردیف‌ها می‌خواند و فهرست سؤال‌های سالم تولید نمی‌شود.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  PRACTICE_AUTHORED_STATUS,
  PRIMARY_STATUSES,
  RUBRIC_VERSION,
  UNMEASURABLE_STATUS,
  classifyQuestion,
  normalizeOptionForDuplicate,
  scoreExplanation,
} from '../../../scripts/audit/lib/answer-explanation.mjs';

const readJson = (rel: string) => JSON.parse(readFileSync(new URL(`../../../${rel}`, import.meta.url), 'utf8'));

const LONG_REASONING = [
  'پاسخ درست گزینهٔ ۲ است.',
  'در نظریهٔ اقتضایی، ساختار سازمان باید با عدم‌قطعیت محیط هم‌راستا شود؛ چون هرچه محیط متغیرتر باشد،',
  'سازمان به انعطاف و عدم تمرکز بیشتری نیاز دارد. بنابراین با جای‌گذاری شرایط سؤال (محیط ناپایدار و',
  'فناوری پیچیده) در ماتریس، ساختار ماتریسی پاسخ می‌شود. گزینهٔ ۱ به تمرکز شدید اشاره دارد که نادرست است',
  'و گزینهٔ ۴ نیز با شواهد متن سؤال سازگار نیست. محاسبه: ۲ × ۳ = ۶ واحد انعطاف لازم است.',
  'این تحلیل بر پایهٔ تعریف اقتضایی ساختار در متن صورت سؤال انجام شد.',
].join(' ');

describe('normalizeOptionForDuplicate — تشخیص تکرار واقعی گزینه', () => {
  it('ارقام فارسی/عربی و جداکنندهٔ هزارگان را یکسان می‌کند', () => {
    expect(normalizeOptionForDuplicate('۶,۰۰۰')).toBe(normalizeOptionForDuplicate('6,000'));
    expect(normalizeOptionForDuplicate('۵٬۴۵۵')).toBe(normalizeOptionForDuplicate('5,455'));
  });

  it('پریم، نقطهٔ اعشار و پرانتز را حفظ می‌کند تا گزینه‌های متمایز جعلی‌تکرار نشوند', () => {
    expect(normalizeOptionForDuplicate('A')).not.toBe(normalizeOptionForDuplicate("A'"));
    expect(normalizeOptionForDuplicate('0.95')).not.toBe(normalizeOptionForDuplicate('9.5'));
    expect(normalizeOptionForDuplicate('(1 - 0.05)^{1/5}')).not.toBe(
      normalizeOptionForDuplicate('1 - (0.05)^{1/5}'),
    );
    expect(normalizeOptionForDuplicate("B ∪ A'")).not.toBe(normalizeOptionForDuplicate("B' ∪ A"));
  });
});

describe('scoreExplanation — صفحهٔ ساختاری توضیح', () => {
  it('نبود توضیح یا متن خیلی کوتاه امتیاز ۰ می‌گیرد', () => {
    expect(scoreExplanation({ text: null }).score).toBe(0);
    expect(scoreExplanation({ text: '   ' }).score).toBe(0);
    expect(scoreExplanation({ text: 'کوتاه' }).defects).toContain('explanation_too_short');
  });

  it('تکرار خالی گزینه امتیاز ۰ می‌گیرد', () => {
    const result = scoreExplanation({
      text: 'گزینهٔ ۲ صحیح است.',
      correctOption: 1,
      options: ['الف', 'ب', 'ج', 'د'],
    });
    expect(result.score).toBe(0);
    expect(result.kind).toBe('answer_repeat');
    expect(result.defects).toContain('explanation_repeats_answer');
  });

  it('یادداشت provenance کلید، آموزش حساب نمی‌شود', () => {
    const result = scoreExplanation({
      text: 'کلید رسمی بازیابی‌شدهٔ آزمون ارشد 1391، سؤال 2 (docx-key-table+official-evidence-agree).',
      correctOption: 1,
    });
    expect(result.score).toBe(1);
    expect(result.kind).toBe('key_provenance');
    expect(result.defects).toContain('explanation_is_key_provenance');
  });

  it('سه سطح ناکافی/ناقص/ساختاریافته از هم جدا می‌شوند', () => {
    const shallow = scoreExplanation({ text: 'این گزینه درست است و سایر گزینه‌ها نادرست‌اند.', correctOption: 1 });
    expect(shallow.score).toBe(1);

    const partial = scoreExplanation({
      text: 'چون ساختار اقتضایی به محیط وابسته است، سازمان باید میان عدم‌قطعیت محیط و میزان تمرکز ساختار توازن بسازد و هرچه محیط ناپایدارتر باشد انعطاف بیشتری لازم است.',
      correctOption: 1,
    });
    expect(partial.score).toBe(2);

    const structured = scoreExplanation({ text: LONG_REASONING, correctOption: 1, options: ['الف', 'ب', 'ج', 'د'] });
    expect(structured.score).toBe(3);
    expect(structured.hasReasoning).toBe(true);
    expect(structured.hasCalculation).toBe(true);
  });

  it('توضیحی که با کلید می‌جنگد تشخیص داده می‌شود', () => {
    const result = scoreExplanation({
      text: 'با بررسی همهٔ گزینه‌ها، گزینهٔ ۳ درست است چون تنها گزینه‌ای است که با تعریف هم‌خوان است.',
      correctOption: 1,
    });
    expect(result.defects).toContain('explanation_contradicts_answer');
    expect(result.claimedOption).toBe(3);
    expect(result.kind).toBe('contradicts_answer');
  });

  it('امتیاز ۴ هیچ‌وقت خودکار داده نمی‌شود', () => {
    const result = scoreExplanation({ text: LONG_REASONING, correctOption: 1, options: ['الف', 'ب', 'ج', 'د'] });
    expect(result.score).not.toBe(4);
    expect(result.score).toBeLessThanOrEqual(3);
  });
});

describe('classifyQuestion — یک وضعیت اصلی با تقدم مشخص', () => {
  const usableExplanation = scoreExplanation({ text: LONG_REASONING, correctOption: 1, options: ['الف', 'ب', 'ج', 'د'] });

  it('پاسخ نبود > توضیح', () => {
    const result = classifyQuestion({
      answerConcept: 'unknown',
      correctOption: null,
      keyIndexStatus: 'missing',
      answerIssues: ['options_not_auditable_in_bank'],
      explanation: scoreExplanation({ text: null }),
    });
    expect(result.primaryStatus).toBe('missing_answer');
    expect(result.recommendedAction).toBe('research_answer_from_primary_source');
  });

  it('سؤال adjudicated به‌عنوان معیوب، به complete یا key-valid تبدیل نمی‌شود', () => {
    const result = classifyQuestion({
      answerConcept: 'invalid',
      correctOption: null,
      keyIndexStatus: 'missing',
      answerDisposition: 'no_correct_option',
      explanation: scoreExplanation({ text: 'هیچ گزینه‌ای پاسخ معتبر نیست.' }),
    });
    expect(result.primaryStatus).toBe('answer_incorrect_or_invalid');
    expect(result.statusIssues).toContain('answer_disposition:no_correct_option');
  });

  it('تحلیل صریح فاقد گزینهٔ صحیح، missing_answer شمرده نمی‌شود', () => {
    const result = classifyQuestion({
      answerConcept: 'unknown',
      correctOption: null,
      keyIndexStatus: 'missing',
      answerDisposition: 'no_correct_option',
      explanation: scoreExplanation({ text: 'هیچ گزینه‌ای پاسخ معتبر نیست.' }),
    });
    expect(result.primaryStatus).toBe('answer_incorrect_or_invalid');
    expect(result.statusIssues).toContain('answer_disposition:no_correct_option');
  });

  it('تحلیل صریح چندپاسخی به‌عنوان نقص سؤال حفظ می‌شود', () => {
    const result = classifyQuestion({
      answerConcept: 'unknown',
      correctOption: null,
      keyIndexStatus: 'missing',
      answerDisposition: 'multi_answer',
      explanation: scoreExplanation({ text: 'دو گزینه با محاسبهٔ مستقیم درست‌اند.' }),
    });
    expect(result.primaryStatus).toBe('answer_incorrect_or_invalid');
    expect(result.statusIssues).toContain('answer_disposition:multi_answer');
  });

  it('سؤال تحقیق‌شده اما حل‌نشده، unverified است نه missing_answer', () => {
    const result = classifyQuestion({
      answerConcept: 'unknown',
      correctOption: null,
      keyIndexStatus: 'missing',
      answerDisposition: 'unresolved_after_research',
      explanation: scoreExplanation({ text: 'برای حل سؤال باید تصویر کامل جدول منبع بازیابی شود.' }),
    });
    expect(result.primaryStatus).toBe('answer_unverified');
    expect(result.statusIssues).toContain('answer_disposition:unresolved_after_research');
  });

  it('کلید خارج از بازه، answered حساب نمی‌شود', () => {
    const result = classifyQuestion({
      answerConcept: 'official',
      correctOption: 7,
      keyIndexStatus: 'out_of_range',
      answerIssues: ['key_out_of_range'],
      explanation: usableExplanation,
    });
    expect(result.primaryStatus).toBe('missing_answer');
  });

  it('تعارض پیش از نقص گزینه و توضیح گزارش می‌شود', () => {
    const conflict = classifyQuestion({
      answerConcept: 'official',
      correctOption: 1,
      keyIndexStatus: 'valid',
      answerIssues: ['official_key_conflict'],
      explanation: scoreExplanation({ text: null }),
    });
    expect(conflict.primaryStatus).toBe('answer_conflict');

    const defect = classifyQuestion({
      answerConcept: 'official',
      correctOption: 1,
      keyIndexStatus: 'valid',
      answerIssues: ['duplicate_options'],
      explanation: scoreExplanation({ text: null }),
    });
    expect(defect.primaryStatus).toBe('answer_incorrect_or_invalid');
  });

  it('تکرار گزینه با شاهد DOCX و سیاست تصحیح مستند، defect محسوب نمی‌شود', () => {
    const result = classifyQuestion({
      answerConcept: 'official',
      correctOption: 0,
      keyIndexStatus: 'valid',
      answerIssues: ['documented_duplicate_option_source'],
      explanation: usableExplanation,
    });
    expect(result.primaryStatus).toBe('complete');
    expect(result.statusIssues).toContain('documented_duplicate_option_source');
  });

  it('پاسخ بدون شاهد کلید، unverified است و کمبود توضیح نیست', () => {
    const result = classifyQuestion({
      answerConcept: 'unverified',
      correctOption: 2,
      keyIndexStatus: 'valid',
      answerIssues: [],
      explanation: scoreExplanation({ text: null }),
    });
    expect(result.primaryStatus).toBe('answer_unverified');
  });

  it('توضیح ناسازگار با پاسخ وضعیت جدا می‌گیرد', () => {
    const result = classifyQuestion({
      answerConcept: 'official',
      correctOption: 1,
      keyIndexStatus: 'valid',
      answerIssues: [],
      explanation: scoreExplanation({
        text: 'با تحلیل گزینه‌ها، گزینهٔ ۴ پاسخ صحیح است چون تنها گزینهٔ سازگار با متن است.',
        correctOption: 1,
      }),
    });
    expect(result.primaryStatus).toBe('explanation_incorrect_or_conflicting');
  });

  it('پاسخ معتبر: نبود توضیح و ناکافی‌بودن دو وضعیت جدا هستند', () => {
    expect(
      classifyQuestion({
        answerConcept: 'official',
        correctOption: 1,
        keyIndexStatus: 'valid',
        answerIssues: [],
        explanation: scoreExplanation({ text: null }),
      }).primaryStatus,
    ).toBe('explanation_missing');

    expect(
      classifyQuestion({
        answerConcept: 'official',
        correctOption: 1,
        keyIndexStatus: 'valid',
        answerIssues: [],
        explanation: scoreExplanation({ text: 'چون قانون اقتضا با محیط هم‌خوان است.' }),
      }).primaryStatus,
    ).toBe('explanation_insufficient');
  });

  it('پاسخ معتبر + توضیح ساختاریافته = complete', () => {
    const result = classifyQuestion({
      answerConcept: 'official',
      correctOption: 1,
      keyIndexStatus: 'valid',
      answerIssues: [],
      explanation: usableExplanation,
    });
    expect(result.primaryStatus).toBe('complete');
    expect(result.recommendedAction).toBe('none');
  });

  it('سؤال بدون متن بانک، به‌جای حدس not_measurable می‌گیرد', () => {
    const result = classifyQuestion({
      answerConcept: 'official',
      correctOption: 1,
      keyIndexStatus: 'valid',
      answerIssues: [],
      explanation: { score: null, kind: 'not_in_bank', defects: ['explanation_not_measurable'] },
    });
    expect(result.primaryStatus).toBe(UNMEASURABLE_STATUS);
  });

  it('سؤال تألیفی تمرینی از صف پاسخ آزمون جدا می‌شود', () => {
    const result = classifyQuestion({
      answerConcept: 'unverified',
      correctOption: 1,
      keyIndexStatus: 'valid',
      contentOrigin: 'authored',
      explanation: { score: 1, kind: 'shallow', defects: [], chars: 120 },
    });
    expect(result.primaryStatus).toBe(PRACTICE_AUTHORED_STATUS);
    expect(result.statusIssues).toContain('authored_practice_question');
  });

  it('سؤال آزمونی همان رفتار قبلی را نگه می‌دارد', () => {
    const result = classifyQuestion({
      answerConcept: 'unverified',
      correctOption: 1,
      keyIndexStatus: 'valid',
      contentOrigin: 'official',
      explanation: { score: 3, kind: 'full', defects: [], chars: 500 },
    });
    expect(result.primaryStatus).toBe('answer_unverified');
  });
});

describe('قرارداد خروجی ممیزی بی‌پاسخ و توضیح', () => {
  const summary = readJson('content/audit/unanswered-and-explanation-summary.json') as {
    schema: string;
    rubricVersion: string;
    scope: {
      auditedQuestions: number;
      measuredQuestions: number;
      examQuestions: number;
      practiceAuthoredQuestions: number;
      unmeasurableQuestions: number;
      healthyQuestions: number;
      problemQuestions: number;
    };
    statusCounts: Record<string, number>;
    rubricCounts: Record<string, number>;
    listFiles: Record<string, string>;
  };
  const doc = readJson('content/audit/unanswered-and-explanation-audit.json') as {
    schema: string;
    rubricVersion: string;
    scope: typeof summary.scope;
    statusCounts: Record<string, number>;
    lists: Record<string, string[]>;
    rows: { questionId: string; primaryStatus: string; explanationScore: number | null }[];
  };

  it('شمارش وضعیت‌ها با ردیف‌ها و فهرست‌ها می‌خواند', () => {
    expect(summary.schema).toBe('unanswered-and-explanation-summary-v1');
    expect(doc.schema).toBe('unanswered-and-explanation-audit-v1');
    expect(summary.rubricVersion).toBe(RUBRIC_VERSION);
    expect(doc.rubricVersion).toBe(RUBRIC_VERSION);

    const statusTotal = Object.values(doc.statusCounts).reduce((sum, value) => sum + value, 0);
    expect(statusTotal).toBe(doc.scope.auditedQuestions);
    expect(
      doc.scope.healthyQuestions + doc.scope.problemQuestions + doc.scope.practiceAuthoredQuestions,
    ).toBe(doc.scope.auditedQuestions);
    expect(doc.scope.measuredQuestions + doc.scope.unmeasurableQuestions).toBe(doc.scope.auditedQuestions);
    expect(doc.scope.examQuestions + doc.scope.practiceAuthoredQuestions).toBe(doc.scope.measuredQuestions);

    const listTotal = Object.values(doc.lists).reduce((sum, ids) => sum + ids.length, 0);
    expect(listTotal).toBe(doc.scope.auditedQuestions);

    for (const status of PRIMARY_STATUSES) {
      expect(doc.statusCounts[status] ?? 0).toBe(doc.lists[status]?.length ?? 0);
    }
  });

  it('هر سؤال فقط یک وضعیت اصلی دارد و ردیف‌ها تکراری نیستند', () => {
    const ids = doc.rows.map((row) => row.questionId);
    expect(new Set(ids).size).toBe(ids.length);
    for (const row of doc.rows) {
      expect(PRIMARY_STATUSES).not.toContain('not_measurable');
      expect(PRIMARY_STATUSES).not.toContain(PRACTICE_AUTHORED_STATUS);
      expect(
        row.primaryStatus === UNMEASURABLE_STATUS ||
          row.primaryStatus === PRACTICE_AUTHORED_STATUS ||
          PRIMARY_STATUSES.includes(row.primaryStatus),
      ).toBe(true);
      expect(row.primaryStatus).not.toBe('complete');
      expect(row.primaryStatus).not.toBe(PRACTICE_AUTHORED_STATUS);
    }
    expect(doc.rows.length).toBe(doc.scope.problemQuestions);
  });

  it('امتیاز توضیح هرگز ۴ نیست و مجموع rubric با سؤال‌های اندازه‌گیری‌شده می‌خواند', () => {
    expect(summary.rubricCounts['4']).toBeUndefined();
    const rubricTotal = ['0', '1', '2', '3', 'unscored'].reduce((sum, key) => sum + (summary.rubricCounts[key] ?? 0), 0);
    expect(rubricTotal).toBe(doc.scope.auditedQuestions);
    for (const row of doc.rows) {
      if (row.explanationScore !== null) expect(row.explanationScore).toBeLessThanOrEqual(3);
    }
  });
});
