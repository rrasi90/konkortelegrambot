/**
 * پرچم‌های انتشار سمت کلاینت.
 *
 * پرچم ابزار «انتشار تدریجی و بازگشت» است، نه ابزار دسترسی. مقدار پیش‌فرض
 * روشن است و خاموش‌کردن آن از همین دستگاه یا با بستهٔ بعدی انجام می‌شود.
 * هیچ محتوای حساسی پشت پرچم پنهان نمی‌شود، چون باندل عمومی است.
 */
export type FeatureFlag =
  | 'ia.today_decision'
  | 'ia.queue_split'
  | 'ia.study_path'
  | 'ia.official_timer'
  | 'ia.session_report'
  | 'ia.exam_builder'
  | 'ia.answer_sheet'
  | 'ia.week_plan';

const DEFAULTS: Record<FeatureFlag, boolean> = {
  'ia.today_decision': true,
  'ia.queue_split': true,
  'ia.study_path': true,
  'ia.official_timer': true,
  'ia.session_report': true,
  'ia.exam_builder': true,
  'ia.answer_sheet': true,
  'ia.week_plan': true,
};

const KEY_PREFIX = 'ael.flag.';

export function isFlagEnabled(flag: FeatureFlag): boolean {
  if (typeof localStorage === 'undefined') return DEFAULTS[flag];
  try {
    const raw = localStorage.getItem(KEY_PREFIX + flag);
    if (raw === '0' || raw === 'false') return false;
    if (raw === '1' || raw === 'true') return true;
  } catch {
    // حافظهٔ مسدود: پیش‌فرض معتبر است.
  }
  return DEFAULTS[flag];
}

export function setFlag(flag: FeatureFlag, enabled: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(KEY_PREFIX + flag, enabled ? '1' : '0');
  } catch {
    // ثبت نشد؛ پیش‌فرض روشن می‌ماند.
  }
}

export function listFlags(): Array<{ flag: FeatureFlag; enabled: boolean }> {
  return (Object.keys(DEFAULTS) as FeatureFlag[]).map((flag) => ({
    flag,
    enabled: isFlagEnabled(flag),
  }));
}
