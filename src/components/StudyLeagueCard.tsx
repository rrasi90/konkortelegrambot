import React, { useEffect, useMemo, useState } from 'react';
import { Crown, Medal, Trophy } from 'lucide-react';
import { toFaDigits } from '../utils/persianDigits';
import {
  fetchLeagueLeaderboard,
  loadLeagueSummary,
  syncLeagueActivity,
  type LeagueLeaderboard,
  type LeaguePeriod,
  type LeagueSummary,
} from '../utils/league';
import { Segmented } from './ui';

const PERIOD_OPTIONS: Array<{ id: LeaguePeriod; label: string }> = [
  { id: 'week', label: 'این هفته' },
  { id: 'month', label: 'این ماه' },
];

function rankIcon(rank: number): React.ReactNode {
  if (rank === 1) return <Crown className="h-4 w-4 text-[var(--attention)]" aria-hidden="true" />;
  if (rank <= 3) return <Medal className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />;
  return null;
}

/**
 * کارت لیگ مطالعه: امتیاز شخصی این هفته و این ماه + جدول رتبه‌بندی.
 * جدول از سرور می‌آید؛ بیرون از تلگرام یا آفلاین، امتیاز شخصی نمایش داده
 * می‌شود و پیام روشن می‌گوید رتبهٔ بقیه در دسترس نیست.
 */
export const StudyLeagueCard: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [period, setPeriod] = useState<LeaguePeriod>('week');
  const [summary, setSummary] = useState<LeagueSummary>(() => loadLeagueSummary());
  const [board, setBoard] = useState<LeagueLeaderboard | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'local'>('loading');

  const refreshSummary = () => setSummary(loadLeagueSummary());

  useEffect(() => {
    const onChange = () => refreshSummary();
    window.addEventListener('ael:review-log-changed', onChange);
    window.addEventListener('storage', onChange);
    return () => {
      window.removeEventListener('ael:review-log-changed', onChange);
      window.removeEventListener('storage', onChange);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    void (async () => {
      await syncLeagueActivity().catch(() => undefined);
      const next = await fetchLeagueLeaderboard(period);
      if (cancelled) return;
      setBoard(next);
      setStatus(next ? 'ready' : 'local');
      refreshSummary();
    })();
    return () => {
      cancelled = true;
    };
  }, [period]);

  const periodPoints = period === 'week' ? summary.weekPoints : summary.monthPoints;
  const periodReviews = period === 'week' ? summary.weekReviews : summary.monthReviews;
  const tier = summary.tier;
  const tierProgress = useMemo(() => {
    if (tier.next === null) return 100;
    const span = tier.next - tier.min;
    if (span <= 0) return 100;
    return Math.min(100, Math.max(0, Math.round(((summary.weekPoints - tier.min) / span) * 100)));
  }, [summary.weekPoints, tier]);

  const entries = board?.entries.slice(0, 8) ?? [];
  const meInList = entries.some((entry) => entry.isMe);
  const myRank = board?.me?.rank ?? null;
  const myBoardPoints = board?.me?.points ?? null;

  return (
    <section className={`glass space-y-3 p-4 ${className}`} aria-label="لیگ مطالعه">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--text)]">
            <Trophy className="h-4 w-4 text-[var(--attention)]" aria-hidden="true" />
            لیگ مطالعه
          </h2>
          <p className="mt-1 text-xs leading-6 text-[var(--text-3)]">
            هر مرور امتیاز دارد؛ هر کس بیشتر بخواند بالاتر می‌رود.
          </p>
        </div>
        <span className="chip shrink-0">{tier.label}</span>
      </div>

      <Segmented<LeaguePeriod>
        ariaLabel="دورهٔ لیگ"
        value={period}
        onChange={setPeriod}
        options={PERIOD_OPTIONS}
      />

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-[var(--border)] px-3 py-2">
          <div className="text-[11px] text-[var(--text-3)]">امتیاز این دوره</div>
          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[var(--text)]">
            {toFaDigits(periodPoints)}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] px-3 py-2">
          <div className="text-[11px] text-[var(--text-3)]">مرور این دوره</div>
          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[var(--text)]">
            {toFaDigits(periodReviews)}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--border)] px-3 py-2">
          <div className="text-[11px] text-[var(--text-3)]">رتبهٔ تو</div>
          <div className="mt-0.5 text-lg font-extrabold tabular-nums text-[var(--text)]">
            {myRank !== null ? toFaDigits(myRank) : '—'}
          </div>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] text-[var(--text-3)]">
          <span>سطح این هفته: {tier.label}</span>
          <span>
            {tier.next === null
              ? 'بالاترین سطح'
              : `${toFaDigits(Math.max(0, tier.next - summary.weekPoints))} امتیاز تا سطح بعد`}
          </span>
        </div>
        <div
          className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--border)]"
          role="progressbar"
          aria-label="پیشرفت سطح هفتگی"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={tierProgress}
        >
          <div
            className="h-full rounded-full bg-[var(--brand)] transition-transform"
            style={{ width: '100%', transform: `scaleX(${tierProgress / 100})`, transformOrigin: 'right center' }}
          />
        </div>
      </div>

      {status === 'loading' && (
        <p className="text-xs leading-6 text-[var(--text-3)]" aria-live="polite">
          در حال گرفتن جدول رتبه‌ها…
        </p>
      )}

      {status === 'local' && (
        <p className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs leading-6 text-[var(--text-2)]">
          جدول بقیه وقتی از تلگرام باز کنی نمایش داده می‌شود. امتیاز تو همین‌جا ثبت است و به محض اتصال فرستاده می‌شود.
        </p>
      )}

      {status === 'ready' && entries.length === 0 && (
        <p className="rounded-xl border border-[var(--border)] px-3 py-2 text-xs leading-6 text-[var(--text-2)]">
          هنوز کسی این دوره امتیاز نگرفته. اولین نفر باش!
        </p>
      )}

      {entries.length > 0 && (
        <ol className="space-y-1.5">
          {entries.map((entry) => (
            <li
              key={`${entry.rank}-${entry.displayName}`}
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${
                entry.isMe
                  ? 'border border-[var(--brand-border)] bg-[var(--brand-soft)]'
                  : 'border border-[var(--border)]'
              }`}
            >
              <span className="flex w-6 shrink-0 items-center justify-center text-xs font-bold tabular-nums text-[var(--text-2)]">
                {toFaDigits(entry.rank)}
              </span>
              {rankIcon(entry.rank)}
              <span className="min-w-0 flex-1 truncate text-[var(--text)]">
                {entry.displayName}
                {entry.isMe ? ' (تو)' : ''}
              </span>
              <span className="shrink-0 text-xs font-bold tabular-nums text-[var(--text-2)]">
                {toFaDigits(entry.points)} امتیاز
              </span>
            </li>
          ))}
        </ol>
      )}

      {status === 'ready' && myRank !== null && !meInList && (
        <div className="flex items-center gap-2 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3 py-2 text-sm">
          <span className="text-xs font-bold tabular-nums text-[var(--text-2)]">{toFaDigits(myRank)}</span>
          <span className="flex-1 text-[var(--text)]">رتبهٔ تو</span>
          <span className="text-xs font-bold tabular-nums text-[var(--text-2)]">
            {toFaDigits(myBoardPoints ?? periodPoints)} امتیاز
          </span>
        </div>
      )}
    </section>
  );
};
