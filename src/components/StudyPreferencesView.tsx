import React, { useEffect, useState } from 'react';
import { Bell, CalendarDays, CheckCircle2, MessageSquare, Pencil, Target, Clock3, Trash2 } from 'lucide-react';
import type { OnboardingResult, OnboardLevel, OnboardTrack } from './OnboardingModal';
import {
  CAPACITY_OPTIONS,
  REVIEW_CAP_OPTIONS,
  WEEKDAY_LABELS,
  loadStudySettings,
  saveStudySettings,
  type StudyCapacity,
  type StudySettings,
} from '../utils/studySettings';
import { loadReminderRemote, saveReminderRemote, sendAdminMessage, sendTestReminder } from '../lib/feedbackApi';
import { AdminContentReportsView } from './AdminContentReportsView';
import { getMajorsByLevel, resolveCatalogMajorId, type CatalogLevelId } from '../data/catalog';
import { toFaDigits } from '../utils/persianDigits';
import { RangeSlider } from './ui/range-slider';
import { GlassSelect } from './ui/glass-select';
import { Switch } from './ui/switch';

function toCatalogLevelId(level: OnboardLevel): CatalogLevelId {
  if (level === 'bachelor') return 'bachelor';
  if (level === 'phd') return 'doctorate';
  return 'master';
}

const ARSHAD_TRACKS: Array<{ id: OnboardTrack; title: string }> = [
  { id: 'business', title: 'مدیریت بازرگانی' },
  { id: 'industrial', title: 'مدیریت صنعتی' },
  { id: 'technology', title: 'مدیریت تکنولوژی' },
  { id: 'public', title: 'مدیریت دولتی' },
  { id: 'financial', title: 'مدیریت مالی' },
  { id: 'media', title: 'مدیریت رسانه' },
  { id: 'foresight', title: 'آینده‌پژوهی' },
  { id: 'stpolicy', title: 'سیاست‌گذاری علم و فناوری' },
  { id: 'amad', title: 'مدیریت آماد و پشتیبانی' },
];

const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];

function statusClass(ok: boolean): string {
  return ok
    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300';
}

export interface StudyPreferencesViewProps {
  onboarding: OnboardingResult | null;
  onUpdateOnboarding?: (next: OnboardingResult) => void;
  dailyMinutesOverride?: number;
  onDailyMinutesChange?: (minutes: number) => void;
  onDeleteAccount?: () => Promise<boolean> | boolean | void;
}

