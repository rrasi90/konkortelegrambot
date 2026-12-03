import React, { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, RefreshCw } from 'lucide-react';
import {
  fetchCourseSelection,
  readCourseSelectionCache,
  syncCourseSelection,
} from '../lib/learningProfile';
import { toFaDigits } from '../utils/persianDigits';

const COURSE_LABELS: Record<string, string> = {
  'financial-management': 'مدیریت مالی',
  'statistics-foundations': 'مبانی آمار و احتمال',
  'phd-management-expansion': 'دروس تکمیلی دکتری مدیریت',
};

function courseLabel(id: string): string {
  return COURSE_LABELS[id] ?? id;
}

interface CourseSelectionCardProps {
  examLevel: string | null;
  subGroupId: string | null;
  onSaved?: () => void;
}

/**
 * انتخاب درس‌های من.
 *
 * کاتالوگ از سرور می‌آید و فقط شناسه‌های شناخته‌شده با برچسب فارسی نمایش داده
 * می‌شوند. شناسهٔ ناشناخته پنهان نمی‌شود، چون کاربر باید بداند دامنه‌اش کامل
 * نگاشت نشده است.
 */
export const CourseSelectionCard: React.FC<CourseSelectionCardProps> = ({
  examLevel,
  subGroupId,
  onSaved,
}) => {
  const cached = useMemo(() => readCourseSelectionCache(), []);
  const [active, setActive] = useState<string[]>(cached?.active ?? []);
  const [known, setKnown] = useState<string[]>([]);
  const [unmapped, setUnmapped] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchCourseSelection().then((snapshot) => {
      if (cancelled) return;
      if (snapshot) {
        setActive(snapshot.active);
        setKnown(snapshot.catalog.knownCourseIds);
        setUnmapped(snapshot.catalog.unmapped);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const options = useMemo(
    () => [...new Set([...known, ...unmapped, ...active])],
    [known, unmapped, active],
  );

  const toggle = (id: string) => {
    setNotice(null);
    setActive((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    const ok = await syncCourseSelection(active, { examLevel, subGroupId });
    setSaving(false);
    if (ok) {
      setNotice('درس‌های شما ذخیره شد.');
      onSaved?.();
      return;
    }
    setNotice('سرور در دسترس نبود؛ انتخاب روی همین دستگاه ماند و بعداً همگام می‌شود.');
  };

  return (
    <section className="panel p-4 space-y-3" aria-labelledby="course-selection-title">
      <div className="flex items-center gap-2">
        <BookOpen className="h-4 w-4 text-emerald-600" aria-hidden="true" />
        <h2 id="course-selection-title" className="text-sm font-bold text-slate-800 dark:text-slate-100">
          درس‌های من
        </h2>
      </div>
      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
        خانه و صف مرور فقط از همین درس‌ها ساخته می‌شود. حذف یک درس، سابقه و کارنامهٔ آن را پاک نمی‌کند.
      </p>

      {!examLevel && (
        <p className="rounded-[var(--card-radius-sm)] border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-800 dark:text-amber-300">
          اول مقطع آزمون را انتخاب کن؛ انتخاب درس بدون مقطع ذخیره نمی‌شود.
        </p>
      )}

      {loading ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">در حال خواندن درس‌ها…</p>
      ) : options.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          کاتالوگ درسی از سرور نرسید؛ با اتصال بعدی دوباره تلاش می‌شود.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {options.map((id) => {
            const isActive = active.includes(id);
            const isKnown = known.length === 0 || known.includes(id);
            return (
              <button
                key={id}
                type="button"
                aria-pressed={isActive}
                onClick={() => toggle(id)}
                className={`flex min-h-[48px] items-center justify-between gap-2 rounded-[var(--card-radius-sm)] border px-3 text-right text-sm font-bold transition-colors ${
                  isActive
                    ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                    : 'border-[var(--card-outline)] bg-[var(--paper)] text-slate-700 dark:text-slate-200'
                }`}
              >
                <span className="min-w-0 truncate">{courseLabel(id)}</span>
                <span className="shrink-0 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isActive ? 'انتخاب‌شده' : isKnown ? 'افزودن' : 'نگاشت نشده'}
                </span>
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || !examLevel}
          className="cta flex-1 disabled:opacity-50"
        >
          {saving ? 'در حال ذخیره…' : 'ذخیرهٔ درس‌های من'}
        </button>
        <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
          {toFaDigits(active.length)} درس انتخاب‌شده
        </span>
      </div>

      {unmapped.length > 0 && (
        <p className="flex items-start gap-2 rounded-[var(--card-radius-sm)] border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11px] leading-5 text-amber-800 dark:text-amber-300">
          <RefreshCw className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          {toFaDigits(unmapped.length)} درس هنوز به محتوای آمادهٔ سرور نگاشت نشده؛ برنامه برای آن‌ها
          با برچسب «نگاشت جزئی» نمایش داده می‌شود.
        </p>
      )}

      {notice && (
        <p className="flex items-center gap-2 rounded-[var(--card-radius-sm)] border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          {notice}
        </p>
      )}
    </section>
  );
};
