/**
 * پل انتخاب سطح آزمون برای مینی‌اپ.
 *
 * مقطع/گرایش در onboarding و ترجیحات مطالعه به‌صورت محلی ذخیره می‌شد و سرور خبر
 * نداشت؛ در نتیجه پروفایل آزمون سطح نداشت و صف/شبیه‌ساز نمی‌توانستند فیلتر کنند.
 * این ماژول همان انتخاب را به /api/exam-selection می‌فرستد. شکست شبکه تجربه را
 * نمی‌شکند: انتخاب محلی می‌ماند و همگام‌سازی دفعهٔ بعد تکرار می‌شود.
 */
import { LATEST_EXAM_YEAR } from '@ael/contracts';
import { authedFetch } from './serverGrading';
import { gregorianToJalaliFromIso } from '../utils/jalali';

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
      (choice.track && choice.track.length > 0 ? choice.track : null) ??
      existing?.subGroupId ??
      (choice.level === 'phd' ? 'phd_all' : 'business');
    const write = await authedFetch('/api/exam-selection', {
      method: 'PUT',
      body: JSON.stringify({ examYear, subGroupId, examLevel: levelToExamLevel(choice.level) }),
    });
    return write.ok;
  } catch {
    return false;
  }
}