export const StudyPreferencesView: React.FC<StudyPreferencesViewProps> = ({
  onboarding,
  onUpdateOnboarding,
  dailyMinutesOverride,
  onDailyMinutesChange,
  onDeleteAccount,
}) => {
  const [settings, setSettings] = useState<StudySettings>(() => {
    const loaded = loadStudySettings();
    return typeof dailyMinutesOverride === 'number' && dailyMinutesOverride > 0
      ? { ...loaded, dailyMinutes: dailyMinutesOverride }
      : loaded;
  });
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState('');
  const [messageState, setMessageState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  const [editingPrimary, setEditingPrimary] = useState(false);
  const [draftLevel, setDraftLevel] = useState<OnboardLevel>(onboarding?.level ?? 'arshad');
  const [draftTrack, setDraftTrack] = useState<string>(
    resolveCatalogMajorId(onboarding?.track ?? (onboarding?.level === 'phd' ? 'phd_all' : onboarding?.level === 'bachelor' ? 'bachelor_general' : 'business'))
  );
  const [draftExamDate, setDraftExamDate] = useState<string>(onboarding?.examDate ?? '');
  const [primarySavedNotice, setPrimarySavedNotice] = useState<string | null>(null);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    setDraftLevel(onboarding?.level ?? 'arshad');
    setDraftTrack(
      resolveCatalogMajorId(
        onboarding?.track ?? (onboarding?.level === 'phd' ? 'phd_all' : onboarding?.level === 'bachelor' ? 'bachelor_general' : 'business')
      )
    );
    setDraftExamDate(onboarding?.examDate ?? '');
  }, [onboarding?.level, onboarding?.track, onboarding?.examDate]);

  useEffect(() => {
    if (typeof dailyMinutesOverride === 'number' && dailyMinutesOverride > 0) {
      setSettings((prev) => (prev.dailyMinutes === dailyMinutesOverride ? prev : { ...prev, dailyMinutes: dailyMinutesOverride }));
    }
  }, [dailyMinutesOverride]);

  useEffect(() => {
    let cancelled = false;
    void loadReminderRemote()
      .then((remote) => {
        if (!cancelled && remote) setSettings((prev) => ({ ...prev, reminder: remote }));
      })
      .catch(() => {
        // سرور در دسترس نیست؛ تنظیم محلی معتبر می‌ماند.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (patch: Partial<StudySettings>) => {
    setNotice(null);
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const updateReminder = (patch: Partial<StudySettings['reminder']>) => {
    setNotice(null);
    setSettings((prev) => ({ ...prev, reminder: { ...prev.reminder, ...patch } }));
  };

  const handleSave = async () => {
    setSaving(true);
    saveStudySettings(settings);
    try {
      const remote = await saveReminderRemote(settings.reminder);
      setSettings((prev) => ({ ...prev, reminder: remote }));
      setNotice({ ok: true, text: 'تنظیمات ذخیره شد. یادآور روی سرور ثبت است.' });
    } catch (error) {
      setNotice({
        ok: false,
        text: `${error instanceof Error ? error.message : 'ذخیرهٔ سروری انجام نشد'} تنظیم محلی ذخیره شد؛ ارسال یادآور تا اتصال سرور فعال نمی‌شود.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    saveStudySettings(settings);
    try {
      await saveReminderRemote(settings.reminder);
      await sendTestReminder();
      setNotice({ ok: true, text: 'پیام آزمایشی به تلگرام فرستاده شد.' });
    } catch (error) {
      setNotice({ ok: false, text: error instanceof Error ? error.message : 'ارسال آزمایشی ناموفق بود.' });
    } finally {
      setTesting(false);
    }
  };

  const handleMessage = async () => {
    if (message.trim().length < 5) {
      setMessageState('error');
      return;
    }
    setMessageState('sending');
    try {
      await sendAdminMessage(message);
      setMessageState('sent');
      setMessage('');
    } catch {
      setMessageState('error');
    }
  };

  const draftMajors = getMajorsByLevel(toCatalogLevelId(draftLevel));
  const secondary = settings.secondaryGoal;
  const primaryLabel = onboarding?.level === 'phd'
    ? (getMajorsByLevel('doctorate').find((m) => m.id === resolveCatalogMajorId(onboarding.track))?.titleFa
      ?? 'دکتری تخصصی')
    : onboarding?.level === 'bachelor'
      ? (getMajorsByLevel('bachelor').find((m) => m.id === onboarding?.track)?.titleFa ?? 'کارشناسی (مسیر مطالعه)')
      : (ARSHAD_TRACKS.find((track) => track.id === onboarding?.track)?.title
        ?? getMajorsByLevel('master').find((m) => m.id === onboarding?.track)?.titleFa
        ?? onboarding?.track
        ?? 'ثبت نشده');

  const handleSavePrimary = () => {
    const validMajor = draftMajors.find((m) => m.id === draftTrack)?.id ?? draftMajors[0]?.id ?? null;
    const resolvedTrack: OnboardTrack = draftLevel === 'bachelor'
      ? ((validMajor ?? 'bachelor_general') as OnboardTrack)
      : draftLevel === 'phd'
        ? ((validMajor ?? 'phd_all') as OnboardTrack)
        : ((validMajor ?? 'business') as OnboardTrack);
    const sameGoal = onboarding?.level === draftLevel && onboarding?.track === resolvedTrack;
    const next: OnboardingResult = {
      level: draftLevel,
      track: resolvedTrack,
      tracks: [resolvedTrack],
      examDate: draftExamDate.trim() ? draftExamDate.trim() : null,
      selectedSubjectIds: sameGoal ? onboarding?.selectedSubjectIds : undefined,
      reminder: onboarding?.reminder ?? {
        enabled: settings.reminder.enabled,
        timeLocal: settings.reminder.timeLocal,
      },
    };
    onUpdateOnboarding?.(next);
    setEditingPrimary(false);
    setPrimarySavedNotice('هدف اصلی به‌روزرسانی شد. اگر مقطع یا گرایش تغییر کرده است، درس‌های خود را در بخش پایین بررسی کنید.');
  };

  return (
    <div className="max-w-xl mx-auto space-y-4 my-4">
      <div className="panel p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-extrabold text-slate-900 dark:text-white">هدف اصلی، هدف دوم و ظرفیت</h1>
            <p className="mt-1 text-sm leading-6 text-slate-500 dark:text-slate-400">
              مقطع، گرایش و تاریخ آزمون اصلی همین‌جا قابل تغییر است. هدف دوم اختیاری است.
            </p>
          </div>
          {onUpdateOnboarding && (
            <button
              type="button"
              onClick={() => {
                setPrimarySavedNotice(null);
                setEditingPrimary((prev) => !prev);
              }}
              className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--card-radius-sm)] border border-[var(--card-outline)] bg-[var(--paper)] px-3 text-xs font-bold text-[var(--brand)] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              {editingPrimary ? 'بستن' : 'ویرایش هدف اصلی'}
            </button>
          )}
        </div>
        <div className="mt-3 rounded-[var(--card-radius-sm)] bg-[var(--paper)] px-3 py-2 text-xs leading-5 text-slate-600 dark:text-slate-300">
          هدف اصلی: {onboarding
            ? onboarding.level === 'phd'
              ? primaryLabel
              : onboarding.level === 'bachelor'
                ? primaryLabel
                : `ارشد · ${primaryLabel}`
            : 'هنوز ثبت نشده'}
          {onboarding?.examDate ? ` · ${onboarding.examDate}` : ''}
        </div>
        {editingPrimary && onUpdateOnboarding && (
          <div className="mt-3 space-y-3 rounded-[var(--card-radius-sm)] border border-[var(--card-outline)] bg-[var(--paper)] p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <GlassSelect
                label="مقطع اصلی"
                ariaLabel="مقطع اصلی"
                value={draftLevel}
                options={[
                  { value: 'bachelor', label: 'کارشناسی' },
                  { value: 'arshad', label: 'کارشناسی ارشد' },
                  { value: 'phd', label: 'دکتری تخصصی' },
                ]}
                onValueChange={(val) => {
                  const nextLevel = val as OnboardLevel;
                  setDraftLevel(nextLevel);
                  const majors = getMajorsByLevel(toCatalogLevelId(nextLevel));
                  setDraftTrack(majors[0]?.id ?? '');
                }}
              />
              <GlassSelect
                label="رشته یا گرایش"
                ariaLabel="رشته یا گرایش"
                value={draftTrack}
                options={draftMajors.map((major) => ({ value: major.id, label: major.titleFa }))}
                onValueChange={(val) => setDraftTrack(val)}
              />
            </div>
            <label className="field-label">
              تاریخ آزمون اصلی (اختیاری)
              <input
                aria-label="تاریخ آزمون اصلی"
                type="date"
                value={draftExamDate}
                onChange={(event) => setDraftExamDate(event.target.value)}
                dir="ltr"
                className="field-input mt-1"
              />
            </label>
            <p className="text-[11px] leading-5 text-amber-700 dark:text-amber-300">
              با تغییر مقطع یا گرایش، فهرست درس‌های پیشنهادی در بخش انتخاب درس به‌روز می‌شود.
            </p>
            <button
              type="button"
              onClick={handleSavePrimary}
              className="cta"
            >
              ذخیرهٔ هدف اصلی
            </button>
          </div>
        )}
        {primarySavedNotice && (
          <div className={`mt-3 rounded-[var(--card-radius-sm)] border px-3 py-2 text-xs leading-5 ${statusClass(true)}`}>
            {primarySavedNotice}
          </div>
        )}
      </div>

      <div className="panel p-4 space-y-3">
        <Switch
          checked={Boolean(secondary)}
          onChange={(checked) => update({ secondaryGoal: checked ? { level: 'arshad', track: 'business', examDate: null, weeklyShare: 30 } : null })}
          label="هدف دوم"
          description={secondary ? 'فعال در برنامهٔ هفتگی' : 'خاموش'}
          leading={<Target className="w-4 h-4 text-[var(--brand)]" aria-hidden="true" />}
        />
        {secondary && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <GlassSelect
                label="مقطع"
                value={secondary.level}
                options={[
                  { value: 'arshad', label: 'کارشناسی ارشد' },
                  { value: 'phd', label: 'دکتری' },
                ]}
                onValueChange={(val) => update({ secondaryGoal: { ...secondary, level: val as 'arshad' | 'phd' } })}
              />
              <RangeSlider
                label="سهم هفتگی"
                value={secondary.weeklyShare}
                min={20}
                max={50}
                step={5}
                valueLabel={`${toFaDigits(secondary.weeklyShare)}٪`}
                startIcon="moon"
                endIcon="sun"
                onChange={(nextShare) => update({ secondaryGoal: { ...secondary, weeklyShare: nextShare } })}
              />
            </div>
            {secondary.level === 'arshad' && (
              <GlassSelect
                label="گرایش"
                value={secondary.track}
                options={ARSHAD_TRACKS.map((track) => ({ value: track.id, label: track.title }))}
                onValueChange={(val) => update({ secondaryGoal: { ...secondary, track: val } })}
              />
            )}
            <label className="field-label">
              تاریخ آزمون هدف دوم (اختیاری)
              <input
                type="date"
                value={secondary.examDate ?? ''}
                onChange={(event) => update({ secondaryGoal: { ...secondary, examDate: event.target.value || null } })}
                dir="ltr"
                className="field-input mt-1"
              />
            </label>
            <p className="rounded-[var(--card-radius-sm)] bg-amber-500/10 border border-amber-500/20 px-3 py-2 text-[11px] leading-5 text-amber-700 dark:text-amber-300">
              اگر ظرفیت کم باشد، هدف دوم به «حالت نگه‌داری» می‌رود: یک جلسهٔ کوتاه در هفته، نه برنامهٔ کامل.
            </p>
          </div>
        )}
        <div className="ael-surface-muted space-y-2.5 !p-3.5">
          <RangeSlider
            label="بودجهٔ دقیقهٔ روزانه"
            value={Math.max(15, Math.min(240, settings.dailyMinutes))}
            min={15}
            max={240}
            step={5}
            valueLabel={`${toFaDigits(settings.dailyMinutes)} دقیقه`}
            startIcon="clock"
            endIcon="gauge"
            onChange={(nextMinutes) => {
              update({ dailyMinutes: nextMinutes });
              saveStudySettings({ ...settings, dailyMinutes: nextMinutes });
              onDailyMinutesChange?.(nextMinutes);
            }}
          />
          <label className="flex items-center justify-between gap-2 text-xs text-[var(--text-2)]">
            <span>مقدار دقیق (۵ تا ۷۲۰ دقیقه):</span>
            <input
              type="number"
              min={5}
              max={720}
              step={5}
              value={settings.dailyMinutes}
              onChange={(event) => {
                const nextMinutes = Math.max(5, Math.min(720, Number(event.target.value) || 5));
                update({ dailyMinutes: nextMinutes });
                saveStudySettings({ ...settings, dailyMinutes: nextMinutes });
                onDailyMinutesChange?.(nextMinutes);
              }}
              className="field-input !min-h-[38px] !w-24 text-center tabular-nums"
            />
          </label>
        </div>
        <GlassSelect
          label="ظرفیت امروز"
          value={settings.capacity}
          options={CAPACITY_OPTIONS.map((option) => ({ value: option.id, label: `${option.label}، ${option.hint}` }))}
          onValueChange={(val) => update({ capacity: val as StudyCapacity })}
        />
        <div className="ael-surface-muted !p-3.5">
          <RangeSlider
            label="ساعت مطالعهٔ هفتگی"
            value={Math.max(2, Math.min(80, settings.weeklyHours))}
            min={2}
            max={80}
            step={1}
            valueLabel={`${toFaDigits(settings.weeklyHours)} ساعت`}
            startIcon="clock"
            endIcon="gauge"
            onChange={(nextHours) => update({ weeklyHours: nextHours })}
          />
        </div>
        <GlassSelect
          label="سقف کارت در هر جلسهٔ مرور"
          value={String(settings.reviewCap)}
          options={REVIEW_CAP_OPTIONS.map((cap) => ({ value: String(cap), label: `${toFaDigits(cap)} کارت` }))}
          onValueChange={(val) => update({ reviewCap: Number(val) })}
        />
      </div>

      <div className="panel p-4 space-y-3">
        <Switch
          checked={settings.reminder.enabled}
          onChange={(checked) => updateReminder({ enabled: checked })}
          label="یادآور روزانه"
          description={settings.reminder.enabled ? 'روشن' : 'خاموش'}
          leading={<Bell className="w-4 h-4 text-[var(--brand)]" aria-hidden="true" />}
        />
        <div className="grid grid-cols-2 gap-2">
          <label className="field-label">
            ساعت ارسال
            <input
              type="time"
              step={900}
              value={settings.reminder.timeLocal}
              onChange={(event) => updateReminder({ timeLocal: event.target.value })}
              dir="ltr"
              className="field-input mt-1"
            />
          </label>
          <label className="field-label">
            منطقهٔ زمانی
            <input
              value={settings.reminder.timezone}
              onChange={(event) => updateReminder({ timezone: event.target.value })}
              dir="ltr"
              className="field-input mt-1"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <label className="field-label">
            شروع سکوت
            <input
              type="time"
              value={settings.reminder.quietStart}
              onChange={(event) => updateReminder({ quietStart: event.target.value })}
              dir="ltr"
              className="field-input mt-1"
            />
          </label>
          <label className="field-label">
            پایان سکوت
            <input
              type="time"
              value={settings.reminder.quietEnd}
              onChange={(event) => updateReminder({ quietEnd: event.target.value })}
              dir="ltr"
              className="field-input mt-1"
            />
          </label>
        </div>
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
            <Clock3 className="w-3.5 h-3.5" /> روزهای ارسال
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {WEEK_ORDER.map((day) => {
              const active = settings.reminder.weekdays.includes(day);
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => updateReminder({
                    weekdays: active
                      ? settings.reminder.weekdays.filter((value) => value !== day)
                      : [...settings.reminder.weekdays, day].sort(),
                  })}
                  className={`min-h-[44px] rounded-[var(--card-radius-xs)] px-3 text-xs font-bold cursor-pointer ${active ? 'bg-[var(--brand)] text-white' : 'bg-[var(--paper)] text-slate-500 dark:text-slate-300'}`}
                >
                  {WEEKDAY_LABELS[day]}
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="cta flex-1 disabled:opacity-50"
          >
            {saving ? 'در حال ذخیره…' : 'ذخیرهٔ تنظیمات'}
          </button>
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="min-h-[48px] rounded-[14px] border border-slate-200 px-4 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer disabled:opacity-50"
          >
            {testing ? 'ارسال…' : 'پیام آزمایشی'}
          </button>
        </div>
        {notice && <div className={`rounded-[var(--card-radius-sm)] border px-3 py-2 text-xs leading-5 ${statusClass(notice.ok)}`}>{notice.text}</div>}
      </div>

      <div className="panel p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-800 dark:text-slate-100">
          <MessageSquare className="w-4 h-4 text-emerald-600" /> پیام به ادمین
        </div>
        <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
          اشکال یک کارت یا درس را از دکمهٔ «گزارش» همان محتوا بفرست. این‌جا برای پیشنهاد یا مشکل فنی است.
        </p>
        <textarea
          value={message}
          onChange={(event) => { setMessage(event.target.value); setMessageState('idle'); }}
          rows={3}
          placeholder="پیام کوتاه و مشخص بنویس."
          className="field-input"
        />
        <button
          type="button"
          onClick={handleMessage}
          disabled={messageState === 'sending'}
          className="w-full rounded-[var(--card-radius-sm)] border border-emerald-600/40 bg-emerald-600/10 px-4 py-2.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 cursor-pointer disabled:opacity-50"
        >
          {messageState === 'sending' ? 'در حال ارسال…' : 'ارسال پیام'}
        </button>
        {messageState === 'sent' && (
          <div className="flex items-center gap-2 rounded-[var(--card-radius-sm)] border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4" /> پیام ثبت شد. پاسخ در تلگرام می‌آید.
          </div>
        )}
        {messageState === 'error' && (
          <div className="rounded-[var(--card-radius-sm)] border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            پیام فرستاده نشد؛ اتصال یا متن را بررسی کن.
          </div>
        )}
      </div>

      <AdminContentReportsView />

      {onDeleteAccount && (
        <div className="panel p-4 space-y-3 border border-rose-500/30">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-700 dark:text-rose-300">
            <Trash2 className="w-4 h-4" aria-hidden="true" /> حذف کامل حساب کاربری
          </div>
          <p className="text-xs leading-5 text-slate-600 dark:text-slate-300">
            با حذف حساب، انتخاب درس‌ها، تاریخچهٔ مطالعه، یادآورها و داده‌های ذخیره‌شده روی این دستگاه و سرور پاک می‌شوند. گزارش‌های محتوا به‌صورت ناشناس نگهداری می‌شوند.
          </p>
          <button
            type="button"
            disabled={deleting}
            onClick={async () => {
              if (!deleteArmed) {
                setDeleteArmed(true);
                return;
              }
              setDeleting(true);
              try {
                await onDeleteAccount();
              } finally {
                setDeleting(false);
                setDeleteArmed(false);
              }
            }}
            className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--card-radius-sm)] border border-rose-500/40 bg-rose-500/10 px-4 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer disabled:opacity-50"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>
              {deleting
                ? 'در حال حذف حساب…'
                : deleteArmed
                  ? 'برای تأیید نهایی حذف حساب دوباره بزنید'
                  : 'حذف کامل حساب کاربری'}
            </span>
          </button>
          {deleteArmed && !deleting && (
            <button
              type="button"
              onClick={() => setDeleteArmed(false)}
              className="min-h-[40px] w-full rounded-[var(--card-radius-sm)] text-xs font-bold text-slate-500 dark:text-slate-400 cursor-pointer"
            >
              انصراف
            </button>
          )}
        </div>
      )}

      <div className="flex items-start gap-2 rounded-[var(--card-radius-sm)] border border-[var(--card-outline)] px-3 py-2 text-[11px] leading-5 text-slate-500 dark:text-slate-400">
        <CalendarDays className="w-4 h-4 shrink-0 mt-0.5" />
        یادآور حداکثر یک پیام در روز می‌فرستد و در ساعات سکوت ارسال نمی‌کند. خاموش‌کردن فوری است.
      </div>
    </div>
  );
};
