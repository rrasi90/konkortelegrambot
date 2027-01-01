import React, { useMemo, useState } from 'react';
import {
  GraduationCap,
  CalendarDays,
  ArrowLeft,
  Sparkles,
  CheckSquare,
  Square,
  ChevronRight,
  Bell,
  BookOpen,
  Heart,
} from 'lucide-react';
import { jalaliToIso, gregorianToJalaliFromIso, formatJalaliFa } from '../utils/jalali';
import { isValidTime } from '../utils/studySettings';
import { MENTOR_LIST, type MentorId } from '../data/mentors';
import { saveMentorId } from '../utils/mentor';
import { MentorCharacter } from './MentorCharacter';
import {
  getMajorsByLevel,
  getSubjectsForMajor,
  getSubjectsForMajors,
  type CatalogLevelId,
} from '../data/catalog';
import { toFaDigits } from '../utils/persianDigits';
import { Switch } from './ui/switch';

/**
 * OnboardingModal — ثبت‌نام سه‌مرحله‌ای داده‌محور (مقطع ← رشته ← درس‌ها) + تاریخ و یادآور
 *
 * داده‌های مقطع، رشته و درس از `src/data/catalog.ts` (`data/catalog/*.json`)
 * خوانده می‌شوند تا افزودن کنکورهای جدید بدون تغییر کد رابط کاربری انجام شود.
 */

export type OnboardTrack =
  | 'phd_all'
  | 'business'
  | 'industrial'
  | 'technology'
  | 'public'
  | 'financial'
  | 'media'
  | 'foresight'
  | 'stpolicy'
  | 'amad'
  | 'bachelor_general';

export type OnboardLevel = 'arshad' | 'phd' | 'bachelor';

export interface OnboardingResult {
  track: OnboardTrack;
  tracks: OnboardTrack[];
  examDate: string | null;
  level: OnboardLevel;
  /** شناسهٔ درس‌هایی که کاربر در گام انتخاب درس برگزیده است (در تنظیمات قابل تغییر). */
  selectedSubjectIds?: string[];
  /** ساعت یادآور روزانه که بعداً از تنظیمات هم قابل تغییر است. */
  reminder?: { enabled: boolean; timeLocal: string };
  /** همراه مطالعهٔ انتخاب‌شده در ثبت‌نام؛ از صفحهٔ امروز هم قابل تغییر است. */
  mentorId?: MentorId;
}

function toCatalogLevelId(level: OnboardLevel): CatalogLevelId {
  if (level === 'phd') return 'doctorate';
  if (level === 'bachelor') return 'bachelor';
  return 'master';
}

function majorSubjectsHintFa(majorId: string): string {
  return getSubjectsForMajor(majorId)
    .map((subject) => subject.shortTitleFa)
    .join('، ');
}

