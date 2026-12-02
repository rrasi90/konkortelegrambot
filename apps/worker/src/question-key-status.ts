/**
 * وضعیت کلید پاسخ در لایهٔ داده.
 *
 * پیش از این، وجود `correct_option` در ردیف سؤال به‌صورت ضمنی «کلید معتبر» تلقی
 * می‌شد و موتور صلاحیت هیچ سیگنالی از کلید نمی‌گرفت. این ماژول تنها نقطهٔ نگاشت
 * شواهد کلید به قرارداد `QuestionKeyStatus` است:
 *
 *   invalid   ← کلید عدد صحیح در بازهٔ گزینه‌ها نیست
 *   missing   ← شناسه در ratchet بدهی کلید ثبت شده است (شاهد: key-debt-baseline)
 *   disputed  ← در دفتر تعارض‌های داوری‌شده با رأی غیر bank_correct ثبت شده است
 *   verified  ← ستون canonical questions.verification_status مقدار verified دارد
 *   unverified← بقیه؛ کلید هست اما تأییدشده نیست و به‌عنوان تأییدشده تفسیر نمی‌شود
 *
 * هیچ‌کدام از این‌ها از نام فایل یا حدس ساخته نمی‌شود.
 */
import type { QuestionKeyStatus } from '@ael/contracts';
import evidence from './data/question-key-status.json';

const MISSING_KEY_IDS = new Set<string>(evidence.missing);
const DISPUTED_KEY_IDS = new Set<string>(evidence.disputed);

export const QUESTION_KEY_EVIDENCE = {
  generatedAt: evidence.generatedAt,
  counts: evidence.counts,
  policy: evidence.policy,
} as const;

export function resolveQuestionKeyStatus(input: {
  questionId: string;
  correctOption: unknown;
  optionCount: number;
  verificationStatus: string | null;
}): QuestionKeyStatus {
  const { questionId, correctOption, optionCount, verificationStatus } = input;
  if (
    typeof correctOption !== 'number' ||
    !Number.isInteger(correctOption) ||
    correctOption < 0 ||
    correctOption >= optionCount
  ) {
    return 'invalid';
  }
  if (MISSING_KEY_IDS.has(questionId)) return 'missing';
  if (DISPUTED_KEY_IDS.has(questionId)) return 'disputed';
  if (verificationStatus === 'verified') return 'verified';
  return 'unverified';
}
