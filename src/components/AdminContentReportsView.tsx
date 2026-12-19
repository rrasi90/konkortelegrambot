import React, { useState } from 'react';
import { Flag, RefreshCw } from 'lucide-react';
import { authedFetch } from '../lib/serverGrading';

interface AdminReport {
  id: string;
  category: string;
  body: string;
  status: string;
  createdAt: string;
  contentType: string | null;
  contentId: string | null;
  telegramUserId: number | null;
}

// وضعیت‌های واقعی ستون status در جدول feedback_threads (مایگریشن ۰۰۲۴)
const STATUS_LABEL: Record<string, string> = {
  new: 'خوانده نشده',
  triaged: 'دسته‌بندی شده',
  open: 'باز',
  pending: 'در انتظار',
  in_progress: 'در حال بررسی',
  waiting_for_user: 'منتظر پاسخ کاربر',
  answered: 'پاسخ داده شده',
  resolved: 'حل‌شده',
  closed: 'بسته',
  rejected: 'رد شده',
};

const CATEGORY_LABEL: Record<string, string> = {
  question_report: 'گزارش سؤال',
  content_issue: 'مشکل محتوا',
  technical: 'مشکل فنی یا صفحه',
  general: 'پیام عمومی',
  suggestion: 'پیشنهاد',
};

const TARGET_LABEL: Record<string, string> = {
  question: 'سؤال',
  card: 'کارت درس',
  flashcard: 'فلش‌کارت',
  audio_episode: 'آموزش صوتی',
  lesson: 'درس',
  book: 'کتاب',
  exam: 'آزمون',
  section: 'بخش',
  screen: 'صفحه',
  app: 'کل برنامه',
};

const formatDate = (value: string): string => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fa-IR') + ' ' + date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
};

/** فهرست گزارش‌های محتوای کاربران؛ فقط برای ادمین دارای مجوز. */
export const AdminContentReportsView: React.FC = () => {
  const [reports, setReports] = useState<AdminReport[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'denied' | 'error'>('idle');

  const load = async () => {
    setState('loading');
    try {
      const response = await authedFetch('/api/admin/content-reports', { method: 'GET' });
      if (response.status === 403) {
        setState('denied');
        return;
      }
      if (!response.ok) throw new Error('failed');
      const data = (await response.json()) as { reports?: AdminReport[] };
      setReports(data.reports ?? []);
      setState('ready');
    } catch {
      setState('error');
    }
  };

  return (
    <div className="panel space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
          <Flag className="h-4 w-4 text-rose-600" aria-hidden="true" /> گزارش‌های محتوای کاربران
        </div>
        <button
          type="button"
          onClick={load}
          disabled={state === 'loading'}
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--card-outline)] px-3 text-xs font-bold text-slate-700 disabled:opacity-50 dark:text-slate-200"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {state === 'loading' ? 'در حال خواندن…' : 'نمایش گزارش‌ها'}
        </button>
      </div>

      {state === 'denied' && (
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
          این بخش فقط برای ادمین دارای مجوز باز است.
        </p>
      )}
      {state === 'error' && (
        <p className="text-xs leading-6 text-rose-600 dark:text-rose-400">گزارش‌ها خوانده نشد؛ اتصال را بررسی کن.</p>
      )}
      {state === 'ready' && reports && reports.length === 0 && (
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">هنوز گزارشی ثبت نشده است.</p>
      )}

      {state === 'ready' && reports && reports.length > 0 && (
        <ul className="space-y-2">
          {reports.map((report) => (
            <li
              key={report.id}
              className="space-y-1 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="rounded-full bg-rose-500/10 px-2 py-0.5 font-bold text-rose-700 dark:text-rose-300">
                  {STATUS_LABEL[report.status] ?? report.status}
                </span>
                <span className="tabular-nums text-slate-500 dark:text-slate-400">{formatDate(report.createdAt)}</span>
              </div>
              <p className="whitespace-pre-line text-xs leading-6 text-slate-800 dark:text-slate-200">{report.body}</p>
              {report.contentId && (
                <p className="text-[10px] text-slate-400" dir="ltr">
                  {report.contentType}: {report.contentId}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
