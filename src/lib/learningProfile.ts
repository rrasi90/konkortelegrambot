/**
 * پل دامنهٔ درس مینی‌اپ.
 *
 * پیش از این «درس‌های من» فقط در حافظهٔ محلی بود و سرور دامنهٔ کاربر را
 * نمی‌شناخت. این ماژول همان انتخاب را به /api/course-selections می‌فرستد و
 * برای تجربهٔ آفلاین، نسخهٔ آخر را نگه می‌دارد.
 *
 * قاعده‌ها:
 *   * شکست شبکه، انتخاب کاربر را پاک نمی‌کند؛ فقط علامت «در انتظار همگام‌سازی»
 *     می‌گذارد و دفعهٔ بعد دوباره تلاش می‌شود.
 *   * شناسهٔ درس با همان الگوی سرور سنجیده می‌شود تا درخواست ردشدنی ساخته نشود.
 *   * حذف درس فقط غیرفعال‌کردن است؛ تاریخچه در سرور می‌ماند.
 */
import { authedFetch } from './serverGrading';
import { resolveSelectionUnitIdForLevel } from './examSelection';

const COURSE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const CACHE_KEY = 'ael.course-selections';
const PENDING_KEY = 'ael.course-selections.pending';

export interface CourseSelectionRow {
  userId: string;
  examLevel: string;
  subGroupId: string;
  courseId: string;
  isActive: boolean;
  priority: number;
  selectedAt: string;
  deactivatedAt: string | null;
}

export interface CourseCatalogStatus {
  knownCourseIds: string[];
  unmapped: string[];
  status: 'complete' | 'partial';
}

export interface CourseSelectionSnapshot {
  selections: CourseSelectionRow[];
  active: string[];
  catalog: CourseCatalogStatus;
}

export interface CourseSelectionCache {
  active: string[];
  pending: boolean;
}

/** شناسه‌های معتبر را یکتا می‌کند؛ شناسهٔ نامعتبر را دور می‌ریزد، نه حدس. */
export function normalizeCourseIds(input: readonly string[]): string[] {
  const result: string[] = [];
  for (const raw of input) {
    const id = String(raw ?? '').trim();
    if (!COURSE_ID_PATTERN.test(id)) continue;
    if (!result.includes(id)) result.push(id);
    if (result.length >= 50) break;
  }
  return result;
}

export function readCourseSelectionCache(): CourseSelectionCache | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { active?: unknown };
    const active = Array.isArray(parsed.active)
      ? parsed.active.filter((id): id is string => typeof id === 'string')
      : [];
    return { active: normalizeCourseIds(active), pending: localStorage.getItem(PENDING_KEY) === '1' };
  } catch {
    return null;
  }
}

function writeCourseSelectionCache(active: string[], pending: boolean): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ active, savedAt: new Date().toISOString() }));
    if (pending) localStorage.setItem(PENDING_KEY, '1');
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    // حافظهٔ پر یا حالت خصوصی: تجربهٔ جلسه نباید بشکند.
  }
}

export async function fetchCourseSelection(): Promise<CourseSelectionSnapshot | null> {
  try {
    const response = await authedFetch('/api/course-selections', { method: 'GET' });
    if (!response.ok) return null;
    const payload = (await response.json()) as Partial<CourseSelectionSnapshot>;
    const active = Array.isArray(payload.active) ? payload.active : [];
    writeCourseSelectionCache(active, false);
    return {
      selections: Array.isArray(payload.selections) ? payload.selections : [],
      active,
      catalog: (payload.catalog as CourseCatalogStatus) ?? {
        knownCourseIds: [],
        unmapped: [],
        status: 'partial',
      },
    };
  } catch {
    return null;
  }
}

/**
 * انتخاب را ذخیره می‌کند. مقدار بازگشتی یعنی «سرور تأیید کرد».
 * در حالت خطا، انتخاب محلی می‌ماند و علامت انتظار ثبت می‌شود.
 */
export async function syncCourseSelection(
  courseIds: readonly string[],
  options: { examLevel?: string | null; subGroupId?: string | null } = {},
): Promise<boolean> {
  const active = normalizeCourseIds(courseIds);
  writeCourseSelectionCache(active, true);
  try {
    const response = await authedFetch('/api/course-selections', {
      method: 'PUT',
      body: JSON.stringify({
        courseIds: active,
        examLevel: options.examLevel ?? null,
        // فقط شناسهٔ رسمی فرستاده می‌شود: زیرگروه ارشد یا رشتهٔ کاتالوگ دکتری.
        // شناسهٔ نامعتبر null می‌رود تا سرور از پروفایل فعالِ معتبر استفاده کند.
        subGroupId: resolveSelectionUnitIdForLevel(options.examLevel, options.subGroupId),
      }),
    });
    if (!response.ok) return false;
    writeCourseSelectionCache(active, false);
    return true;
  } catch {
    return false;
  }
}

/** تلاش دوباره برای انتخاب‌های ذخیره‌شدهٔ محلی که سرور ندیده است. */
export async function retryPendingCourseSelection(): Promise<boolean> {
  const cached = readCourseSelectionCache();
  if (!cached || !cached.pending) return true;
  return syncCourseSelection(cached.active);
}
