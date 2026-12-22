import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  ArrowLeft,
  BookOpen,
  ChevronRight,
  ChevronLeft,
  Clock,
  Layers,
} from 'lucide-react';
import { getSubjectById } from '../data/catalog';
import {
  SAMPLE_AUDIO_EPISODES,
  type AudioChapter,
  type AudioEpisodeItem,
} from '../data/audioEpisodes';
import { toFaDigits } from '../utils/persianDigits';
import { ContentReportButton } from './ContentReportButton';
import { authedFetch } from '../lib/serverGrading';
import { GlassFolder, type ArtPreset } from './ui/glass-folder-cards';
import { GlassButton } from './ui/glass-button';
import { RangeSlider } from './ui/range-slider';

export type { AudioChapter, AudioEpisodeItem };

const GRID_COLS = 13;
const GRID_ROWS = 7;

/** 1 در مرکز شبکه، و محوشونده تا 0 در لبه‌ها (الگوی صحنهٔ شیشهٔ شفاف) */
const gridFade = (col: number, row: number) => {
  const distance = Math.hypot(
    (col - (GRID_COLS - 1) / 2) / (GRID_COLS / 2),
    (row - (GRID_ROWS - 1) / 2) / (GRID_ROWS / 2)
  );
  return Math.min(1, Math.max(0, (1 - distance) / 0.45));
};

const ART_CYCLE: ArtPreset[] = ['sapphire', 'aurora', 'verdant', 'dusk', 'ember', 'glacier'];
const SPEEDS = [1, 1.25, 1.5, 2] as const;
const POS_STORAGE_KEY = 'ael.audio.positions.v1';

