/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { lazyWithRetry } from './lib/lazyWithRetry';
import {
  createZeroStateEngine,
  hydrateAndReconcileSavedState,
  evaluateAnswerAndRipple,
  rollbackSlipPenalty,
  calculateROIRankings,
  applyPlacementResults,
  applyLessonUnderstandingRating,
  analyzeMultiYearExamFrequency,
  classifyNodeCourseCategory,
  getNodeEffectiveBranchCoefficient,
  getMultiBranchEffectiveCoefficient,
  initFSRS,
  ReviewCard,
  LearnerSixDState,
  UserStats,
  MultiYearFrequencyInsight,
} from './engine/aelEngine';
import {
  INITIAL_KNOWLEDGE_NODES,
  INITIAL_NODE_DEPENDENCIES,
  INITIAL_INTERACTIVE_LESSONS,
  INITIAL_QUESTION_BANK,
  KnowledgeNode,
  NodeDependency,
  InteractiveLesson,
  QuestionItem,
} from './data/konkorData';
import {
  initTelegramMiniApp,
  syncTelegramBackButton,
  setTelegramClosingConfirmation,
  parseTelegramStartParam,
  saveStateToTelegramStorage,
  loadStateFromTelegramStorage,
  loadLatestStateFromTelegramStorage,
  clearTelegramZeroStateStorage,
  tmaHaptic,
} from './utils/telegramBridge';
import { DashboardView } from './components/DashboardView';
import { StudySessionView } from './components/StudySessionView';
import { gradeAnswerOnServer, GradingUnavailableError } from './lib/serverGrading';
import { LessonsLibraryView } from './components/LessonsLibraryView';
import { PlacementModal } from './components/PlacementModal';
import { OnboardingModal, OnboardingResult } from './components/OnboardingModal';
import { syncExamProfile } from './lib/examSelection';
import { StudyPreferencesView } from './components/StudyPreferencesView';
import { CourseSelectionCard } from './components/CourseSelectionCard';
import { loadStudySettings, saveStudySettings } from './utils/studySettings';
import { saveReminderRemote } from './lib/feedbackApi';
import { TodayDecisionView } from './components/TodayDecisionView';
import {
  EMPTY_SCOPE,
  fetchLearnerScope,
  readLearnerScopeCache,
  type LearnerScope,
} from './lib/learnerScope';
import { queueMistakeReview } from './utils/mistakeReview';
import { countDueMistakeCards } from './utils/reviewToday';
import { toFaDigits } from './utils/persianDigits';
import { appendReviewLog } from './utils/reviewLog';
import {
  USER_FLASHCARDS_EVENT,
  removeMistakeReviewCard,
  setMistakeReviewCardReason,
  setMistakeReviewCardSuspended,
} from './utils/userFlashcards';
import { TelegramBotSimulatorModal } from './components/TelegramBotSimulatorModal';
import { YearlyKonkorExamView } from './components/YearlyKonkorExamView';
import { MistakeNotebookView } from './components/MistakeNotebookView';
import { SubjectDedicatedHubView } from './components/SubjectDedicatedHubView';
import { ExamBuilderView } from './components/ExamBuilderView';
import { StudyPlanCard } from './components/StudyPlanCard';
import { buildWeeklyPlan } from './lib/studyPlan';
import { isFlagEnabled } from './lib/flags';
import { MasteryVelocityChart } from './components/MasteryVelocityChart';
import { SUBJECT_COURSE_DEFINITIONS, getCourseSectionForNode } from './data/subjectHubMeta';
import { MASTER_YEARLY_KONKOR_QUESTIONS, KonkorCourseSectionId } from './data/yearlyKonkorExams';
import {
  MistakeEntry,
  MistakeErrorType,
  loadMistakeNotebook,
  saveMistakeNotebook,
  upsertMistake,
  markMistakeResolved,
  setMistakeErrorType,
  removeMistake,
  clearResolvedMistakes,
} from './utils/mistakeNotebook';
import {
  Sun,
  Moon,
  Play,
  RotateCcw,
  Bot,
  Smartphone,
  Monitor,
  Home,
  BookOpen,
  Layers,
  Target,
  Award,
  BookMarked,
  MoreHorizontal,
  Sparkles,
  X,
  ArrowRight,
  Settings,
  Zap,
  BarChart3,
  FileCode2,
} from 'lucide-react';

const SkillTreeGraph = lazyWithRetry(() => import('./components/SkillTreeGraph').then((module) => ({ default: module.SkillTreeGraph })), 'SkillTreeGraph');
const ReviewBookView = lazyWithRetry(() => import('./components/ReviewBookView').then((module) => ({ default: module.ReviewBookView })), 'ReviewBookView');
const CodePatchesView = lazyWithRetry(() => import('./components/CodePatchesView').then((module) => ({ default: module.CodePatchesView })), 'CodePatchesView');

const ViewLoading: React.FC = () => (
  <div className="py-16 text-center text-sm text-slate-500 dark:text-slate-400" role="status">
    در حال بارگذاری…
  </div>
);

type ActiveTab =
  | 'home'
  | 'study'
  | 'exams'
  | 'map'
  | 'lessons'
  | 'subject_hub'
  | 'notebook'
  | 'patches'
  | 'flashcards'
  | 'preferences';

const LEGACY_PRACTICE_BANK = INITIAL_QUESTION_BANK.filter((question) => !question.isQuarantinedProof);

type QueueCardLike = { cardType: string; isLeech?: boolean; fsrs?: { reps?: number } };
const REPAIR_CARD_TYPES = new Set(['remedial_lesson', 'trap_note', 'comparison_card', 'diagnostic_probe']);
const isRepairCard = (card: QueueCardLike): boolean =>
  card.isLeech === true || REPAIR_CARD_TYPES.has(card.cardType);
const isFreshCard = (card: QueueCardLike): boolean =>
  card.cardType === 'question' && Number(card.fsrs?.reps ?? 0) === 0;

