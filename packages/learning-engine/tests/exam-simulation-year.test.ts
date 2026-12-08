/**
 * ELIG-005 — سال آزمون در شبیه‌سازی.
 * جلسهٔ ۱۴۰۵ فقط از سؤال رسمی همان سطح و همان سال ساخته می‌شود؛ سال دیگر و
 * سال نامعلوم برای سؤال رسمی رد می‌شوند.
 */
import { describe, expect, it } from 'vitest';
import type { KnowledgeNode, Question } from '@ael/contracts';
import { ExamSimulationError, buildExamSessionPlan } from '../src/exam-simulation';

const nodes: KnowledgeNode[] = [
  { id: 'mb.structure', track: 'common', course: 'مبانی سازمان و مدیریت', chapter: 'ساختار', topic: 'mechanistic' },
  { id: 'ind.or', track: 'industrial', course: 'مدیریت صنعتی و تحقیق در عملیات', chapter: 'تحقیق در عملیات', topic: 'simplex' },
];

const q = (id: string, overrides: Partial<Question> = {}): Question => ({
  id,
  nodeId: 'mb.structure',
  text: `سؤال ${id}`,
  options: ['الف', 'ب', 'ج', 'د'],
  correctOption: 0,
  examLevel: 'doctorate',
  contentOrigin: 'official_booklet',
  rightsStatus: 'licensed',
  examYear: 1405,
  ...overrides,
});

const pool: Question[] = [
  q('y-doc-1405'),
  q('y-doc-1404', { examYear: 1404 }),
  q('y-doc-noyear', { examYear: undefined }),
  q('y-master-1405', { examLevel: 'master' }),
  q('y-authored', {
    examLevel: undefined,
    examYear: undefined,
    contentOrigin: 'authored',
    rightsStatus: 'original_ael',
    keyStatus: 'verified',
    lifecycleStatus: 'published',
  }),
];

const build = (questions: Question[], examYear = 1405) =>
  buildExamSessionPlan({
    level: 'doctorate',
    examYear,
    subGroupId: 'industrial',
    questions,
    nodes,
    random: () => 0.5,
    newAttemptId: (() => {
      let i = 0;
      return () => `att-${++i}`;
    })(),
  });

const selectedIds = (questions: Question[], examYear = 1405) =>
  build(questions, examYear).answerSheet.map((slot) => slot.questionId).sort();

describe('exam simulation year gate', () => {
  it('SIM-Y01: سطح و سال منطبق انتخاب می‌شود', () => {
    expect(selectedIds(pool)).toContain('y-doc-1405');
  });

  it('SIM-Y02: سؤال رسمی سال دیگر انتخاب نمی‌شود', () => {
    expect(selectedIds(pool)).not.toContain('y-doc-1404');
  });

  it('SIM-Y03: سؤال رسمی بی‌سال انتخاب نمی‌شود', () => {
    expect(selectedIds(pool)).not.toContain('y-doc-noyear');
  });

  it('SIM-Y04: سؤال سطح دیگر انتخاب نمی‌شود', () => {
    expect(selectedIds(pool)).not.toContain('y-master-1405');
  });

  it('SIM-Y06: محتوای تألیفی بی‌مقطع مطابق سیاست محتوا می‌ماند', () => {
    expect(selectedIds(pool)).toContain('y-authored');
  });

  it('SIM-Y05: تفاوت هم‌زمان سطح و سال هم رد می‌شود', () => {
    const ids = selectedIds([q('y-both', { examLevel: 'master', examYear: 1404 }), q('y-doc-1405')]);
    expect(ids).toEqual(['y-doc-1405']);
  });

  it('SIM-Y07: سال خارج از بازهٔ معتبر ورودی رد می‌شود', () => {
    expect(() => build(pool, 1300)).toThrow(ExamSimulationError);
  });
});
