/**
 * سطح‌بندی مشترک درس‌ها.
 *
 * این ماژول یک محور واحد برای ترتیب مطالعه تعریف می‌کند: پایه، متوسط و پیشرفته.
 * «سطح» با لایهٔ شناختی کارت (L1/L2/L3) و با دشواری روان‌سنجی سؤال یکی نیست.
 * دشواری رسمی سؤال‌های آزمون در بانک فعلی «unclassified» است و تا شاهد مستقل
 * نداشته باشد، هیچ سطحی از روی حدس به آن نسبت داده نمی‌شود.
 */

export type LessonLevel = 'foundation' | 'intermediate' | 'advanced';
export type LessonLevelSelection = LessonLevel | 'all';

export const LESSON_LEVEL_ORDER: readonly LessonLevel[] = [
  'foundation',
  'intermediate',
  'advanced',
];

export const LESSON_LEVEL_LABELS_FA: Record<LessonLevel, string> = {
  foundation: 'پایه',
  intermediate: 'متوسط',
  advanced: 'پیشرفته',
};

export const LESSON_LEVEL_HINTS_FA: Record<LessonLevel, string> = {
  foundation: 'پیش‌نیازها و مفاهیم پایه؛ نقطهٔ شروع پیشنهادی.',
  intermediate: 'چارچوب‌های تحلیلی و کاربرد مفاهیم پایه.',
  advanced: 'مباحث تلفیقی، مرز دانش و ترکیب چند مفهوم.',
};

export function isLessonLevel(value: unknown): value is LessonLevel {
  return value === 'foundation' || value === 'intermediate' || value === 'advanced';
}

export function isLessonLevelSelection(value: unknown): value is LessonLevelSelection {
  return value === 'all' || isLessonLevel(value);
}

/** نگاشت برچسب دشواری کارت به سطح مطالعه. */
export function lessonLevelFromDifficulty(
  difficulty: 'basic' | 'intermediate' | 'advanced',
): LessonLevel {
  if (difficulty === 'basic') return 'foundation';
  if (difficulty === 'intermediate') return 'intermediate';
  return 'advanced';
}

/**
 * لایهٔ گراف دانش (۰ تا ۳) را به سطح برنامهٔ درسی نگاشت می‌کند.
 * این نگاشت «مرحلهٔ برنامه» است، نه ادعای دشواری روان‌سنجی یک سؤال.
 */
export function lessonLevelFromNodeLayer(layer: number): LessonLevel {
  if (!Number.isFinite(layer) || layer <= 0) return 'foundation';
  if (layer === 1) return 'intermediate';
  return 'advanced';
}

/** رتبهٔ مرتب‌سازی؛ سؤال یا محتوای بدون سطح پس از سه سطح می‌آید. */
export function lessonLevelRank(level: LessonLevel | null | undefined): number {
  if (level === 'foundation') return 0;
  if (level === 'intermediate') return 1;
  if (level === 'advanced') return 2;
  return 3;
}

/**
 * مرتب‌سازی پایدار بر پایهٔ سطح: پایه ← متوسط ← پیشرفته ← بدون سطح.
 * ترتیب درون هر سطح حفظ می‌شود.
 */
export function sortByLessonLevel<T>(
  items: readonly T[],
  getLevel: (item: T) => LessonLevel | null | undefined,
): T[] {
  return items
    .map((item, index) => ({ item, index, rank: lessonLevelRank(getLevel(item)) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index)
    .map((entry) => entry.item);
}
