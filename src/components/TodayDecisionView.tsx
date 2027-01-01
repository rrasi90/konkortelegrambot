import React from 'react';
import {
  CalendarClock,
  ChevronLeft,
  Clock3,
  Layers,
  Moon,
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
import { ListRow, Page, Section, StatStrip, Surface } from './ui';

interface TodayDecisionViewProps {
  examDate: string | null;
  scope: LearnerScope;
  dueReview: number;
  fresh: number;
  repair: number;
  dueMistakeCards?: number;
  dailyBudgetMinutes: number;
  streakDays: number;
  scopePending?: boolean;
  onStartReview: () => void;
  onStartPractice: () => void;
  onStartNightQuiz: () => void;
  onOpenFlashcards?: () => void;
  onSelectCourses: () => void;
  onOpenProgress: () => void;
  onChangeScope: () => void;
  /** جای کارت همراه مطالعه؛ از App تزریق می‌شود تا این نما خالص بماند. */
  mentorSlot?: React.ReactNode;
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
 * صفحهٔ «امروز» — خانهٔ واحد تصمیم مطابق ael-today-v2.html.
 * یک کارت تمرکز با یک CTA اصلی، نوار ۳ ستونه صف، و حداکثر ۳ میان‌بر آرام.
 */
export const TodayDecisionView: React.FC<TodayDecisionViewProps> = ({
  examDate,
  scope,
  dueReview,
  fresh,
  repair,
  dueMistakeCards = 0,
  dailyBudgetMinutes,
  streakDays,
  scopePending = false,
  onStartReview,
  onStartPractice,
  onStartNightQuiz,
  onOpenFlashcards,
  onSelectCourses,
  onOpenProgress,
  onChangeScope,
  mentorSlot,
}) => {
  const totalWork = dueReview + fresh + repair;
  const hasCourses = hasSelectedCourses(scope);
  const hasTrack = Boolean(scope.subGroupId);
  const levelLabel = scope.level ? SCOPE_LEVEL_LABELS[scope.level] ?? scope.level : 'مقطع ثبت نشده';
  const domainLabel =
    hasCourses || hasTrack
      ? `${levelLabel} · ${trackLabel(scope.subGroupId)}`
      : 'درس‌های من انتخاب نشده است';
  const completeness = SCOPE_COMPLETENESS_LABELS[scope.completeness];
  const countdown = countdownLabel(examDate);
  const showQueueSplit = isFlagEnabled('ia.queue_split');

  const reason = !hasCourses
    ? totalWork > 0
      ? `${toFaDigits(totalWork)} مورد بر پایهٔ گرایش شما آماده است؛ با انتخاب درس‌ها برنامه دقیق‌تر می‌شود.`
      : 'برای ساخت برنامهٔ شخصی، ابتدا درس‌های خودتان را انتخاب کنید.'
    : totalWork > 0
      ? `${toFaDigits(dueReview)} مرور واجب، ${toFaDigits(fresh)} مورد تازه و ${toFaDigits(repair)} رفع اشکال در برنامهٔ امروز قرار دارد.`
      : 'برنامهٔ امروز کامل شد؛ یک تمرین کوتاه برای تثبیت کافی است.';

  const primaryLabel =
    !hasCourses && totalWork === 0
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
    <Page className="px-0 pt-1">
      {mentorSlot && <div className="mb-4">{mentorSlot}</div>}

      {/* ردیف مقطع و درس‌های فعال */}
      <section aria-label="مقطع و درس‌های فعال" className="mb-4">
        <button
          type="button"
          onClick={onChangeScope}
          className="ael-list-row"
        >
          <span className="ael-icon-chip" aria-hidden="true">
            <Target className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-[var(--text-3)]">مقطع و درس‌های فعال</span>
            <strong className="mt-0.5 block truncate text-sm font-bold text-[var(--text)]">
              {domainLabel}
            </strong>
          </span>
          <span className="chip shrink-0">
            {hasCourses ? completeness : hasTrack ? 'گرایش فعال' : 'تنظیم نشده'}
          </span>
          <ChevronLeft className="h-4 w-4 shrink-0 text-[var(--text-3)]" aria-hidden="true" />
        </button>

        {scopePending && (
          <p className="mt-2 px-1 text-xs leading-relaxed text-[var(--attention)]">
            انتخاب شما ذخیره شد و با اتصال بعدی همگام می‌شود.
          </p>
        )}
      </section>

      {/* کارت تمرکز اصلی: تنها یک CTA پررنگ در صفحه */}
      <Surface tone="focus" className="mb-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-semibold text-[var(--brand)]">قدم بعدی</span>
            <h1
              id="today-decision-title"
              className="mt-1 text-[22px] font-extrabold leading-snug text-[var(--text)]"
            >
              {!hasCourses && totalWork === 0
                ? 'درس‌هایتان را انتخاب کنید'
                : totalWork > 0
                  ? `${toFaDigits(totalWork)} مورد برای امروز`
                  : 'برنامهٔ امروز کامل شد'}
            </h1>
          </div>
          <span className="chip shrink-0">
            <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
            {toFaDigits(dailyBudgetMinutes)} دقیقه
          </span>
        </div>

        <p className="mb-5 mt-2.5 text-base leading-relaxed text-[var(--text-2)]">{reason}</p>

        <button type="button" onClick={handlePrimary} className="cta">
          {primaryLabel}
        </button>

        {!hasCourses && totalWork > 0 && (
          <button
            type="button"
            onClick={onSelectCourses}
            className="mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg text-xs font-bold text-[var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
          >
            انتخاب درس‌های من برای برنامهٔ دقیق‌تر
          </button>
        )}
        {!hasCourses && totalWork === 0 && (
          <p className="mt-3 text-xs leading-relaxed text-[var(--text-3)]">
            تا پیش از انتخاب درس، فقط موارد انتخابی خودتان در برنامه قرار می‌گیرد.
          </p>
        )}
      </Surface>

      {/* نوار ۳ ستونه آمار صف امروز */}
      {showQueueSplit && (
        <section aria-label="تفکیک کار امروز" className="mb-5">
          <StatStrip
            items={[
              { label: 'مرور واجب', value: toFaDigits(dueReview), tone: dueReview > 0 ? 'brand' : 'default' },
              { label: 'مورد تازه', value: toFaDigits(fresh) },
              { label: 'رفع اشکال', value: toFaDigits(repair), tone: repair > 0 ? 'attention' : 'default' },
            ]}
          />
        </section>
      )}

      {/* مسیرهای مکمل امروز (حداکثر ۳ ردیف تمیز) */}
      <Section title="مسیرهای سریع">
        <div className="space-y-2.5">
          <ListRow
            title="آزمون کوتاه شبانه"
            subtitle="سنجش سریع برای تثبیت حافظه پیش از خواب"
            meta="۱۰ سؤال"
            leading={
              <span className="ael-icon-chip" aria-hidden="true">
                <Moon className="h-4 w-4" />
              </span>
            }
            onClick={onStartNightQuiz}
          />

          {onOpenFlashcards && (
            <ListRow
              title="مرور کتاب و فلش‌کارت"
              subtitle="کارت‌های مفهومی، ورق‌زدن کتاب و کارت‌های شخصی"
              badge={
                dueMistakeCards > 0 ? (
                  <span className="chip chip-warn">{toFaDigits(dueMistakeCards)} سررسید</span>
                ) : undefined
              }
              leading={
                <span className="ael-icon-chip" aria-hidden="true">
                  <Layers className="h-4 w-4" />
                </span>
              }
              onClick={onOpenFlashcards}
            />
          )}

          <ListRow
            title="تحلیل و اولویت‌های مطالعه"
            subtitle="تسلط درس به درس، اولویت‌ها و روند پیشرفت"
            leading={
              <span className="ael-icon-chip" aria-hidden="true">
                <TrendingUp className="h-4 w-4" />
              </span>
            }
            onClick={onOpenProgress}
          />
        </div>
      </Section>

      {/* اطلاعات آرام پایین صفحه */}
      <footer className="mt-5 flex flex-wrap items-center gap-3 px-1 text-xs text-[var(--text-3)]">
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5 text-[var(--attention)]" aria-hidden="true" />
          {toFaDigits(streakDays)} روز پیوسته
        </span>
        {countdown && (
          <span className="inline-flex items-center gap-1.5">
            <CalendarClock className="h-3.5 w-3.5 text-[var(--text-2)]" aria-hidden="true" />
            {countdown}
          </span>
        )}
      </footer>
    </Page>
  );
};