export const OnboardingModal: React.FC<{ onComplete: (r: OnboardingResult) => void }> = ({
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [level, setLevel] = useState<OnboardLevel | null>(null);
  const [mentorId, setMentorId] = useState<MentorId>('owl');
  const [selected, setSelected] = useState<Set<OnboardTrack>>(new Set());
  const [selectedSubjects, setSelectedSubjects] = useState<Set<string>>(new Set());
  const [examDate, setExamDate] = useState<string>('');
  const [jalaliYear, setJalaliYear] = useState<string>('');
  const [jalaliMonth, setJalaliMonth] = useState<string>('');
  const [jalaliDay, setJalaliDay] = useState<string>('');
  const [jalaliError, setJalaliError] = useState<string>('');
  const [reminderEnabled, setReminderEnabled] = useState<boolean>(true);
  const [reminderTime, setReminderTime] = useState<string>('21:00');
  const [reminderError, setReminderError] = useState<string>('');

  const availableMajors = useMemo(
    () => (level ? getMajorsByLevel(toCatalogLevelId(level)) : []),
    [level],
  );

  const tracks: OnboardTrack[] =
    level === 'phd'
      ? selected.size > 0
        ? [...selected]
        : ['phd_all']
      : level === 'arshad'
        ? [...selected]
        : level === 'bachelor'
          ? ['bachelor_general']
          : [];
  const primary: OnboardTrack = tracks[0] ?? 'business';

  const availableSubjects = useMemo(
    () => getSubjectsForMajors(tracks),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [level, tracks.join(',')],
  );

  const applyJalali = () => {
    const jy = Number(jalaliYear);
    const jm = Number(jalaliMonth);
    const jd = Number(jalaliDay);
    const iso = jalaliToIso(jy, jm, jd);
    if (iso) {
      setExamDate(iso);
      setJalaliError('');
    } else {
      setJalaliError('تاریخ شمسی معتبر نیست.');
    }
  };

  const syncFromDateInput = (iso: string) => {
    setExamDate(iso);
    if (iso) {
      const p = gregorianToJalaliFromIso(iso);
      if (p) {
        setJalaliYear(String(p.jy));
        setJalaliMonth(String(p.jm));
        setJalaliDay(String(p.jd));
      }
    } else {
      setJalaliYear('');
      setJalaliMonth('');
      setJalaliDay('');
      setJalaliError('');
    }
  };

  const toggleTrack = (id: OnboardTrack) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const goToSubjectsStep = () => {
    const nextSubjects = getSubjectsForMajors(tracks);
    if (nextSubjects.length > 0) {
      setSelectedSubjects(new Set(nextSubjects.map((s) => s.id)));
    } else {
      setSelectedSubjects(new Set());
    }
    setStep(3);
  };

  const toggleSubject = (id: string) => {
    setSelectedSubjects((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        if (next.size > 1) next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const finish = (skipSchedule = false) => {
    if (!skipSchedule && !isValidTime(reminderTime)) {
      setReminderError('ساعت را به شکل ساعت و دقیقه انتخاب کنید.');
      return;
    }
    const subjectIds =
      selectedSubjects.size > 0
        ? [...selectedSubjects]
        : availableSubjects.map((s) => s.id);
    saveMentorId(mentorId);
    onComplete({
      track: primary,
      tracks,
      examDate: skipSchedule ? null : examDate || null,
      level: level ?? 'arshad',
      selectedSubjectIds: subjectIds,
      reminder: skipSchedule
        ? { enabled: false, timeLocal: reminderTime || '21:00' }
        : { enabled: reminderEnabled, timeLocal: reminderTime },
      mentorId,
    });
  };

  const levelButton = (l: OnboardLevel, title: string, hint: string) => (
    <button
      key={l}
      type="button"
      onClick={() => {
        setLevel(l);
        setSelected(l === 'arshad' ? new Set(['business']) : new Set());
        setStep(2);
      }}
      className="w-full min-h-[48px] rounded-2xl border border-slate-700 bg-slate-800/70 px-5 py-4 text-start text-slate-100 transition-colors cursor-pointer hover:border-[var(--brand-border)]"
    >
      <div className="text-base font-bold">{title}</div>
      <div className="mt-1 text-xs leading-6 text-slate-400">{hint}</div>
      <div className="mt-2 flex items-center gap-1 text-xs font-medium text-[var(--brand)]">
        انتخاب <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
      </div>
    </button>
  );

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/75 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-800 bg-slate-900">
        <div className="border-b border-slate-800 px-6 pb-4 pt-6">
          <div className="mb-1 flex items-center gap-2 text-xs font-bold text-[var(--brand)]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>خوش آمدید — تنظیم مسیر مطالعه</span>
          </div>
          <h2 className="text-lg font-bold leading-7 text-white">
            {step === 1 && 'مقطع هدف شما چیست؟'}
            {step === 2 && 'رشته و گرایش خود را انتخاب کنید'}
            {step === 3 && 'درس‌های موردنظر خود را انتخاب کنید'}
            {step === 4 && 'تاریخ آزمون و ساعت یادآوری روزانه'}
            {step === 5 && 'همراه مطالعه‌ات را انتخاب کن'}
          </h2>
          <div className="mt-3 flex gap-1.5" dir="ltr">
            {[1, 2, 3, 4, 5].map((s) => (
              <div
                key={s}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  s <= step ? 'bg-[var(--brand)]' : 'bg-slate-700'
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
              <GraduationCap className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
              در چه مقطعی شرکت می‌کنید؟
            </div>
            {levelButton(
              'arshad',
              'کارشناسی ارشد (کد ۱۱۴۲)',
              'گرایش‌های بازرگانی، صنعتی، دولتی، مالی، رسانه، تکنولوژی، آینده‌پژوهی، سیاست‌گذاری و آماد',
            )}
            {levelButton(
              'phd',
              'دکتری تخصصی مدیریت (کد ۲۱۶۲)',
              'مبانی سازمان، تئوری‌ها، روش تحقیق، آمار، زبان — مسیر دکتری شامل پوشش کامل مباحث ارشد (پیش‌نیاز) هم می‌شود',
            )}
            {levelButton(
              'bachelor',
              'کارشناسی (مسیر مطالعه)',
              'دفترچه و بانک سؤال کارشناسی هنوز در مخزن نیست؛ این گزینه فقط مسیر مطالعه و برنامه‌ریزی را فعال می‌کند.',
            )}
          </div>
        )}

        {step === 2 && level === 'arshad' && (
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
              <GraduationCap className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
              ارشد — گرایش(های) هدف شما؟
            </div>
            <div className="grid grid-cols-1 gap-2">
              {availableMajors.map((major) => {
                const trackId = major.id as OnboardTrack;
                const active = selected.has(trackId);
                return (
                  <button
                    key={major.id}
                    type="button"
                    onClick={() => toggleTrack(trackId)}
                    className={`flex min-h-[48px] items-start gap-3 rounded-2xl border px-4 py-3 text-start transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-white'
                        : 'border-slate-700 bg-slate-800/60 text-slate-200 hover:border-[var(--brand-border)]'
                    }`}
                  >
                    {active ? (
                      <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                    ) : (
                      <Square className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
                    )}
                    <div>
                      <div className="text-sm font-bold">{major.titleFa}</div>
                      <div className="mt-0.5 text-xs text-slate-400">{major.hintFa}</div>
                      {majorSubjectsHintFa(major.id) && (
                        <div className="mt-1 text-[11px] leading-5 text-slate-400">
                          درس‌های این رشته: {majorSubjectsHintFa(major.id)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[44px] rounded-xl px-3 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                تغییر مقطع
              </button>
              <button
                type="button"
                onClick={goToSubjectsStep}
                disabled={selected.size === 0}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)] disabled:opacity-40 cursor-pointer"
              >
                ادامه
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && level === 'bachelor' && (
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
              <GraduationCap className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
              کارشناسی — مسیر مطالعه
            </div>
            <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-4 text-sm leading-7 text-slate-100">
              برای کارشناسی هیچ دفترچهٔ رسمی، بانک سؤال یا محتوای درسی در این مخزن ثبت نشده است. این انتخاب فقط برنامه‌ریزی و مسیر مطالعه را فعال می‌کند؛ آزمون شبیه‌سازی، کارنامه و کلید پاسخ برای این مقطع ساخته نمی‌شود.
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[44px] rounded-xl px-3 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                تغییر مقطع
              </button>
              <button
                type="button"
                onClick={goToSubjectsStep}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)] cursor-pointer"
              >
                ادامه
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 2 && level === 'phd' && (
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
              <GraduationCap className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
              دکتری تخصصی، رشتهٔ هدف شما چیست؟
            </div>
            <p className="text-xs leading-6 text-slate-400">
              آزمون دکتری برای هر رشته دفترچه و مواد مستقل دارد. اگر انتخاب نکنید، مسیر پیش‌فرض «همهٔ گرایش‌های مدیریت» ثبت می‌شود.
            </p>
            <div className="grid grid-cols-1 gap-2">
              {availableMajors.map((major) => {
                const trackId = major.id as OnboardTrack;
                const active = selected.has(trackId);
                return (
                  <button
                    key={major.id}
                    type="button"
                    onClick={() => toggleTrack(trackId)}
                    className={`flex min-h-[48px] items-start gap-3 rounded-2xl border px-4 py-3 text-start transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-white'
                        : 'border-slate-700 bg-slate-800/60 text-slate-200 hover:border-[var(--brand-border)]'
                    }`}
                  >
                    {active ? (
                      <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand)]" aria-hidden="true" />
                    ) : (
                      <Square className="mt-0.5 h-5 w-5 shrink-0 text-slate-500" aria-hidden="true" />
                    )}
                    <div>
                      <div className="text-sm font-bold">{major.titleFa}</div>
                      <div className="mt-0.5 text-xs text-slate-400">{major.hintFa}</div>
                      {majorSubjectsHintFa(major.id) && (
                        <div className="mt-1 text-[11px] leading-5 text-slate-400">
                          درس‌های این رشته: {majorSubjectsHintFa(major.id)}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="min-h-[44px] rounded-xl px-3 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                تغییر مقطع
              </button>
              <button
                type="button"
                onClick={goToSubjectsStep}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)] cursor-pointer"
              >
                ادامه
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
              <BookOpen className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
              درس‌های مرتبط با رشتهٔ انتخابی شما
            </div>
            <p className="text-xs leading-6 text-slate-400">
              درس‌هایی را که الان می‌خواهید بخوانید انتخاب کنید. هر زمان خواستید از بخش تنظیمات می‌توانید درس اضافه یا حذف کنید.
            </p>
            {availableSubjects.length === 0 ? (
              <p className="rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-3 text-xs leading-6 text-slate-300">
                هنوز درس فعالی برای این مقطع در کاتالوگ ثبت نشده است؛ پس از افزودن محتوا می‌توانید از تنظیمات انتخاب کنید.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {availableSubjects.map((subject) => {
                  const active = selectedSubjects.has(subject.id);
                  return (
                    <Switch
                      key={subject.id}
                      checked={active}
                      onChange={() => toggleSubject(subject.id)}
                      label={subject.titleFa}
                      description={active ? 'در برنامهٔ شروع قرار گرفت' : 'برای افزودن روشن کنید'}
                      leading={
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: subject.hue }}
                          aria-hidden="true"
                        />
                      }
                    />
                  );
                })}
              </div>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="min-h-[44px] rounded-xl px-3 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                تغییر رشته
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)] cursor-pointer"
              >
                ادامه ({availableSubjects.length > 0 ? toFaDigits(selectedSubjects.size) : 'رد شدن'})
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4 p-5">
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
                <CalendarDays className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                تاریخ آزمون (اختیاری)
              </div>
              <input
                type="date"
                value={examDate}
                onChange={(e) => syncFromDateInput(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-slate-100"
                dir="ltr"
              />
              <div className="grid grid-cols-3 gap-2" dir="ltr">
                <input
                  inputMode="numeric"
                  placeholder="1405"
                  value={jalaliYear}
                  onChange={(e) => setJalaliYear(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100"
                />
                <input
                  inputMode="numeric"
                  placeholder="12"
                  value={jalaliMonth}
                  onChange={(e) => setJalaliMonth(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100"
                />
                <input
                  inputMode="numeric"
                  placeholder="29"
                  value={jalaliDay}
                  onChange={(e) => setJalaliDay(e.target.value)}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-sm text-slate-100"
                />
              </div>
              <button
                type="button"
                onClick={applyJalali}
                className="min-h-[40px] w-full rounded-xl border border-slate-600 px-3 text-xs text-slate-200 cursor-pointer"
              >
                اعمال تاریخ شمسی
              </button>
              {jalaliError && <p className="text-xs text-rose-400">{jalaliError}</p>}
              {examDate && (
                <p className="text-xs text-slate-400">
                  تاریخ انتخاب‌شده (شمسی): {formatJalaliFa(examDate)}
                </p>
              )}
            </div>

            <div className="space-y-2 border-t border-slate-800 pt-4">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
                <Bell className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                ساعت یادآوری روزانه
              </div>
              <label className="block text-xs font-bold text-slate-300">
                ساعت یادآوری
                <input
                  type="time"
                  step={900}
                  aria-label="ساعت یادآوری"
                  value={reminderTime}
                  onChange={(event) => {
                    setReminderTime(event.target.value);
                    setReminderError('');
                  }}
                  dir="ltr"
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-800 px-3 py-2.5 text-sm text-slate-100"
                />
              </label>
              <button
                type="button"
                onClick={() => setReminderEnabled((value) => !value)}
                className={`min-h-[44px] w-full rounded-xl border px-3 text-xs font-bold cursor-pointer ${
                  reminderEnabled
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-white'
                    : 'border-slate-700 bg-slate-800/60 text-slate-300'
                }`}
              >
                {reminderEnabled ? 'یادآور روزانه روشن است' : 'یادآور روزانه خاموش است'}
              </button>
              {reminderError && <p className="text-xs text-rose-400">{reminderError}</p>}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="min-h-[44px] rounded-xl px-3 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                بازگشت به درس‌ها
              </button>
              <button
                type="button"
                onClick={() => setStep(5)}
                className="flex min-h-[48px] items-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)] cursor-pointer"
              >
                ادامه
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => finish(true)}
              className="min-h-[44px] w-full rounded-xl px-3 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
            >
              بعداً تنظیم می‌کنم
            </button>
          </div>
        )}

        {step === 5 && (
          <div className="space-y-4 p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-200">
              <Heart className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
              کدام همراه در مسیر مطالعه کنارت باشد؟
            </div>
            <p className="text-xs leading-6 text-slate-400">
              همراه مطالعه در صفحهٔ امروز جمله‌های انگیزشی می‌گوید و یادت می‌اندازد که یک قدم جلوتری. هر وقت خواستی از همان صفحه عوضش کن.
            </p>
            <div className="grid grid-cols-1 gap-2">
              {MENTOR_LIST.map((mentor) => {
                const active = mentorId === mentor.id;
                return (
                  <button
                    key={mentor.id}
                    type="button"
                    onClick={() => setMentorId(mentor.id)}
                    aria-pressed={active}
                    className={`flex min-h-[56px] items-center gap-3 rounded-2xl border px-3 py-2.5 text-start transition-colors cursor-pointer ${
                      active
                        ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-white'
                        : 'border-slate-700 bg-slate-800/60 text-slate-200 hover:border-[var(--brand-border)]'
                    }`}
                  >
                    <MentorCharacter mentorId={mentor.id} size={56} decorative />
                    <span className="min-w-0">
                      <span className="block text-sm font-bold">{mentor.name}</span>
                      <span className="mt-0.5 block text-[11px] font-medium text-slate-400">{mentor.title}</span>
                      <span className="mt-0.5 block text-xs leading-5 text-slate-300">{mentor.intro}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={() => setStep(4)}
                className="min-h-[44px] rounded-xl px-3 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                بازگشت
              </button>
              <button
                type="button"
                onClick={() => finish(false)}
                className="flex min-h-[48px] items-center gap-2 rounded-xl bg-[var(--brand)] px-5 text-sm font-bold text-[var(--brand-ink)] hover:bg-[var(--brand-hover)] cursor-pointer"
              >
                شروع کنیم
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
