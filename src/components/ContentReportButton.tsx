import React, { useState } from 'react';
import { Flag } from 'lucide-react';
import {
  REPORT_REASON_LABELS,
  sendContentReport,
  type ReportTargetType,
  type ReportReason,
} from '../lib/feedbackApi';

interface ContentReportButtonProps {
  contentType: ReportTargetType;
  contentId: string;
  /** نام صفحه، مثل «جلسهٔ مطالعه»؛ در گزارش برای ادمین ثبت می‌شود. */
  screen?: string;
  label?: string;
}

/** حداقل نویسهٔ متن آزاد مشکل؛ کوتاه‌تر از این برای ادمین قابل پیگیری نیست. */
const MIN_NOTE_LENGTH = 10;

/**
 * دکمهٔ «اعلام مشکل» برای هر بخش: سؤال، درس، فلش‌کارت، آزمون یا کل صفحه.
 * کاربر مشکل را با متن آزاد می‌نویسد و گزارش در صف ادمین ثبت می‌شود.
 */
export const ContentReportButton: React.FC<ContentReportButtonProps> = ({
  contentType,
  contentId,
  screen,
  label = 'اعلام مشکل',
}) => {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>('other');
  const [note, setNote] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string>('ارسال نشد؛ اتصال را بررسی کن و دوباره تلاش کن.');
  const noteReady = note.trim().length >= MIN_NOTE_LENGTH;

  const submit = async () => {
    if (!noteReady) return;
    setState('sending');
    try {
      await sendContentReport({ contentType, contentId, reason, details: note, screen });
      setState('sent');
      setNote('');
    } catch (error) {
      setErrorMessage(
        error instanceof Error && error.message
          ? error.message
          : 'ارسال نشد؛ اتصال را بررسی کن و دوباره تلاش کن.',
      );
      setState('error');
    }
  };

  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen((value) => !value);
          setState('idle');
        }}
        className="flex min-h-[44px] items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 cursor-pointer"
      >
        <Flag className="h-3.5 w-3.5" aria-hidden="true" /> {label}
      </button>

      {open && (
        <div className="space-y-3 rounded-2xl border border-rose-500/20 bg-white p-4 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-bold text-slate-800 dark:text-slate-100">اعلام مشکل در این بخش</div>
            <span dir="ltr" className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {contentId}
            </span>
          </div>
          <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
            مشکل را همین‌جا بنویس؛ هرچه دقیق‌تر بنویسی، سریع‌تر برای ادمین روشن می‌شود و درستش می‌کنیم.
          </p>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(REPORT_REASON_LABELS) as ReportReason[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => setReason(option)}
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${
                  reason === option
                    ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {REPORT_REASON_LABELS[option]}
              </button>
            ))}
          </div>
          <textarea
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            placeholder="مثلاً: گزینهٔ ۲ غلط است چون… یا دکمهٔ پاسخ در گوشی من کار نمی‌کند و صفحه هنگ می‌کند."
            aria-label="متن مشکل"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm leading-7 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-400">متن مشکل الزامی است؛ حداقل ۱۰ نویسه بنویس.</span>
            <span className={`tabular-nums ${noteReady ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
              {note.trim().length}
            </span>
          </div>
          <button
            type="button"
            onClick={submit}
            disabled={state === 'sending' || !noteReady}
            className="min-h-[44px] w-full rounded-xl bg-rose-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
          >
            {state === 'sending' ? 'در حال ارسال…' : 'ارسال اعلام مشکل به ادمین'}
          </button>
          {state === 'sent' && (
            <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              گزارش ثبت شد و در صف ادمین است.
            </div>
          )}
          {state === 'error' && (
            <div className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
              {errorMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
