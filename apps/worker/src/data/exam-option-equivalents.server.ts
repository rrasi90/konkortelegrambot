/**
 * گزینه‌های دارای متن کاملاً یکسان که در نسخهٔ Word منبع تکرار شده‌اند.
 *
 * شماره‌ها صفرمبنا هستند. این نگاشت فقط برای تصحیح پاسخ‌های هم‌متن است؛
 * کلید مرجع رسمی را بازنویسی نمی‌کند و متن/ترتیب گزینه‌های دفترچه را تغییر نمی‌دهد.
 * جزئیات سند منبع و وضعیت مقابلهٔ PDF:
 * content/exam-key-evidence/duplicate-option-source-review-2026-12-01.json
 *
 * فقط جایی چند گزینه پذیرفته می‌شود که گزینهٔ کلید رسمی خودش یکی از گزینه‌های
 * عیناً تکراری باشد؛ تکرار distractorها هیچ گزینهٔ اضافه‌ای را صحیح نمی‌کند.
 */
export const EXAM_ACCEPTED_DUPLICATE_OPTIONS: Readonly<Record<string, readonly number[]>> = Object.freeze({
  // 1392 / booklet 103A / Q264: options 1 and 4 both read "6,000"; key = option 4.
  'q.k1392.264': [0, 3],
  // 1392 / booklet 103A / Q274: options 1 and 3 both read "300"; key = option 3.
  'q.k1392.274': [0, 2],
  // 1399 / booklet 316A / Q148: options 1 and 2 repeat the same simplex objective; key = option 1.
  'q.k1399.148': [0, 1],
});

export function acceptedCorrectOptionsForQuestion(questionId: string, canonicalCorrectOption: number): number[] {
  const equivalentOptions = EXAM_ACCEPTED_DUPLICATE_OPTIONS[questionId];
  if (!equivalentOptions || !equivalentOptions.includes(canonicalCorrectOption)) {
    return [canonicalCorrectOption];
  }
  return [...equivalentOptions];
}
