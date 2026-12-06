/**
 * نگهبان موتور کیفیت دفترچه: مرز ۱۹/۲۰/۲۱، شمارش یکتای سؤال، و تفکیک حقوق از نقص.
 */
import { describe, expect, it } from 'vitest';
import {
  classifyExamStatus,
  countProblemQuestions,
  PROBLEMATIC_THRESHOLD,
} from '../../domain/examQuality';

const issues = (count: number, kinds: string[] = ['question_defective']) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, index) => [`q.${index + 1}`, kinds])
  );

describe('آستانهٔ دفترچهٔ مسئله‌دار', () => {
  it('۱۹ مشکل problematic نیست', () => {
    expect(classifyExamStatus(19)).toBe('limited_exam');
    expect(classifyExamStatus(19)).not.toBe('problematic_exam');
  });

  it('۲۰ مشکل هنوز problematic نیست', () => {
    expect(classifyExamStatus(20)).toBe('limited_exam');
  });

  it('۲۱ مشکل problematic است', () => {
    expect(classifyExamStatus(21)).toBe('problematic_exam');
    expect(PROBLEMATIC_THRESHOLD).toBe(20);
  });

  it('دفترچهٔ مسدود، حتی با مشکل کم، blocked است', () => {
    expect(classifyExamStatus(0, { blocked: true })).toBe('blocked_exam');
    expect(classifyExamStatus(0, { blocked: true })).not.toBe('problematic_exam');
  });
});

describe('شمارش مشکل سؤال', () => {
  it('سؤال با سه نوع مشکل فقط یک بار شمرده می‌شود', () => {
    const result = countProblemQuestions({
      'q.a': ['question_defective', 'missing_answer_key', 'key_conflict'],
      'q.b': ['missing_options'],
    });
    expect(result.problemQuestionIds).toEqual(['q.a', 'q.b']);
    expect(result.problemQuestionIds).toHaveLength(2);
    expect(result.issueKindCounts.key_conflict).toBe(1);
  });

  it('مشکل حقوقی به‌تنهایی سؤال مشکل‌دار نمی‌سازد', () => {
    const result = countProblemQuestions({
      'q.rights': ['rights_pending'],
      'q.chapter': ['chapter_missing', 'card_missing', 'page_locator_missing'],
      'q.real': ['missing_answer_key'],
    });
    expect(result.problemQuestionIds).toEqual(['q.real']);
    expect(result.ignoredOnlyIds).toEqual(['q.chapter', 'q.rights']);
  });

  it('آستانه را با مشکل حقوقی نمی‌توان پر کرد', () => {
    const rightsOnly = countProblemQuestions(issues(30, ['rights_pending']));
    expect(rightsOnly.problemQuestionIds).toHaveLength(0);
    expect(classifyExamStatus(rightsOnly.problemQuestionIds.length)).toBe('verified_exam');
  });
});
