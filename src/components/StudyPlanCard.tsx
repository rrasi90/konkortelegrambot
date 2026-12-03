import React, { useState } from 'react';
import { toFaDigits } from '../utils/persianDigits';
import { studyPlanFocusLabel, type StudyPlan } from '../lib/studyPlan';
import { CalendarDays, Clock3, RefreshCcw, ShieldAlert } from 'lucide-react';

interface StudyPlanCardProps {
  plan: StudyPlan;
  dailyMinutes: number;
  onApply: (dailyMinutes: number) => void;
}

/**
 * برنامهٔ هفته.
 *
 * بلوک هفته است، نه مقصد پنجم: در پیشرفت می‌نشیند و فقط یک بار در روز دیده
 * می‌شود. تغییر برنامه بدون تأیید کاربر انجام نمی‌شود و دکمهٔ تأیید همیشه
 * کنار ورودی دقیقه است.
 */
export const StudyPlanCard: React.FC<StudyPlanCardProps> = ({ plan, dailyMinutes, onApply }) => {
  const [nextMinutes, setNextMinutes] = useState<number>(dailyMinutes);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <section className="panel space-y-3 p-4" aria-label="برنامهٔ هفته">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
            <CalendarDays className="h-4 w-4 text-slate-500" aria-hidden="true" />
            برنامهٔ هفته
          </h2>
          <p className="mt-1 text-xs leading-6 text-slate-500 dark:text-slate-400">
            {plan.weeksToExam === null
              ? 'تاریخ آزمون ثبت نشده؛ برنامه بر پایهٔ ظرفیت روزانه ساخته می‌شود.'
              : `${toFaDigits(plan.weeksToExam)} هفته تا آزمون.`}
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Clock3 className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
          {toFaDigits(plan.weeklyMinutes)} دقیقه
        </span>
      </div>

      {plan.finalReviewActive && (
        <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-[11px] leading-6 text-amber-800 dark:text-amber-300">
          چهار هفتهٔ آخر: حجم کاهش می‌یابد و تمرکز روی بازیابی و مرور نهایی است.
        </p>
      )}

      <ul className="divide-y divide-[var(--card-outline)]">
        {plan.days.map((day) => (
          <li key={day.dateIso} className="flex min-h-[44px] items-center justify-between gap-2 py-2">
            <div className="min-w-0">
              <strong className="block text-xs text-slate-900 dark:text-white">{day.weekdayLabel}</strong>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                {day.isExamDay ? 'روز آزمون' : studyPlanFocusLabel(day.focus)}
              </span>
            </div>
            <span
              className={`shrink-0 text-xs font-bold tabular-nums ${
                day.minutes === 0 ? 'text-slate-400 dark:text-slate-500' : 'text-slate-700 dark:text-slate-200'
              }`}
            >
              {day.minutes === 0 ? 'استراحت' : `${toFaDigits(day.minutes)} دقیقه`}
            </span>
          </li>
        ))}
      </ul>

      <p
        className={`rounded-xl px-3 py-2 text-[11px] leading-6 ${
          plan.catchUp.needed
            ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300'
        }`}
      >
        <ShieldAlert className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
        {plan.catchUp.note}
      </p>

      <div className="space-y-2 border-t border-[var(--card-outline)] pt-3">
        <label className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span>ظرفیت روزانه (دقیقه)</span>
          <input
            type="number"
            min={5}
            max={720}
            step={5}
            value={nextMinutes}
            onChange={(event) => {
              setNextMinutes(Math.max(5, Math.min(720, Number(event.target.value) || 5)));
              setConfirmOpen(false);
            }}
            className="field-input w-24 text-center tabular-nums"
          />
        </label>
        {!confirmOpen ? (
          <button
            type="button"
            onClick={() => setConfirmOpen(true)}
            className="min-h-[44px] w-full rounded-xl border border-[var(--card-outline)] text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            <RefreshCcw className="ml-1 inline h-4 w-4" aria-hidden="true" />
            بازتنظیم برنامه
          </button>
        ) : (
          <div className="space-y-2 rounded-xl bg-amber-500/10 p-3">
            <p className="text-[11px] leading-6 text-amber-900 dark:text-amber-200">
              برنامهٔ هفته با {toFaDigits(nextMinutes)} دقیقه در روز بازنویسی می‌شود. تأیید می‌کنی؟
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  onApply(nextMinutes);
                  setConfirmOpen(false);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-[var(--brand)] text-xs font-bold text-white"
              >
                تأیید و بازتنظیم
              </button>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-[var(--card-outline)] text-xs font-bold text-slate-600 dark:text-slate-300"
              >
                انصراف
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
