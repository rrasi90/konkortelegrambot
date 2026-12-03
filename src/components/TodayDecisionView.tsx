import React from 'react';
import {
  ArrowLeft,
  CalendarClock,
  ChevronLeft,
  Clock3,
  Moon,
  RotateCcw,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  LearnerScope,
  SCOPE_COMPLETENESS_LABELS,
  SCOPE_LEVEL_LABELS,
  hasSelectedCourses,
} from '../lib/learnerScope';
import { TRACK_LABELS, TrackId } from '../data/konkorData';
import { isFlagEnabled } from '../lib/flags';
import { toFaDigits } from '../utils/persianDigits';
import { formatJalaliFa } from '../utils/jalali';

interface TodayDecisionViewProps {
  examDate: string | null;
  scope: LearnerScope;
  dueReview: number;
  fresh: number;
  repair: number;
  dailyBudgetMinutes: number;
  streakDays: number;
  scopePending?: boolean;
  onStartReview: () => void;
  onStartPractice: () => void;
  onStartNightQuiz: () => void;
  onSelectCourses: () => void;
  onOpenProgress: () => void;
  onChangeScope: () => void;
}

function trackLabel(subGroupId: string | null): string {
  if (!subGroupId) return 'بدون زیرگروه';
  const known = TRACK_LABELS[subGroupId as TrackId];
  return known ? known.title : subGroupId;
}

function countdownLabel(examDate: string | null): string | null {
  if (!examDate || !/^\d{4}-\d{2}-\d{2}$/.test(examDate)) return null;
  const target = Date.UTC(
    Number(examDate.slice(0, 4)),
    Number(examDate.slice(5, 7)) - 1,
    Number(examDate.slice(8, 10)),
  );
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((target - today) / 86400000);
  const jalali = formatJalaliFa(examDate);
  const suffix = jalali ? ` · ${jalali}` : '';
  if (days < 0) return `${toFaDigits(Math.abs(days))} روز از آزمون گذشته${suffix}`;
  if (days === 0) return `امروز روز آزمون است${suffix}`;
  return `${toFaDigits(days)} روز تا آزمون${suffix}`;
}

/**
 * خانهٔ واحد تصمیم.
 *
 * یک بلوک تصمیم، یک CTA اصلی، و تفکیک صف به مرور، تازه و ترمیم. تحلیل و
 * اولویت‌ها در مقصد «پیشرفت» است و این صفحه فقط می‌گوید قدم بعدی چیست.
 */
