/**
 * واژگان سطح آزمون: یک نقطه تبدیل برای کل مخزن.
 *
 * سه منبع با سه واژگان حرف می‌زنند: قرارداد TypeScript با `master`/`doctorate`،
 * قید پایگاه داده با همان دو مقدار، و بانک محتوای رسمی با «ارشد»/«دکتری».
 * پیش از این هیچ نگاشتی نبود و نتیجه‌اش فیلترهای ناسازگار و ورود دادهٔ ردشده بود.
 * این تابع تنها مرجع تبدیل است؛ مقدار ناشناخته «نامعلوم» برمی‌گردد، نه حدس.
 */
import type { ExamLevel } from './exam-structure';

export type NormalizedExamLevel = Extract<ExamLevel, 'master' | 'doctorate'>;

const MASTER_ALIASES = new Set(['master', 'masters', 'arshad', 'ارشد', 'کارشناسی ارشد']);
const DOCTORATE_ALIASES = new Set(['doctorate', 'phd', 'ph d', 'دکتری', 'دکترا', 'پی اچ دی']);

export function normalizeExamLevel(value: unknown): NormalizedExamLevel | null {
  if (typeof value !== 'string') return null;
  const compact = value
    .trim()
    .replace(/[\u200c\u200e\u200f]/g, '')
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .toLowerCase();
  if (compact === '') return null;
  if (MASTER_ALIASES.has(compact)) return 'master';
  if (DOCTORATE_ALIASES.has(compact)) return 'doctorate';
  return null;
}

/** برچسب فارسی برای پیام کاربر؛ فقط برای نمایش است. */
export function examLevelLabel(level: NormalizedExamLevel | null): string {
  if (level === 'master') return 'ارشد';
  if (level === 'doctorate') return 'دکتری';
  return 'نامعلوم';
}