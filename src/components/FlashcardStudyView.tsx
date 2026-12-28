/**
 * FlashcardStudyView — جلسهٔ مرور کارت‌ها.
 *
 * این نسخه سه چیز را به هم وصل می‌کند:
 * ۱) کارت‌های متنی پاک‌سازی‌شدهٔ انکی (۴۳۰ کارت قابل استفاده) به‌جای فقط ۷۵ کارت دستی.
 * ۲) کارت‌های شخصی local-first.
 * ۳) گزارش محتوا با اتصال به همان صف feedback ادمین.
 *
 * زمان‌بندی هر کارت در `ael.flashcard-schedule` می‌ماند؛ شکل داده عوض نشده است.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen, CheckCircle2, ChevronDown, ChevronRight, Flag, Layers, RotateCw, Undo2, Volume2,
} from 'lucide-react';
import { GlassFolder, type ArtPreset } from './ui/glass-folder-cards';
import { GlassButton } from './ui/glass-button';
import { GlassSelect } from './ui/glass-select';
import { LiquidGlassFlipCard } from './ui/liquid-glass-flip-card';
import {
  isFlashcardAllowedBySubjects,
  isFlashcardCourseAllowedBySubjects,
  resolveFlashcardSubjectId,
} from '../lib/subjectFilter';
import { FLASHCARD_COURSES } from '../data/flashcards';
import {
  LESSON_LEVEL_LABELS_FA,
  LESSON_LEVEL_ORDER,
  type LessonLevelSelection,
} from '../data/lessonLevel';
import { summarizeFlashcardLevels } from '../data/lessonProfiles';
import {
  ANKI_STUDY_CARDS,
  AUTHORED_STUDY_CARDS,
  DECK_STATS,
  STUDY_MODES,
  buildStudyDeck,
  isTypedAnswerCorrect,
  type CardLayer,
  type StudyCard,
} from '../data/flashcardDeck';
import {
  loadUserFlashcards,
  userFlashcardsToStudyCards,
  USER_FLASHCARDS_EVENT,
} from '../utils/userFlashcards';
import {
  REPORT_REASON_LABELS,
  sendContentReport,
  type ReportReason,
} from '../lib/feedbackApi';
import { loadStudySettings } from '../utils/studySettings';
import {
  DEFAULT_SCHEDULE,
  loadCardSchedules,
  saveCardSchedules,
  updateCardSchedule,
  type CardSchedule,
  type FlashcardRating,
} from '../utils/flashcardSchedule';
import { buildFlashcardQueue, type FlashcardSessionMode } from '../utils/flashcardQueue';
import { appendReviewLog, removeReviewLogById } from '../utils/reviewLog';
import {
  answerForMode,
  buildChoiceOptions,
  expectedForMode,
  isChoiceMode,
  isTypedMode,
  promptForMode,
} from '../utils/studyModes';
import { toFaDigits } from '../utils/persianDigits';
import {
  appendRepeatedCard,
  removeLastRepeatedCard,
  shouldRepeatCard,
} from '../utils/flashcardSession';

type SessionMode = FlashcardSessionMode;
type RatingStats = { again: number; hard: number; good: number; easy: number };
type SessionLogItem = { cardId: string; courseTitle: string; rating: FlashcardRating; seconds: number };

const REVIEW_REASON_HINTS: Record<string, string> = {
  concept_gap: 'این کارت از یک خطای مفهومی ساخته شده است. پیش از پاسخ، تعریف و مرز مفهوم را بازگو کن.',
  prerequisite_failure: 'این خطا به پیش‌نیاز مربوط است. ابتدا پیش‌نیاز را مرور کن، بعد به این پرسش برگرد.',
  misread: 'این خطا از بدخوانی بوده است. این بار شرط اصلی صورت پرسش را با دقت مشخص کن.',
  slip: 'این خطا بی‌دقتی بوده است. پاسخ را می‌دانی؛ فقط گزینه‌ها را آرام‌تر بخوان.',
};

const RATING_LABELS: Record<FlashcardRating, { label: string; className: string }> = {
  1: {
    label: 'دوباره',
    className: 'bg-rose-600/90 text-white',
  },
  2: {
    label: 'سخت',
    className: 'bg-amber-500/90 text-neutral-950',
  },
  3: {
    label: 'خوب',
    className: 'bg-emerald-600/90 text-white',
  },
  4: {
    label: 'آسان',
    className: 'bg-[var(--brand)] text-[var(--brand-ink)]',
  },
};

function resolveSubjectKey(card: StudyCard): string {
  return resolveFlashcardSubjectId(card) ?? 'unknown';
}

function loadDeck(): StudyCard[] {
  const userCards = userFlashcardsToStudyCards(
    loadUserFlashcards(),
    (courseId) => FLASHCARD_COURSES.find((course) => course.id === courseId)?.title ?? 'کارت شخصی',
  );
  return buildStudyDeck(userCards);
}

export const FlashcardStudyView: React.FC<{
  selectedSubjectIds?: string[];
  isDark?: boolean;
  onOpenLessonNode?: (nodeId: string) => void;
  onExit?: () => void;
}> = ({ selectedSubjectIds = [], isDark = true, onOpenLessonNode, onExit }) => {
  const [schedules, setSchedules] = useState<Record<string, CardSchedule>>(() => loadCardSchedules());
  const schedulesRef = useRef(schedules);
  const [deck, setDeck] = useState<StudyCard[]>(() => loadDeck());
  const [selectedCourse, setSelectedCourse] = useState<string | null>(null);
  const [layerFilter, setLayerFilter] = useState<'all' | CardLayer>('all');
  const [levelFilter, setLevelFilter] = useState<LessonLevelSelection>('all');
  const [mode, setMode] = useState<SessionMode>('reveal');
  const [sessionCards, setSessionCards] = useState<StudyCard[]>([]);
  const [sessionIdx, setSessionIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [typed, setTyped] = useState('');
  const [typedResult, setTypedResult] = useState<boolean | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<string | null>(null);
  const [freeRecall, setFreeRecall] = useState('');
  const [confidence, setConfidence] = useState<1 | 2 | 3 | null>(null);
  const [speechUnavailable, setSpeechUnavailable] = useState(false);
  const [sessionDone, setSessionDone] = useState(false);
  const [dueTotal, setDueTotal] = useState(0);
  const [stats, setStats] = useState<RatingStats>({ again: 0, hard: 0, good: 0, easy: 0 });
  const [repeatCounts, setRepeatCounts] = useState<Record<string, number>>({});
  const [sessionLog, setSessionLog] = useState<SessionLogItem[]>([]);
  const [lastRating, setLastRating] = useState<{
    cardId: string;
    index: number;
    previous: CardSchedule;
    previousStats: RatingStats;
    repeated: boolean;
    logId: string | null;
  } | null>(null);
  const cardStartedAtRef = useRef(Date.now());
  const [reviewCap] = useState(() => loadStudySettings().reviewCap);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('wrong_science');
  const [reportNote, setReportNote] = useState('');
  const [reportState, setReportState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  useEffect(() => {
    const refresh = () => setDeck(loadDeck());
    window.addEventListener(USER_FLASHCARDS_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener(USER_FLASHCARDS_EVENT, refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const allowedDeck = useMemo(
    () => deck.filter((card) => isFlashcardAllowedBySubjects(card, selectedSubjectIds)),
    [deck, selectedSubjectIds],
  );

  const courseOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const course of FLASHCARD_COURSES) {
      if (isFlashcardCourseAllowedBySubjects(course.id, selectedSubjectIds)) {
        map.set(course.id, course.title);
      }
    }
    for (const card of allowedDeck) {
      if (!map.has(card.courseId)) map.set(card.courseId, card.courseTitle);
    }
    return [...map.entries()]
      .map(([id, title]) => {
        const cardsInCourse = allowedDeck.filter((card) => card.courseId === id);
        return {
          id,
          title,
          count: cardsInCourse.length,
          previewFiles: cardsInCourse.slice(0, 3).map((card) => ({
            name: card.front.slice(0, 28) + (card.front.length > 28 ? '…' : ''),
            meta: card.layer ?? 'L1',
          })),
        };
      })
      .filter((option) => option.count > 0);
  }, [allowedDeck, selectedSubjectIds]);

  // اگر کاربر دروس را تغییر دهد و پوشهٔ فعلی دیگر جزو دروس انتخابی نباشد، برمی‌گردیم به لیست پوشه‌ها
  useEffect(() => {
    if (selectedCourse && !courseOptions.some((c) => c.id === selectedCourse)) {
      setSelectedCourse(null);
    }
  }, [courseOptions, selectedCourse]);

  // با ورود به هر درس، فیلتر سطح به حالت «همه» برمی‌گردد تا ترتیب پایه ← متوسط ← پیشرفته اجرا شود.
  useEffect(() => {
    setLevelFilter('all');
  }, [selectedCourse]);

  const profileCards = useMemo(
    () => (selectedCourse && selectedCourse !== 'all'
      ? allowedDeck.filter((card) => card.courseId === selectedCourse)
      : allowedDeck),
    [allowedDeck, selectedCourse],
  );
  const profileLevels = useMemo(() => summarizeFlashcardLevels(profileCards), [profileCards]);

  const buildQueue = useCallback(() => {
    return buildFlashcardQueue(allowedDeck, schedulesRef.current, {
      courseId: selectedCourse ?? 'all',
      layer: layerFilter,
      level: levelFilter,
      mode,
      cap: reviewCap,
    });
  }, [allowedDeck, layerFilter, levelFilter, mode, selectedCourse, reviewCap]);

  useEffect(() => {
    const queue = buildQueue();
    setSessionCards(queue.cards);
    setDueTotal(queue.total);
    setSessionIdx(0);
    setFlipped(false);
    setTyped('');
    setTypedResult(null);
    setSelectedChoice(null);
    setFreeRecall('');
    setConfidence(null);
    setSpeechUnavailable(false);
    setSessionDone(queue.cards.length === 0);
    setStats({ again: 0, hard: 0, good: 0, easy: 0 });
    setRepeatCounts({});
    setSessionLog([]);
    setLastRating(null);
    cardStartedAtRef.current = Date.now();
    setReportOpen(false);
    setReportState('idle');
  }, [buildQueue]);

  const current = sessionCards[sessionIdx];

  const handleRate = useCallback((rating: FlashcardRating) => {
    if (sessionIdx >= sessionCards.length) return;
    const card = sessionCards[sessionIdx];
    if (!card) return;
    const previous = schedules[card.id] ?? DEFAULT_SCHEDULE;
    const next = updateCardSchedule(previous, rating);
    const nextSchedules = { ...schedules, [card.id]: next };
    const seconds = Math.max(1, Math.round((Date.now() - cardStartedAtRef.current) / 1000));
    const ratingKey = rating === 1 ? 'again' : rating === 2 ? 'hard' : rating === 3 ? 'good' : 'easy';
    const nextStats: RatingStats = { ...stats, [ratingKey]: stats[ratingKey] + 1 };
    // «دوباره» در همان جلسه برمی‌گردد؛ حداکثر دو بار برای هر کارت.
    const repeated = shouldRepeatCard(rating, repeatCounts[card.id] ?? 0);
    const nextCards = appendRepeatedCard(sessionCards, card, repeated);

    schedulesRef.current = nextSchedules;
    setSchedules(nextSchedules);
    saveCardSchedules(nextSchedules);
    setStats(nextStats);
    setSessionLog((prev) => [...prev, { cardId: card.id, courseTitle: card.courseTitle, rating, seconds }]);
    const logEntry = appendReviewLog({
      cardId: card.id,
      source: 'flashcard',
      at: new Date().toISOString(),
      rating,
      durationMs: seconds * 1000,
      courseId: card.courseId,
      courseTitle: card.courseTitle,
      nodeId: card.nodeId,
      mode,
      ...(confidence ? { confidence } : {}),
      intervalDays: next.interval,
      previousIntervalDays: previous.interval,
    });
    setLastRating({ cardId: card.id, index: sessionIdx, previous, previousStats: stats, repeated, logId: logEntry?.id ?? null });
    if (repeated) {
      setRepeatCounts((prev) => ({ ...prev, [card.id]: (prev[card.id] ?? 0) + 1 }));
    }
    setFlipped(false);
    setTyped('');
    setTypedResult(null);
    setSelectedChoice(null);
    setFreeRecall('');
    setConfidence(null);
    setSpeechUnavailable(false);
    setReportOpen(false);
    cardStartedAtRef.current = Date.now();
    setSessionCards(nextCards);
    if (sessionIdx + 1 >= nextCards.length) setSessionDone(true);
    else setSessionIdx((index) => index + 1);
  }, [mode, repeatCounts, schedules, sessionCards, sessionIdx, stats]);

  const undoLastRating = () => {
    if (!lastRating) return;
    const { cardId, index, previous, previousStats, repeated, logId } = lastRating;
    const nextSchedules = { ...schedules, [cardId]: previous };
    schedulesRef.current = nextSchedules;
    setSchedules(nextSchedules);
    saveCardSchedules(nextSchedules);
    setStats(previousStats);
    setSessionLog((prev) => prev.slice(0, -1));
    if (logId) removeReviewLogById(logId);
    if (repeated) {
      setSessionCards((prev) => removeLastRepeatedCard(prev, cardId));
      setRepeatCounts((prev) => ({ ...prev, [cardId]: Math.max(0, (prev[cardId] ?? 1) - 1) }));
    }
    setSessionIdx(index);
    setSessionDone(false);
    setFlipped(false);
    setTyped('');
    setTypedResult(null);
    setSelectedChoice(null);
    setFreeRecall('');
    setConfidence(null);
    setSpeechUnavailable(false);
    setLastRating(null);
    cardStartedAtRef.current = Date.now();
  };

  const prompt = current ? promptForMode(current, mode) : '';
  const expected = current ? expectedForMode(current, mode) : '';
  const answer = current ? answerForMode(current, mode) : '';
  const choiceOptions = useMemo(
    () => current && isChoiceMode(mode)
      ? buildChoiceOptions(current, deck, mode === 'term_choice' ? 'front' : 'back')
      : [],
    [current, deck, mode],
  );

  useEffect(() => {
    setSelectedChoice(null);
    setFreeRecall('');
    setConfidence(null);
    setSpeechUnavailable(false);
  }, [current?.id, mode]);

  const handleTypedSubmit = () => {
    if (!current) return;
    setTypedResult(isTypedAnswerCorrect(expected, typed));
    setFlipped(true);
  };

  const handleChoice = (value: string) => {
    setSelectedChoice(value);
    setFlipped(true);
  };

  const handleSpeak = () => {
    if (!current || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setSpeechUnavailable(true);
      return;
    }
    try {
      const utterance = new SpeechSynthesisUtterance(prompt);
      utterance.lang = 'fa-IR';
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(utterance);
    } catch {
      setSpeechUnavailable(true);
    }
  };

  const handleReport = async () => {
    if (!current) return;
    setReportState('sending');
    try {
      await sendContentReport({
        contentType: 'card',
        contentId: current.id,
        reason: reportReason,
        details: reportNote,
      });
      setReportState('sent');
      setReportNote('');
    } catch {
      setReportState('error');
    }
  };

  const restart = () => {
    const queue = buildQueue();
    setSessionCards(queue.cards);
    setDueTotal(queue.total);
    setSessionIdx(0);
    setFlipped(false);
    setTyped('');
    setTypedResult(null);
    setSelectedChoice(null);
    setFreeRecall('');
    setConfidence(null);
    setSpeechUnavailable(false);
    setSessionDone(queue.cards.length === 0);
    setStats({ again: 0, hard: 0, good: 0, easy: 0 });
    setRepeatCounts({});
    setSessionLog([]);
    setLastRating(null);
    cardStartedAtRef.current = Date.now();
  };

  const repeatsSoFar = Object.values(repeatCounts).reduce((sum, value) => sum + value, 0);
  const remainingDue = Math.max(0, dueTotal - (sessionCards.length - repeatsSoFar));
  const ratedCount = sessionLog.length;
  const retention = ratedCount
    ? Math.round((sessionLog.filter((item) => item.rating > 1).length / ratedCount) * 100)
    : 0;
  const avgSeconds = ratedCount
    ? Math.round(sessionLog.reduce((sum, item) => sum + item.seconds, 0) / ratedCount)
    : 0;
  const hardestCourse = useMemo(() => {
    const byCourse = new Map<string, number>();
    for (const item of sessionLog) {
      if (item.rating <= 2) byCourse.set(item.courseTitle, (byCourse.get(item.courseTitle) ?? 0) + 1);
    }
    return [...byCourse.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }, [sessionLog]);

  const answerFooter = current ? (
    <>
      {current.extra && (
        <div className="mt-3 text-xs leading-6 text-[var(--text-2)] text-start">{current.extra}</div>
      )}
      <div className="mt-2 text-xs text-[var(--text-3)] text-end" dir="auto">{current.source}</div>
    </>
  ) : null;

  // نمای اول: پوشه‌های شیشه‌ای دروس انتخاب‌شده (Glass Folder Cards)
  if (selectedCourse === null) {
    const artCycle: ArtPreset[] = ['sapphire', 'aurora', 'verdant', 'dusk', 'ember', 'glacier'];
    return (
      <div className="mx-auto my-4 w-full max-w-2xl space-y-4">
        <div className="space-y-1 px-1">
          <h2 className="text-lg font-extrabold text-[var(--text)]">پوشهٔ فلش‌کارت درس‌های شما</h2>
          <p className="text-xs leading-6 text-[var(--text-2)]">
            {selectedSubjectIds.length > 0
              ? 'فقط درس‌هایی که انتخاب کرده‌اید نمایش داده می‌شوند. روی هر پوشه بزنید تا مرور همان درس شروع شود.'
              : 'برای شروع مرور، روی پوشهٔ یکی از درس‌ها بزنید.'}
          </p>
          <p className="text-xs leading-6 text-[var(--text-3)]">
            پوشش فلش‌کارت در همهٔ درس‌ها کامل نیست؛ فقط درس‌های دارای کارت نمایش داده می‌شوند و عدد روی هر پوشه تعداد واقعی کارت‌های همان درس است.
          </p>
        </div>
        {courseOptions.length === 0 ? (
          <div className="ael-surface py-10 text-center">
            <p className="text-sm text-[var(--text-2)]">
              برای درس‌های انتخابی شما هنوز فلش‌کارتی ثبت نشده است.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 place-items-center gap-4 py-2 sm:gap-6">
            {courseOptions.map((option, idx) => (
              <GlassFolder
                key={option.id}
                label={option.title}
                meta={`${toFaDigits(option.count)} فلش‌کارت`}
                tone={isDark ? 'dark' : 'light'}
                art={artCycle[idx % artCycle.length]}
                seed={idx * 7 + 3}
                files={option.previewFiles}
                width={162}
                appearDelay={idx * 70}
                onOpen={() => setSelectedCourse(option.id)}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  if (sessionDone) {
    return (
      <div className="ael-surface mx-auto my-6 max-w-xl p-7 text-center">
        <CheckCircle2 className="mx-auto mb-4 h-12 w-12 rounded-2xl bg-[var(--success-soft)] p-2 text-[var(--success)]" aria-hidden="true" />
        <h2 className="text-xl font-extrabold text-[var(--text)]">
          {sessionCards.length === 0 ? 'کارت سررسیدی نیست' : 'کارنامهٔ مرور'}
        </h2>
        <p className="mt-2 text-sm leading-6 text-[var(--text-2)]">
          {sessionCards.length === 0
            ? 'برای این درس کارتی در صف نمانده است. به پوشهٔ درس‌ها برگردید یا کارت شخصی بسازید.'
            : `${toFaDigits(ratedCount)} مرور ثبت شد · دوباره: ${toFaDigits(stats.again)} · سخت: ${toFaDigits(stats.hard)} · خوب: ${toFaDigits(stats.good)} · آسان: ${toFaDigits(stats.easy)}`}
        </p>
        {ratedCount > 0 && (
          <div className="ael-stat-strip mt-5">
            <div className="ael-stat-cell">
              <div className="ael-stat-value text-[var(--success)]">{toFaDigits(retention)}٪</div>
              <div className="ael-stat-label">نگهداشت جلسه</div>
            </div>
            <div className="ael-stat-cell">
              <div className="ael-stat-value text-[var(--brand)]">{toFaDigits(avgSeconds)} ثانیه</div>
              <div className="ael-stat-label">میانگین هر کارت</div>
            </div>
            <div className="ael-stat-cell">
              <div className="truncate text-sm font-bold text-[var(--attention)]">{hardestCourse ?? 'ندارد'}</div>
              <div className="ael-stat-label">دشوارترین درس</div>
            </div>
          </div>
        )}
        {remainingDue > 0 && (
          <p className="mt-4 text-xs leading-6 text-[var(--attention)]">
            {toFaDigits(remainingDue)} کارت دیگر سررسید است و برای حفظ کیفیت یادگیری به جلسهٔ بعد سپرده شد.
          </p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedCourse(null)}
            className="cta-secondary"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" /> بازگشت به پوشهٔ درس‌ها
          </button>
          <button
            type="button"
            onClick={restart}
            className="cta max-w-[200px]"
          >
            {remainingDue > 0 ? 'جلسهٔ بعدی' : 'جلسهٔ تازه'}
          </button>
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="cta-secondary"
            >
              بازگشت به میز کار
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="ael-surface mx-auto my-6 max-w-xl py-10 text-center">
        <p className="text-sm text-[var(--text-2)]">کارتی برای نمایش پیدا نشد.</p>
        <button
          type="button"
          onClick={() => { setSelectedCourse('all'); setLayerFilter('all'); setLevelFilter('all'); }}
          className="cta mx-auto mt-4 max-w-[200px]"
        >
          پاک‌کردن فیلتر
        </button>
      </div>
    );
  }

  const subjectKey = resolveSubjectKey(current);

  return (
    <div
      data-focus-mode="true"
      data-subject={subjectKey}
      className="mx-auto my-4 max-w-xl space-y-3.5"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setSelectedCourse(null)}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border)] bg-[var(--surface)] px-3 text-xs font-bold text-[var(--text)] cursor-pointer hover:bg-[var(--surface-2)]"
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
          پوشهٔ درس‌ها
        </button>
        <span className="truncate text-xs font-bold text-[var(--text-2)]">
          {courseOptions.find((c) => c.id === selectedCourse)?.title ?? ''}
        </span>
      </div>
      {/* نوار پیشرفت ۲ پیکسل با رنگ هویتی درس */}
      <div className="h-[2px] w-full overflow-hidden rounded-full bg-[var(--surface-2)]">
        <div
          className="h-full transition-all duration-300"
          style={{
            width: `${((sessionIdx + 1) / sessionCards.length) * 100}%`,
            backgroundColor: 'var(--subject-line)',
          }}
        />
      </div>

      {/* تنظیمات جلسه: فیلترهای پیشرفته به‌صورت پیش‌فرض بسته */}
      <details className="ael-surface p-3">
        <summary className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 text-xs font-bold text-[var(--text-2)]">
          <span>
            تنظیمات جلسه ({toFaDigits(deck.length)} کارت · {STUDY_MODES.find((item) => item.id === mode)?.label})
          </span>
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        </summary>
        <div className="mt-3 space-y-3 border-t border-[var(--border)] pt-3">
          {/* پروفایل سطح درس: پایه، متوسط، پیشرفته؛ ترتیب پیش‌فرض از پایه شروع می‌شود */}
          <section className="space-y-2" aria-label="پروفایل سطح درس">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold text-[var(--text)]">پروفایل سطح درس</h3>
              <span className="text-[11px] text-[var(--text-3)]">
                ترتیب پیش‌فرض: پایه، بعد متوسط، بعد پیشرفته
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => setLevelFilter('all')}
                aria-pressed={levelFilter === 'all'}
                className={`min-h-[44px] rounded-xl border px-2 text-xs font-bold tabular-nums cursor-pointer ${
                  levelFilter === 'all'
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]'
                    : 'border-[var(--card-outline)] bg-[var(--paper)] text-[var(--text-2)]'
                }`}
              >
                همه ({toFaDigits(profileLevels.total)})
              </button>
              {LESSON_LEVEL_ORDER.map((level) => (
                <button
                  key={level}
                  type="button"
                  onClick={() => setLevelFilter(level)}
                  aria-pressed={levelFilter === level}
                  disabled={profileLevels[level] === 0}
                  className={`min-h-[44px] rounded-xl border px-2 text-xs font-bold tabular-nums cursor-pointer disabled:opacity-40 ${
                    levelFilter === level
                      ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]'
                      : 'border-[var(--card-outline)] bg-[var(--paper)] text-[var(--text-2)]'
                  }`}
                >
                  {LESSON_LEVEL_LABELS_FA[level]} ({toFaDigits(profileLevels[level])})
                </button>
              ))}
            </div>
          </section>
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-3)]">
              <span>
                {toFaDigits(ANKI_STUDY_CARDS.length)} از انکی · {toFaDigits(AUTHORED_STUDY_CARDS.length)} دستی
              </span>
              <span className="chip">
                {toFaDigits(DECK_STATS.quarantinedImages)} تصویری قرنطینه
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <GlassSelect
                label="درس"
                size="sm"
                value={selectedCourse}
                options={[
                  { value: 'all', label: 'همه' },
                  ...courseOptions.map((course) => ({ value: course.id, label: course.title })),
                ]}
                onValueChange={(val) => setSelectedCourse(val)}
              />
              <GlassSelect
                label="لایه"
                size="sm"
                value={layerFilter}
                options={[
                  { value: 'all', label: 'همه' },
                  { value: 'L1', label: 'L1' },
                  { value: 'L2', label: 'L2' },
                  { value: 'L3', label: 'L3' },
                ]}
                onValueChange={(val) => setLayerFilter(val as 'all' | CardLayer)}
              />
              <GlassSelect
                label="حالت"
                size="sm"
                value={mode}
                options={STUDY_MODES.map((item) => ({
                  value: item.id,
                  label: item.label,
                  group: item.group === 'main' ? 'حالت‌های اصلی' : 'بیشتر',
                }))}
                onValueChange={(val) => setMode(val as SessionMode)}
              />
            </div>
            <p className="text-xs leading-5 text-[var(--text-3)]">
              {STUDY_MODES.find((item) => item.id === mode)?.hint}
            </p>
          </div>
        </div>
      </details>

      {ratedCount === 0 && (
        <p className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs leading-6 text-[var(--text-2)]">
          راهنمای امتیاز: اگر یادت نیامد «دوباره»، اگر سخت بود «سخت»، اگر درست یادت آمد «خوب» و اگر خیلی آسان بود «آسان» بزن.
        </p>
      )}

      {/* ردیف وضعیت گام + چیپ رنگ درس */}
      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-2)]">
        <span className="font-semibold tabular-nums">
          گام {toFaDigits(sessionIdx + 1)} از {toFaDigits(sessionCards.length)}
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold"
          style={{
            backgroundColor: 'var(--subject-soft)',
            color: 'var(--subject-text)',
          }}
        >
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          {current.courseTitle}
        </span>
      </div>

      {/* کارت اصلی مرور — در حالت‌های مفهومی با ضربه روی خود کارت به‌صورت سه‌بعدی می‌چرخد */}
      {isTypedMode(mode) || isChoiceMode(mode) ? (
        <div className="glass subject-spine flex min-h-[250px] flex-col justify-center p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-3)]">
            <span className="rounded bg-[var(--surface-2)] px-2 py-0.5 font-bold text-[var(--text-2)]">
              {current.layer}
            </span>
            <span>
              {current.tags.includes('مرور خطا')
                ? 'مرور خطا'
                : current.origin === 'anki'
                  ? 'انکی'
                  : current.origin === 'user'
                    ? 'کارت شخصی'
                    : 'دستی'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {current.type === 'term'
                ? 'اصطلاح'
                : current.type === 'formula'
                  ? 'فرمول'
                  : current.type === 'comparison'
                    ? 'مقایسه'
                    : current.type === 'question'
                      ? 'پرسش'
                      : 'مفهوم'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {current.difficulty === 'basic'
                ? 'پایه'
                : current.difficulty === 'intermediate'
                  ? 'متوسط'
                  : 'پیشرفته'}
            </span>
          </div>

          {current.reviewReason && REVIEW_REASON_HINTS[current.reviewReason] && (
            <div className="paper-callout mb-3 px-3.5 py-2.5 text-sm leading-7 text-[var(--text)]">
              {REVIEW_REASON_HINTS[current.reviewReason]}
            </div>
          )}

          {isTypedMode(mode) ? (
            <div className="space-y-3">
              <div className="text-xs font-bold text-[var(--text-2)]">
                {mode === 'type'
                  ? 'اصطلاح مناسب برای این تعریف چیست؟'
                  : mode === 'reverse'
                    ? 'صورت پرسش این پاسخ چیست؟'
                    : mode === 'cloze'
                      ? 'واژهٔ حذف‌شده چیست؟'
                      : 'پاسخ یا قدم اول را بنویسید.'}
              </div>
              <div className="whitespace-pre-line text-base font-semibold leading-8 text-[var(--text)]">
                {prompt}
              </div>
              <input
                value={typed}
                onChange={(event) => setTyped(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter') handleTypedSubmit(); }}
                placeholder="پاسخ را تایپ کنید"
                className="field-input py-3 text-base"
              />
              {!flipped && (
                <button
                  type="button"
                  onClick={handleTypedSubmit}
                  disabled={!typed.trim()}
                  className="cta-subject disabled:opacity-40"
                >
                  بررسی پاسخ
                </button>
              )}
              {typedResult !== null && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-sm leading-6 ${
                    typedResult
                      ? 'border-[var(--success)]/35 bg-[var(--success-soft)] text-[var(--success)]'
                      : 'border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]'
                  }`}
                >
                  {typedResult ? 'درست بود.' : 'پاسخ درست:'} {!typedResult && <strong>{expected}</strong>}
                </div>
              )}
              {flipped && answerFooter}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="whitespace-pre-line text-base font-semibold leading-8 text-[var(--text)]">
                {prompt}
              </div>
              <div className="grid grid-cols-1 gap-2">
                {choiceOptions.map((option, index) => (
                  <button
                    key={`${option}-${index}`}
                    type="button"
                    onClick={() => handleChoice(option)}
                    disabled={flipped}
                    className={`min-h-[46px] rounded-xl border px-3.5 py-2.5 text-start text-sm leading-6 transition-colors ${
                      flipped && option === expected
                        ? 'border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)] font-bold'
                        : flipped && option === selectedChoice
                          ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)] font-bold'
                          : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text)] hover:border-[var(--subject-line)]'
                    }`}
                  >
                    {toFaDigits(index + 1)}) {option}
                  </button>
                ))}
              </div>
              {flipped && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-sm leading-6 ${
                    selectedChoice === expected
                      ? 'border-[var(--success)]/35 bg-[var(--success-soft)] text-[var(--success)]'
                      : 'border-[var(--danger)]/35 bg-[var(--danger-soft)] text-[var(--danger)]'
                  }`}
                >
                  {selectedChoice === expected ? 'درست بود.' : `پاسخ درست: ${expected}`}
                </div>
              )}
              {flipped && answerFooter}
            </div>
          )}
        </div>
      ) : (
        <LiquidGlassFlipCard
          flipped={flipped}
          onToggleFlip={() => setFlipped((prev) => !prev)}
          ariaLabel={flipped ? 'برای دیدن پرسش روی کارت بزنید' : 'برای دیدن پاسخ روی کارت بزنید'}
          front={
            <>
              <div>
                <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-[var(--text-3)]">
                  <span className="rounded bg-[var(--surface-2)] px-2 py-0.5 font-bold text-[var(--text-2)]">
                    {current.layer}
                  </span>
                  <span>
                    {current.tags.includes('مرور خطا')
                      ? 'مرور خطا'
                      : current.origin === 'anki'
                        ? 'انکی'
                        : current.origin === 'user'
                          ? 'کارت شخصی'
                          : 'دستی'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {current.type === 'term'
                      ? 'اصطلاح'
                      : current.type === 'formula'
                        ? 'فرمول'
                        : current.type === 'comparison'
                          ? 'مقایسه'
                          : current.type === 'question'
                            ? 'پرسش'
                            : 'مفهوم'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {current.difficulty === 'basic'
                      ? 'پایه'
                      : current.difficulty === 'intermediate'
                        ? 'متوسط'
                        : 'پیشرفته'}
                  </span>
                </div>

                {current.reviewReason && REVIEW_REASON_HINTS[current.reviewReason] && (
                  <div className="paper-callout mb-3 px-3.5 py-2.5 text-sm leading-7 text-[var(--text)]">
                    {REVIEW_REASON_HINTS[current.reviewReason]}
                  </div>
                )}

                <div className="whitespace-pre-line text-start text-[17px] font-bold leading-8 text-[var(--text)]">
                  {mode === 'self'
                    ? 'با صدای بلند توضیح دهید؛ سپس برای دیدن پاسخ روی کارت بزنید.'
                    : mode === 'scenario'
                      ? 'این مفهوم را در یک موقعیت واقعی توضیح دهید؛ سپس روی کارت بزنید.'
                      : prompt}
                </div>
                {(mode === 'self' || mode === 'scenario') && (
                  <div className="mt-2.5 text-sm leading-7 text-[var(--text-2)]">{current.front}</div>
                )}
                {mode === 'audio' && (
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      handleSpeak();
                    }}
                    className="cta-secondary mt-4 w-fit"
                  >
                    <Volume2 className="h-4 w-4" aria-hidden="true" /> شنیدن صورت پرسش
                  </button>
                )}
                {speechUnavailable && (
                  <p className="mt-2 text-xs leading-5 text-[var(--attention)]">
                    صدای مرورگر در این دستگاه در دسترس نیست؛ صورت پرسش را بخوانید و ادامه دهید.
                  </p>
                )}
                {mode === 'free_recall' && (
                  <textarea
                    value={freeRecall}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) => setFreeRecall(event.target.value)}
                    rows={4}
                    placeholder="هرچه از این مبحث به خاطر دارید بنویسید."
                    className="field-input mt-4 py-3 text-base leading-7"
                  />
                )}
              </div>

              <div className="mt-6 flex items-center justify-center gap-1.5 border-t border-[var(--border)] pt-3 text-xs font-semibold text-[var(--text-3)]">
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>برای دیدن پاسخ روی کارت بزنید</span>
              </div>
            </>
          }
          back={
            <>
              <div>
                <div className="mb-3 flex items-center justify-between gap-2 text-xs text-[var(--text-3)]">
                  <span className="rounded bg-[var(--brand-soft)] px-2.5 py-0.5 font-bold text-[var(--brand)]">
                    پاسخ
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px]">
                    <RotateCw className="h-3 w-3" aria-hidden="true" />
                    بازگشت به پرسش
                  </span>
                </div>

                <div className="whitespace-pre-line text-start text-base leading-8 text-[var(--text)]">
                  {answer}
                </div>
                {mode === 'free_recall' && freeRecall.trim() && (
                  <div className="mt-3 rounded-xl bg-[var(--surface-2)] px-3.5 py-2.5 text-xs leading-6 text-[var(--text-2)]">
                    نوشتهٔ شما: {freeRecall}
                  </div>
                )}
                {mode === 'confidence' && (
                  <div className="mt-3.5" onClick={(event) => event.stopPropagation()}>
                    <div className="text-xs font-bold text-[var(--text-2)]">چقدر مطمئن بودید؟</div>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {([1, 2, 3] as const).map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            setConfidence(value);
                          }}
                          className={`min-h-[44px] rounded-lg border px-2 py-2 text-xs font-bold transition-colors ${
                            confidence === value
                              ? 'border-[var(--subject-line)] bg-[var(--subject-soft)] text-[var(--subject-text)]'
                              : 'border-[var(--border-strong)] bg-[var(--surface-2)] text-[var(--text-2)]'
                          }`}
                        >
                          {value === 1 ? 'حدس' : value === 2 ? 'نسبتاً مطمئن' : 'مطمئن'}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {answerFooter}
              </div>

              <div className="mt-5 flex items-center justify-center gap-1.5 border-t border-[var(--border)] pt-3 text-xs text-[var(--text-3)]">
                <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>برای برگشت به پرسش روی کارت بزنید</span>
              </div>
            </>
          }
        />
      )}

      {/* چهار دکمهٔ شیشهٔ مایع (Liquid Glass) خودارزیابی یادآوری */}
      {flipped && (
        <div
          className="relative isolate grid grid-cols-4 gap-2.5"
          role="group"
          aria-label="خودارزیابی یادآوری"
        >
          {(Object.keys(RATING_LABELS) as unknown as FlashcardRating[]).map((rating) => (
            <GlassButton
              key={rating}
              material="tinted"
              size="lg"
              pull
              onClick={() => handleRate(rating)}
              className={`w-full px-1 text-xs font-extrabold ${RATING_LABELS[rating].className}`}
            >
              {RATING_LABELS[rating].label}
            </GlassButton>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-3)]">
        <span>این جلسه {toFaDigits(sessionCards.length)} کارت دارد.</span>
        <span>
          {remainingDue > 0 ? `${toFaDigits(remainingDue)} کارت برای جلسهٔ بعد` : 'صف امروز کامل است'}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => { setReportOpen((open) => !open); setReportState('idle'); }}
            className="flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-3)] transition-colors hover:text-[var(--danger)]"
          >
            <Flag className="h-3.5 w-3.5" aria-hidden="true" /> گزارش اشکال
          </button>
          {lastRating && (
            <button
              type="button"
              onClick={undoLastRating}
              className="flex min-h-[44px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold text-[var(--attention)] transition-colors hover:bg-[var(--attention-soft)]"
            >
              <Undo2 className="h-3.5 w-3.5" aria-hidden="true" /> واگرد آخرین امتیاز
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={restart}
          className="flex min-h-[44px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-3)] transition-colors hover:text-[var(--text)]"
        >
          <ChevronDown className="w-3.5 h-3.5" /> شروع دوباره
        </button>
      </div>

      {reportOpen && (
        <div className="rounded-2xl border border-rose-500/20 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="text-sm font-bold text-slate-800 dark:text-slate-100">گزارش این کارت</div>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(REPORT_REASON_LABELS) as ReportReason[]).map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setReportReason(reason)}
                className={`rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer ${reportReason === reason ? 'border-rose-500 bg-rose-500/10 text-rose-700 dark:text-rose-300' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'}`}
              >
                {REPORT_REASON_LABELS[reason]}
              </button>
            ))}
          </div>
          <textarea
            value={reportNote}
            onChange={(event) => setReportNote(event.target.value)}
            rows={2}
            placeholder="توضیح اختیاری"
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
          <button
            type="button"
            onClick={handleReport}
            disabled={reportState === 'sending'}
            className="w-full rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 px-4 py-2.5 text-xs font-bold text-white cursor-pointer"
          >
            {reportState === 'sending' ? 'در حال ارسال…' : 'ارسال به ادمین'}
          </button>
          {reportState === 'sent' && <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">گزارش ثبت شد و در صف ادمین است.</div>}
          {reportState === 'error' && <div className="rounded-xl bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">ارسال نشد؛ اتصال را بررسی کن.</div>}
        </div>
      )}
    </div>
  );
};
