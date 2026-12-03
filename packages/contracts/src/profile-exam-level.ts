/**
 * سطح آزمون در پروفایل یادگیرنده.
 *
 * سطح آزمون در دو جا معنا دارد و این دو یکی نیستند:
 *   ۱. سطح «دفترچه» و ساختار آزمون، که فقط ارشد و دکتری دارد؛
 *   ۲. سطحی که داوطلب هدف گرفته است، که می‌تواند کارشناسی هم باشد.
 *
 * پیش از این یک نوع برای هر دو استفاده می‌شد و به همین دلیل کارشناسی در قرارداد
 * جایی نداشت. این ماژول سطح پروفایل را جدا می‌کند؛ ساختار آزمون و شبیه‌ساز
 * دست‌نخورده می‌مانند و مقدار تازه فقط در پروفایل و دامنهٔ درس پذیرفته می‌شود.
 */
import { normalizeExamLevel, type NormalizedExamLevel } from './exam-level';

export type ProfileExamLevel = NormalizedExamLevel | 'bachelor';

const BACHELOR_ALIASES = new Set([
  'bachelor',
  'bachelors',
  'bsc',
  'ba',
  'کارشناسی',
  'لیسانس',
]);

/**
 * تبدیل مقدار ورودی به سطح پروفایل.
 *
 * مقدار ناشناخته null برمی‌گرداند تا در پروفایل ذخیره نشود؛ حدس زده نمی‌شود.
 */
export function normalizeProfileExamLevel(value: unknown): ProfileExamLevel | null {
  if (typeof value !== 'string') return null;
  const compact = value
    .trim()
    .replace(/[\u200c\u200e\u200f]/g, '')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  if (compact === '') return null;
  if (BACHELOR_ALIASES.has(compact)) return 'bachelor';
  return normalizeExamLevel(compact);
}

export function profileExamLevelLabel(level: ProfileExamLevel | null): string {
  if (level === 'bachelor') return 'کارشناسی';
  if (level === 'master') return 'ارشد';
  if (level === 'doctorate') return 'دکتری';
  return 'نامعلوم';
}

/** سطح پروفایل آیا ساختار آزمون رسمی دارد؟ کارشناسی هنوز دفترچه ندارد. */
export function hasOfficialExamStructure(level: ProfileExamLevel | null): boolean {
  return level === 'master' || level === 'doctorate';
}

/**
 * سطح ساختاری برای فیلتر بانک سؤال.
 *
 * کارشناسی سطح هدف پروفایل است، نه سطح دفترچه؛ در فیلتر سؤال به null تبدیل
 * می‌شود تا سؤال‌ها به اشتباه با دفترچهٔ ارشد یا دکتری محدود نشوند.
 */
export function toStructuralExamLevel(level: ProfileExamLevel | null): NormalizedExamLevel | null {
  return level === 'master' || level === 'doctorate' ? level : null;
}
