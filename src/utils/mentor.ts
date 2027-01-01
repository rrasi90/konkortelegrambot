/**
 * ذخیره و انتخاب همراه مطالعه — کلید محلی افزودنی، بدون تغییر snapshot اصلی.
 */
import {
  MENTORS,
  MENTOR_IDS,
  type MentorDefinition,
  type MentorId,
  type MentorMood,
} from '../data/mentors';

export const MENTOR_STORAGE_KEY = 'ael.mentor.v1';
export const MENTOR_CHANGED_EVENT = 'ael:mentor-changed';
export const DEFAULT_MENTOR_ID: MentorId = 'owl';

const VALID_MENTORS = new Set<string>(MENTOR_IDS);

export function normalizeMentorId(value: unknown): MentorId {
  return typeof value === 'string' && VALID_MENTORS.has(value)
    ? (value as MentorId)
    : DEFAULT_MENTOR_ID;
}

export function loadMentorId(): MentorId {
  try {
    if (typeof localStorage === 'undefined') return DEFAULT_MENTOR_ID;
    return normalizeMentorId(localStorage.getItem(MENTOR_STORAGE_KEY));
  } catch {
    return DEFAULT_MENTOR_ID;
  }
}

export function saveMentorId(id: MentorId): void {
  const safe = normalizeMentorId(id);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MENTOR_STORAGE_KEY, safe);
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(MENTOR_CHANGED_EVENT));
    }
  } catch {
    // ذخیرهٔ محلی ناموفق نباید تجربه را بشکند؛ مقدار پیش‌فرض استفاده می‌شود.
  }
}

export function getMentor(id: string | null | undefined): MentorDefinition {
  return MENTORS[normalizeMentorId(id)];
}

export function nextMentorId(id: MentorId): MentorId {
  const index = MENTOR_IDS.indexOf(normalizeMentorId(id));
  return MENTOR_IDS[(index + 1) % MENTOR_IDS.length] ?? DEFAULT_MENTOR_ID;
}

/**
 * جملهٔ مناسب همان لحظه را برمی‌گرداند. با `seed` یا `day` می‌شود نتیجه را در
 * تست تکرارپذیر کرد.
 */
export function pickMentorLine(
  id: string | null | undefined,
  mood: MentorMood,
  options: { seed?: number; day?: number } = {},
): string {
  const mentor = MENTORS[normalizeMentorId(id)];
  const pool = mentor.lines[mood];
  const lines = pool.length > 0 ? pool : MENTORS[DEFAULT_MENTOR_ID].lines.idle;
  const day = options.day ?? Math.floor(Date.now() / 86_400_000);
  const seed = options.seed ?? 0;
  const index = Math.abs(Math.trunc(day + seed)) % lines.length;
  return lines[index] ?? lines[0];
}
