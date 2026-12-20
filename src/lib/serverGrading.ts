/**
 * R-036 گام ۲ — پل تصحیح سمت سرور برای Mini App.
 *
 * کلید پاسخ هرگز در کلاینت نیست؛ این ماژول:
 *  ۱) با تلگرام initData (داخل Telegram Mini App) یا demo auth احراز می‌شود؛
 *  ۲) بلیت تلاش از /api/practice/attempts می‌گیرد؛
 *  ۳) پاسخ را به /api/practice/answer می‌فرستد و فقط نتیجهٔ مجاز همان سؤال را می‌گیرد.
 *
 * Offline (طبق تصمیم مالک): build:offline برای مطالعه/مرور محتوای عمومی است؛
 * تصحیح/امتیاز/Mastery بدون سرور انجام نمی‌شود و هیچ کلیدی به کلاینت برنمی‌گردد.
 * در حالت بی‌دسترسی، GradingUnavailableError پرتاب می‌شود و UI باید صریحاً
 * «تصحیح آنلاین در دسترس نیست» نشان دهد — نه حدس محلی، نه افشای کلید.
 */

export class GradingUnavailableError extends Error {
  constructor(reason: string) {
    super('تصحیح آنلاین در دسترس نیست: ' + reason);
    this.name = 'GradingUnavailableError';
  }
}

export interface PracticeReveal {
  questionId: string;
  submitted: true;
  wasCorrect: boolean;
  correctOption: number;
  /** گزینه‌های هم‌متن پذیرفته‌شده (صفرمبنا)؛ در حالت عادی فقط correctOption است. */
  acceptedCorrectOptions?: number[];
  explanation: string;
  trapNote: string;
  /** منشأ کلید: رسمی یا استنباطی؛ برچسب صداقت در رابط کاربری. */
  keySource?: 'official' | 'derived';
  replay?: boolean;
}

let sessionToken: string | null = null;
let authPromise: Promise<boolean> | null = null;

/** خواندن initData تلگرام (فقط داخل Telegram Mini App موجود است). */
function readTelegramInitData(): string | null {
  const tg = (globalThis as unknown as { Telegram?: { WebApp?: { initData?: string; ready?: () => void } } }).Telegram;
  if (tg?.WebApp?.ready && typeof tg.WebApp.ready === 'function') tg.WebApp.ready();
  return tg?.WebApp?.initData || null;
}

const SESSION_STORAGE_KEY = 'ael.server-session-token';

/** بازیابی توکن نشست قبلی تا احراز هویت دوباره فقط هنگام انقضا انجام شود. */
function loadStoredSession(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

function storeSession(token: string | null): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token) localStorage.setItem(SESSION_STORAGE_KEY, token);
    else localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // حالت خصوصی یا پر بودن حافظه: نشست فقط در حافظه می‌ماند.
  }
}

async function authenticate(force = false): Promise<boolean> {
  if (!force && sessionToken) return true;
  if (!force && authPromise) return authPromise;
  if (!force) {
    const stored = loadStoredSession();
    if (stored) {
      sessionToken = stored;
      return true;
    }
  }
  const pending = (async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const initData = readTelegramInitData();
        if (!initData && attempt === 0) {
          // دمو فقط وقتی فعال است که سرور صریحاً اجازه بدهد؛ در غیر این صورت
          // این تلاش بی‌نتیجه است و تلاش دوم هم همان مسیر را تکرار نمی‌کند.
        }
        const body = initData ? { initData } : { deviceLabel: 'miniapp-browser' };
        const res = await fetch(initData ? '/api/auth/telegram' : '/api/auth/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          if (res.status === 401 && initData && attempt === 0) continue;
          return false;
        }
        const data = (await res.json()) as { token?: string };
        if (!data.token) return false;
        sessionToken = data.token;
        storeSession(data.token);
        return true;
      } catch {
        if (attempt === 0) continue;
        return false;
      }
    }
    return false;
  })();
  authPromise = pending;
  try {
    return await pending;
  } finally {
    authPromise = null;
  }
}

