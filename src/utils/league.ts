/**
 * لیگ مطالعه — امتیاز هفتگی و ماهانه از روی تاریخچهٔ مرور.
 *
 * چرا از روی تاریخچهٔ مرور: هر پاسخ درست یا غلط همین حالا در
 * `ael.review.log.v1` ثبت می‌شود. با محاسبهٔ امتیاز از همان منبع، موتور و
 * شکل snapshot اصلی دست‌نخورده می‌ماند و امتیاز فقط از مطالعهٔ واقعی می‌آید.
 *
 * امتیاز محلی همیشه در دسترس است. اگر کاربر از تلگرام باز کرده باشد، امتیاز
 * امروز به سرور فرستاده می‌شود تا جدول هفته و ماه بین همه نمایش داده شود.
 */
import type { ReviewLogEntry } from './reviewLog';
import { loadReviewLog } from './reviewLog';
import { authedFetch } from '../lib/serverGrading';

export type LeaguePeriod = 'week' | 'month';
export type LeagueTierId = 'starter' | 'bronze' | 'silver' | 'gold' | 'diamond';

export interface LeagueTier {
  id: LeagueTierId;
  label: string;
  min: number;
  /** امتیاز لازم برای سطح بعد؛ برای بالاترین سطح null است. */
  next: number | null;
}

export interface LeagueSummary {
  todayPoints: number;
  weekPoints: number;
  monthPoints: number;
  weekReviews: number;
  monthReviews: number;
  tier: LeagueTier;
}

export interface LeagueLeaderboardEntry {
  rank: number;
  displayName: string;
  points: number;
  isMe: boolean;
}

export interface LeagueLeaderboard {
  period: LeaguePeriod;
  entries: LeagueLeaderboardEntry[];
  me: { rank: number; points: number } | null;
  totalParticipants: number;
}

export const LEAGUE_SYNC_KEY = 'ael.league.sync.v1';
export const LEAGUE_REVIEW_POINTS = { correct: 10, wrong: 4, skipped: 1 } as const;
/** سقف امتیاز قابل ارسال در هر درخواست؛ سرور هم همین را اعتبارسنجی می‌کند. */
export const MAX_LEAGUE_POST_POINTS = 120;

const TEHRAN_TZ = 'Asia/Tehran';

const TIER_TABLE: Array<Omit<LeagueTier, 'next'>> = [
  { id: 'starter', label: 'تازه‌کار', min: 0 },
  { id: 'bronze', label: 'برنزی', min: 100 },
  { id: 'silver', label: 'نقره‌ای', min: 250 },
  { id: 'gold', label: 'طلایی', min: 500 },
  { id: 'diamond', label: 'الماسی', min: 900 },
];

export function tierForPoints(points: number): LeagueTier {
  const safe = Number.isFinite(points) && points > 0 ? Math.floor(points) : 0;
  let index = 0;
  for (let i = 0; i < TIER_TABLE.length; i += 1) {
    if (safe >= TIER_TABLE[i].min) index = i;
  }
  const current = TIER_TABLE[index];
  const next = TIER_TABLE[index + 1]?.min ?? null;
  return { ...current, next };
}

/** امتیاز یک مرور؛ پاسخ درست بیشترین ارزش را دارد و ردکردن کمترین. */
export function pointsForReview(entry: Pick<ReviewLogEntry, 'result'>): number {
  if (entry.result === 'correct') return LEAGUE_REVIEW_POINTS.correct;
  if (entry.result === 'wrong') return LEAGUE_REVIEW_POINTS.wrong;
  if (entry.result === 'skipped') return LEAGUE_REVIEW_POINTS.skipped;
  // فلش‌کارت‌ها ممکن است بدون result ثبت شوند؛ خودِ مرور ارزش دارد.
  return LEAGUE_REVIEW_POINTS.wrong;
}

