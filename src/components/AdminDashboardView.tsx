import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Flag,
  Inbox,
  MessageSquare,
  RefreshCw,
  Send,
  Settings,
  TrendingUp,
  Users,
} from 'lucide-react';
import { authedFetch } from '../lib/serverGrading';
import { toFaDigits } from '../utils/persianDigits';

interface AdminStats {
  usersTotal: number;
  users7d: number;
  users30d: number;
  questionsVisible: number;
  questionsTotal: number;
  flashcardsActive: number;
  examsTotal: number;
  answersTotal: number;
  reviewsTotal: number;
  threadsTotal: number;
  threadsOpen: number;
  threadsNew: number;
  contentReportsTotal: number;
  contentReportsOpen: number;
  telegramMessagesTotal: number;
  telegramMessages7d: number;
  totalStudyMinutes: number;
  avgStudyMinutesAll: number;
  avgStudyMinutesActive: number;
  activeStudyUsers: number;
  topUser: AdminStudyUser | null;
}

interface AdminStudyUser {
  id: string;
  telegramUserId: number;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  displayName: string;
  studySeconds: number;
  studyMinutes: number;
  attempts: number;
  answers: number;
  reviews: number;
  exams: number;
  lastActiveAt: string | null;
  createdAt: string;
}

interface AdminDailyPoint {
  date: string;
  signups: number;
  answers: number;
  reviews: number;
  attempts: number;
  exams: number;
  telegramMessages: number;
  activeUsers: number;
}

interface AdminCountItem {
  key: string;
  count: number;
}

interface AdminSubjectItem {
  key: string;
  title: string;
  visible?: number;
  total?: number;
  count?: number;
}

interface AdminAnalytics {
  study: {
    totalUsers: number;
    activeUsers: number;
    totalSeconds: number;
    totalMinutes: number;
    avgMinutesAll: number;
    avgMinutesActive: number;
    topUser: AdminStudyUser | null;
    users: AdminStudyUser[];
  };
  daily: AdminDailyPoint[];
  reports: {
    byStatus: AdminCountItem[];
    byCategory: AdminCountItem[];
  };
  questions: {
    byLevel: AdminSubjectItem[];
    bySubject: AdminSubjectItem[];
  };
  flashcards: {
    bySubject: AdminSubjectItem[];
  };
  usersByLevel: AdminSubjectItem[];
  exams: { total: number; submitted: number; avgScorePercent: number };
  telegram: { totalMessages: number; uniqueSenders: number; lastMessageAt: string | null };
}

interface AdminReport {
  id: string;
  source?: 'feedback' | 'content_report';
  category: string;
  body: string;
  status: string;
  createdAt: string;
  contentType: string | null;
  contentId: string | null;
  userId?: string | null;
  telegramUserId: number | null;
  messageCount?: number;
}

interface FeedbackMessage {
  id: string;
  authorKind: 'user' | 'admin' | string;
  authorId: string | null;
  body: string;
  isInternalNote: boolean;
  createdAt: string;
}

interface TelegramInboundMessage {
  id: number;
  updateId: number;
  messageId: number | null;
  chatId: number | null;
  senderTelegramId: number | null;
  senderUsername: string | null;
  senderName: string | null;
  kind: string;
  text: string;
  receivedAt: string;
}

interface AdminSettings {
  welcomeMessage: string;
  defaultDailyGoalQuestions: number;
  defaultDailyGoalCards: number;
}

const TAB_LABELS = {
  overview: 'نمای کلی',
  analytics: 'آمار و نمودار',
  users: 'کاربران',
  reports: 'گزارش‌ها و اعتراضات',
  messages: 'پیام‌های تلگرام',
  broadcast: 'پیام همگانی',
  settings: 'تنظیمات',
} as const;

type AdminTab = keyof typeof TAB_LABELS;

// وضعیت‌های واقعی ستون status در جدول feedback_threads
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

const STATUS_OPTIONS = Object.keys(STATUS_LABEL);

const CATEGORY_LABEL: Record<string, string> = {
  question_report: 'گزارش سؤال',
  content_issue: 'مشکل محتوا',
  technical: 'مشکل فنی یا صفحه',
  general: 'پیام عمومی',
  suggestion: 'پیشنهاد',
};

function statusClass(status: string): string {
  if (status === 'resolved' || status === 'closed' || status === 'answered') {
    return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
  }
  if (status === 'rejected') {
    return 'bg-slate-500/10 text-slate-600 dark:text-slate-300';
  }
  if (status === 'in_progress' || status === 'triaged' || status === 'open') {
    return 'bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }
  return 'bg-rose-500/10 text-rose-700 dark:text-rose-300';
}

const formatDate = (value: string): string => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return (
    date.toLocaleDateString('fa-IR') +
    ' ' +
    date.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' })
  );
};

