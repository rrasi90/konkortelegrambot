/**
 * برنامهٔ هفته، جبران عقب‌ماندگی و مرور نهایی.
 *
 * این ماژول خالص است: تاریخ و دقیقه می‌گیرد و روزهای هفته را برمی‌گرداند.
 * هیچ چیزی ذخیره نمی‌کند و هیچ برنامه‌ای را بدون تأیید کاربر عوض نمی‌کند.
 */
import { toFaDigits } from '../utils/persianDigits';

export type StudyPlanFocus = 'review' | 'practice' | 'repair' | 'final_review' | 'rest';

export interface StudyPlanInput {
  todayIso: string;
  examDate: string | null;
  dailyMinutes: number;
  /** روزهای فعال هفته با شمارهٔ جاوااسکریپت: ۰ یکشنبه تا ۶ شنبه. */
  studyDays?: number[];
  /** دقیقه‌های انجام‌شده در هفتهٔ گذشته، برای محاسبهٔ عقب‌ماندگی. */
  completedMinutesLastWeek?: number;
  /** دقیقه‌های برنامه‌ریزی‌شدهٔ هفتهٔ گذشته؛ نبودش یعنی سابقه‌ای نیست. */
  plannedMinutesLastWeek?: number;
}

export interface PlannedDay {
  dateIso: string;
  weekday: number;
  weekdayLabel: string;
  minutes: number;
  focus: StudyPlanFocus;
  label: string;
  isExamDay: boolean;
}

export interface StudyPlan {
  days: PlannedDay[];
  weeklyMinutes: number;
  finalReviewActive: boolean;
  weeksToExam: number | null;
  catchUp: {
    needed: boolean;
    missedMinutes: number;
    extraMinutesPerDay: number;
    note: string;
  };
}

const WEEKDAY_LABELS = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];

const FOCUS_LABELS: Record<StudyPlanFocus, string> = {
  review: 'مرور کارت‌های سررسید',
  practice: 'تمرین از بانک تست',
  repair: 'ترمیم مباحث ضعیف',
  final_review: 'مرور نهایی و بازیابی',
  rest: 'استراحت',
};

export function studyPlanFocusLabel(focus: StudyPlanFocus): string {
  return FOCUS_LABELS[focus];
}

function parseIsoDay(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

function isoFromUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function daysUntil(todayIso: string, targetIso: string | null): number | null {
  if (!targetIso) return null;
  const today = parseIsoDay(todayIso);
  const target = parseIsoDay(targetIso);
  if (today === null || target === null) return null;
  return Math.round((target - today) / 86_400_000);
}

const FOCUS_CYCLE: StudyPlanFocus[] = ['review', 'practice', 'repair', 'practice'];

/**
 * برنامهٔ هفت روز آینده را می‌سازد.
 *
 * در چهار هفتهٔ آخر، حجم کم می‌شود و همهٔ روزها به مرور نهایی می‌روند. در
 * غیر این صورت، بازیابی و تمرین یک‌روز-درمیان می‌آید تا حجم زیاد نشود.
 */
export function buildWeeklyPlan(input: StudyPlanInput): StudyPlan {
  const startMs = parseIsoDay(input.todayIso);
  const dailyMinutes = Math.max(5, Math.round(input.dailyMinutes || 45));
  const remainingDays = daysUntil(input.todayIso, input.examDate);
  const finalReviewActive = remainingDays !== null && remainingDays >= 0 && remainingDays <= 28;
  const weeksToExam = remainingDays === null ? null : Math.max(0, Math.ceil(remainingDays / 7));
  const activeDays =
    input.studyDays && input.studyDays.length > 0 ? new Set(input.studyDays) : null;

  const missedMinutes = Math.max(
    0,
    Math.round((input.plannedMinutesLastWeek ?? 0) - (input.completedMinutesLastWeek ?? 0)),
  );
  const extraMinutesPerDay = missedMinutes > 0 ? Math.min(Math.ceil(dailyMinutes * 0.5), Math.ceil(missedMinutes / 7)) : 0;

  const days: PlannedDay[] = [];
  if (startMs !== null) {
    for (let offset = 0; offset < 7; offset += 1) {
      const ms = startMs + offset * 86_400_000;
      const weekday = new Date(ms).getUTCDay();
      const isExamDay = remainingDays === offset;
      const isActive = activeDays === null || activeDays.has(weekday) || isExamDay;
      if (!isActive) {
        days.push({
          dateIso: isoFromUtc(ms),
          weekday,
          weekdayLabel: WEEKDAY_LABELS[weekday],
          minutes: 0,
          focus: 'rest',
          label: FOCUS_LABELS.rest,
          isExamDay: false,
        });
        continue;
      }
      const focus: StudyPlanFocus = finalReviewActive ? 'final_review' : FOCUS_CYCLE[offset % FOCUS_CYCLE.length];
      const baseMinutes = finalReviewActive ? Math.max(15, Math.round(dailyMinutes * 0.6)) : dailyMinutes;
      const minutes = isExamDay ? 0 : Math.min(Math.round(dailyMinutes * 1.5), baseMinutes + extraMinutesPerDay);
      days.push({
        dateIso: isoFromUtc(ms),
        weekday,
        weekdayLabel: WEEKDAY_LABELS[weekday],
        minutes,
        focus: isExamDay ? 'rest' : focus,
        label: isExamDay ? 'روز آزمون' : FOCUS_LABELS[focus],
        isExamDay,
      });
    }
  }

  const weeklyMinutes = days.reduce((sum, day) => sum + day.minutes, 0);
  return {
    days,
    weeklyMinutes,
    finalReviewActive,
    weeksToExam,
    catchUp: {
      needed: missedMinutes > 0,
      missedMinutes,
      extraMinutesPerDay,
      note:
        missedMinutes > 0
          ? `${toFaDigits(missedMinutes)} دقیقه از هفتهٔ گذشته جبران نشد؛ روزانه ${toFaDigits(extraMinutesPerDay)} دقیقه اضافه شد، نه بیشتر.`
          : 'عقب‌ماندگی ثبت نشده است.',
    },
  };
}

export interface ReplanResult {
  plan: StudyPlan | null;
  changed: boolean;
  note: string;
}

/**
 * بازتنظیم هفته فقط با تأیید کاربر.
 *
 * بدون تأیید، برنامهٔ قبلی دست‌نخورده می‌ماند و پیام روشن می‌گوید چرا.
 */
export function replanWeek(
  previous: StudyPlan,
  nextInput: StudyPlanInput,
  consent: boolean,
): ReplanResult {
  if (!consent) {
    return {
      plan: null,
      changed: false,
      note: 'برنامه تغییر نکرد؛ بازتنظیم فقط با تأیید خودت انجام می‌شود.',
    };
  }
  const next = buildWeeklyPlan(nextInput);
  const changed =
    next.weeklyMinutes !== previous.weeklyMinutes ||
    next.days.some((day, index) => day.minutes !== (previous.days[index]?.minutes ?? -1));
  return {
    plan: next,
    changed,
    note: changed ? 'برنامه با تأیید تو بازتنظیم شد.' : 'برنامهٔ تازه با برنامهٔ فعلی یکی است؛ تغییری لازم نبود.',
  };
}
