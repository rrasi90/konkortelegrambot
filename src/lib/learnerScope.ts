/**
 * دامنهٔ یادگیرنده در کلاینت.
 *
 * منبع حقیقت سرور است: `/api/course-selections` و `/api/me` شیء `scope` را
 * برمی‌گردانند و این ماژول فقط آن را می‌خواند، اعتبارسنجی می‌کند و برای
 * تجربهٔ آفلاین نگه می‌دارد. هیچ‌جای UI دامنه را دوباره حساب نمی‌کند.
 */
import { authedFetch } from './serverGrading';

export type ScopeCompleteness = 'complete' | 'partial_mapping' | 'common_only' | 'unset';

export interface LearnerScope {
  level: string | null;
  subGroupId: string | null;
  examYear: number | null;
  tracks: string[];
  courses: string[];
  completeness: ScopeCompleteness;
  source: 'exam_selection' | 'none' | 'cache';
}

const CACHE_KEY = 'ael.learner-scope';
const COMPLETENESS_VALUES: ScopeCompleteness[] = [
  'complete',
  'partial_mapping',
  'common_only',
  'unset',
];

export const EMPTY_SCOPE: LearnerScope = {
  level: null,
  subGroupId: null,
  examYear: null,
  tracks: [],
  courses: [],
  completeness: 'unset',
  source: 'none',
};

export const SCOPE_LEVEL_LABELS: Record<string, string> = {
  bachelor: 'کارشناسی',
  master: 'کارشناسی ارشد',
  doctorate: 'دکتری',
};

export const SCOPE_COMPLETENESS_LABELS: Record<ScopeCompleteness, string> = {
  complete: 'دامنهٔ کامل',
  partial_mapping: 'نگاشت جزئی',
  common_only: 'فقط دروس مشترک',
  unset: 'دامنه تنظیم نشده',
};

/** ورودی نامعتبر به «دامنهٔ تنظیم‌نشده» تبدیل می‌شود؛ هیچ حدسی زده نمی‌شود. */
export function normalizeScope(input: unknown): LearnerScope | null {
  if (!input || typeof input !== 'object') return null;
  const raw = input as Partial<LearnerScope>;
  const strings = (value: unknown): string[] =>
    Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
  const completeness = COMPLETENESS_VALUES.includes(raw.completeness as ScopeCompleteness)
    ? (raw.completeness as ScopeCompleteness)
    : 'unset';
  const examYear = Number(raw.examYear);
  return {
    level: typeof raw.level === 'string' ? raw.level : null,
    subGroupId: typeof raw.subGroupId === 'string' ? raw.subGroupId : null,
    examYear: Number.isInteger(examYear) && examYear > 0 ? examYear : null,
    tracks: strings(raw.tracks),
    courses: strings(raw.courses),
    completeness,
    source: raw.source === 'exam_selection' ? 'exam_selection' : raw.source === 'cache' ? 'cache' : 'none',
  };
}

export function readLearnerScopeCache(): LearnerScope | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = normalizeScope(JSON.parse(raw));
    return parsed ? { ...parsed, source: 'cache' } : null;
  } catch {
    return null;
  }
}

export function writeLearnerScopeCache(scope: LearnerScope): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(scope));
  } catch {
    // حافظهٔ پر یا حالت خصوصی: نمایش نباید بشکند.
  }
}

export function hasSelectedCourses(scope: LearnerScope): boolean {
  return scope.courses.length > 0;
}

/**
 * دامنه را از سرور می‌خواند. اگر پاسخ `scope` نداشته باشد (نسخهٔ قدیم ورکر)،
 * فقط فهرست درس‌های فعال را می‌پذیرد و دامنهٔ کامل ادعا نمی‌کند.
 */
export async function fetchLearnerScope(): Promise<LearnerScope | null> {
  try {
    const response = await authedFetch('/api/course-selections', { method: 'GET' });
    if (!response.ok) return null;
    const payload = (await response.json()) as { scope?: unknown; active?: unknown };
    const serverScope = normalizeScope(payload.scope);
    if (serverScope) {
      writeLearnerScopeCache(serverScope);
      return serverScope;
    }
    const active = Array.isArray(payload.active)
      ? payload.active.filter((item): item is string => typeof item === 'string')
      : [];
    const fallback: LearnerScope = {
      ...EMPTY_SCOPE,
      courses: active,
      completeness: active.length > 0 ? 'partial_mapping' : 'unset',
      source: 'cache',
    };
    writeLearnerScopeCache(fallback);
    return fallback;
  } catch {
    return null;
  }
}