export const TodayDecisionView: React.FC<TodayDecisionViewProps> = ({
  examDate,
  scope,
  dueReview,
  fresh,
  repair,
  dailyBudgetMinutes,
  streakDays,
  scopePending = false,
  onStartReview,
  onStartPractice,
  onStartNightQuiz,
  onSelectCourses,
  onOpenProgress,
  onChangeScope,
}) => {
  const totalWork = dueReview + fresh + repair;
  const hasCourses = hasSelectedCourses(scope);
  const hasTrack = Boolean(scope.subGroupId);
  const levelLabel = scope.level ? SCOPE_LEVEL_LABELS[scope.level] ?? scope.level : 'مقطع ثبت نشده';
  const domainLabel = hasCourses || hasTrack
    ? `${levelLabel} · ${trackLabel(scope.subGroupId)}`
    : 'درس‌های من انتخاب نشده';
  const completeness = SCOPE_COMPLETENESS_LABELS[scope.completeness];
  const countdown = countdownLabel(examDate);
  // پرچم فقط برای بازگشت سریع تفکیک صف؛ خاموشی، خانهٔ تصمیم را حذف نمی‌کند.
  const showQueueSplit = isFlagEnabled('ia.queue_split');

  const reason = !hasCourses
    ? totalWork > 0
      ? `${toFaDigits(totalWork)} کار بر پایهٔ گرایش انتخاب‌شده آماده است؛ انتخاب درس، برنامه را دقیق‌تر می‌کند.`
      : 'برای دیدن برنامهٔ شخصی، اول درس‌های خودت را انتخاب کن.'
    : totalWork > 0
      ? `${toFaDigits(totalWork)} کار آماده است: ${toFaDigits(dueReview)} مرور، ${toFaDigits(fresh)} تازه و ${toFaDigits(repair)} ترمیم.`
      : 'مرور امروز کامل است؛ یک تمرین کوتاه برای تثبیت کافی است.';

  const primaryLabel = !hasCourses && totalWork === 0
    ? 'انتخاب درس‌های من'
    : totalWork > 0
      ? 'شروع مرور امروز'
      : 'شروع تمرین کوتاه';

  const handlePrimary = () => {
    if (!hasCourses && totalWork === 0) {
      onSelectCourses();
      return;
    }
    if (totalWork > 0) onStartReview();
    else onStartPractice();
  };

  return (
    <div className="space-y-3">
      <section aria-label="دامنهٔ فعال">
        <button
          type="button"
          onClick={onChangeScope}
          className="ael-row-card min-h-[48px] w-full text-right"
        >
          <Target className="ael-icon-chip" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-slate-500 dark:text-slate-400">دامنهٔ فعال</span>
            <strong className="block truncate text-sm text-slate-900 dark:text-white">
              {domainLabel}
            </strong>
          </span>
          <span className="shrink-0 text-[11px] text-slate-500 dark:text-slate-400">
            {hasCourses ? completeness : hasTrack ? 'گرایش انتخاب‌شده' : 'تنظیم نشده'}
          </span>
          <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
        {scopePending && (
          <p className="mt-1 px-1 text-[11px] leading-5 text-amber-700 dark:text-amber-300">
            انتخاب ذخیره شد و هنوز به سرور نرسیده؛ با اتصال بعدی همگام می‌شود.
          </p>
        )}
      </section>

      <section className="glass-panel panel-hero p-4" aria-labelledby="today-decision-title">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs text-slate-500 dark:text-slate-400">قدم بعدی</span>
            <h2
              id="today-decision-title"
              className="mt-1 text-lg font-extrabold leading-7 text-slate-900 dark:text-white"
            >
              {!hasCourses && totalWork === 0
                ? 'درس‌های خودت را انتخاب کن'
                : totalWork > 0
                  ? `${toFaDigits(totalWork)} کار برای امروز`
                  : 'امروز تمام شد'}
            </h2>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            {toFaDigits(dailyBudgetMinutes)} دقیقه
          </span>
        </div>
        <p className="mb-4 mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{reason}</p>
        <button type="button" onClick={handlePrimary} className="cta">
          {primaryLabel}
        </button>
        {!hasCourses && totalWork > 0 && (
          <button
            type="button"
            onClick={onSelectCourses}
            className="mt-3 min-h-[44px] text-xs font-bold text-teal-700 dark:text-teal-300"
          >
            انتخاب درس‌های من برای برنامهٔ دقیق‌تر
          </button>
        )}
        {!hasCourses && totalWork === 0 && (
          <p className="mt-3 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
            تا انتخاب درس، کاتالوگ کامل نمایش داده نمی‌شود؛ فقط آنچه خودت انتخاب می‌کنی.
          </p>
        )}
      </section>

      {showQueueSplit && (
      <section className="grid grid-cols-3 gap-2" aria-label="تفکیک کار امروز">
        <div className="glass-subcard min-h-[72px] p-3">
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">مرور</span>
          <strong className="mt-1 block text-xl text-slate-900 dark:text-white tabular-nums">
            {toFaDigits(dueReview)}
          </strong>
        </div>
        <div className="glass-subcard min-h-[72px] p-3">
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">تازه</span>
          <strong className="mt-1 block text-xl text-slate-900 dark:text-white tabular-nums">
            {toFaDigits(fresh)}
          </strong>
        </div>
        <div className="glass-subcard min-h-[72px] p-3">
          <span className="block text-[11px] text-slate-500 dark:text-slate-400">ترمیم</span>
          <strong className="mt-1 block text-xl text-slate-900 dark:text-white tabular-nums">
            {toFaDigits(repair)}
          </strong>
        </div>
      </section>

      )}

      <section className="space-y-2" aria-label="میان‌برهای امروز">
        <button type="button" onClick={onOpenProgress} className="ael-row-card min-h-[56px] w-full">
          <TrendingUp className="ael-icon-chip" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm font-bold text-slate-900 dark:text-white">
            تحلیل و اولویت‌های مطالعه
          </span>
          <ArrowLeft className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
        </button>
        <button type="button" onClick={onStartNightQuiz} className="ael-row-card min-h-[56px] w-full">
          <Moon className="ael-icon-chip" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm font-bold text-slate-900 dark:text-white">
            آزمون کوتاه شبانه
          </span>
          <span className="shrink-0 text-xs text-slate-500 dark:text-slate-400">۱۰ سؤال</span>
        </button>
      </section>

      <footer className="flex flex-wrap items-center gap-2 px-1 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          {toFaDigits(streakDays)} روز پیوسته
        </span>
        {countdown && (
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
            {countdown}
          </span>
        )}
        {repair > 0 && (
          <span className="inline-flex items-center gap-1">
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            {toFaDigits(repair)} کار ترمیم
          </span>
        )}
      </footer>
    </div>
  );
};