function readPositions(): Record<string, number> {
  try {
    const raw = localStorage.getItem(POS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function savePosition(episodeId: string, sec: number): void {
  try {
    const current = readPositions();
    current[episodeId] = Math.max(0, Math.floor(sec));
    localStorage.setItem(POS_STORAGE_KEY, JSON.stringify(current));
  } catch {
    // نادیده‌گرفتن محدودیت فضای مرورگر
  }
}

function formatTime(totalSec: number): string {
  const s = Math.max(0, Math.floor(totalSec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${toFaDigits(String(m).padStart(2, '0'))}:${toFaDigits(String(r).padStart(2, '0'))}`;
}

interface AudioLessonsViewProps {
  selectedSubjectIds?: string[];
  isDark?: boolean;
  onStartPractice?: () => void;
}

export const AudioLessonsView: React.FC<AudioLessonsViewProps> = ({
  selectedSubjectIds = [],
  isDark = true,
  onStartPractice,
}) => {
  const [remoteEpisodes, setRemoteEpisodes] = useState<AudioEpisodeItem[] | null>(null);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [activeEpisodeId, setActiveEpisodeId] = useState<string | null>(null);

  const [positions, setPositions] = useState<Record<string, number>>(() => readPositions());
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<number>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    void authedFetch('/api/audio/episodes', { method: 'GET' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { episodes?: Partial<AudioEpisodeItem>[] } | null) => {
        if (cancelled || !data || !Array.isArray(data.episodes) || data.episodes.length === 0) return;
        const normalized: AudioEpisodeItem[] = data.episodes
          .filter((ep): ep is AudioEpisodeItem => Boolean(ep.id && ep.subjectId && ep.titleFa))
          .map((ep) => ({
            ...ep,
            topicTagFa: ep.topicTagFa || 'آموزش صوتی',
            chapters: Array.isArray(ep.chapters) ? ep.chapters : [],
            transcriptParagraphs: Array.isArray(ep.transcriptParagraphs) ? ep.transcriptParagraphs : [],
          }));
        if (normalized.length > 0) setRemoteEpisodes(normalized);
      })
      .catch(() => {
        /* در نبود اتصال یا نشست فعال، نسخهٔ متنی محلی نمایش داده می‌شود */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const allEpisodes = useMemo(() => {
    if (!remoteEpisodes || remoteEpisodes.length === 0) return SAMPLE_AUDIO_EPISODES;
    const byId = new Map<string, AudioEpisodeItem>();
    for (const ep of SAMPLE_AUDIO_EPISODES) byId.set(ep.id, ep);
    for (const ep of remoteEpisodes) {
      const local = byId.get(ep.id);
      byId.set(ep.id, local ? { ...local, ...ep, topicTagFa: ep.topicTagFa || local.topicTagFa } : ep);
    }
    return [...byId.values()];
  }, [remoteEpisodes]);

  // فیلتر سخت‌گیرانه: فقط درس‌های انتخاب‌شده در تنظیمات
  const subjectOptions = useMemo(() => {
    if (selectedSubjectIds.length === 0) return [];
    const allowed = new Set(selectedSubjectIds);
    const grouped = new Map<string, AudioEpisodeItem[]>();
    for (const ep of allEpisodes) {
      if (!allowed.has(ep.subjectId)) continue;
      const list = grouped.get(ep.subjectId) ?? [];
      list.push(ep);
      grouped.set(ep.subjectId, list);
    }
    return selectedSubjectIds
      .map((id, idx) => {
        const subject = getSubjectById(id);
        const episodes = grouped.get(id) ?? [];
        if (episodes.length === 0) return null;
        const audioCount = episodes.filter((ep) => Boolean(ep.hasAudio && ep.streamUrl)).length;
        return {
          id,
          title: subject?.shortTitleFa ?? subject?.titleFa ?? id,
          fullTitle: subject?.titleFa ?? id,
          hue: subject?.hue ?? 'var(--brand)',
          episodes,
          audioCount,
          previewFiles: episodes.slice(0, 3).map((ep, fileIdx) => ({
            name: ep.topicTagFa,
            meta: ep.hasAudio && ep.streamUrl ? formatTime(ep.durationSec) : 'متن',
            art: ART_CYCLE[(idx + fileIdx) % ART_CYCLE.length],
          })),
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);
  }, [allEpisodes, selectedSubjectIds]);

  // اگر کاربر در تنظیمات درسی را خاموش کند، به‌طور خودکار به پوشه‌ها برگرد
  useEffect(() => {
    if (selectedSubjectId && !subjectOptions.some((s) => s.id === selectedSubjectId)) {
      setPlaying(false);
      setActiveEpisodeId(null);
      setSelectedSubjectId(null);
    }
  }, [selectedSubjectId, subjectOptions]);

  const currentSubject = useMemo(
    () => subjectOptions.find((s) => s.id === selectedSubjectId) ?? null,
    [subjectOptions, selectedSubjectId]
  );

  const active = useMemo(() => {
    if (!currentSubject || !activeEpisodeId) return null;
    return currentSubject.episodes.find((ep) => ep.id === activeEpisodeId) ?? null;
  }, [currentSubject, activeEpisodeId]);

  const hasPlayableAudio = Boolean(active?.hasAudio && active?.streamUrl);
  const currentSec = active && hasPlayableAudio ? (positions[active.id] ?? 0) : 0;

  useEffect(() => {
    if (!active || !hasPlayableAudio) return;
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
  }, [speed, active, hasPlayableAudio]);

  const totalAudioCount = subjectOptions.reduce((sum, option) => sum + option.audioCount, 0);

  /* ─── نمای اول: پوشه‌های شیشه‌ای درس‌های انتخاب‌شده (هم‌الگو با فلش‌کارت) ─── */
  if (selectedSubjectId === null || !currentSubject) {
    return (
      <div className="mx-auto my-4 w-full max-w-2xl space-y-4">
        <div className="space-y-1 px-1">
          <h2 className="text-lg font-extrabold text-[var(--text)]">پوشهٔ درس‌نامه‌های درسی شما</h2>
          <p className="text-xs leading-6 text-[var(--text-2)]">
            فقط درس‌هایی که انتخاب کرده‌اید نمایش داده می‌شوند. روی هر پوشه بزنید تا متن‌های تک‌موضوعی همان درس باز شوند.
          </p>
        </div>

        {totalAudioCount === 0 && subjectOptions.length > 0 && (
          <div
            role="status"
            className="glass-subcard border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-xs leading-6 text-[var(--text)]"
          >
            هنوز هیچ فایل صوتی برای این درس‌ها بارگذاری نشده است. این بخش فعلاً متن درس‌نامه را نشان می‌دهد و شمارنده‌ها تعداد متن‌ها را می‌شمارند، نه تعداد فایل صوتی.
          </div>
        )}

        {subjectOptions.length === 0 ? (
          <section className="glass p-8 text-center space-y-2.5">
            <Headphones className="mx-auto h-8 w-8 text-[var(--brand)]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[var(--text)]">هنوز درسی انتخاب نشده است</h3>
            <p className="text-sm leading-7 text-[var(--text-2)]">
              برای دیدن درس‌نامه‌های درسی، ابتدا از بخش تنظیمات درس‌های مورد نظر خود را انتخاب کنید.
            </p>
          </section>
        ) : (
          <div className="grid grid-cols-2 place-items-center gap-4 py-2 sm:gap-6">
            {subjectOptions.map((option, idx) => (
              <GlassFolder
                key={option.id}
                label={option.title}
                meta={
                  option.audioCount > 0
                    ? `${toFaDigits(option.audioCount)} صوت`
                    : `${toFaDigits(option.episodes.length)} متن`
                }
                tone={isDark ? 'dark' : 'light'}
                art={ART_CYCLE[idx % ART_CYCLE.length]}
                seed={idx * 9 + 5}
                files={option.previewFiles}
                width={162}
                appearDelay={idx * 70}
                onOpen={() => {
                  setPlaying(false);
                  setActiveEpisodeId(null);
                  setSelectedSubjectId(option.id);
                }}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  /* ─── نمای دوم: فهرست متن‌های تک‌موضوعی همان درس ─── */
  if (!active) {
    return (
      <div className="mx-auto my-4 w-full max-w-2xl space-y-4">
        <div className="flex items-center justify-between gap-3 px-1">
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setActiveEpisodeId(null);
              setSelectedSubjectId(null);
            }}
            className="cta-secondary min-h-[44px] px-3.5 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
            <span>بازگشت به پوشهٔ درس‌ها</span>
          </button>
          <span className="chip text-xs font-bold text-[var(--text-2)] tabular-nums">
            {currentSubject.audioCount > 0
              ? `${toFaDigits(currentSubject.audioCount)} صوت`
              : `${toFaDigits(currentSubject.episodes.length)} متن بدون صوت`}
          </span>
        </div>

        <header className="space-y-1 px-1">
          <div className="flex items-center gap-2 text-xs text-[var(--text-2)]">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: currentSubject.hue }}
              aria-hidden="true"
            />
            <span>درس‌نامه‌های تک‌موضوعی</span>
          </div>
          <h2 className="text-xl font-extrabold text-[var(--text)]">{currentSubject.fullTitle}</h2>
          <p className="text-xs leading-6 text-[var(--text-2)]">
            هر متن فقط روی یک مبحث کلیدی تمرکز دارد. فایل صوتی این درس‌ها هنوز بارگذاری نشده است؛ با زدن روی هر مورد، متن کامل را بخوان.
          </p>
        </header>

        <div className="grid gap-3">
          {currentSubject.episodes.map((ep, idx) => {
            const heardSec = positions[ep.id] ?? 0;
            const heardPct = ep.durationSec > 0 ? Math.min(100, Math.round((heardSec / ep.durationSec) * 100)) : 0;
            return (
              <button
                key={ep.id}
                type="button"
                onClick={() => {
                  setPlaying(false);
                  setActiveEpisodeId(ep.id);
                }}
                className="glass group w-full p-4 sm:p-5 text-start cursor-pointer transition-all hover:brightness-[1.03] active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className="rounded-full px-2.5 py-0.5 font-bold"
                        style={{
                          backgroundColor: `${currentSubject.hue}1f`,
                          color: currentSubject.hue,
                        }}
                      >
                        {toFaDigits(idx + 1)}. {ep.topicTagFa}
                      </span>
                      {ep.hasAudio && ep.streamUrl ? (
                        <span className="inline-flex items-center gap-1 tabular-nums text-[var(--text-3)]">
                          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          {formatTime(ep.durationSec)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[var(--text-3)]">متن بدون صوت</span>
                      )}
                      {ep.chapters.length > 0 && (
                        <span className="inline-flex items-center gap-1 tabular-nums text-[var(--text-3)]">
                          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                          {toFaDigits(ep.chapters.length)} بخش
                        </span>
                      )}
                    </div>

                    <div className="text-base font-bold text-[var(--text)] leading-7">
                      {ep.titleFa}
                    </div>
                    <p className="text-xs leading-6 text-[var(--text-2)]">{ep.summaryFa}</p>

                    {heardPct > 0 && (
                      <div className="pt-1 space-y-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${heardPct}%`, backgroundColor: currentSubject.hue }}
                          />
                        </div>
                        <div className="text-[11px] tabular-nums text-[var(--text-3)]">
                          {toFaDigits(heardPct)}٪ شنیده شده
                        </div>
                      </div>
                    )}
                  </div>

                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-[var(--brand)] transition-transform group-hover:-translate-x-0.5 motion-reduce:group-hover:translate-x-0"
                    aria-hidden="true"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  /* ─── نمای سوم: پخش‌کنندهٔ شیشهٔ مایع برای صوت انتخاب‌شده ─── */
  const progressPct = active.durationSec > 0 ? Math.min(100, (currentSec / active.durationSec) * 100) : 0;

  const seekTo = (sec: number) => {
    if (!hasPlayableAudio) return;
    const clamped = Math.max(0, Math.min(active.durationSec, sec));
    setPositions((prev) => ({ ...prev, [active.id]: clamped }));
    savePosition(active.id, clamped);
    if (audioRef.current && active.streamUrl) {
      audioRef.current.currentTime = clamped;
    }
  };

  const togglePlay = () => {
    if (!hasPlayableAudio || !audioRef.current) return;
    if (playing) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      void audioRef.current.play();
      setPlaying(true);
    }
  };

  const cycleSpeed = () => {
    if (!hasPlayableAudio) return;
    const idx = SPEEDS.indexOf(speed as (typeof SPEEDS)[number]);
    setSpeed(SPEEDS[(idx + 1) % SPEEDS.length]);
  };

  return (
    <div className="mx-auto my-4 w-full max-w-2xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <button
          type="button"
          onClick={() => {
            setPlaying(false);
            setActiveEpisodeId(null);
          }}
          className="cta-secondary min-h-[44px] px-3.5 text-xs font-bold inline-flex items-center gap-1.5"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          <span>بازگشت به درس‌نامه‌های {currentSubject.title}</span>
        </button>
        <span
          className="rounded-full px-3 py-1 text-xs font-bold"
          style={{
            backgroundColor: `${currentSubject.hue}1f`,
            color: currentSubject.hue,
          }}
        >
          {active.topicTagFa}
        </span>
      </div>

      {/* پخش‌کنندهٔ اصلی شیشه‌ای بدون دکمه دانلود مستقیم */}
      <section className="glass p-5 sm:p-6 space-y-5">
        {hasPlayableAudio && active.streamUrl && (
          <audio
            ref={audioRef}
            src={active.streamUrl}
            controlsList="nodownload noplaybackrate"
            preload="metadata"
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setPositions((prev) => ({ ...prev, [active.id]: t }));
              savePosition(active.id, t);
            }}
            onEnded={() => setPlaying(false)}
          />
        )}

        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={{ backgroundColor: currentSubject.hue }}
              aria-hidden="true"
            />
            <span className="font-medium text-[var(--text-2)]">{currentSubject.fullTitle}</span>
          </div>
          <h2 className="text-lg font-bold text-[var(--text)] leading-7">{active.titleFa}</h2>
          <p className="text-sm text-[var(--text-2)] leading-7">{active.summaryFa}</p>
        </div>

        {/* صحنهٔ شیشهٔ شفاف روی شبکهٔ نازک محوشونده + دکمهٔ اصلی پخش/مکث */}
        <div className="relative isolate flex h-44 w-full items-center justify-center overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/40">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-1/2 -z-10 grid -translate-x-1/2 -translate-y-1/2 grid-cols-[repeat(13,40px)]"
          >
            {Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => (
              <span
                key={i}
                className="relative size-10"
                style={{ opacity: gridFade(i % GRID_COLS, Math.floor(i / GRID_COLS)) }}
              >
                <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/12" />
                <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/12" />
              </span>
            ))}
          </div>
          <GlassButton
            size="xl"
            tint={0}
            pull
            disabled={!hasPlayableAudio}
            onClick={togglePlay}
            aria-label={
              !hasPlayableAudio
                ? 'فایل صوتی هنوز بارگذاری نشده است'
                : playing
                  ? 'مکث پخش'
                  : 'شروع پخش'
            }
            icon={
              playing && hasPlayableAudio ? (
                <Pause className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Play className="h-5 w-5" aria-hidden="true" />
              )
            }
            iconPosition="start"
            className="w-full sm:w-auto sm:min-w-[148px] text-[var(--text)] disabled:opacity-55 disabled:cursor-not-allowed"
          >
            {!hasPlayableAudio ? 'صوت آماده نیست' : playing ? 'مکث' : 'پخش'}
          </GlassButton>
        </div>

        {/* نوار پیشرفت و زمان شیشه‌ای — فقط برای صوت واقعی */}
        {hasPlayableAudio ? (
          <div className="space-y-1.5">
            <RangeSlider
              label="موقعیت پخش صوت"
              value={Math.floor(currentSec)}
              min={0}
              max={active.durationSec}
              step={1}
              valueLabel={`${toFaDigits(Math.round(progressPct))}٪ شنیده شده`}
              startIcon="volume-off"
              endIcon="volume"
              onChange={seekTo}
            />
            <div className="flex items-center justify-between text-xs tabular-nums text-[var(--text-3)]">
              <span>{formatTime(currentSec)}</span>
              <span>{formatTime(active.durationSec)}</span>
            </div>
          </div>
        ) : (
          <div
            role="status"
            className="glass-subcard border border-amber-500/30 bg-amber-500/10 py-3 px-3.5 text-xs leading-6 text-[var(--text)]"
          >
            فایل صوتی این اپیزود هنوز بارگذاری نشده است. پخش شبیه‌سازی نمی‌شود؛ متن کامل و بخش‌های آن را پایین‌تر بخوانید.
          </div>
        )}

        {/* کنترل‌های فرعی با GlassButton */}
        <div className="relative isolate flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <GlassButton
              material="clear"
              size="md"
              tint={0.26}
              disabled={!hasPlayableAudio}
              onClick={() => seekTo(currentSec - 15)}
              aria-label="۱۵ ثانیه عقب"
              icon={<RotateCcw className="h-4 w-4" aria-hidden="true" />}
              iconPosition="start"
            >
              ۱۵
            </GlassButton>
            <GlassButton
              material="clear"
              size="md"
              tint={0.26}
              disabled={!hasPlayableAudio}
              onClick={() => seekTo(currentSec + 15)}
              aria-label="۱۵ ثانیه جلو"
              icon={<RotateCw className="h-4 w-4" aria-hidden="true" />}
              iconPosition="end"
            >
              ۱۵
            </GlassButton>
          </div>

          <GlassButton
            material="clear"
            size="md"
            tint={0.26}
            disabled={!hasPlayableAudio}
            onClick={cycleSpeed}
            aria-label="تغییر سرعت پخش"
            className="tabular-nums"
          >
            سرعت {toFaDigits(speed)}×
          </GlassButton>
        </div>

        {/* فصل‌های تایم‌استمپ‌دار */}
        {active.chapters.length > 0 && (
          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <div className="text-xs font-bold text-[var(--text-2)]">بخش‌های این اپیزود</div>
            <div className="grid gap-2">
              {active.chapters.map((ch) =>
                hasPlayableAudio ? (
                  <button
                    key={ch.timeSec}
                    type="button"
                    onClick={() => seekTo(ch.timeSec)}
                    className="glass-subcard min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-sm text-start cursor-pointer hover:border-[var(--brand-border)]"
                  >
                    <span className="text-[var(--text)]">{ch.titleFa}</span>
                    <span className="tabular-nums text-xs font-bold text-[var(--brand)]">
                      {formatTime(ch.timeSec)}
                    </span>
                  </button>
                ) : (
                  <div
                    key={ch.timeSec}
                    className="glass-subcard min-h-[46px] px-3.5 py-2.5 flex items-center justify-between text-sm text-start"
                  >
                    <span className="text-[var(--text)]">{ch.titleFa}</span>
                    <span className="text-xs font-bold text-[var(--text-3)]">بخش متنی</span>
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* متن کامل درسنامه زیر پخش‌کننده */}
        <div className="space-y-3 border-t border-[var(--border)] pt-4">
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--text)]">
            <BookOpen className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" /> متن کامل درس‌نامه
          </div>
          <div className="max-w-[68ch] space-y-3 text-base leading-8 text-[var(--text-2)]">
            {active.transcriptParagraphs.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <ContentReportButton
            contentType="audio_episode"
            contentId={active.id}
            screen={`درس‌نامه · ${active.topicTagFa}`}
            label="اعلام مشکل در این درس‌نامه"
          />
          {onStartPractice && (
            <GlassButton
              material="tinted"
              size="md"
              onClick={onStartPractice}
              icon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              iconPosition="end"
              className="bg-[var(--brand)] text-[var(--brand-ink)]"
            >
              تست‌زنی این بخش
            </GlassButton>
          )}
        </div>
      </section>
    </div>
  );
};
