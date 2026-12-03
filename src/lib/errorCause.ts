/**
 * علت خطا با شاهد.
 *
 * قاعدهٔ پلن روشن است: علت خطا فقط وقتی گفته می‌شود که شاهدی در داده باشد؛
 * وگرنه برچسب «نامشخص» می‌ماند. این ماژول هیچ حدس آموزشی نمی‌زند و فقط سه
 * شاهد قطعی را می‌پذیرد: ثبت دستی خود کاربر، بی‌پاسخ‌ماندن سؤال، و تکرار
 * خطا در یک مبحث.
 */
import type { MistakeErrorType } from '../utils/mistakeNotebook';
import { toFaDigits } from '../utils/persianDigits';

export interface ErrorCauseInput {
  /** گزینه‌ای که کاربر زده است؛ `null` یعنی سؤال بی‌پاسخ مانده. */
  selectedOption: number | null;
  /** چند بار همین سؤال غلط زده شده است. */
  wrongCount: number;
  /** تعداد خطاهای ثبت‌شدهٔ همین مبحث، شامل همین سؤال. */
  sameNodeErrors: number;
  /** علتی که کاربر خودش انتخاب کرده است. */
  explicitReason?: MistakeErrorType | 'none' | null;
}

export interface ErrorCauseFinding {
  cause: MistakeErrorType;
  /** شاهد کوتاه برای نمایش زیر برچسب؛ نبود شاهد یعنی null. */
  evidence: string | null;
  /** آیا این علت از داده استخراج شده یا دستی ثبت شده است. */
  origin: 'explicit' | 'derived' | 'unknown';
}

const CAUSE_LABELS: Record<MistakeErrorType, string> = {
  concept_gap: 'خلأ مفهومی',
  prerequisite_failure: 'ضعف پیش‌نیاز',
  misread: 'بدخوانی صورت سؤال',
  slip: 'بی‌دقتی در انتخاب گزینه',
  skipped: 'بدون پاسخ',
  none: 'نامشخص',
};

export function errorCauseLabel(cause: MistakeErrorType): string {
  return CAUSE_LABELS[cause] ?? CAUSE_LABELS.none;
}

/**
 * علت را با شاهد تعیین می‌کند.
 *
 * ترتیب اولویت: ثبت دستی کاربر، بی‌پاسخی، سپس تکرار خطا در یک مبحث. تکرار
 * خطا شاهد ضعف پایدار است، اما «ضعف پیش‌نیاز» ادعا نمی‌شود چون داده‌ای دربارهٔ
 * پیش‌نیاز در دست نیست.
 */
export function classifyErrorCause(input: ErrorCauseInput): ErrorCauseFinding {
  const explicit = input.explicitReason;
  if (explicit && explicit !== 'none') {
    return {
      cause: explicit,
      evidence: 'علتی که خودت ثبت کردی',
      origin: 'explicit',
    };
  }

  if (input.selectedOption === null) {
    return {
      cause: 'skipped',
      evidence: 'این سؤال بی‌پاسخ ماند',
      origin: 'derived',
    };
  }

  if (input.wrongCount >= 2 && input.sameNodeErrors >= 2) {
    return {
      cause: 'concept_gap',
      evidence: `دو خطای تکرارشده یا بیشتر در همین مبحث (${toFaDigits(input.sameNodeErrors)} خطا)`,
      origin: 'derived',
    };
  }

  return {
    cause: 'none',
    evidence: null,
    origin: 'unknown',
  };
}

/** جملهٔ کوتاه برای رابط کاربری؛ بدون شاهد، ادعای علت نمی‌کند. */
export function errorCauseSentence(finding: ErrorCauseFinding): string {
  if (finding.origin === 'unknown') {
    return 'علت این خطا هنوز مشخص نیست؛ برای ثبت علت، یک بار دیگر همین سؤال را حل کن یا علت را خودت انتخاب کن.';
  }
  return `${errorCauseLabel(finding.cause)}؛ شاهد: ${finding.evidence ?? 'ثبت خودت'}.`;
}