function formatDuration(totalSeconds: number): string {
  const sec = Math.max(0, Math.round(totalSeconds));
  if (sec < 60) return sec > 0 ? 'کمتر از ۱ دقیقه' : 'بدون فعالیت';
  const totalMinutes = Math.round(sec / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${toFaDigits(minutes)} دقیقه`;
  if (minutes === 0) return `${toFaDigits(hours)} ساعت`;
  return `${toFaDigits(hours)} ساعت و ${toFaDigits(minutes)} دقیقه`;
}

function formatMinutes(minutes: number): string {
  return formatDuration(Math.round(minutes * 60));
}

function shortDayLabel(value: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('fa-IR', { month: 'numeric', day: 'numeric' });
}

const MiniBarChart: React.FC<{
  title: string;
  points: { label: string; value: number }[];
  unit?: string;
}> = ({ title, points, unit }) => {
  const max = Math.max(1, ...points.map((point) => point.value));
  const total = points.reduce((sum, point) => sum + point.value, 0);
  return (
    <section className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
          <BarChart3 className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" /> {title}
        </div>
        <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {toFaDigits(total)} {unit ?? ''}
        </span>
      </div>
      <div
        className="mt-3 flex h-32 items-end gap-1"
        role="img"
        aria-label={`${title}: مجموع ${toFaDigits(total)}`}
      >
        {points.map((point, index) => {
          const height = point.value > 0 ? Math.max(8, Math.round((point.value / max) * 100)) : 2;
          return (
            <div
              key={`${point.label}-${index}`}
              className="flex min-w-0 flex-1 flex-col items-center gap-1"
              title={`${point.label}: ${toFaDigits(point.value)}`}
            >
              <span className="text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                {point.value > 0 ? toFaDigits(point.value) : ''}
              </span>
              <div className="flex h-20 w-full items-end justify-center">
                <div
                  className="w-full max-w-[18px] rounded-t-md bg-[var(--brand)]"
                  style={{ height: `${height}%`, opacity: point.value > 0 ? 1 : 0.18 }}
                />
              </div>
              <span className="w-full truncate text-center text-[10px] tabular-nums text-slate-400">
                {index % 2 === 0 ? point.label : ''}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
};

const BreakdownList: React.FC<{
  title: string;
  items: { label: string; value: number; hint?: string }[];
  emptyText?: string;
}> = ({ title, items, emptyText = 'داده‌ای ثبت نشده است.' }) => {
  const max = Math.max(1, ...items.map((item) => item.value));
  return (
    <section className="space-y-2 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
      <div className="text-sm font-bold text-slate-700 dark:text-slate-200">{title}</div>
      {items.length === 0 ? (
        <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {items.map((item, index) => (
            <li key={`${item.label}-${index}`} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-200">
                <span className="truncate">{item.label}</span>
                <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                  {toFaDigits(item.value)}
                  {item.hint ? ` · ${item.hint}` : ''}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                <div
                  className="h-full rounded-full bg-[var(--brand)]"
                  style={{ width: `${Math.max(item.value > 0 ? 4 : 0, Math.round((item.value / max) * 100))}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
};

async function readErrorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as {
      error?: string | { message?: string };
      message?: string;
    };
    if (typeof data.error === 'string') return data.error;
    if (data.error && typeof data.error === 'object' && data.error.message) {
      return data.error.message;
    }
    if (typeof data.message === 'string') return data.message;
  } catch {
    // پاسخ JSON نبود؛ پیام پیش‌فرض برگردانده می‌شود.
  }
  return fallback;
}

export interface AdminDashboardViewProps {
  /** بازگشت به برنامهٔ عادی؛ در مسیر جدای مدیریت از ربات نمایش داده می‌شود. */
  onExit?: () => void;
  /** وقتی کاربر مالک نیست یا دسترسی رد شد، برنامه به نمای عادی برمی‌گردد. */
  onDenied?: () => void;
}

/**
 * داشبورد جدای مدیریت: نمای کلی، آمار و نمودار، کاربران، گزارش‌ها و اعتراضات،
 * پیام‌های تلگرام و تنظیمات؛ فقط پس از تأیید `/api/admin/me` برای مالک رندر می‌شود.
 */
