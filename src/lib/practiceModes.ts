/**
 * واژگان واحد تمرین.
 *
 * پیش از این، هر صفحه نام خودش را برای حالت تمرین داشت: «شبیه‌ساز تعاملی»،
 * «پاسخ‌نامه تشریحی»، «تمرین آزاد». کاربر نمی‌دانست کدام‌کدام زمان‌دار است و
 * کدام‌کدام آموزنده. این ماژول تنها سه حالت مجاز را تعریف می‌کند و نام‌های
 * قدیمی را بدون حذف، به همان سه حالت نگاشت می‌کند.
 *
 * حالت «آزمون رسمی» همان دفترچهٔ سالانه با زمان رسمی است؛ حالت «تمرین
 * زمان‌دار» بازخورد را تا پایان نگه می‌دارد؛ حالت «تمرین آموزنده» بعد از هر
 * سؤال تشریح می‌دهد.
 */

export type PracticeMode = 'tutor' | 'timed' | 'official';

export const PRACTICE_MODE_ORDER: PracticeMode[] = ['tutor', 'timed', 'official'];

export const PRACTICE_MODE_LABELS: Record<PracticeMode, string> = {
  tutor: 'تمرین آموزنده',
  timed: 'تمرین زمان‌دار',
  official: 'آزمون رسمی',
};

export const PRACTICE_MODE_DESCRIPTIONS: Record<PracticeMode, string> = {
  tutor: 'بعد از هر سؤال، پاسخ و تشریح همان‌جا باز می‌شود.',
  timed: 'زمان می‌گذرد و بازخورد تا پایان جلسه بسته می‌ماند.',
  official: 'زمان رسمی دفترچه و ترتیب شماره‌های کنکور رعایت می‌شود.',
};

/** نام‌های قدیمی که در کد و deep link مانده‌اند؛ حذف نمی‌شوند. */
export type LegacyPracticeView = 'free' | 'practice' | 'simulator' | 'descriptive' | 'pdf_split';

/**
 * نگاشت نام قدیمی به حالت واحد.
 *
 * «دفترچهٔ PDF» یک نمای مطالعه است، نه تمرین؛ با این حال چون از مسیر آزمون
 * باز می‌شود، حالت رسمی می‌گیرد تا پیش‌فرض زمان و ترتیب همان دفترچه باشد.
 */
export function practiceModeFromView(view: LegacyPracticeView): PracticeMode {
  switch (view) {
    case 'free':
    case 'practice':
    case 'descriptive':
      return 'tutor';
    case 'simulator':
    case 'pdf_split':
      return 'official';
    default:
      return 'tutor';
  }
}

export function isPracticeMode(value: unknown): value is PracticeMode {
  return value === 'tutor' || value === 'timed' || value === 'official';
}

/**
 * سقف زمان جلسه بر اساس حالت.
 *
 * حالت آموزنده سقف ندارد، چون هدف یادگیری است نه سنجش. حالت زمان‌دار سقف
 * کوتاه‌تر دارد و حالت رسمی همان زمان دفترچه را می‌گیرد.
 */
export function modeTimeLimitSeconds(
  mode: PracticeMode,
  input: { officialMinutes?: number | null; questionCount?: number | null } = {},
): number | null {
  if (mode === 'tutor') return null;
  if (mode === 'timed') {
    const count = Math.max(1, Math.round(input.questionCount ?? 10));
    return count * 75;
  }
  const minutes = input.officialMinutes;
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) return null;
  return Math.round(minutes * 60);
}

/** برچسب کوتاه برای نوار وضعیت جلسه. */
export function practiceModeBadge(mode: PracticeMode): string {
  if (mode === 'official') return 'زمان رسمی دفترچه';
  if (mode === 'timed') return 'زمان‌دار، بازخورد در پایان';
  return 'آموزنده، تشریح بعد از هر سؤال';
}
