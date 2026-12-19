/**
 * پل گزارش محتوا، پیام به ادمین و یادآور.
 *
 * همان نشست تلگرام/دموی `serverGrading` استفاده می‌شود؛ هیچ شناسهٔ کاربری
 * از کلاینت فرستاده نمی‌شود. خطاها به پیام فارسی قابل‌نمایش تبدیل می‌شوند.
 */
import { authedFetch } from './serverGrading';
import type { ReminderSettings } from '../utils/studySettings';

export type ReportReason =
  | 'wrong_science'
  | 'typo'
  | 'unclear'
  | 'duplicate'
  | 'bad_source'
  | 'ui_bug'
  | 'slow'
  | 'missing'
  | 'other';

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  wrong_science: 'غلط علمی',
  typo: 'غلط تایپی',
  unclear: 'مبهم',
  duplicate: 'تکراری',
  bad_source: 'منبع نامعتبر',
  ui_bug: 'نمایش یا کارکرد',
  slow: 'کندی یا هنگ',
  missing: 'چیزی نیست یا ناقص است',
  other: 'سایر',
};

/**
 * نوع بخشِ گزارش. مقدار خام روی سرور در `related_entity_type` ذخیره می‌شود
 * (سقف ۳۲ نویسه) و دستهٔ بک‌اند از همین نوع نگاشته می‌شود، چون constraint
 * جدول `feedback_threads` فقط پنج دستهٔ قدیمی را می‌پذیرد.
 */
export type ReportTargetType =
  | 'question'
  | 'card'
  | 'flashcard'
  | 'audio_episode'
  | 'lesson'
  | 'book'
  | 'exam'
  | 'section'
  | 'screen'
  | 'app';

export const REPORT_TARGET_LABELS: Record<ReportTargetType, string> = {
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

export interface ContentReportInput {
  contentType: ReportTargetType;
  contentId: string;
  reason: ReportReason;
  /** متن آزاد مشکل که کاربر نوشته است؛ در UI الزامی و حداقل ۱۰ نویسه است. */
  details?: string;
  /** نام صفحه یا بخشی که گزارش از آن ارسال شده؛ برای جست‌وجوی ادمین مفید است. */
  screen?: string;
}

/** نگاشت نوع بخش به دستهٔ مجاز بک‌اند؛ سؤال مشخص کلید سؤال دارد، بقیه «محتوایی» یا «فنی». */
function categoryForTarget(input: ContentReportInput): string {
  switch (input.contentType) {
    case 'question':
      return 'question_report';
    case 'exam':
      return input.contentId.startsWith('q.') ? 'question_report' : 'technical';
    case 'card':
    case 'flashcard':
    case 'audio_episode':
    case 'lesson':
    case 'book':
    case 'section':
      return 'content_issue';
    default:
      return 'technical';
  }
}

async function readError(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error || `خطای سرور ${response.status}`;
  } catch {
    return `خطای سرور ${response.status}`;
  }
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await authedFetch(path, { method: 'POST', body: JSON.stringify(body) });
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as T;
}

export async function sendContentReport(input: ContentReportInput): Promise<{ threadId: string }> {
  const detail = [
    `اعلام مشکل — ${REPORT_TARGET_LABELS[input.contentType]}`,
    `شناسه: ${input.contentId}`,
    input.screen?.trim() ? `صفحه: ${input.screen.trim().slice(0, 60)}` : '',
    `دسته: ${REPORT_REASON_LABELS[input.reason]}`,
    `متن مشکل: ${input.details?.trim().slice(0, 2000) ?? ''}`,
  ]
    .filter(Boolean)
    .join('\n');
  return postJson<{ threadId: string }>('/api/feedback', {
    category: categoryForTarget(input),
    body: detail,
    relatedEntityType: input.contentType,
    relatedEntityId: input.contentId.slice(0, 160),
  });
}

/** نام خواناتر برای کاربرد عمومی؛ همان قرارداد `sendContentReport` را دارد. */
export const sendProblemReport = sendContentReport;

export async function sendAdminMessage(body: string, category: 'general' | 'suggestion' | 'technical' = 'general'): Promise<{ threadId: string }> {
  return postJson<{ threadId: string }>('/api/feedback', {
    category,
    body: body.trim().slice(0, 4000),
  });
}

export interface ReminderPayload {
  reminder: ReminderSettings;
}

export async function saveReminderRemote(reminder: ReminderSettings): Promise<ReminderSettings> {
  const response = await authedFetch('/api/reminders', {
    method: 'PUT',
    body: JSON.stringify(reminder),
  });
  if (!response.ok) throw new Error(await readError(response));
  const data = (await response.json()) as { reminder: ReminderSettings };
  return data.reminder;
}

export async function loadReminderRemote(): Promise<ReminderSettings | null> {
  const response = await authedFetch('/api/reminders', { method: 'GET' });
  if (!response.ok) throw new Error(await readError(response));
  const data = (await response.json()) as { reminder: ReminderSettings | null };
  return data.reminder;
}

export async function sendTestReminder(): Promise<void> {
  const response = await authedFetch('/api/reminders/test', { method: 'POST', body: '{}' });
  if (!response.ok) throw new Error(await readError(response));
}