export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({ onExit, onDenied }) => {
  const onDeniedRef = useRef(onDenied);
  onDeniedRef.current = onDenied;
  const [access, setAccess] = useState<'checking' | 'denied' | 'allowed' | 'error'>('checking');
  const [tab, setTab] = useState<AdminTab>('overview');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [reports, setReports] = useState<AdminReport[] | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [telegramMessages, setTelegramMessages] = useState<TelegramInboundMessage[] | null>(null);
  const [broadcastText, setBroadcastText] = useState('');
  const [broadcastBusy, setBroadcastBusy] = useState(false);
  const [broadcastResult, setBroadcastResult] = useState<{
    dryRun: boolean;
    total: number;
    sent: number;
    failed: number;
  } | null>(null);

  const [selected, setSelected] = useState<AdminReport | null>(null);
  const [threadMessages, setThreadMessages] = useState<FeedbackMessage[] | null>(null);
  const [threadStatus, setThreadStatus] = useState<string>('new');
  const [replyText, setReplyText] = useState('');
  const [internalNote, setInternalNote] = useState(false);
  const [replyBusy, setReplyBusy] = useState(false);

  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [webhookInfo, setWebhookInfo] = useState<{
    url: string;
    pendingUpdateCount: number;
    lastErrorMessage: string | null;
  } | null>(null);

  const loadStats = useCallback(async () => {
    const response = await authedFetch('/api/admin/stats', { method: 'GET' });
    if (!response.ok) throw new Error(await readErrorMessage(response, 'آمار خوانده نشد'));
    const data = (await response.json()) as { stats: AdminStats };
    setStats(data.stats);
  }, []);

  const loadAnalytics = useCallback(async () => {
    const response = await authedFetch('/api/admin/analytics', { method: 'GET' });
    if (!response.ok) throw new Error(await readErrorMessage(response, 'آمار و نمودارها خوانده نشد'));
    const data = (await response.json()) as { analytics: AdminAnalytics };
    setAnalytics(data.analytics);
  }, []);

  const loadReports = useCallback(
    async (status: string) => {
      const query = status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : '';
      const response = await authedFetch(`/api/admin/reports${query}`, { method: 'GET' });
      if (!response.ok) throw new Error(await readErrorMessage(response, 'گزارش‌ها خوانده نشد'));
      const data = (await response.json()) as { reports?: AdminReport[] };
      setReports(data.reports ?? []);
    },
    [],
  );

  const loadTelegramMessages = useCallback(async () => {
    const response = await authedFetch('/api/admin/telegram-messages?limit=100', { method: 'GET' });
    if (!response.ok) throw new Error(await readErrorMessage(response, 'پیام‌ها خوانده نشد'));
    const data = (await response.json()) as { messages?: TelegramInboundMessage[] };
    setTelegramMessages(data.messages ?? []);
  }, []);

  const loadSettings = useCallback(async () => {
    const response = await authedFetch('/api/admin/settings', { method: 'GET' });
    if (!response.ok) throw new Error(await readErrorMessage(response, 'تنظیمات خوانده نشد'));
    const data = (await response.json()) as { settings: AdminSettings };
    setSettings(data.settings);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await authedFetch('/api/admin/me', { method: 'GET' });
        if (cancelled) return;
        if (response.status === 403) {
          setAccess('denied');
          onDeniedRef.current?.();
          return;
        }
        if (!response.ok) {
          setAccess('error');
          onDeniedRef.current?.();
          return;
        }
        setAccess('allowed');
      } catch {
        if (!cancelled) {
          setAccess('error');
          onDeniedRef.current?.();
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshActive = useCallback(async () => {
    setBusy(true);
    setNotice(null);
    try {
      if (tab === 'overview') await loadStats();
      else if (tab === 'analytics' || tab === 'users') await loadAnalytics();
      else if (tab === 'reports') await loadReports(statusFilter);
      else if (tab === 'messages') await loadTelegramMessages();
      else if (tab === 'settings') await loadSettings();
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'خواندن اطلاعات ناموفق بود.',
      });
    } finally {
      setBusy(false);
    }
  }, [tab, statusFilter, loadStats, loadAnalytics, loadReports, loadTelegramMessages, loadSettings]);

  useEffect(() => {
    if (access !== 'allowed') return;
    let cancelled = false;
    setBusy(true);
    setNotice(null);
    const run = async () => {
      try {
        if (tab === 'overview') await loadStats();
        else if (tab === 'analytics' || tab === 'users') await loadAnalytics();
        else if (tab === 'reports') await loadReports(statusFilter);
        else if (tab === 'messages') await loadTelegramMessages();
        else if (tab === 'settings') await loadSettings();
      } catch (error) {
        if (!cancelled) {
          setNotice({
            ok: false,
            text: error instanceof Error ? error.message : 'خواندن اطلاعات ناموفق بود.',
          });
        }
      } finally {
        if (!cancelled) setBusy(false);
      }
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [access, tab, statusFilter, loadStats, loadAnalytics, loadReports, loadTelegramMessages, loadSettings]);

  const openThread = async (report: AdminReport) => {
    setSelected(report);
    setThreadMessages(null);
    setThreadStatus(report.status);
    setReplyText('');
    setInternalNote(false);
    setNotice(null);
    if (report.source === 'content_report') return;
    try {
      const response = await authedFetch(
        `/api/admin/reports/${encodeURIComponent(report.id)}/messages`,
        { method: 'GET' },
      );
      if (!response.ok) throw new Error(await readErrorMessage(response, 'گفتگو خوانده نشد'));
      const data = (await response.json()) as { messages?: FeedbackMessage[] };
      setThreadMessages(data.messages ?? []);
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'گفتگو خوانده نشد.',
      });
    }
  };

  const saveStatus = async () => {
    if (!selected) return;
    setReplyBusy(true);
    setNotice(null);
    try {
      const response = await authedFetch(
        `/api/admin/reports/${encodeURIComponent(selected.id)}/status`,
        { method: 'POST', body: JSON.stringify({ status: threadStatus }) },
      );
      if (!response.ok) throw new Error(await readErrorMessage(response, 'تغییر وضعیت ناموفق بود'));
      setSelected({ ...selected, status: threadStatus });
      await loadReports(statusFilter);
      setNotice({ ok: true, text: 'وضعیت گزارش ذخیره شد.' });
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'تغییر وضعیت ناموفق بود.',
      });
    } finally {
      setReplyBusy(false);
    }
  };

  const sendReply = async () => {
    if (!selected) return;
    if (replyText.trim().length < 2) {
      setNotice({ ok: false, text: 'متن پاسخ را بنویس.' });
      return;
    }
    setReplyBusy(true);
    setNotice(null);
    try {
      const response = await authedFetch(
        `/api/admin/reports/${encodeURIComponent(selected.id)}/reply`,
        {
          method: 'POST',
          body: JSON.stringify({ reply: replyText.trim(), internalNote }),
        },
      );
      if (!response.ok) throw new Error(await readErrorMessage(response, 'ارسال پاسخ ناموفق بود'));
      const data = (await response.json()) as { ok?: boolean; internal?: boolean; status?: string };
      setReplyText('');
      if (data.internal) {
        setNotice({ ok: true, text: 'یادداشت داخلی ثبت شد.' });
      } else if (data.ok) {
        setNotice({ ok: true, text: 'پاسخ در تلگرام برای کاربر فرستاده شد.' });
      } else {
        setNotice({
          ok: false,
          text: 'ارسال به تلگرام قطعی نشد؛ پیام برای پیگیری ثبت شد.',
        });
      }
      const messagesResponse = await authedFetch(
        `/api/admin/reports/${encodeURIComponent(selected.id)}/messages`,
        { method: 'GET' },
      );
      if (messagesResponse.ok) {
        const messagesData = (await messagesResponse.json()) as { messages?: FeedbackMessage[] };
        setThreadMessages(messagesData.messages ?? []);
      }
      await loadReports(statusFilter);
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'ارسال پاسخ ناموفق بود.',
      });
    } finally {
      setReplyBusy(false);
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    setBusy(true);
    setNotice(null);
    try {
      const response = await authedFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(settings),
      });
      if (!response.ok) throw new Error(await readErrorMessage(response, 'ذخیرهٔ تنظیمات ناموفق بود'));
      const data = (await response.json()) as { settings: AdminSettings };
      setSettings(data.settings);
      setNotice({ ok: true, text: 'تنظیمات ذخیره شد.' });
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'ذخیرهٔ تنظیمات ناموفق بود.',
      });
    } finally {
      setBusy(false);
    }
  };

  const runBroadcast = async (dryRun: boolean) => {
    const text = broadcastText.trim();
    if (text.length < 2) {
      setNotice({ ok: false, text: 'متن پیام همگانی را بنویس.' });
      return;
    }
    if (
      !dryRun &&
      !window.confirm(
        'این پیام برای همهٔ کاربرانی که در تلگرام ربات را شروع کرده‌اند فرستاده می‌شود. ادامه می‌دهید؟',
      )
    ) {
      return;
    }
    setBroadcastBusy(true);
    setNotice(null);
    setBroadcastResult(null);
    try {
      const response = await authedFetch('/api/admin/broadcast', {
        method: 'POST',
        body: JSON.stringify({ text, dryRun }),
      });
      if (!response.ok) {
        throw new Error(await readErrorMessage(response, 'ارسال پیام همگانی ناموفق بود'));
      }
      const data = (await response.json()) as {
        dryRun?: boolean;
        total?: number;
        sent?: number;
        failed?: number;
      };
      const result = {
        dryRun: Boolean(data.dryRun),
        total: data.total ?? 0,
        sent: data.sent ?? 0,
        failed: data.failed ?? 0,
      };
      setBroadcastResult(result);
      if (result.dryRun) {
        setNotice({
          ok: true,
          text: `آزمایش ارسال: ${toFaDigits(result.total)} گیرنده آماده است و پیامی فرستاده نشد.`,
        });
      } else {
        setNotice({
          ok: result.failed === 0,
          text:
            result.failed === 0
              ? `پیام همگانی برای ${toFaDigits(result.sent)} کاربر فرستاده شد.`
              : `${toFaDigits(result.sent)} پیام فرستاده شد و ${toFaDigits(result.failed)} مورد ناموفق بود.`,
        });
      }
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'ارسال پیام همگانی ناموفق بود.',
      });
    } finally {
      setBroadcastBusy(false);
    }
  };

  const checkWebhook = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const response = await authedFetch('/api/admin/telegram/webhook-info', { method: 'GET' });
      if (!response.ok) throw new Error(await readErrorMessage(response, 'وضعیت وب‌هوک خوانده نشد'));
      const data = (await response.json()) as {
        info: { url: string; pendingUpdateCount: number; lastErrorMessage: string | null };
      };
      setWebhookInfo(data.info);
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'وضعیت وب‌هوک خوانده نشد.',
      });
    } finally {
      setBusy(false);
    }
  };

  const applyWebhook = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const response = await authedFetch('/api/admin/telegram/webhook/set', {
        method: 'POST',
        body: '{}',
      });
      if (!response.ok) throw new Error(await readErrorMessage(response, 'تنظیم وب‌هوک ناموفق بود'));
      setNotice({ ok: true, text: 'وب‌هوک تلگرام روی دامنهٔ این اپ تنظیم شد.' });
      await checkWebhook();
    } catch (error) {
      setNotice({
        ok: false,
        text: error instanceof Error ? error.message : 'تنظیم وب‌هوک ناموفق بود.',
      });
    } finally {
      setBusy(false);
    }
  };

  // پنل مدیریت فقط برای ادمین دارای مجوز رندر می‌شود. برای سایر کاربران
  // هیچ نشانه یا کادری از این بخش نمایش داده نمی‌شود.
  if (access !== 'allowed') {
    return null;
  }

  return (
    <main dir="rtl" className="min-h-dvh bg-[var(--paper)] px-3 py-4 text-[var(--text)] sm:px-5">
      <div className="mx-auto max-w-5xl" data-testid="admin-dashboard">
        <div className="panel space-y-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
                <Flag className="h-4 w-4 text-rose-600" aria-hidden="true" /> داشبورد مدیریت
              </div>
              <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">
                آمار کاربران، نمودارهای هر بخش و رسیدگی به گزارش‌ها و اعتراض‌ها؛ فقط برای مالک.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onExit && (
                <button
                  type="button"
                  onClick={onExit}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--card-outline)] px-3 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  بازگشت به برنامه
                </button>
              )}
              <button
                type="button"
                onClick={() => void refreshActive()}
                disabled={busy}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--card-outline)] px-3 text-xs font-bold text-slate-700 disabled:opacity-50 dark:text-slate-200 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
                {busy ? 'در حال به‌روزرسانی…' : 'به‌روزرسانی'}
              </button>
            </div>
          </div>

      <div role="tablist" aria-label="بخش‌های پنل مدیریت" className="grid grid-cols-3 gap-1.5 sm:grid-cols-7">
        {(Object.keys(TAB_LABELS) as AdminTab[]).map((key) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTab(key);
                setSelected(null);
                setNotice(null);
              }}
              className={`min-h-[44px] rounded-xl px-2 text-xs font-bold cursor-pointer ${
                active
                  ? 'bg-[var(--brand)] text-white'
                  : 'border border-[var(--card-outline)] bg-[var(--paper)] text-slate-600 dark:text-slate-300'
              }`}
            >
              {TAB_LABELS[key]}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className={`rounded-xl border px-3 py-2 text-xs leading-6 ${
            notice.ok
              ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </div>
      )}

      {tab === 'overview' && (
        <div className="space-y-3">
          {!stats && !busy && (
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">آماری برای نمایش نیست.</p>
          )}
          {stats && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                {
                  label: 'میانگین کارکرد هر کاربر',
                  value: formatMinutes(stats.avgStudyMinutesAll),
                  hint: `میانگین کاربران فعال: ${formatMinutes(stats.avgStudyMinutesActive)}`,
                },
                {
                  label: 'بیشترین ساعت مطالعه',
                  value: stats.topUser ? stats.topUser.displayName : 'بدون فعالیت',
                  hint: stats.topUser
                    ? `${formatDuration(stats.topUser.studySeconds)}${stats.topUser.username ? ` · @${stats.topUser.username}` : ''}`
                    : 'هنوز فعالیتی ثبت نشده است',
                },
                { label: 'کاربران', value: toFaDigits(stats.usersTotal), hint: `${toFaDigits(stats.users7d)} نفر در ۷ روز اخیر` },
                { label: 'مجموع زمان مطالعه', value: formatMinutes(stats.totalStudyMinutes), hint: `${toFaDigits(stats.activeStudyUsers)} کاربر فعال` },
                { label: 'گزارش‌های باز', value: toFaDigits(stats.threadsOpen + stats.contentReportsOpen), hint: `${toFaDigits(stats.threadsNew)} گزارش جدید` },
                { label: 'کل گزارش‌ها', value: toFaDigits(stats.threadsTotal + stats.contentReportsTotal), hint: `${toFaDigits(stats.contentReportsTotal)} از فرم گزارش محتوا` },
                { label: 'پیام‌های تلگرام', value: toFaDigits(stats.telegramMessagesTotal), hint: `${toFaDigits(stats.telegramMessages7d)} پیام در ۷ روز اخیر` },
                { label: 'سؤال‌های قابل نمایش', value: toFaDigits(stats.questionsVisible), hint: `از ${toFaDigits(stats.questionsTotal)} سؤال` },
                { label: 'فلش‌کارت‌های فعال', value: toFaDigits(stats.flashcardsActive), hint: 'دارای تأیید و بدون قرنطینه' },
                { label: 'آزمون‌ها', value: toFaDigits(stats.examsTotal), hint: `${toFaDigits(stats.answersTotal)} پاسخ ثبت‌شده` },
                { label: 'مرورهای فلش‌کارت', value: toFaDigits(stats.reviewsTotal), hint: 'همهٔ مرورهای ثبت‌شده' },
                { label: 'کاربران ۳۰ روز اخیر', value: toFaDigits(stats.users30d), hint: 'ثبت‌نام تازه' },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3"
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                    <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" /> {card.label}
                  </div>
                  <div className="mt-1 break-words text-lg font-extrabold tabular-nums text-slate-900 dark:text-white">
                    {card.value}
                  </div>
                  <div className="mt-0.5 text-xs leading-5 text-slate-400">{card.hint}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'analytics' && (
        <div className="space-y-4">
          {!analytics && !busy && (
            <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">آماری برای نمایش نیست.</p>
          )}
          {analytics && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  {
                    label: 'میانگین کارکرد همه کاربران',
                    value: formatMinutes(analytics.study.avgMinutesAll),
                    hint: `${toFaDigits(analytics.study.totalUsers)} کاربر ثبت‌شده`,
                  },
                  {
                    label: 'میانگین کاربران فعال',
                    value: formatMinutes(analytics.study.avgMinutesActive),
                    hint: `${toFaDigits(analytics.study.activeUsers)} کاربر فعال`,
                  },
                  {
                    label: 'مجموع زمان مطالعه',
                    value: formatMinutes(analytics.study.totalMinutes),
                    hint: 'تخمین از رویدادهای ثبت‌شده',
                  },
                  {
                    label: 'بیشترین ساعت مطالعه',
                    value: analytics.study.topUser ? analytics.study.topUser.displayName : 'بدون فعالیت',
                    hint: analytics.study.topUser
                      ? formatDuration(analytics.study.topUser.studySeconds)
                      : 'هنوز فعالیتی ثبت نشده است',
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
                      <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" /> {card.label}
                    </div>
                    <div className="mt-1 break-words text-base font-extrabold text-slate-900 dark:text-white">
                      {card.value}
                    </div>
                    <div className="mt-0.5 text-xs leading-5 text-slate-400">{card.hint}</div>
                  </div>
                ))}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <MiniBarChart
                  title="ثبت‌نام ۱۴ روز اخیر"
                  unit="نفر"
                  points={analytics.daily.map((day) => ({
                    label: shortDayLabel(day.date),
                    value: day.signups,
                  }))}
                />
                <MiniBarChart
                  title="کاربران فعال ۱۴ روز اخیر"
                  unit="نفر"
                  points={analytics.daily.map((day) => ({
                    label: shortDayLabel(day.date),
                    value: day.activeUsers,
                  }))}
                />
                <MiniBarChart
                  title="پاسخ‌های تمرین ۱۴ روز اخیر"
                  unit="پاسخ"
                  points={analytics.daily.map((day) => ({
                    label: shortDayLabel(day.date),
                    value: day.answers,
                  }))}
                />
                <MiniBarChart
                  title="مرور فلش‌کارت ۱۴ روز اخیر"
                  unit="مرور"
                  points={analytics.daily.map((day) => ({
                    label: shortDayLabel(day.date),
                    value: day.reviews,
                  }))}
                />
                <MiniBarChart
                  title="پیام‌های تلگرام ۱۴ روز اخیر"
                  unit="پیام"
                  points={analytics.daily.map((day) => ({
                    label: shortDayLabel(day.date),
                    value: day.telegramMessages,
                  }))}
                />
                <MiniBarChart
                  title="آزمون‌های ثبت‌شده ۱۴ روز اخیر"
                  unit="آزمون"
                  points={analytics.daily.map((day) => ({
                    label: shortDayLabel(day.date),
                    value: day.exams,
                  }))}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <BreakdownList
                  title="گزارش‌ها به تفکیک وضعیت"
                  items={analytics.reports.byStatus.map((item) => ({
                    label: STATUS_LABEL[item.key] ?? item.key,
                    value: item.count,
                  }))}
                />
                <BreakdownList
                  title="گزارش‌ها به تفکیک دسته"
                  items={analytics.reports.byCategory.map((item) => ({
                    label: CATEGORY_LABEL[item.key] ?? item.key,
                    value: item.count,
                  }))}
                />
                <BreakdownList
                  title="زمان مطالعه کاربران (دقیقه)"
                  items={analytics.study.users.slice(0, 10).map((user) => ({
                    label: user.displayName,
                    value: Math.round(user.studyMinutes),
                    hint: formatDuration(user.studySeconds),
                  }))}
                />
                <BreakdownList
                  title="کاربران به تفکیک مقطع"
                  items={analytics.usersByLevel.map((item) => ({
                    label: item.title,
                    value: item.count ?? 0,
                  }))}
                />
                <BreakdownList
                  title="سؤال‌ها به تفکیک مقطع"
                  items={analytics.questions.byLevel.map((item) => ({
                    label: item.title,
                    value: item.visible ?? 0,
                    hint: `از ${toFaDigits(item.total ?? 0)}`,
                  }))}
                />
                <BreakdownList
                  title="سؤال‌ها به تفکیک درس"
                  items={analytics.questions.bySubject.map((item) => ({
                    label: item.title,
                    value: item.visible ?? 0,
                    hint: `از ${toFaDigits(item.total ?? 0)}`,
                  }))}
                />
                <BreakdownList
                  title="فلش‌کارت‌ها به تفکیک درس"
                  items={analytics.flashcards.bySubject.map((item) => ({
                    label: item.title,
                    value: item.count ?? 0,
                  }))}
                />
                <section className="space-y-3 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
                  <div className="text-sm font-bold text-slate-700 dark:text-slate-200">خلاصهٔ آزمون و تلگرام</div>
                  <div className="grid grid-cols-2 gap-2 text-sm">
                    <div className="rounded-lg bg-[var(--surface-2)] p-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400">آزمون‌های ارسال‌شده</div>
                      <div className="font-extrabold tabular-nums">{toFaDigits(analytics.exams.submitted)} از {toFaDigits(analytics.exams.total)}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-2)] p-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400">میانگین نمرهٔ آزمون</div>
                      <div className="font-extrabold tabular-nums">{toFaDigits(Math.round(analytics.exams.avgScorePercent))}٪</div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-2)] p-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400">پیام‌های تلگرام</div>
                      <div className="font-extrabold tabular-nums">{toFaDigits(analytics.telegram.totalMessages)}</div>
                    </div>
                    <div className="rounded-lg bg-[var(--surface-2)] p-2">
                      <div className="text-xs text-slate-500 dark:text-slate-400">فرستنده‌های یکتا</div>
                      <div className="font-extrabold tabular-nums">{toFaDigits(analytics.telegram.uniqueSenders)}</div>
                    </div>
                  </div>
                  {analytics.telegram.lastMessageAt && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      آخرین پیام: {formatDate(analytics.telegram.lastMessageAt)}
                    </p>
                  )}
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'users' && (
        <div className="space-y-3">
          {!analytics && !busy && (
            <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">فهرست کاربران خوانده نشد.</p>
          )}
          {analytics && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">کاربران</div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums">{toFaDigits(analytics.study.totalUsers)}</div>
                </div>
                <div className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">کاربران فعال</div>
                  <div className="mt-1 text-xl font-extrabold tabular-nums">{toFaDigits(analytics.study.activeUsers)}</div>
                </div>
                <div className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">میانگین کارکرد</div>
                  <div className="mt-1 text-base font-extrabold">{formatMinutes(analytics.study.avgMinutesAll)}</div>
                </div>
                <div className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
                  <div className="text-xs font-bold text-slate-500 dark:text-slate-400">بیشترین ساعت</div>
                  <div className="mt-1 break-words text-base font-extrabold">
                    {analytics.study.topUser ? analytics.study.topUser.displayName : 'بدون فعالیت'}
                  </div>
                </div>
              </div>
              <p className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3 text-sm leading-6 text-slate-600 dark:text-slate-300">
                ساعت مطالعه تخمینی است و از فاصلهٔ رویدادهای ثبت‌شده (پاسخ تمرین، مرور فلش‌کارت و آزمون) محاسبه می‌شود. هر فاصله حداکثر ۱۵ دقیقه حساب می‌شود.
              </p>
              {analytics.study.users.length === 0 && (
                <p className="text-sm leading-6 text-slate-500 dark:text-slate-400">هنوز کاربری ثبت نشده است.</p>
              )}
              <ul className="space-y-2">
                {analytics.study.users.map((user, index) => (
                  <li
                    key={user.id}
                    className="space-y-1.5 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-slate-800 dark:text-slate-100">
                        <Users className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        {user.displayName}
                        {user.username && (
                          <bdi dir="ltr" className="text-xs font-normal text-slate-400">@{user.username}</bdi>
                        )}
                        {index === 0 && user.studySeconds > 0 && (
                          <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand)]">
                            بیشترین ساعت
                          </span>
                        )}
                      </span>
                      <span className="flex items-center gap-1 text-sm font-extrabold tabular-nums text-[var(--brand)]">
                        <Clock className="h-4 w-4" aria-hidden="true" /> {formatDuration(user.studySeconds)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs leading-6 text-slate-500 dark:text-slate-400">
                      <span>
                        شناسهٔ تلگرام: <bdi dir="ltr" className="tabular-nums">{user.telegramUserId}</bdi>
                      </span>
                      <span>تمرین: {toFaDigits(user.attempts)}</span>
                      <span>پاسخ: {toFaDigits(user.answers)}</span>
                      <span>مرور کارت: {toFaDigits(user.reviews)}</span>
                      <span>آزمون: {toFaDigits(user.exams)}</span>
                      <span>عضویت: {formatDate(user.createdAt)}</span>
                      {user.lastActiveAt && <span>آخرین فعالیت: {formatDate(user.lastActiveAt)}</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="space-y-3">
          <label className="field-label block text-xs">
            فیلتر وضعیت
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="field-input mt-1"
              aria-label="فیلتر وضعیت گزارش‌ها"
            >
              <option value="all">همه</option>
              {STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {STATUS_LABEL[status]}
                </option>
              ))}
            </select>
          </label>

          {reports && reports.length === 0 && (
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
              گزارشی با این وضعیت ثبت نشده است.
            </p>
          )}

          {reports && reports.length > 0 && (
            <ul className="space-y-2">
              {reports.map((report) => (
                <li
                  key={`${report.source ?? 'feedback'}-${report.id}`}
                  className="space-y-1.5 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className={`rounded-full px-2 py-0.5 font-bold ${statusClass(report.status)}`}>
                      {STATUS_LABEL[report.status] ?? report.status}
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {formatDate(report.createdAt)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    <span>{CATEGORY_LABEL[report.category] ?? report.category}</span>
                    {report.source === 'content_report' && (
                      <span className="rounded-full bg-slate-500/10 px-2 py-0.5 text-[10px] font-normal">
                        فرم گزارش محتوا
                      </span>
                    )}
                    {typeof report.telegramUserId === 'number' && (
                      <span className="font-normal text-slate-400">
                        کاربر{' '}
                        <bdi dir="ltr" className="tabular-nums">
                          {report.telegramUserId}
                        </bdi>
                      </span>
                    )}
                  </div>
                  <p className="whitespace-pre-line text-xs leading-6 text-slate-800 dark:text-slate-200">
                    {report.body}
                  </p>
                  {report.contentId && (
                    <p className="text-[10px] text-slate-400" dir="ltr">
                      {report.contentType}: {report.contentId}
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void openThread(report)}
                      className="min-h-[44px] rounded-xl border border-[var(--card-outline)] px-3 text-xs font-bold text-[var(--brand)] cursor-pointer"
                    >
                      {report.source === 'content_report' ? 'بررسی و تغییر وضعیت' : `گفتگو و پاسخ${report.messageCount ? ` (${toFaDigits(report.messageCount)})` : ''}`}
                    </button>
                  </div>

                  {selected?.id === report.id && selected?.source === report.source && (
                    <div className="mt-2 space-y-3 rounded-xl border border-[var(--card-outline)] bg-white p-3 dark:bg-slate-950">
                      {selected.source !== 'content_report' && (
                        <div className="space-y-2">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                            <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" /> گفتگو
                          </div>
                          {threadMessages === null && (
                            <p className="text-[11px] text-slate-400">در حال خواندن گفتگو…</p>
                          )}
                          {threadMessages && threadMessages.length === 0 && (
                            <p className="text-[11px] text-slate-400">پیامی در این گفتگو ثبت نشده است.</p>
                          )}
                          {threadMessages && threadMessages.length > 0 && (
                            <ul className="space-y-2">
                              {threadMessages.map((message) => (
                                <li
                                  key={message.id}
                                  className={`rounded-xl px-3 py-2 text-xs leading-6 ${
                                    message.isInternalNote
                                      ? 'border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
                                      : message.authorKind === 'admin'
                                        ? 'bg-emerald-500/10 text-slate-800 dark:text-slate-200'
                                        : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200'
                                  }`}
                                >
                                  <div className="mb-1 flex items-center justify-between gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                                    <span className="font-bold">
                                      {message.isInternalNote
                                        ? 'یادداشت داخلی'
                                        : message.authorKind === 'admin'
                                          ? 'پاسخ ادمین'
                                          : 'کاربر'}
                                    </span>
                                    <span className="tabular-nums">{formatDate(message.createdAt)}</span>
                                  </div>
                                  <p className="whitespace-pre-line">{message.body}</p>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

                      <div className="space-y-2">
                        <label className="field-label block text-xs">
                          وضعیت گزارش
                          <select
                            value={threadStatus}
                            onChange={(event) => setThreadStatus(event.target.value)}
                            className="field-input mt-1"
                            aria-label="وضعیت گزارش"
                          >
                            {STATUS_OPTIONS.map((status) => (
                              <option key={status} value={status}>
                                {STATUS_LABEL[status]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => void saveStatus()}
                          disabled={replyBusy}
                          className="min-h-[44px] w-full rounded-xl border border-[var(--card-outline)] px-3 text-xs font-bold text-[var(--brand)] disabled:opacity-50 cursor-pointer"
                        >
                          ذخیرهٔ وضعیت
                        </button>
                      </div>

                      {selected.source === 'content_report' ? (
                        <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                          این گزارش از فرم گزارش محتوا ثبت شده است. برای پاسخ به کاربر، گفتگوی پیام به ادمین را ببین.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          <label className="field-label block text-xs">
                            {internalNote ? 'یادداشت داخلی (به کاربر فرستاده نمی‌شود)' : 'پاسخ به کاربر در تلگرام'}
                            <textarea
                              value={replyText}
                              onChange={(event) => setReplyText(event.target.value)}
                              rows={3}
                              placeholder="پاسخ کوتاه و روشن بنویس."
                              className="field-input mt-1"
                            />
                          </label>
                          <label className="flex min-h-[44px] items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={internalNote}
                              onChange={(event) => setInternalNote(event.target.checked)}
                              className="h-5 w-5"
                            />
                            فقط یادداشت داخلی ثبت شود
                          </label>
                          <button
                            type="button"
                            onClick={() => void sendReply()}
                            disabled={replyBusy}
                            className="cta flex min-h-[44px] w-full items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            {replyBusy ? 'در حال ارسال…' : internalNote ? 'ثبت یادداشت داخلی' : 'ارسال پاسخ در تلگرام'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'messages' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Inbox className="h-3.5 w-3.5" aria-hidden="true" /> پیام‌های ورودی ربات تلگرام
          </div>
          {telegramMessages && telegramMessages.length === 0 && (
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
              هنوز پیامی از تلگرام ذخیره نشده است.
            </p>
          )}
          {telegramMessages && telegramMessages.length > 0 && (
            <ul className="space-y-2">
              {telegramMessages.map((message) => (
                <li
                  key={message.id}
                  className="space-y-1 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-slate-700 dark:text-slate-200">
                      {message.senderName || message.senderUsername || 'کاربر تلگرام'}
                      {message.senderUsername && (
                        <bdi dir="ltr" className="mr-1 font-normal text-slate-400">
                          @{message.senderUsername}
                        </bdi>
                      )}
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      {formatDate(message.receivedAt)}
                    </span>
                  </div>
                  <p className="whitespace-pre-line text-xs leading-6 text-slate-800 dark:text-slate-200">
                    {message.text || '(پیام بدون متن)'}
                  </p>
                  <div className="flex flex-wrap gap-2 text-[10px] text-slate-400">
                    <span>{message.kind === 'edited_message' ? 'ویرایش‌شده' : 'پیام'}</span>
                    {typeof message.chatId === 'number' && (
                      <bdi dir="ltr" className="tabular-nums">
                        chat: {message.chatId}
                      </bdi>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {tab === 'broadcast' && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <Send className="h-3.5 w-3.5" aria-hidden="true" /> پیام همگانی به کاربران ربات
          </div>
          <p className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
            پیام برای همهٔ کاربرانی که شناسهٔ تلگرام دارند فرستاده می‌شود. پیش از ارسال واقعی،
            ابتدا آزمایش گیرندگان را اجرا کنید.
          </p>
          <label className="field-label block text-xs">
            متن پیام
            <textarea
              value={broadcastText}
              onChange={(event) => setBroadcastText(event.target.value)}
              rows={8}
              maxLength={4000}
              className="field-input mt-1"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void runBroadcast(true)}
              disabled={broadcastBusy}
              className="min-h-[44px] rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] px-4 text-xs font-bold text-slate-700 disabled:opacity-50 dark:text-slate-200 cursor-pointer"
            >
              آزمایش گیرندگان
            </button>
            <button
              type="button"
              onClick={() => void runBroadcast(false)}
              disabled={broadcastBusy}
              className="min-h-[44px] rounded-xl bg-[var(--brand)] px-4 text-xs font-bold text-white disabled:opacity-50 cursor-pointer"
            >
              {broadcastBusy ? 'در حال ارسال…' : 'ارسال همگانی'}
            </button>
          </div>
          {broadcastResult && (
            <div className="rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3 text-xs leading-6 text-slate-700 dark:text-slate-200">
              {broadcastResult.dryRun ? 'آزمایش ارسال' : 'نتیجهٔ ارسال'}: کل{' '}
              {toFaDigits(broadcastResult.total)} · فرستاده‌شده {toFaDigits(broadcastResult.sent)} ·
              ناموفق {toFaDigits(broadcastResult.failed)}
            </div>
          )}
        </div>
      )}

      {tab === 'settings' && (
        <div className="space-y-4">
          {!settings && !busy && (
            <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">تنظیمات خوانده نشد.</p>
          )}
          {settings && (
            <div className="space-y-3">
              <label className="field-label block text-xs">
                متن خوش‌آمد ربات (پاسخ به /start و /help)
                <textarea
                  value={settings.welcomeMessage}
                  onChange={(event) =>
                    setSettings({ ...settings, welcomeMessage: event.target.value })
                  }
                  rows={4}
                  className="field-input mt-1"
                />
              </label>
              <div className="grid grid-cols-2 gap-2">
                <label className="field-label block text-xs">
                  هدف پیش‌فرض سؤال روزانه
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={settings.defaultDailyGoalQuestions}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        defaultDailyGoalQuestions: Number(event.target.value) || 1,
                      })
                    }
                    dir="ltr"
                    className="field-input mt-1 tabular-nums"
                  />
                </label>
                <label className="field-label block text-xs">
                  هدف پیش‌فرض کارت روزانه
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={settings.defaultDailyGoalCards}
                    onChange={(event) =>
                      setSettings({
                        ...settings,
                        defaultDailyGoalCards: Number(event.target.value) || 1,
                      })
                    }
                    dir="ltr"
                    className="field-input mt-1 tabular-nums"
                  />
                </label>
              </div>
              <p className="text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                هدف پیش‌فرض فقط برای کاربرانی اعمال می‌شود که هنوز تنظیمات روزانه ندارند.
              </p>
              <button
                type="button"
                onClick={() => void saveSettings()}
                disabled={busy}
                className="cta flex min-h-[44px] w-full items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <Settings className="h-3.5 w-3.5" aria-hidden="true" />
                {busy ? 'در حال ذخیره…' : 'ذخیرهٔ تنظیمات'}
              </button>
            </div>
          )}

          <div className="space-y-2 rounded-xl border border-[var(--card-outline)] bg-[var(--paper)] p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" /> اتصال وب‌هوک تلگرام
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void checkWebhook()}
                disabled={busy}
                className="min-h-[44px] rounded-xl border border-[var(--card-outline)] px-3 text-xs font-bold text-slate-700 disabled:opacity-50 dark:text-slate-200 cursor-pointer"
              >
                بررسی وضعیت
              </button>
              <button
                type="button"
                onClick={() => void applyWebhook()}
                disabled={busy}
                className="min-h-[44px] rounded-xl border border-emerald-600/40 bg-emerald-600/10 px-3 text-xs font-bold text-emerald-700 disabled:opacity-50 dark:text-emerald-300 cursor-pointer"
              >
                تنظیم وب‌هوک روی این دامنه
              </button>
            </div>
            {webhookInfo && (
              <div className="space-y-1 text-[11px] leading-5 text-slate-600 dark:text-slate-300">
                <p>
                  نشانی:{' '}
                  <bdi dir="ltr" className="break-all">
                    {webhookInfo.url || 'تنظیم نشده'}
                  </bdi>
                </p>
                <p className="tabular-nums">
                  پیام‌های در صف: {toFaDigits(webhookInfo.pendingUpdateCount)}
                </p>
                {webhookInfo.lastErrorMessage && (
                  <p className="text-rose-600 dark:text-rose-400">
                    آخرین خطا:{' '}
                    <bdi dir="ltr">{webhookInfo.lastErrorMessage}</bdi>
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      )}
        </div>
      </div>
    </main>
  );
};
