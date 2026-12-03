/**
 * سنجش مستقل با نمونهٔ کافی.
 *
 * نتیجهٔ یک جلسه، شاهد تسلط نیست. این ماژول حداقل نمونه را تعیین می‌کند و
 * تا رسیدن به آن، ادعای ضعف یا تسلط نمی‌کند؛ فقط می‌گوید «در انتظار شواهد».
 */
import { toFaDigits } from '../utils/persianDigits';

export const MIN_ATTEMPTS_FOR_CLAIM = 5;

export type IndependentAssessmentState = 'insufficient' | 'weak' | 'developing' | 'independent';

export interface IndependentAssessmentInput {
  attempts: number;
  correct: number;
}

export interface IndependentAssessment {
  state: IndependentAssessmentState;
  label: string;
  note: string;
  accuracyPercent: number | null;
}

export function assessIndependence(input: IndependentAssessmentInput): IndependentAssessment {
  const attempts = Math.max(0, Math.round(input.attempts));
  const correct = Math.min(attempts, Math.max(0, Math.round(input.correct)));

  if (attempts < MIN_ATTEMPTS_FOR_CLAIM) {
    return {
      state: 'insufficient',
      label: 'در انتظار شواهد',
      note: `برای داوری، دست‌کم ${toFaDigits(MIN_ATTEMPTS_FOR_CLAIM)} پاسخ مستقل لازم است؛ تا آن زمان هیچ نتیجه‌ای ثبت نمی‌شود.`,
      accuracyPercent: null,
    };
  }

  const accuracyPercent = Math.round((correct / attempts) * 100);
  if (accuracyPercent >= 80) {
    return {
      state: 'independent',
      label: 'شواهد کافی برای استقلال',
      note: `در ${toFaDigits(attempts)} پاسخ، دقت ${toFaDigits(accuracyPercent)} درصد ثبت شد.`,
      accuracyPercent,
    };
  }
  if (accuracyPercent >= 50) {
    return {
      state: 'developing',
      label: 'در حال تثبیت',
      note: `در ${toFaDigits(attempts)} پاسخ، دقت ${toFaDigits(accuracyPercent)} درصد است؛ یک جلسهٔ دیگر لازم است.`,
      accuracyPercent,
    };
  }
  return {
    state: 'weak',
    label: 'نیازمند ترمیم',
    note: `در ${toFaDigits(attempts)} پاسخ، دقت ${toFaDigits(accuracyPercent)} درصد است؛ اول درسنامه و سپس تمرین کوتاه.`,
    accuracyPercent,
  };
}

/** وضعیت گروهی از پاسخ‌ها؛ ورودی خالی یعنی «در انتظار شواهد». */
export function assessTopicIndependence(
  results: { nodeId: string; wasCorrect: boolean; wasSkipped: boolean }[],
  nodeId: string,
): IndependentAssessment {
  const relevant = results.filter((result) => result.nodeId === nodeId && !result.wasSkipped);
  return assessIndependence({
    attempts: relevant.length,
    correct: relevant.filter((result) => result.wasCorrect).length,
  });
}