/** تاریخ میلادی به وقت تهران به شکل YYYY-MM-DD. */
export function tehranDayKey(date: Date): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: TEHRAN_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);
    const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
    const year = get('year');
    const month = get('month');
    const day = get('day');
    if (year.length === 4 && month.length === 2 && day.length === 2) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // مرورگر قدیمی: به وقت محلی برمی‌گردیم.
  }
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** شنبهٔ هفتهٔ تقویمی ایران؛ هفته از شنبه شروع می‌شود. */
export function weekStartKey(dayKey: string): string {
  const date = new Date(`${dayKey}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return dayKey;
  // getUTCDay: یکشنبه ۰ ... شنبه ۶؛ فاصله تا شنبه:
  const sinceSaturday = (date.getUTCDay() + 1) % 7;
  date.setUTCDate(date.getUTCDate() - sinceSaturday);
  return date.toISOString().slice(0, 10);
}

export function monthStartKey(dayKey: string): string {
  return `${dayKey.slice(0, 7)}-01`;
}

export function computeLeagueSummary(
  entries: ReviewLogEntry[],
  now: Date = new Date(),
): LeagueSummary {
  const todayKey = tehranDayKey(now);
  const weekStart = weekStartKey(todayKey);
  const monthStart = monthStartKey(todayKey);
  let todayPoints = 0;
  let weekPoints = 0;
  let monthPoints = 0;
  let weekReviews = 0;
  let monthReviews = 0;

  for (const entry of entries) {
    const at = new Date(entry.at);
    if (Number.isNaN(at.getTime())) continue;
    const key = tehranDayKey(at);
    if (key > todayKey) continue;
    const points = pointsForReview(entry);
    if (key >= monthStart) {
      monthPoints += points;
      monthReviews += 1;
    }
    if (key >= weekStart) {
      weekPoints += points;
      weekReviews += 1;
    }
    if (key === todayKey) {
      todayPoints += points;
    }
  }

  return {
    todayPoints,
    weekPoints,
    monthPoints,
    weekReviews,
    monthReviews,
    tier: tierForPoints(weekPoints),
  };
}

export function loadLeagueSummary(now: Date = new Date()): LeagueSummary {
  return computeLeagueSummary(loadReviewLog(), now);
}

interface LeagueSyncState {
  day: string;
  syncedPoints: number;
}

function readSyncState(day: string): LeagueSyncState {
  try {
    const raw = localStorage.getItem(LEAGUE_SYNC_KEY);
    if (!raw) return { day, syncedPoints: 0 };
    const parsed = JSON.parse(raw) as Partial<LeagueSyncState>;
    if (parsed.day !== day || typeof parsed.syncedPoints !== 'number' || parsed.syncedPoints < 0) {
      return { day, syncedPoints: 0 };
    }
    return { day, syncedPoints: Math.floor(parsed.syncedPoints) };
  } catch {
    return { day, syncedPoints: 0 };
  }
}

function writeSyncState(state: LeagueSyncState): void {
  try {
    localStorage.setItem(LEAGUE_SYNC_KEY, JSON.stringify(state));
  } catch {
    // ذخیرهٔ وضعیت همگام‌سازی حیاتی نیست.
  }
}

export interface LeagueSyncResult {
  synced: boolean;
  sentPoints: number;
  todayPoints: number;
}

/**
 * اختلاف امتیاز امروز با آخرین ارسال را به سرور می‌فرستد. اگر آفلاین یا خارج
 * از تلگرام باشد، بی‌صدا برمی‌گردد و امتیاز محلی دوباره در فرصت بعدی فرستاده
 * می‌شود.
 */
export async function syncLeagueActivity(now: Date = new Date()): Promise<LeagueSyncResult> {
  const day = tehranDayKey(now);
  const entries = loadReviewLog();
  const todayPoints = entries.reduce((sum, entry) => {
    const at = new Date(entry.at);
    if (Number.isNaN(at.getTime()) || tehranDayKey(at) !== day) return sum;
    return sum + pointsForReview(entry);
  }, 0);

  const state = readSyncState(day);
  const delta = todayPoints - state.syncedPoints;
  if (delta <= 0) {
    return { synced: false, sentPoints: 0, todayPoints };
  }

  const points = Math.min(delta, MAX_LEAGUE_POST_POINTS);
  try {
    const res = await authedFetch('/api/league/activity', {
      method: 'POST',
      body: JSON.stringify({ points }),
    });
    if (!res.ok) return { synced: false, sentPoints: 0, todayPoints };
    writeSyncState({ day, syncedPoints: state.syncedPoints + points });
    return { synced: true, sentPoints: points, todayPoints };
  } catch {
    return { synced: false, sentPoints: 0, todayPoints };
  }
}

export async function fetchLeagueLeaderboard(
  period: LeaguePeriod,
): Promise<LeagueLeaderboard | null> {
  try {
    const res = await authedFetch(`/api/league/leaderboard?period=${period}`, {
      method: 'GET',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      ok?: boolean;
      entries?: unknown;
      me?: unknown;
      totalParticipants?: unknown;
    };
    if (!data || data.ok !== true || !Array.isArray(data.entries)) return null;
    const entries: LeagueLeaderboardEntry[] = [];
    for (const raw of data.entries) {
      if (!raw || typeof raw !== 'object') continue;
      const item = raw as Record<string, unknown>;
      const rank = Number(item.rank);
      const points = Number(item.points);
      const displayName = typeof item.displayName === 'string' && item.displayName.trim()
        ? item.displayName.trim()
        : 'مطالعه‌گر';
      if (!Number.isFinite(rank) || !Number.isFinite(points)) continue;
      entries.push({
        rank: Math.max(1, Math.round(rank)),
        points: Math.max(0, Math.round(points)),
        displayName,
        isMe: item.isMe === true,
      });
    }
    const meRaw = data.me;
    let me: LeagueLeaderboard['me'] = null;
    if (meRaw && typeof meRaw === 'object') {
      const m = meRaw as Record<string, unknown>;
      const rank = Number(m.rank);
      const points = Number(m.points);
      if (Number.isFinite(rank) && Number.isFinite(points)) {
        me = { rank: Math.max(1, Math.round(rank)), points: Math.max(0, Math.round(points)) };
      }
    }
    return {
      period,
      entries,
      me,
      totalParticipants: Number.isFinite(Number(data.totalParticipants))
        ? Math.max(0, Math.round(Number(data.totalParticipants)))
        : entries.length,
    };
  } catch {
    return null;
  }
}
