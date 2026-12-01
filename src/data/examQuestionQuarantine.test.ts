import { describe, expect, it } from 'vitest';
import { EXAM_QUESTION_QUARANTINE, EXAM_QUESTION_QUARANTINE_IDS } from './examQuestionQuarantine';
import { YEARLY_KONKOR_BASE_QUESTIONS, YEARLY_KONKOR_QUESTIONS } from './yearlyKonkorExams';

describe('exam question quarantine', () => {
  it('keeps every adjudicated quarantine id out of active exam banks', () => {
    expect(EXAM_QUESTION_QUARANTINE).toHaveLength(508);
    expect(EXAM_QUESTION_QUARANTINE_IDS.size).toBe(508);
    expect(YEARLY_KONKOR_QUESTIONS.some((question) => EXAM_QUESTION_QUARANTINE_IDS.has(String(question.id)))).toBe(false);
    expect(YEARLY_KONKOR_BASE_QUESTIONS.some((question) => EXAM_QUESTION_QUARANTINE_IDS.has(String(question.id)))).toBe(false);
    expect(YEARLY_KONKOR_QUESTIONS.some((question) => question.id === 'q.k1401.286')).toBe(true);
    expect(EXAM_QUESTION_QUARANTINE.filter((item) => item.disposition === 'needs_answer_key_research')).toHaveLength(480);
  });
});