const SESSION_EXPIRED_MESSAGE = 'نشست منقضی شده است. برنامه را از تلگرام دوباره باز کنید.';
export async function authedFetch(path: string, init: RequestInit): Promise<Response> {
  if (!(await authenticate())) throw new GradingUnavailableError('احراز هویت برقرار نشد');
  const doFetch = (): Promise<Response> => fetch(path, {
    ...init,
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      Authorization: `Bearer ${sessionToken}`,
      'Content-Type': 'application/json',
    },
  });

  let res = await doFetch();
  // نشست منقضی یا نامعتبر (۴۰۱): توکن پاک شود، یک‌بار دوباره احراز هویت و یک‌بار تلاش دوباره. بدون حلقه.
  if (res.status === 401) {
    sessionToken = null;
    storeSession(null);
    authPromise = null;
    if (!(await authenticate(true))) throw new GradingUnavailableError(SESSION_EXPIRED_MESSAGE);
    res = await doFetch();
  }
  return res;
}

/** آیا تصحیح آنلاین در دسترس است؟ (برای UI: غیرفعال‌سازی صریح دکمه submit در آفلاین) */
export async function isGradingAvailable(): Promise<boolean> {
  try {
    return await authenticate();
  } catch {
    return false;
  }
}

export interface PracticeGradingOptions {
  /**
   * فقط برای «مطالعهٔ مباحث پایهٔ کارشناسی ارشد» در پروفایل دکتری. سرور خودش
   * بررسی می‌کند که سؤال در کاتالوگ پایهٔ ارشد ثبت شده باشد؛ این پرچم مرز آزمون
   * رسمی را تغییر نمی‌دهد و تمرین عادی بدون آن همچنان سطح‌سخت‌گیر است.
   */
  studyFoundation?: boolean;
}

/** صدور بلیت برای فهرست شناسه‌های سؤال/درس → نگاشت questionId → attemptId */
export async function issuePracticeAttempts(
  questionIds: string[],
  options?: PracticeGradingOptions,
): Promise<Record<string, string>> {
  if (questionIds.length === 0) return {};
  const res = await authedFetch('/api/practice/attempts', {
    method: 'POST',
    body: JSON.stringify({
      questionIds: [...questionIds],
      ...(options?.studyFoundation ? { studyFoundation: true } : {}),
    }),
  });
  if (res.status === 401 || res.status === 403) throw new GradingUnavailableError('احراز هویت رد شد');
  if (!res.ok) throw new GradingUnavailableError(`خطای سرور ${res.status} در صدور بلیت`);
  const data = (await res.json()) as { attempts: Array<{ attemptId: string; questionId: string }> };
  const map: Record<string, string> = {};
  for (const a of data.attempts) map[a.questionId] = a.attemptId;
  return map;
}

/** ارسال پاسخ و دریافت نتیجهٔ مجاز همان سؤال (کلید فقط پس از submit). */
export async function submitPracticeAnswer(
  attemptId: string,
  questionId: string,
  selectedOption: number,
): Promise<PracticeReveal> {
  const res = await authedFetch('/api/practice/answer', {
    method: 'POST',
    body: JSON.stringify({ attemptId, questionId, selectedOption }),
  });
  if (res.status === 401 || res.status === 403) throw new GradingUnavailableError('بلیت/احراز نامعتبر');
  if (!res.ok) throw new GradingUnavailableError(`خطای سرور ${res.status} در ثبت پاسخ`);
  return (await res.json()) as PracticeReveal;
}

/** جریان کامل برای یک پاسخ تکی: بلیت + ارسال + نتیجه. */
export async function gradeAnswerOnServer(
  questionId: string,
  selectedOption: number,
  options?: PracticeGradingOptions,
): Promise<PracticeReveal> {
  const attempts = await issuePracticeAttempts([questionId], options);
  const attemptId = attempts[questionId];
  if (!attemptId) throw new GradingUnavailableError('بلیت برای این سؤال صادر نشد');
  return submitPracticeAnswer(attemptId, questionId, selectedOption);
}

/** جریان بستهٔ نشست (تا ۵۰ آیتم در هر فراخوانی؛ خودش صفحه‌بندی می‌کند). */
export async function gradeAnswersOnServerBatch(
  answers: Array<{ questionId: string; selectedOption: number }>,
  options?: PracticeGradingOptions,
): Promise<Map<string, PracticeReveal>> {
  const results = new Map<string, PracticeReveal>();
  const ids = [...new Set(answers.map((a) => a.questionId))];
  for (let i = 0; i < ids.length; i += 50) {
    const slice = ids.slice(i, i + 50);
    const attemptMap = await issuePracticeAttempts(slice, options);
    for (const qid of slice) {
      const answer = answers.find((a) => a.questionId === qid);
      if (!answer || attemptMap[qid] === undefined) continue;
      results.set(qid, await submitPracticeAnswer(attemptMap[qid], qid, answer.selectedOption));
    }
  }
  return results;
}