export default function App() {
  // بانک داده‌های پویا (قابلیت افزودن زنده مباحث جدید توسط کاربر یا ایجنت هوش مصنوعی)
  const [nodes, setNodes] = useState<KnowledgeNode[]>(INITIAL_KNOWLEDGE_NODES);
  const [dependencies, setDependencies] = useState<NodeDependency[]>(INITIAL_NODE_DEPENDENCIES);
  const [lessons, setLessons] = useState<Record<string, InteractiveLesson>>(
    INITIAL_INTERACTIVE_LESSONS
  );
  const [questions, setQuestions] = useState<QuestionItem[]>(LEGACY_PRACTICE_BANK);

  // شروع پیش‌فرض با وضعیت کاملاً صفر (Zero-State Onboarding) یا بازیابی و آشتی هوشمند از CloudStorage/LocalStorage تلگرام
  const initialEngineData = useMemo(() => {
    const saved = loadStateFromTelegramStorage();
    return hydrateAndReconcileSavedState(
      saved,
      INITIAL_KNOWLEDGE_NODES,
      LEGACY_PRACTICE_BANK,
      INITIAL_NODE_DEPENDENCIES
    );
  }, []);

  const [nodeStates, setNodeStates] = useState<Record<string, LearnerSixDState>>(
    initialEngineData.nodeStates
  );
  const [cards, setCards] = useState<ReviewCard[]>(initialEngineData.cards);
  const [stats, setStats] = useState<UserStats>(initialEngineData.stats);
  const [learnerStateHydrated, setLearnerStateHydrated] = useState(false);
  const [storageRecoveryNotice, setStorageRecoveryNotice] = useState<string | null>(null);
  const cloudNoticeShownRef = useRef(false);
  const resetDuringHydrationRef = useRef(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('home');
  // مقصد مبدأ برای بازگشت از جلسه؛ جلسهٔ تمام‌صفحه state مبدأ را پاک نمی‌کند.
  const originTabRef = useRef<ActiveTab>('home');
  // دامنهٔ سروری؛ نسخهٔ کش‌شده فقط برای نمایش اولیه است و دوباره محاسبه نمی‌شود.
  const [learnerScope, setLearnerScope] = useState<LearnerScope>(
    () => readLearnerScopeCache() ?? EMPTY_SCOPE,
  );
  const [homeSection, setHomeSection] = useState<'today' | 'simulator' | 'velocity' | 'priorities' | 'settings'>('today');
  const [selectedExamYear, setSelectedExamYear] = useState<number>(1405);
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = window.localStorage.getItem('ael.theme');
    return saved ? saved === 'dark' : true;
  });
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const settingsDialogRef = useRef<HTMLDialogElement>(null);
  const [practiceSeg, setPracticeSeg] = useState<'exams' | 'notebook' | 'builder'>('exams');
  // تغییر ظرفیت روزانه باید همین صفحه را دوباره بسازد، وگرنه عدد قدیمی می‌ماند.
  const [settingsVersion, setSettingsVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [resetArmed, setResetArmed] = useState<boolean>(false);
  const [isPlacementOpen, setIsPlacementOpen] = useState<boolean>(false);
  // onboarding داوطلب جدید: مقطع/گرایش + تاریخ آزمون (ذخیرهٔ محلی؛ کلید شمارش معکوس تا روز کنکور)
  const [onboarding, setOnboarding] = useState<OnboardingResult | null>(() => {
    try {
      const raw = window.localStorage.getItem('ael.onboarding');
      return raw ? (JSON.parse(raw) as OnboardingResult) : null;
    } catch {
      return null;
    }
  });
  // کارشناسی مسیر مطالعه است، نه آزمون؛ برای همین examLevel/گرایش به سرور نمی‌رود.
  const onboardLevel = onboarding?.level ?? null;
  const [isBotSimulatorOpen, setIsBotSimulatorOpen] = useState<boolean>(false);
  const [isTmaMobileFrame, setIsTmaMobileFrame] = useState<boolean>(false);
  const [isNightQuizMode, setIsNightQuizMode] = useState<boolean>(false);
  const [mistakeEntries, setMistakeEntries] = useState<MistakeEntry[]>(() =>
    loadMistakeNotebook()
  );
  const [sessionKey, setSessionKey] = useState<number>(0);
  const [dueMistakeCards, setDueMistakeCards] = useState<number>(0);
  const [pendingCardReview, setPendingCardReview] = useState<boolean>(false);
  const [dailyReviewFlow, setDailyReviewFlow] = useState<boolean>(false);
  const [customSessionQueue, setCustomSessionQueue] = useState<ReviewCard[] | null>(
    null
  );
  const [selectedLessonNodeId, setSelectedLessonNodeId] = useState<string | null>(
    'mb.structure'
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<KonkorCourseSectionId | null>(null);

  // بازیابی async از CloudStorage؛ تا پایان این مرحله autosave و تعامل آموزشی مسدود است.
  useEffect(() => {
    let cancelled = false;
    const fallbackPayload = {
      ...initialEngineData,
      savedAt: new Date(0).toISOString(),
    };
    void loadLatestStateFromTelegramStorage(fallbackPayload)
      .then((result) => {
        if (cancelled) return;
        if (!resetDuringHydrationRef.current) {
          const reconciled = hydrateAndReconcileSavedState(
            result.payload,
            INITIAL_KNOWLEDGE_NODES,
            LEGACY_PRACTICE_BANK,
            INITIAL_NODE_DEPENDENCIES,
          );
          setNodeStates(reconciled.nodeStates);
          setCards(reconciled.cards);
          setStats(reconciled.stats);
        }
        setStorageRecoveryNotice(result.warning ?? null);
        setLearnerStateHydrated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setStorageRecoveryNotice(
          'بازیابی ذخیره انجام نشد؛ نسخهٔ موجود روی همین دستگاه حفظ شده است.',
        );
        setLearnerStateHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [initialEngineData]);

  // ۱. راه‌اندازی اولیه Telegram Mini-App SDK (disableVerticalSwipes + Theme)
  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('ael.theme', isDark ? 'dark' : 'light');
    } catch {
      // ذخیرهٔ تم نباید تجربه را بشکند
    }
    initTelegramMiniApp(isDark);
  }, [isDark]);

  // ۲. فقط پس از پایان بازیابی، snapshot کامل ذخیره می‌شود تا Zero-State روی backup ننویسد.
  useEffect(() => {
    if (!learnerStateHydrated) return;
    void saveStateToTelegramStorage({
      nodeStates,
      cards,
      stats,
      savedAt: new Date().toISOString(),
    }).then((result) => {
      // نویزِ تکراری ممنوع: این وضعیت فقط یک‌بار در طول نشست اطلاع‌رسانی می‌شود
      if (!result.cloudSaved && result.error && !cloudNoticeShownRef.current) {
        cloudNoticeShownRef.current = true;
        setStorageRecoveryNotice(
          'پیشرفت شما روی همین دستگاه ذخیره شد ✓ (همگام‌سازی ابری این‌بار انجام نشد — مانع مطالعهٔ شما نیست.)',
        );
      }
    });
  }, [nodeStates, cards, stats, learnerStateHydrated]);

  // ۳. ذخیره‌سازی دفتر خطا در حافظه محلی تا پس از بستن برنامه هم باقی بماند
  useEffect(() => {
    saveMistakeNotebook(mistakeEntries);
  }, [mistakeEntries]);

  // کارت‌های خطای سررسید، بخشی از «مرور امروز» هستند.
  useEffect(() => {
    const refreshDue = () => setDueMistakeCards(countDueMistakeCards());
    refreshDue();
    window.addEventListener('ael:flashcard-schedule-changed', refreshDue);
    window.addEventListener(USER_FLASHCARDS_EVENT, refreshDue);
    window.addEventListener('storage', refreshDue);
    return () => {
      window.removeEventListener('ael:flashcard-schedule-changed', refreshDue);
      window.removeEventListener(USER_FLASHCARDS_EVENT, refreshDue);
      window.removeEventListener('storage', refreshDue);
    };
  }, []);

  // ۳.۵ دامنهٔ یادگیرنده از سرور؛ فقط در مقصدهایی که دامنه نمایش داده می‌شود.
  useEffect(() => {
    if (activeTab !== 'home' && activeTab !== 'preferences') return;
    let cancelled = false;
    void fetchLearnerScope().then((scope) => {
      if (!cancelled && scope) setLearnerScope(scope);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, onboarding]);

  // ۴. همگام‌سازی دکمه بازگشت بومی تلگرام (BackButton) و هشدار خروج در جلسه تست
  useEffect(() => {
    const shouldShowBack =
      activeTab !== 'home' || isPlacementOpen || isBotSimulatorOpen || isSettingsOpen;

    syncTelegramBackButton(shouldShowBack, () => {
      tmaHaptic.impact('light');
      if (isSettingsOpen) {
        setIsSettingsOpen(false);
      } else if (isBotSimulatorOpen) {
        setIsBotSimulatorOpen(false);
      } else if (isPlacementOpen) {
        setIsPlacementOpen(false);
      } else if (activeTab !== 'home') {
        handleShellBack();
      } else {
        setCustomSessionQueue(null);
        setActiveTab('home');
      }
    });

    setTelegramClosingConfirmation(activeTab === 'study');
  }, [activeTab, isPlacementOpen, isBotSimulatorOpen, isSettingsOpen]);

  // تحلیل خودکار فصول پرتکرار در سال‌های مختلف کنکور (Multi-Year Exam Frequency Radar)
  const examFrequencyMap: Record<string, MultiYearFrequencyInsight> = useMemo(
    () => analyzeMultiYearExamFrequency(nodes, questions),
    [nodes, questions]
  );

  const examFrequencyList: MultiYearFrequencyInsight[] = useMemo(
    () => Object.values(examFrequencyMap),
    [examFrequencyMap]
  );

  // محاسبه رتبه‌بندی بودجه‌محور ROI برای تمام گره‌های فعال با لحاظ تکرار چندساله کنکور و مسیر شخصی کاربر
  const roiRankings = useMemo(
    () =>
      calculateROIRankings(nodeStates, stats.activeTracks, nodes, questions, {
        branch: stats.selectedMajorBranch || 'business',
        category: stats.preferredCourseCategory || 'all',
        dailyStudyHours: stats.dailyStudyHours || 4,
      }),
    [
      nodeStates,
      stats.activeTracks,
      stats.selectedMajorBranch,
      stats.selectedMajorBranches,
      stats.preferredCourseCategory,
      stats.dailyStudyHours,
      nodes,
      questions,
    ]
  );

  // ساخت صف روزانه هوشمند بر اساس مسیر شخصی داوطلب (تعداد تست روزانه، گرایش و نوع درس انتخابی)
  const dailyQueue = useMemo(() => {
    const branch = stats.selectedMajorBranch || 'business';
    const branches = stats.selectedMajorBranches ?? [];
    const category = stats.preferredCourseCategory || 'all';
    const targetCount = stats.dailyTargetQuestions || 20;

    const filteredCards = cards.filter((c) => {
      const node = nodes.find((n) => n.id === c.nodeId);
      if (!node) return true;
      // چندتخصصی: درسی در صف می‌ماند که در «حداقل یکی» از گرایش‌های انتخاب‌شده ضریب مؤثر داشته باشد
      if (branches.length > 0) {
        if (getMultiBranchEffectiveCoefficient(node, branches) === 0) return false;
      } else if (getNodeEffectiveBranchCoefficient(node, branch) === 0) return false;
      if (category !== 'all' && classifyNodeCourseCategory(node) !== category) {
        return false;
      }
      return true;
    });

    const pool = filteredCards.length > 0 ? filteredCards : cards;
    const sorted = [...pool].sort((a, b) => b.priorityScore - a.priorityScore);
    return sorted.slice(0, targetCount);
  }, [
    cards,
    nodes,
    stats.dailyTargetQuestions,
    stats.selectedMajorBranch,
    stats.selectedMajorBranches,
    stats.preferredCourseCategory,
  ]);

  const activeSessionQueue = customSessionQueue ?? dailyQueue;

  // ریست کامل رکوردها به وضعیت صفر (Zero-State) و پاکسازی CloudStorage
  const handleResetToZeroState = () => {
    resetDuringHydrationRef.current = true;
    void clearTelegramZeroStateStorage().catch(() => {
      setStorageRecoveryNotice('پاک‌سازی پشتیبان ابری کامل نشد؛ دوباره تلاش کنید.');
    });
    const fresh = createZeroStateEngine(nodes, questions);
    setNodeStates(fresh.nodeStates);
    setCards(fresh.cards);
    setStats(fresh.stats);
    setCustomSessionQueue(null);
  };

  // هندلر امتیازدهی ۱ تا ۵ به درسنامه و آپدیت زنده برنامه درسی
  const handleRateLessonUnderstanding = (
    nodeId: string,
    rating: 1 | 2 | 3 | 4 | 5
  ): string => {
    const res = applyLessonUnderstandingRating({
      nodeId,
      rating,
      nodeStates,
      cards,
      stats,
      nodes,
      dependencies,
      questions,
    });
    setNodeStates(res.nextNodeStates);
    setCards(res.nextCards);
    setStats(res.nextStats);
    return res.scheduleSummary;
  };

  // ثبت یک پاسخ غلط در دفتر خطا (یا حل‌شدن آن در صورت پاسخ صحیح بعدی)
  const recordAnswerInNotebook = (
    question: QuestionItem | undefined,
    selectedOption: number | null,
    wasCorrect: boolean,
    errorType: MistakeErrorType,
    reveal?: { correctOption: number; explanation: string; trapNote: string; keySource?: 'official' | 'derived' }
  ) => {
    if (!question) return;
    if (wasCorrect) {
      setMistakeEntries((prev) => markMistakeResolved(prev, question.id, true));
      // کارت مرور مشتق‌شده از این خطا هم از صف خارج می‌شود؛ منبع حقیقت دفتر خطاست.
      setMistakeReviewCardSuspended(question.id, true);
      return;
    }
    const node = nodes.find((n) => n.id === question.nodeId);
    if (!node) return;
    setMistakeEntries((prev) =>
      upsertMistake(prev, {
        questionId: question.id,
        nodeId: node.id,
        course: node.course,
        chapter: node.chapter,
        topic: node.topic,
        questionText: question.text,
        options: question.options,
        // R-036: کلید از reveal سرور می‌آید — هرگز از بانک کلاینت
        correctOption: reveal?.correctOption ?? -1,
        selectedOption,
        explanation: reveal?.explanation ?? '',
        trapNote: reveal?.trapNote ?? '',
        source:
          question.sourceReference ||
          question.designedFromTextbook ||
          node.sourceBookCitation,
        examYear: question.examYear,
        errorType,
      })
    );
  };

  // شروع جلسهٔ مرور از روی دفتر خطا یا سؤالات غلط یک جلسهٔ تازه
  const handleStartMistakeSession = (questionIds: string[]) => {
    const now = new Date();
    const queue: ReviewCard[] = questionIds
      .map((id) => questions.find((q) => q.id === id))
      .filter((q): q is QuestionItem => !!q && !q.isQuarantinedProof)
      .map((q) => ({
        id: `mistake.${q.id}`,
        nodeId: q.nodeId,
        cardType: 'question',
        questionId: q.id,
        dueAt: now.toISOString(),
        priorityScore: 100,
        attemptType: 'practice' as const,
        fsrs: initFSRS(now),
      }));

    if (queue.length === 0) return;
    setIsNightQuizMode(false);
    setDailyReviewFlow(false);
    setPendingCardReview(false);
    setCustomSessionQueue(queue);
    setSessionKey((prev) => prev + 1);
    setActiveTab('study');
  };

  // هندلر شروع جلسه روزانه استاندارد — سؤال‌ها و کارت‌های خطا یک جریان دارند.
  const handleStartDailySession = () => {
    tmaHaptic.impact('medium');
    const dueCards = countDueMistakeCards();
    setDueMistakeCards(dueCards);
    setIsNightQuizMode(false);
    if (dailyQueue.length === 0 && dueCards > 0) {
      setDailyReviewFlow(false);
      setPendingCardReview(false);
      setCustomSessionQueue(null);
      setActiveTab('flashcards');
      return;
    }
    setDailyReviewFlow(true);
    setPendingCardReview(dueCards > 0);
    // بودجهٔ دقیقه در اندازهٔ جلسه اعمال می‌شود؛ پیش از این فقط نمایش داده می‌شد.
    const perCardSeconds = 90;
    const allowedByBudget = Math.max(1, Math.floor((budgetMinutes * 60) / perCardSeconds));
    const budgetedQueue = dailyQueue.slice(0, allowedByBudget);
    // صف جلسه را در لحظه شروع «قفل» می‌کنیم؛ وگرنه با هر پاسخ،
    // اولویت‌ها دوباره محاسبه می‌شوند و کارت زیر دست کاربر عوض می‌شود.
    setCustomSessionQueue(budgetedQueue);
    setSessionKey((prev) => prev + 1);
    setActiveTab('study');
  };

  const handleStartFlashcardReview = () => {
    setDailyReviewFlow(false);
    setPendingCardReview(false);
    setDueMistakeCards(countDueMistakeCards());
    setActiveTab('flashcards');
  };

  const handleRecordMistakeReason = (questionId: string, errorType: MistakeErrorType) => {
    setMistakeEntries((prev) => setMistakeErrorType(prev, questionId, errorType));
    if (
      errorType === 'concept_gap' ||
      errorType === 'prerequisite_failure' ||
      errorType === 'misread' ||
      errorType === 'slip'
    ) {
      setMistakeReviewCardReason(questionId, errorType);
    }
  };

  // هندلر شروع کوییز شبانه (Verification Mode)
  const handleStartNightQuiz = () => {
    const now = new Date();
    const weakestNodes = [...roiRankings].slice(0, 4).map((r) => r.node.id);
    const nightCards: ReviewCard[] = weakestNodes
      .map((nodeId): ReviewCard | null => {
        const q = questions.find(
          (item) => item.nodeId === nodeId && !item.isQuarantinedProof
        );
        if (!q) return null;
        return {
          id: `night.verify.${q.id}`,
          nodeId,
          cardType: 'question',
          questionId: q.id,
          dueAt: now.toISOString(),
          priorityScore: 95,
          attemptType: 'verification',
          fsrs: initFSRS(now),
        };
      })
      .filter((c): c is ReviewCard => c !== null);

    setIsNightQuizMode(true);
    setDailyReviewFlow(false);
    setPendingCardReview(false);
    setCustomSessionQueue(nightCards);
    setSessionKey((prev) => prev + 1);
    setActiveTab('study');
  };

  // هندلر شروع تمرین مستقیم از روی یک گره خاص در گراف دانش یا کتابخانه درسنامه
  const handleStartPracticeNode = (
    nodeId: string,
    mode: 'practice' | 'proof' | 'remedial'
  ) => {
    if (!nodes.some((node) => node.id === nodeId)) return;
    const now = new Date();
    if (mode === 'remedial') {
      const remCard: ReviewCard = {
        id: `direct.remedial.${nodeId}`,
        nodeId,
        cardType: 'remedial_lesson',
        dueAt: now.toISOString(),
        priorityScore: 99,
        attemptType: 'diagnostic',
        fsrs: initFSRS(now),
      };
      const nodeQuestions = questions
        .filter((q) => q.nodeId === nodeId && !q.isQuarantinedProof)
        .map((q) => ({
          id: `direct.q.${q.id}`,
          nodeId,
          cardType: 'question' as const,
          questionId: q.id,
          dueAt: now.toISOString(),
          priorityScore: 90,
          attemptType: 'practice' as const,
          fsrs: initFSRS(now),
        }));
      setIsNightQuizMode(false);
      setDailyReviewFlow(false);
      setPendingCardReview(false);
      setCustomSessionQueue([remCard, ...nodeQuestions]);
      setSessionKey((prev) => prev + 1);
      setActiveTab('study');
      return;
    }

    if (mode === 'proof') return; // Proof is only served by the authenticated Worker.

    const nodeQuestions = questions
      .filter((q) => q.nodeId === nodeId && !q.isQuarantinedProof)
      .map((q) => ({
        id: `direct.q.${q.id}`,
        nodeId,
        cardType: 'question' as const,
        questionId: q.id,
        dueAt: now.toISOString(),
        priorityScore: 92,
        attemptType: 'practice' as const,
        fsrs: initFSRS(now),
      }));

    if (nodeQuestions.length > 0) {
      setIsNightQuizMode(false);
      setDailyReviewFlow(false);
      setPendingCardReview(false);
      setCustomSessionQueue(nodeQuestions);
      setSessionKey((prev) => prev + 1);
      setActiveTab('study');
    }
  };

  // شروع جلسه از فهرست سؤالی که آزمون‌ساز یا پاسخ‌برگ انتخاب کرده است.
  const handleStartCustomQuestions = (selectedQuestions: QuestionItem[]) => {
    const now = new Date();
    const queue: ReviewCard[] = selectedQuestions.map((q) => ({
      id: `custom_session_${q.id}`,
      nodeId: q.nodeId,
      cardType: 'question',
      questionId: q.id,
      dueAt: now.toISOString(),
      priorityScore: 94,
      attemptType: 'practice',
      fsrs: initFSRS(now),
    }));
    if (queue.length === 0) return;
    setIsNightQuizMode(false);
    setDailyReviewFlow(false);
    setPendingCardReview(false);
    setCustomSessionQueue(queue);
    setSessionKey((prev) => prev + 1);
    setActiveTab('study');
  };

  const handleStartCoursePractice = (
    _subjectId: KonkorCourseSectionId,
    selectedQuestions: QuestionItem[]
  ) => {
    const now = new Date();
    const courseQueue: ReviewCard[] = selectedQuestions.map((q) => ({
      id: `course_practice_${q.id}`,
      nodeId: q.nodeId,
      cardType: 'question',
      questionId: q.id,
      dueAt: now.toISOString(),
      priorityScore: 95,
      attemptType: 'practice',
      fsrs: initFSRS(now),
    }));

    if (courseQueue.length > 0) {
      setIsNightQuizMode(false);
      setDailyReviewFlow(false);
      setPendingCardReview(false);
      setCustomSessionQueue(courseQueue);
      setSessionKey((prev) => prev + 1);
      setActiveTab('study');
    }
  };

  // ۴. پردازش Deep-Link تلگرام (?startapp=...) هنگام ورود از دکمه‌های شیشه‌ای ربات
  useEffect(() => {
    const cmd = parseTelegramStartParam();
    if (cmd.type === 'night_quiz') {
      handleStartNightQuiz();
    } else if (cmd.type === 'placement') {
      setIsPlacementOpen(true);
    } else if (cmd.type === 'zero_reset') {
      handleResetToZeroState();
    } else if (cmd.type === 'lesson') {
      setSelectedLessonNodeId(cmd.nodeId);
      setActiveTab('lessons');
    } else if (cmd.type === 'practice') {
      handleStartPracticeNode(cmd.nodeId, 'practice');
    } else if (cmd.type === 'proof') {
      handleStartPracticeNode(cmd.nodeId, 'proof');
    } else if (cmd.type === 'flashcards') {
      setActiveTab('flashcards');
    } else if (cmd.type === 'preferences') {
      setActiveTab('preferences');
    } else if (cmd.type === 'yearly_exams') {
      setActiveTab('exams');
    } else if (cmd.type === 'lessons') {
      setActiveTab('lessons');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const dialog = settingsDialogRef.current;
    if (!dialog) return;
    if (isSettingsOpen && !dialog.open) dialog.showModal();
    if (!isSettingsOpen && dialog.open) dialog.close();
  }, [isSettingsOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 6000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const showToast = (message: string) => setToast(message);

  const SHELL_TAB_TITLES: Record<ActiveTab, string> = {
    home: 'امروز',
    study: 'جلسهٔ مرور',
    exams: 'تمرین',
    map: 'پیشرفت',
    lessons: 'درسنامه‌ها',
    subject_hub: 'مطالعه',
    notebook: 'دفتر خطا',
    patches: 'مستندات فنی',
    flashcards: 'مرور کارت‌ها',
    preferences: 'هدف و یادآور',
  };

  const DOCK_DESTINATIONS: ActiveTab[] = ['home', 'subject_hub', 'exams', 'map'];
  const isDockVisible = DOCK_DESTINATIONS.includes(activeTab);

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'صبح بخیر';
    if (hour < 17) return 'ظهر بخیر';
    if (hour < 21) return 'عصر بخیر';
    return 'شب بخیر';
  })();

  useEffect(() => {
    if (activeTab === 'study' || activeTab === 'flashcards') return;
    originTabRef.current = activeTab;
  }, [activeTab]);

  const handleShellBack = () => {
    tmaHaptic.impact('light');
    if (activeTab === 'study') {
      setCustomSessionQueue(null);
      setDailyReviewFlow(false);
      if (pendingCardReview) {
        setPendingCardReview(false);
        setDueMistakeCards(countDueMistakeCards());
        setActiveTab('flashcards');
      } else {
        setActiveTab(originTabRef.current ?? 'home');
      }
      return;
    }
    if (activeTab === 'lessons') {
      setActiveTab('subject_hub');
      return;
    }
    if (activeTab === 'notebook') {
      setPracticeSeg('notebook');
      setActiveTab('exams');
      return;
    }
    setActiveTab('home');
  };

  const handleQuickReview = () => {
    tmaHaptic.impact('medium');
    if (dueMistakeCards > 0) {
      handleStartFlashcardReview();
    } else {
      handleStartDailySession();
    }
  };

  // بودجهٔ دقیقه از تنظیمات مطالعهٔ همین دستگاه خوانده می‌شود؛ نبود مقدار، تخمین قبلی را نگه می‌دارد.
  const configuredBudgetMinutes = (() => {
    void settingsVersion;
    try {
      return loadStudySettings().dailyMinutes;
    } catch {
      return 0;
    }
  })();
  const budgetMinutes = configuredBudgetMinutes > 0
    ? configuredBudgetMinutes
    : Math.min(90, Math.max(15, (stats.dailyTargetQuestions || 20) * 3));

  // برنامهٔ هفته از تاریخ آزمون و ظرفیت روزانه ساخته می‌شود؛ بلوک پیشرفت است، نه مقصد پنجم.
  const todayIso = (() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  })();
  const weeklyPlan = buildWeeklyPlan({
    todayIso,
    examDate: onboarding?.examDate ?? null,
    dailyMinutes: budgetMinutes,
  });

  const renderMistakeNotebook = () => (
    <MistakeNotebookView
      entries={mistakeEntries}
      nodes={nodes}
      onStartMistakeSession={handleStartMistakeSession}
      onOpenLessonNode={(nodeId) => {
        setSelectedLessonNodeId(nodeId);
        setActiveTab('lessons');
      }}
      onToggleResolved={(questionId, resolved) => {
        setMistakeEntries((prev) =>
          markMistakeResolved(prev, questionId, resolved)
        );
        setMistakeReviewCardSuspended(questionId, resolved);
      }}
      onRemove={(questionId) => {
        setMistakeEntries((prev) => removeMistake(prev, questionId));
        removeMistakeReviewCard(questionId);
      }}
      onClearResolved={() => {
        const resolvedIds = mistakeEntries
          .filter((entry) => entry.resolved)
          .map((entry) => entry.questionId);
        resolvedIds.forEach((questionId) => removeMistakeReviewCard(questionId));
        setMistakeEntries((prev) => clearResolvedMistakes(prev));
      }}
    />
  );

  return (
    <div className="min-h-screen flex flex-col ambient-bento-bg text-slate-900 dark:text-slate-100 transition-colors pb-28">
      {!learnerStateHydrated && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-6 text-center text-white backdrop-blur-sm"
        >
          <div className="max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
            <div className="mx-auto mb-3 h-7 w-7 animate-spin rounded-full border-2 border-white/25 border-t-blue-400" />
            <p className="font-bold">در حال بازیابی پیشرفت شما</p>
            <p className="mt-2 text-sm text-slate-300">تا پایان بررسی نسخهٔ محلی و ابری، جلسهٔ آموزشی آغاز نمی‌شود.</p>
          </div>
        </div>
      )}
      {storageRecoveryNotice && learnerStateHydrated && (
        <div
          role="status"
          className="fixed top-14 left-4 right-4 z-[90] mx-auto max-w-md rounded-xl border border-amber-500/40 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 shadow-lg dark:bg-amber-950 dark:text-amber-100"
        >
          {storageRecoveryNotice}
          <button
            type="button"
            onClick={() => setStorageRecoveryNotice(null)}
            className="mr-3 font-bold underline"
          >
            بستن
          </button>
        </div>
      )}
      {/* نوار بالای ael: بازگشت + سلام + آمار روزانه + تنظیمات */}
      <header className="sticky top-0 z-40 glass-header w-full">
        <div className="ael-topbar">
          {activeTab !== 'home' && (
            <button
              type="button"
              onClick={handleShellBack}
              className="ael-icon-btn"
              aria-label="بازگشت"
              title="بازگشت"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          )}
          <span className="ael-avatar" aria-hidden="true">م</span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {greeting}
            </div>
            <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
              {SHELL_TAB_TITLES[activeTab]}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              tmaHaptic.selection();
              setActiveTab('map');
            }}
            className="ael-rank-pill"
            title="روزهای پیاپی مطالعه"
          >
            ★ {toFaDigits(stats.streakDays)} روز
          </button>
          <button
            type="button"
            onClick={() => {
              tmaHaptic.selection();
              setResetArmed(false);
              setIsSettingsOpen(true);
            }}
            className="ael-icon-btn"
            aria-label="تنظیمات"
            title="تنظیمات"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content Container (Supports both Full Width and 430px Telegram Mini-App Frame Mode) */}
      <main
        className={`flex-1 w-full min-w-0 mx-auto transition-all duration-200 overflow-x-hidden ${
          isTmaMobileFrame
            ? 'max-w-[440px] my-4 border-4 border-slate-800 dark:border-slate-700 rounded-[24px] shadow-2xl overflow-hidden bg-slate-50 dark:bg-[#12100d] px-3.5 py-4'
            : 'max-w-[1240px] px-2.5 sm:px-6 md:px-8 py-3 sm:py-6'
        }`}
      >
        {/* نوار بالای اختصاصی در حالت پیش‌نمایش قاب موبایل مینی‌اپ تلگرام */}
        {isTmaMobileFrame && (
          <div className="mb-4 pb-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              {activeTab !== 'home' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('home')}
                  className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold cursor-pointer"
                >
                  ← بازگشت
                </button>
              )}
              <span className="font-bold text-slate-900 dark:text-white">
                مینی‌اپ کنکور مدیریت
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsTmaMobileFrame(false)}
              className="text-[11px] font-bold text-blue-600 dark:text-blue-400 cursor-pointer"
            >
              نمای دسکتاپ
            </button>
          </div>
        )}

        {activeTab === 'home' && (
          <TodayDecisionView
            examDate={onboarding?.examDate ?? null}
            scope={learnerScope}
            dueReview={dailyQueue.filter((card) => !isRepairCard(card) && !isFreshCard(card)).length}
            fresh={dailyQueue.filter((card) => !isRepairCard(card) && isFreshCard(card)).length}
            repair={dailyQueue.filter(isRepairCard).length}
            dailyBudgetMinutes={budgetMinutes}
            streakDays={stats.streakDays}
            onStartReview={() =>
              dueMistakeCards > 0 && dailyQueue.length === 0
                ? handleStartFlashcardReview()
                : handleStartDailySession()
            }
            onStartPractice={() => setActiveTab('exams')}
            onStartNightQuiz={handleStartNightQuiz}
            onSelectCourses={() => setActiveTab('preferences')}
            onOpenProgress={() => setActiveTab('map')}
            onChangeScope={() => setIsSettingsOpen(true)}
          />
        )}

        {activeTab === 'map' && (
          <div className="space-y-4">
          {isFlagEnabled('ia.week_plan') && (
            <StudyPlanCard
              plan={weeklyPlan}
              dailyMinutes={budgetMinutes}
              onApply={(minutes) => {
                try {
                  saveStudySettings({ ...loadStudySettings(), dailyMinutes: minutes });
                  setSettingsVersion((value) => value + 1);
                } catch {
                  // ذخیرهٔ محلی نشد؛ برنامهٔ نمایشی دست‌نخورده می‌ماند.
                }
              }}
            />
          )}
          <DashboardView
            examDate={onboarding?.examDate ?? null}
            initialSubTab={homeSection}
            hideTodayTab
            onExamDateChange={(iso) => {
              const next = onboarding ? { ...onboarding, examDate: iso } : null;
              setOnboarding(next);
              try { window.localStorage.setItem('ael.onboarding', JSON.stringify(next)); } catch { /* ignore */ }
            }}
            nodes={nodes}
            stats={stats}
            nodeStates={nodeStates}
            queue={dailyQueue}
            dueMistakeCards={dueMistakeCards}
            onStartFlashcardReview={handleStartFlashcardReview}
            roiRankings={roiRankings}
            examFrequencyList={examFrequencyList}
            onStartDailySession={handleStartDailySession}
            onStartNightQuiz={handleStartNightQuiz}
            onOpenPlacementModal={() => setIsPlacementOpen(true)}
            onOpenTelegramBotSimulator={() => setIsBotSimulatorOpen(true)}
            onOpenYearlyExam={(year) => {
              if (year) setSelectedExamYear(year);
              setActiveTab('exams');
            }}
            onChangeStudyMode={(mode) => {
              const mappedTarget = mode === 'desk' ? 20 : mode === 'commute' ? 10 : 5;
              setStats((prev) => ({
                ...prev,
                studyMode: mode,
                dailyTargetQuestions: mappedTarget,
              }));
            }}
            onUpdateStudyPreferences={(prefs) =>
              setStats((prev) => ({
                ...prev,
                ...prefs,
              }))
            }
            onToggleTrack={(track) => {
              if (track === 'common') return;
              setStats((prev) => {
                const exists = prev.activeTracks.includes(track);
                const nextTracks = exists
                  ? prev.activeTracks.filter((t) => t !== track)
                  : [...prev.activeTracks, track];
                return { ...prev, activeTracks: nextTracks };
              });
            }}
            onUseStreakFreeze={() =>
              setStats((prev) => ({
                ...prev,
                streakFreezeUsedToday: true,
                streakFreezeAvailable: false,
              }))
            }
            onStartPracticeNode={handleStartPracticeNode}
            onOpenLessonNode={(nodeId) => {
              setSelectedLessonNodeId(nodeId);
              setActiveTab('lessons');
            }}
            onNavigateTab={(t) => {
              setHomeSection('today');
              setActiveTab(t);
            }}
            onSelectSubject={(subjId) => {
              setSelectedSubjectId(subjId);
              setActiveTab('subject_hub');
            }}
            onResetToZeroState={handleResetToZeroState}
          />
          </div>
        )}

        {activeTab === 'study' && (
          <StudySessionView
            key={sessionKey}
            nodes={nodes}
            lessons={lessons}
            questions={questions}
            queue={activeSessionQueue}
            nodeStates={nodeStates}
            examFrequencyMap={examFrequencyMap}
            isNightQuiz={isNightQuizMode}
            onSubmitAnswer={async ({
              card,
              selectedOption,
              confidence,
              responseTimeMs,
            }) => {
              // R-036: تصحیح فقط سمت سرور؛ کلید هرگز از باندل نمی‌آید
              const reveal = card.questionId
                ? await gradeAnswerOnServer(card.questionId, selectedOption ?? -1)
                : undefined;

              const result = evaluateAnswerAndRipple({
                card,
                selectedOption,
                confidence,
                responseTimeMs,
                grading: { wasCorrect: reveal?.wasCorrect ?? false, trapNote: reveal?.trapNote ?? '' },
                nodeStates,
                cards,
                stats,
                isNightVerification: isNightQuizMode,
                nodes,
                dependencies,
                questions,
                lessons,
              });
              setNodeStates(result.nextNodeStates);
              setCards(result.nextCards);
              setStats(result.nextStats);

              // ثبت پاسخ در دفتر خطا با reveal سرور (پاسخ صحیح، خطای قبلی همان سؤال را حل‌شده می‌کند)
              const answeredQuestion = card.questionId
                ? questions.find((q) => q.id === card.questionId)
                : undefined;
              const reviewCard = answeredQuestion && reveal && !result.report.wasCorrect && !result.report.wasSkipped
                ? queueMistakeReview(answeredQuestion, selectedOption, reveal)
                : null;
              // اگر در «مرور امروز» کارت تازه ساخته شد، همان جریان امروز آن را نشان می‌دهد.
              if (dailyReviewFlow && reviewCard?.queued) {
                setPendingCardReview(true);
                setDueMistakeCards(countDueMistakeCards());
              }
              recordAnswerInNotebook(
                answeredQuestion,
                selectedOption,
                result.report.wasCorrect,
                result.report.errorType as MistakeErrorType,
                reveal
              );
              const answeredNode = nodes.find((item) => item.id === card.nodeId);
              appendReviewLog({
                cardId: card.id,
                source: 'question',
                at: new Date().toISOString(),
                result: result.report.wasSkipped
                  ? 'skipped'
                  : result.report.wasCorrect
                    ? 'correct'
                    : 'wrong',
                durationMs: responseTimeMs,
                courseId: answeredNode?.course ?? '',
                courseTitle: answeredNode?.course ?? '',
                nodeId: card.nodeId,
              });

              if (customSessionQueue && result.report.spawnedCards.length > 0) {
                const newReviewCards = result.nextCards.filter((nc) =>
                  result.report.spawnedCards.some((sc) => sc.id === nc.id)
                );
                setCustomSessionQueue((prev) =>
                  prev ? [...prev, ...newReviewCards] : null
                );
              }

              return { report: result.report, snapshot: result.snapshot, reveal, reviewCard };
            }}
            onRollbackSlip={(snapshot, report) => {
              const restored = rollbackSlipPenalty(snapshot, report);
              setNodeStates(restored.restoredNodeStates);
              setCards(restored.restoredCards);
              setStats(restored.restoredStats);
              setMistakeEntries((prev) =>
                prev.map((entry) =>
                  entry.questionId === report.questionId
                    ? { ...entry, errorType: 'slip' as MistakeErrorType }
                    : entry
                )
              );
              return restored.updatedReport;
            }}
            onRateLessonInSession={handleRateLessonUnderstanding}
            onDismissNonQuestionCard={(cardId) => {
              setCards((prev) => prev.filter((card) => card.id !== cardId));
            }}
            onExitSession={() => {
              setCustomSessionQueue(null);
              setDailyReviewFlow(false);
              if (pendingCardReview) {
                setPendingCardReview(false);
                setDueMistakeCards(countDueMistakeCards());
                setActiveTab('flashcards');
              } else {
                setActiveTab('home');
              }
            }}
            onOpenLessonNode={(nodeId) => {
              setSelectedLessonNodeId(nodeId);
              setActiveTab('lessons');
            }}
            onOpenMistakeNotebook={() => setActiveTab('notebook')}
            onRestartMistakes={handleStartMistakeSession}
            onRecordMistakeReason={handleRecordMistakeReason}
            nextSegmentLabel={
              pendingCardReview
                ? `${toFaDigits(dueMistakeCards)} کارت خطا در صف مرور`
                : undefined
            }
          />
        )}

        {activeTab === 'map' && (
          <div className="space-y-4">
            {isFlagEnabled('ia.week_plan') && (
              <StudyPlanCard
                plan={weeklyPlan}
                dailyMinutes={budgetMinutes}
                onApply={(minutes) => {
                  try {
                    saveStudySettings({ ...loadStudySettings(), dailyMinutes: minutes });
                    setSettingsVersion((value) => value + 1);
                  } catch {
                    // ذخیرهٔ محلی نشد؛ برنامهٔ نمایشی دست‌نخورده می‌ماند.
                  }
                }}
              />
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="glass-panel p-4">
                <span className="block text-xs text-slate-500 dark:text-slate-400">میانگین تسلط</span>
                <strong className="mt-1 block text-2xl text-slate-900 dark:text-white tabular-nums">
                  {toFaDigits(Math.round(nodes.reduce((sum, node) => sum + (nodeStates[node.id]?.masteryScore ?? 0), 0) / Math.max(nodes.length, 1)))}٪
                </strong>
              </div>
              <div className="glass-panel p-4">
                <span className="block text-xs text-slate-500 dark:text-slate-400">دقت پاسخ‌ها</span>
                <strong className="mt-1 block text-2xl text-slate-900 dark:text-white tabular-nums">
                  {toFaDigits(Math.round((stats.correctCount / Math.max(stats.correctCount + stats.wrongCount, 1)) * 100))}٪
                </strong>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-sm font-bold text-slate-600 dark:text-slate-300">وضعیت درس به درس</h2>
                <span className="text-xs text-slate-500 dark:text-slate-400">میانگین تسلط</span>
              </div>
              {SUBJECT_COURSE_DEFINITIONS.map((subject) => {
                const subjectNodes = nodes.filter((node) => getCourseSectionForNode(node) === subject.id);
                if (subjectNodes.length === 0) return null;
                const subjectMastery = Math.round(
                  subjectNodes.reduce((sum, node) => sum + (nodeStates[node.id]?.masteryScore ?? 0), 0) /
                    subjectNodes.length
                );
                return (
                  <button
                    key={subject.id}
                    type="button"
                    data-subject={subject.id}
                    onClick={() => {
                      setSelectedSubjectId(subject.id);
                      setActiveTab('subject_hub');
                    }}
                    className="subject-row"
                  >
                    <span className="mb-1.5 flex items-center justify-between gap-2 text-sm font-bold text-slate-900 dark:text-white">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <span className="subj-dot" aria-hidden="true" />
                        <span className="truncate">{subject.shortTitle}</span>
                      </span>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-slate-500 dark:text-slate-300">
                        {toFaDigits(subjectMastery)}٪
                      </span>
                    </span>
                    <span className="pbar-track block">
                      <span
                        className="pbar-fill block"
                        style={{ width: `${subjectMastery}%`, background: 'var(--subject-line)' }}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="glass-panel p-4">
              <h2 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">روند تسلط</h2>
              <MasteryVelocityChart
                nodes={nodes}
                nodeStates={nodeStates}
                stats={stats}
                onStartDailySession={handleStartDailySession}
                onOpenPlacementModal={() => setIsPlacementOpen(true)}
              />
            </div>
            <div className="glass-panel p-4">
              <h2 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">نقشهٔ مهارت</h2>
              <Suspense fallback={<ViewLoading />}>
                <SkillTreeGraph
                  nodes={nodes}
                  dependencies={dependencies}
                  questions={questions}
                  lessons={lessons}
                  nodeStates={nodeStates}
                  roiRankings={roiRankings}
                  examFrequencyMap={examFrequencyMap}
                  onStartPracticeNode={handleStartPracticeNode}
                  onOpenLessonNode={(nodeId) => {
                    setSelectedLessonNodeId(nodeId);
                    setActiveTab('lessons');
                  }}
                />
              </Suspense>
            </div>
          </div>
        )}

        {activeTab === 'lessons' && (
          <div className="space-y-3">
            <button type="button" onClick={() => setActiveTab('subject_hub')} className="ael-row-card min-h-[48px] text-sm font-bold text-slate-700 dark:text-slate-200">
              <BookOpen className="h-5 w-5 text-slate-500" aria-hidden="true" />
              بازگشت به پیشخوان مطالعه
            </button>
            <LessonsLibraryView
            nodes={nodes}
            lessons={lessons}
            questions={questions}
            nodeStates={nodeStates}
            examFrequencyMap={examFrequencyMap}
            initialSelectedNodeId={selectedLessonNodeId}
            onStartPracticeNode={handleStartPracticeNode}
            onRateLessonUnderstanding={handleRateLessonUnderstanding}
            />
          </div>
        )}

        {activeTab === 'notebook' && renderMistakeNotebook()}

        {activeTab === 'exams' && (
          <div className="space-y-4">
            <section className="glass-panel panel-hero p-4" aria-label="آزمون تطبیقی امروز">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    آزمون تطبیقی · بر اساس نقاط ضعف
                  </span>
                  <h2 className="mt-1 text-lg font-extrabold leading-7 text-slate-900 dark:text-white">
                    {dailyQueue.length > 0
                      ? `${toFaDigits(dailyQueue.length)} سؤال هدفمند از صف امروز`
                      : 'صف امروز خالی است'}
                  </h2>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {toFaDigits(Math.min(90, Math.max(15, (stats.dailyTargetQuestions || 20) * 3)))} دقیقه
                </span>
              </div>
              <p className="mb-4 mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">
                {dueMistakeCards > 0
                  ? `${toFaDigits(dueMistakeCards)} کارت خطا هم در صف مرور است.`
                  : 'سؤال‌ها بر اساس ضریب گرایش، تکرار در ادوار و وضعیت تسلط شما انتخاب می‌شوند.'}
              </p>
              <button
                type="button"
                onClick={handleStartDailySession}
                className="cta"
              >
                {dailyQueue.length > 0 ? 'شروع آزمون تطبیقی' : 'شروع مرور کوتاه'}
              </button>
            </section>

            <div className="tab-strip">
              {[
                { id: 'exams' as const, label: 'آزمون‌های سالانه' },
                { id: 'builder' as const, label: 'آزمون‌ساز' },
                {
                  id: 'notebook' as const,
                  label:
                    mistakeEntries.length > 0
                      ? `دفتر خطا (${toFaDigits(mistakeEntries.length)})`
                      : 'دفتر خطا',
                },
              ].map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  data-active={practiceSeg === seg.id}
                  onClick={() => {
                    tmaHaptic.selection();
                    setPracticeSeg(seg.id);
                  }}
                  className="seg-pill"
                >
                  {seg.label}
                </button>
              ))}
            </div>

            {practiceSeg === 'notebook' ? (
              renderMistakeNotebook()
            ) : practiceSeg === 'builder' ? (
              <ExamBuilderView
                nodes={nodes}
                questions={questions}
                onStart={handleStartCustomQuestions}
                onCancel={() => setPracticeSeg('exams')}
              />
            ) : (
          <YearlyKonkorExamView
            nodes={nodes}
            lessons={lessons}
            selectedBranch={stats.selectedMajorBranch || 'business'}
            initialYear={selectedExamYear}
            onChangeBranch={(branch) =>
              setStats((prev) => ({
                ...prev,
                selectedMajorBranch: branch,
              }))
            }
            onRecordMistakeReason={handleRecordMistakeReason}
            onRecordQuestionAttempt={(question, selectedOption) => {
              if (question.isQuarantinedProof || !nodes.some((node) => node.id === question.nodeId) ||
                  !questions.some((item) => item.id === question.id && item.nodeId === question.nodeId && !item.isQuarantinedProof)) return;
              void (async () => {
              // R-036: تصحیح سرور-محور
              void gradeAnswerOnServer(question.id, selectedOption).then((reveal) => {
              return reveal; }).then(async (reveal) => {
              const targetCard: ReviewCard = cards.find(
                (card) => card.questionId === question.id && card.nodeId === question.nodeId &&
                  card.cardType === 'question' && card.attemptType !== 'proof'
              ) ?? {
                id: `card.q.${question.id}`,
                nodeId: question.nodeId,
                cardType: 'question',
                questionId: question.id,
                dueAt: new Date().toISOString(),
                priorityScore: 92,
                attemptType: 'practice',
                fsrs: initFSRS(new Date()),
              };

              const result = evaluateAnswerAndRipple({
                card: targetCard,
                selectedOption,
                confidence: 'high',
                responseTimeMs: question.expectedTimeMs || 45000,
                grading: { wasCorrect: reveal?.wasCorrect ?? false, trapNote: reveal?.trapNote ?? '' },
                nodeStates,
                cards,
                stats,
                isNightVerification: false,
                nodes,
                dependencies,
                questions,
                lessons,
              });
              setNodeStates(result.nextNodeStates);
              setCards(result.nextCards);
              setStats(result.nextStats);
              recordAnswerInNotebook(
                question,
                selectedOption,
                result.report.wasCorrect,
                result.report.errorType as MistakeErrorType,
                reveal
              );
              });
              })();
            }}
            onStartYearAdaptiveSession={(year, sectionId) => {
              const now = new Date();
              const filtered = MASTER_YEARLY_KONKOR_QUESTIONS.filter((q) => {
                if (q.examYear !== year || q.isQuarantinedProof) return false;
                if (sectionId !== 'all' && q.courseSectionId !== sectionId) return false;
                return true;
              }).sort((a, b) => a.bookletQuestionNumber - b.bookletQuestionNumber);

              const yearQueue: ReviewCard[] = filtered.map((q) => ({
                id: `year.${year}.q.${q.id}`,
                nodeId: q.nodeId,
                cardType: 'question',
                questionId: q.id,
                dueAt: now.toISOString(),
                priorityScore: 95,
                attemptType: 'practice',
                fsrs: initFSRS(now),
              }));

              if (yearQueue.length > 0) {
                setIsNightQuizMode(false);
                setDailyReviewFlow(false);
                setPendingCardReview(false);
                setCustomSessionQueue(yearQueue);
                setSessionKey((prev) => prev + 1);
                setActiveTab('study');
              }
            }}
            onOpenLessonNode={(nodeId) => {
              setSelectedLessonNodeId(nodeId);
              setActiveTab('lessons');
            }}
              />
            )}
          </div>
        )}

        {activeTab === 'subject_hub' && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => setActiveTab('lessons')} className="ael-row-card min-h-[44px] justify-center text-xs font-bold text-slate-700 dark:text-slate-200">کتابخانهٔ درسنامه</button>
              <button type="button" onClick={() => { setActiveTab('home'); setHomeSection('settings'); }} className="ael-row-card min-h-[44px] justify-center text-xs font-bold text-slate-700 dark:text-slate-200">هدف و تنظیم مسیر</button>
            </div>
            <SubjectDedicatedHubView
              initialSubjectId={selectedSubjectId ?? undefined}
              nodes={nodes}
              lessons={lessons}
              questions={questions}
              yearlyQuestions={MASTER_YEARLY_KONKOR_QUESTIONS}
              onStartCoursePractice={handleStartCoursePractice}
              onOpenLesson={(nodeId) => {
                setSelectedLessonNodeId(nodeId);
                setActiveTab('lessons');
              }}
              onRecordMistake={(q, opt) => recordAnswerInNotebook(q, opt, false, 'concept_gap')}
              dependencies={dependencies}
              nodeStates={nodeStates}
              onStartNodePractice={(nodeId) => handleStartPracticeNode(nodeId, 'practice')}
            />
          </div>
        )}

        {activeTab === 'patches' && (
          <Suspense fallback={<ViewLoading />}>
            <CodePatchesView />
          </Suspense>
        )}

        {activeTab === 'flashcards' && (
          <Suspense fallback={<ViewLoading />}>
            <ReviewBookView
              onOpenLessonNode={(nodeId) => {
                setSelectedLessonNodeId(nodeId);
                setActiveTab('lessons');
              }}
              onExit={() => setActiveTab('home')}
            />
          </Suspense>
        )}

        {activeTab === 'preferences' && (
          <div className="mx-auto max-w-xl space-y-4">
            <StudyPreferencesView onboarding={onboarding} />
            <CourseSelectionCard
              examLevel={
                onboardLevel === 'bachelor'
                  ? null
                  : onboarding
                    ? onboardLevel === 'phd'
                      ? 'doctorate'
                      : 'master'
                    : null
              }
              subGroupId={
                onboardLevel === 'bachelor'
                  ? null
                  : onboarding?.track ?? (onboardLevel === 'phd' ? 'phd_all' : null)
              }
              onSaved={() => {
                void fetchLearnerScope().then((scope) => {
                  if (scope) setLearnerScope(scope);
                });
              }}
            />
          </div>
        )}
      </main>

      {/* داک شناور ael: چهار مقصد + اقدام سریع طلایی */}
      {isDockVisible && (
        <nav className="ael-dock" aria-label="ناوبری اصلی">
          {[
            { id: 'home' as ActiveTab, label: 'امروز', icon: Home },
            { id: 'subject_hub' as ActiveTab, label: 'مطالعه', icon: BookOpen },
            { id: 'exams' as ActiveTab, label: 'تمرین', icon: Target },
            { id: 'map' as ActiveTab, label: 'پیشرفت', icon: BarChart3 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                data-active={activeTab === item.id}
                aria-current={activeTab === item.id ? 'page' : undefined}
                onClick={() => {
                  tmaHaptic.selection();
                  // داک «مطالعه» همیشه از فهرست دروس باز می‌شود، نه از آخرین درس باز‌شده
                  if (item.id === 'subject_hub') setSelectedSubjectId(null);
                  setActiveTab(item.id);
                }}
                className="ael-dock-btn"
              >
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleQuickReview}
            className="ael-fab"
            aria-label="مرور سریع"
            title={dueMistakeCards > 0 ? `مرور سریع — ${toFaDigits(dueMistakeCards)} کارت خطا` : 'مرور سریع امروز'}
          >
            <Zap className="w-6 h-6" aria-hidden="true" />
          </button>
        </nav>
      )}

      {/* شیت تنظیمات ael */}
      <dialog
        ref={settingsDialogRef}
        aria-labelledby="settings-title"
        onClose={() => setIsSettingsOpen(false)}
        className="ael-settings-dialog"
      >
          <div className="ael-sheet">
            <div className="ael-sheet-handle" aria-hidden="true" />
            <div className="flex items-center justify-between pb-2">
              <h2 id="settings-title" className="text-sm font-extrabold text-slate-900 dark:text-white">
                تنظیمات
              </h2>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                aria-label="بستن"
                autoFocus
                className="ael-icon-btn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <span className="block font-bold text-slate-700 dark:text-slate-200">
                  تم ظاهری
                </span>
                <div className="flex gap-1.5">
                  {[
                    { id: 'dark', label: 'تیره', icon: Moon },
                    { id: 'light', label: 'روشن', icon: Sun },
                  ].map((option) => {
                    const Icon = option.icon;
                    const active = (option.id === 'dark') === isDark;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        data-active={active}
                        onClick={() => {
                          tmaHaptic.selection();
                          setIsDark(option.id === 'dark');
                        }}
                        className="seg-pill flex items-center gap-1.5"
                      >
                        <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="ael-budget"
                  className="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200"
                >
                  <span>بودجهٔ مطالعهٔ روزانه</span>
                  <span className="text-blue-600 dark:text-blue-400 tabular-nums">
                    {toFaDigits(budgetMinutes)} دقیقه
                  </span>
                </label>
                <input
                  id="ael-budget"
                  type="range"
                  min={15}
                  max={90}
                  step={15}
                  value={budgetMinutes}
                  onChange={(e) => {
                    const minutes = Number(e.target.value);
                    setStats((prev) => ({
                      ...prev,
                      dailyTargetQuestions: Math.round(minutes / 3),
                      dailyStudyHours: Math.round((minutes / 60) * 10) / 10,
                    }));
                  }}
                  className="w-full accent-blue-600"
                />
              </div>

              <div className="space-y-2">
                <span className="block font-bold text-slate-700 dark:text-slate-200">
                  میانبرها
                </span>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    {
                      label: 'هدف دوم و یادآور روزانه',
                      icon: Target,
                      onClick: () => {
                        setIsSettingsOpen(false);
                        setActiveTab('preferences');
                      },
                    },
                    {
                      label: 'مرور کتاب و فلش‌کارت',
                      icon: Layers,
                      onClick: () => {
                        setIsSettingsOpen(false);
                        setActiveTab('flashcards');
                      },
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.label}
                        type="button"
                        onClick={() => {
                          tmaHaptic.selection();
                          item.onClick();
                        }}
                        className="flex min-h-[44px] w-full items-center gap-3 rounded-[var(--card-radius-sm)] border border-[var(--card-outline)] bg-[var(--paper)] p-3 text-right text-xs font-bold text-slate-800 transition-colors hover:border-[var(--card-outline-hover)] dark:text-slate-200 cursor-pointer"
                      >
                        <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* ابزار توسعه از مسیر روزمرهٔ داوطلب جدا شد. */}
                <details className="rounded-[var(--card-radius-sm)] border border-[var(--card-outline)] bg-[var(--paper)] p-3">
                  <summary className="min-h-[44px] cursor-pointer text-xs font-bold text-slate-600 dark:text-slate-300">
                    ابزار توسعه
                  </summary>
                  <div className="mt-2 grid grid-cols-1 gap-1.5">
                    {[
                      {
                        label: 'شبیه‌ساز ربات تلگرام',
                        icon: Bot,
                        onClick: () => {
                          setIsSettingsOpen(false);
                          setIsBotSimulatorOpen(true);
                        },
                      },
                      {
                        label: isTmaMobileFrame
                          ? 'بازگشت به نمای عریض'
                          : 'پیش‌نمایش قاب موبایل مینی‌اپ',
                        icon: isTmaMobileFrame ? Monitor : Smartphone,
                        onClick: () => {
                          setIsTmaMobileFrame((prev) => !prev);
                        },
                      },
                      {
                        label: 'مستندات فنی و کد ربات',
                        icon: FileCode2,
                        onClick: () => {
                          setIsSettingsOpen(false);
                          setActiveTab('patches');
                        },
                      },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={item.onClick}
                          className="flex min-h-[44px] w-full items-center gap-3 rounded-[var(--card-radius-sm)] border border-[var(--card-outline)] bg-[var(--paper-raised)] p-3 text-right text-xs font-bold text-slate-700 transition-colors hover:border-[var(--card-outline-hover)] dark:text-slate-300 cursor-pointer"
                        >
                          <Icon className="h-4 w-4 text-slate-500" aria-hidden="true" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </details>
              </div>

              {!stats.isZeroStateNewUser && (
                <button
                  type="button"
                  onClick={() => {
                    if (!resetArmed) {
                      setResetArmed(true);
                      return;
                    }
                    tmaHaptic.notify('warning');
                    handleResetToZeroState();
                    setResetArmed(false);
                    setIsSettingsOpen(false);
                    showToast('پیشرفت به صفر بازنشانی شد');
                  }}
                  className="w-full flex items-center justify-center gap-2 p-3 rounded-xl border border-rose-300/60 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 font-bold cursor-pointer hover:bg-rose-500/10 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {resetArmed ? 'برای تأیید دوباره بزنید' : 'بازنشانی پیشرفت به صفر'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  tmaHaptic.impact('light');
                  setIsSettingsOpen(false);
                  showToast('تنظیمات ذخیره شد');
                }}
                className="w-full min-h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold transition-colors cursor-pointer"
              >
                ذخیره و بستن
              </button>
            </div>
          </div>
      </dialog>

      {toast && (
        <div className="ael-toast" role="status">
          {toast}
        </div>
      )}

      {/* مودال شبیه‌ساز ربات تلگرام و کیبوردهای شیشه‌ای (@KonkorAELBot) */}
      {isBotSimulatorOpen && (
        <TelegramBotSimulatorModal
          nodes={nodes}
          lessons={lessons}
          questions={questions}
          nodeStates={nodeStates}
          stats={stats}
          examFrequencyList={examFrequencyList}
          onRateLessonFromBot={handleRateLessonUnderstanding}
          onTriggerDeepLink={(action) => {
            setIsBotSimulatorOpen(false);
            if (action.type === 'night_quiz') {
              handleStartNightQuiz();
            } else if (action.type === 'placement') {
              setIsPlacementOpen(true);
            } else if (action.type === 'zero_reset') {
              handleResetToZeroState();
            } else if (action.type === 'lesson' && action.nodeId) {
              setSelectedLessonNodeId(action.nodeId);
              setActiveTab('lessons');
            } else if (action.type === 'practice' && action.nodeId) {
              handleStartPracticeNode(action.nodeId, 'practice');
            } else if (action.type === 'proof' && action.nodeId) {
              handleStartPracticeNode(action.nodeId, 'proof');
            }
          }}
          onClose={() => setIsBotSimulatorOpen(false)}
        />
      )}

      {/* مودال آزمون تعیین سطح تطبیقی اولیه */}
      {isPlacementOpen && (
        <PlacementModal
          onCompletePlacement={(results) => {
            const { updatedStates, deltas } = applyPlacementResults(
              results,
              nodeStates,
              nodes,
              dependencies,
              questions
            );
            setNodeStates(updatedStates);
            setStats((prev) => ({
              ...prev,
              isZeroStateNewUser: false,
              placementCompleted: true,
              coins: prev.coins + 30,
              xp: prev.xp + 50,
            }));
            return deltas;
          }}
          onClose={() => setIsPlacementOpen(false)}
        />
      )}

      {/* مودال خوش‌آمد داوطلب جدید: مقطع + تاریخ آزمون (شمارش معکوس تا روز کنکور) */}
      {!onboarding && learnerStateHydrated && (
        <OnboardingModal
          onComplete={(r) => {
            setOnboarding(r);
            try {
              window.localStorage.setItem('ael.onboarding', JSON.stringify(r));
            } catch {
              /* ذخیرهٔ onboarding نباید تجربه را بشکند */
            }
            // ساعت یادآور از onboarding به تنظیمات محلی و سرور می‌رود؛ خطای شبکه
            // ثبت‌نام را نمی‌شکند و کاربر بعداً از تنظیمات هم می‌تواند عوضش کند.
            if (r.reminder) {
              const current = loadStudySettings();
              const reminder = {
                ...current.reminder,
                enabled: r.reminder.enabled,
                timeLocal: r.reminder.timeLocal,
                timezone:
                  current.reminder.timezone ||
                  Intl.DateTimeFormat().resolvedOptions().timeZone ||
                  'Asia/Tehran',
              };
              saveStudySettings({ ...current, reminder });
              void saveReminderRemote(reminder).catch(() => {
                /* یادآور سروری اختیاری است؛ مقدار محلی ذخیره شده است */
              });
            }
            // کارشناسی مسیر مطالعه است، نه آزمون: گرایش/سطح آزمونی برایش ساخته نمی‌شود
            // تا eligibility و آمار آزمون جعلی نشود. تاریخ مطالعه در onboarding می‌ماند.
            if (r.level !== 'bachelor') {
              setStats((prev) => ({
                ...prev,
                selectedMajorBranch: r.track as typeof prev.selectedMajorBranch,
                selectedMajorBranches: (r.tracks ?? []) as typeof prev.selectedMajorBranches,
              }));
              // سطح انتخاب‌شده را به پروفایل سرور هم بفرست؛ خطای شبکه onboarding را نمی‌شکند.
              void syncExamProfile({ level: r.level, track: r.track, examDate: r.examDate });
            }
          }}
        />
      )}

      {/* Footer مینیمال */}
      <footer className="hidden md:block border-t border-slate-200/70 dark:border-slate-800/80 py-4 px-4 sm:px-8 mt-12 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-[1240px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>
            سامانه یادگیری کنکور ارشد و دکتری مدیریت
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleResetToZeroState}
              className="hover:text-rose-500 transition-colors cursor-pointer flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>بازنشانی پیشرفت (Zero-State)</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('patches')}
              className="hover:text-blue-500 transition-colors cursor-pointer"
            >
              مستندات فنی و کد ربات
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
