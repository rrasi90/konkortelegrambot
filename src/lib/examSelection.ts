/**
 * پل انتخاب سطح آزمون برای مینی‌اپ.
 *
 * مقطع/گرایش در onboarding و ترجیحات مطالعه به‌صورت محلی ذخیره می‌شد و سرور خبر
 * نداشت؛ در نتیجه پروفایل آزمون سطح نداشت و صف/شبیه‌ساز نمی‌توانستند فیلتر کنند.
 * این ماژول همان انتخاب را به /api/exam-selection می‌فرستد. شکست شبکه تجربه را
 * نمی‌شکند: انتخاب محلی می‌ماند و همگام‌سازی دفعهٔ بعد تکرار می‌شود.
 */
import { LATEST_EXAM_YEAR, getSubGroup } from '@ael/contracts';
import { authedFetch } from './serverGrading';
import { gregorianToJalaliFromIso } from '../utils/jalali';
import { resolveCatalogMajorId } from '../data/catalog';

export type ExamLevelChoice = 'arshad' | 'phd';

export interface ExamProfileChoice {
  level: ExamLevelChoice;
  track?: string | null;
  examDate?: string | null;
}

export interface ExamSelectionSnapshot {
  examYear: number;
  subGroupId: string;
  examLevel: 'master' | 'doctorate';
}

/** سال آزمون از تاریخ شمسی/میلادی؛ خارج از بازهٔ مجاز سرور، تهی. */
export function examYearFromDate(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const parsed = gregorianToJalaliFromIso(iso);
  if (!parsed) return null;
  const year = Number(parsed.jy);
  return Number.isInteger(year) && year >= 1390 && year <= 1420 ? year : null;
}

export function levelToExamLevel(level: ExamLevelChoice): 'master' | 'doctorate' {
  return level === 'phd' ? 'doctorate' : 'master';
}

/**
 * شناسهٔ رسمی زیرگروه آزمون را از شناسهٔ گرایش محصول/کاتالوگ برمی‌گرداند.
 *
 * شناسه‌های قدیمی و کاتالوگی که زیرگروه رسمی نیستند (مثل `phd_all`،
 * `phd_management_all`، `bachelor_general` و `bachelor_management_general`)
 * ابتدا با نگاشت صریح کاتالوگ حل می‌شوند و چون در کاتالوگ رسمی زیرگروه‌ها
 * وجود ندارند `null` برمی‌گردانند؛ این‌طور هرگز به‌عنوان `subGroupId` به
 * `PUT /api/exam-selection` یا `PUT /api/course-selections` فرستاده نمی‌شوند.
 */
export function resolveExamSubGroupId(track: string | null | undefined): string | null {
  if (!track) return null;
  return getSubGroup(resolveCatalogMajorId(track))?.id ?? null;
}

export async function syncExamProfile(choice: ExamProfileChoice): Promise<boolean> {
  try {
    let existing: ExamSelectionSnapshot | null = null;
    const read = await authedFetch('/api/exam-selection', { method: 'GET' });
    if (read.ok) {
      const payload = (await read.json()) as { selection?: ExamSelectionSnapshot | null };
      existing = payload.selection ?? null;
    }
    const examYear = examYearFromDate(choice.examDate) ?? existing?.examYear ?? LATEST_EXAM_YEAR;
    const subGroupId =
      resolveExamSubGroupId(choice.track) ??
      resolveExamSubGroupId(existing?.subGroupId) ??
      (choice.level === 'phd' ? null : 'business');
    // «دکتری همهٔ گرایش‌ها» زیرگروه رسمی ندارد؛ ذخیرهٔ شناسهٔ نامعتبر در پروفایل
    // آزمون ممنوع است. انتخاب محلی می‌ماند و دامنهٔ سرور از Trackهای مطالعه ساخته می‌شود.
    if (!subGroupId) return false;
    const write = await authedFetch('/api/exam-selection', {
      method: 'PUT',
      body: JSON.stringify({ examYear, subGroupId, examLevel: levelToExamLevel(choice.level) }),
    });
    return write.ok;
  } catch {
    return false;
  }
}
