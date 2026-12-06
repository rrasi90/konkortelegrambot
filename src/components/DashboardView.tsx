import React, { useState } from 'react';
import { KnowledgeNode, TRACK_LABELS, TrackId } from '../data/konkorData';
import { YEARLY_KONKOR_BOOKLETS, KonkorCourseSectionId } from '../data/yearlyKonkorExams';
import { SUBJECT_COURSE_DEFINITIONS } from '../data/subjectHubMeta';
import { getArshadCoverage } from '../data/examCoverage';

/** تبدیل ارقام لاتین به فارسی برای نمایش در رابط کاربری */
const toPersianDigits = (value: string): string =>
  value
    .replace(/[0-9]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
    .replace(/\./g, '٫');

const arshadCoverage = getArshadCoverage();
import {
  LearnerSixDState,
  ReviewCard,
  UserStats,
  ROINodeRanking,
  MultiYearFrequencyInsight,
  StudyCourseCategory,
  MajorExamBranch,
} from '../engine/aelEngine';
import { shareProgressToTelegramChat, tmaHaptic } from '../utils/telegramBridge';
import { syncExamProfile } from '../lib/examSelection';
import { formatJalaliFa } from '../utils/jalali';
import {
  Play,
  Moon,
  Flame,
  TrendingUp,
  Compass,
  BookOpen,
  ArrowLeft,
  RotateCcw,
  CheckCircle2,
  AlertOctagon,
  Award,
  Share2,
  Bot,
  SlidersHorizontal,
  GraduationCap,
  Network,
  CalendarClock,
  Sparkles,
  Activity,
  Calculator,
  ChevronLeft,
  Clock3,
  Target,
} from 'lucide-react';
import { MasteryVelocityChart } from './MasteryVelocityChart';
import { KonkorScoreSimulatorCard } from './KonkorScoreSimulatorCard';
import { AelCard, SectionHeader } from './ui';

interface DashboardViewProps {
  hideTodayTab?: boolean;
  examDate: string | null;
  initialSubTab?: 'today' | 'simulator' | 'velocity' | 'priorities' | 'settings';
  nodes: KnowledgeNode[];
  stats: UserStats;
  nodeStates: Record<string, LearnerSixDState>;
  queue: ReviewCard[];
  dueMistakeCards: number;
  onStartFlashcardReview: () => void;
  roiRankings: ROINodeRanking[];
  examFrequencyList: MultiYearFrequencyInsight[];
  onStartDailySession: () => void;
  onStartNightQuiz: () => void;
  onOpenPlacementModal: () => void;
  onOpenTelegramBotSimulator: () => void;
  onChangeStudyMode: (mode: 'desk' | 'commute' | 'quick') => void;
  onUpdateStudyPreferences: (prefs: {
    dailyStudyHours?: number;
    dailyTargetQuestions?: number;
    preferredCourseCategory?: StudyCourseCategory;
    selectedMajorBranch?: MajorExamBranch;
    selectedMajorBranches?: MajorExamBranch[];
  }) => void;
  onToggleTrack: (track: TrackId) => void;
  onUseStreakFreeze: () => void;
  onStartPracticeNode: (nodeId: string, mode: 'practice' | 'proof' | 'remedial') => void;
  onOpenLessonNode: (nodeId: string) => void;
  onOpenYearlyExam: (year?: number) => void;
  onNavigateTab: (
    tab: 'study' | 'exams' | 'map' | 'lessons' | 'subject_hub' | 'notebook' | 'patches'
  ) => void;
  onSelectSubject?: (subjectId: KonkorCourseSectionId) => void;
  onResetToZeroState: () => void;
  onExamDateChange?: (iso: string | null) => void;
}

type DashboardSubTab = 'today' | 'simulator' | 'velocity' | 'priorities' | 'settings';

const BRANCH_LABELS: Record<MajorExamBranch, string> = {
  business: 'مدیریت بازرگانی',
  industrial: 'مدیریت صنعتی',
  technology: 'مدیریت تکنولوژی',
  phd_all: 'دکتری تخصصی مدیریت',
  public: 'مدیریت دولتی',
  financial: 'مدیریت مالی',
  media: 'مدیریت رسانه و اطلاعات',
  foresight: 'آینده‌پژوهی',
  stpolicy: 'سیاست‌گذاری علم و فناوری',
  amad: 'آماد و پشتیبانی',
};

const CATEGORY_LABELS: Record<StudyCourseCategory, string> = {
  all: 'ترکیبی همه دروس',
  conceptual: 'دروس مفهومی و تئوری',
  quantitative: 'دروس کمی و محاسباتی',
  language: 'زبان عمومی و تخصصی',
};


// ارقام فارسی + برچسب شمارش معکوس آزمون (الگوی اپ‌های شمارش معکوس: عدد روز = فوریت + افق برنامه‌ریزی)
const FA_D = '۰۱۲۳۴۵۶۷۸۹';
const toFaDigits = (n: number | string) => String(n).replace(/[0-9]/g, (d) => FA_D[Number(d)]);
function examCountdownLabel(iso: string): string {
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const target = Number(iso.slice(0, 4)) * 372 + Number(iso.slice(5, 7)) * 31 + Number(iso.slice(8, 10));
  const today = now.getFullYear() * 372 + (now.getMonth() + 1) * 31 + now.getDate();
  const daysApprox = target - today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  // دقیق و بدون تغییر روز بر اساس منطقه زمانی (UTC)
  const tMs = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)));
  void daysApprox; void todayIso;
  const nowLocal = new Date();
  const todayMs = Date.UTC(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate());
  const days = Math.round((tMs - todayMs) / 86400000);
  const jalali = formatJalaliFa(iso);
  const suffix = jalali ? ` · ${jalali}` : '';
  if (days < 0) return `آزمون برگزار شد (${toFaDigits(Math.abs(days))} روز پیش)${suffix}`;
  if (days === 0) return `امروز روز آزمون است${suffix}`;
  if (days === 1) return `فردا روز آزمون است${suffix}`;
  return `${toFaDigits(days)} روز تا آزمون${suffix}`;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  examDate,
  initialSubTab = 'today',
  hideTodayTab = false,
  nodes,
  stats,
  nodeStates,
  queue,
  dueMistakeCards,
  onStartFlashcardReview,
  roiRankings,
  examFrequencyList,
  onStartDailySession,
  onStartNightQuiz,
  onOpenPlacementModal,
  onOpenTelegramBotSimulator,
  onUpdateStudyPreferences,
  onToggleTrack,
  onStartPracticeNode,
  onOpenLessonNode,
  onOpenYearlyExam,
  onNavigateTab,
  onSelectSubject,
  onResetToZeroState,
  onExamDateChange,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<DashboardSubTab>(
    hideTodayTab && initialSubTab === 'today' ? 'simulator' : initialSubTab
  );
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [editExamDate, setEditExamDate] = useState<string>(examDate ?? '');

  const allStates = Object.values(nodeStates) as LearnerSixDState[];
  const overallMastery = Math.round(
    allStates.reduce((acc, s) => acc + s.masteryScore, 0) / Math.max(1, allStates.length)
  );
  const masteredOrProvenCount = allStates.filter(
    (s) => s.coverageStatus === 'mastered' || s.coverageStatus === 'proven'
  ).length;
  const leechNodesCount = allStates.filter((s) => s.hasLeechCard).length;
  const probeOrRemedialCards = queue.filter(
    (c) =>
      c.cardType === 'diagnostic_probe' ||
      c.cardType === 'remedial_lesson' ||
      c.cardType === 'comparison_card' ||
      c.cardType === 'trap_note'
  );
  const weakTopicCount = roiRankings.filter(
    (ranking) => ranking.state.masteryScore < 50 && ranking.state.coverageStatus !== 'mastered'
  ).length;
  const nextStepReason = [
    `${toFaDigits(queue.length)} کار در صف`,
    dueMistakeCards > 0 ? `${toFaDigits(dueMistakeCards)} خطای قبلی` : null,
    weakTopicCount > 0 ? `${toFaDigits(weakTopicCount)} مبحث ضعیف` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const hasNextStep = queue.length > 0 || dueMistakeCards > 0;

  // محاسبه درصد خالص کنکور با فرمول نمره منفی (۳+ درست، ۱- غلط)
  const rawDenominator = Math.max(1, stats.totalAnswered * 3);
  const rawScoreWithNegative = Math.max(0, stats.correctCount * 3 - stats.wrongCount * 1);
  const netKonkorPercent =
    stats.totalAnswered === 0 ? 0 : Math.round((rawScoreWithNegative / rawDenominator) * 100);

  const activeBranch = stats.selectedMajorBranch || 'business';
  const selectedBranches = stats.selectedMajorBranches ?? [];
  const activeCategory = stats.preferredCourseCategory || 'all';
  const activeHours = stats.dailyStudyHours || 4;
  const activeTargetQ = stats.dailyTargetQuestions || 20;

  const ringRadius = 44;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - overallMastery / 100);

  const topMultiYearNodes = [...examFrequencyList]
    .sort((a, b) => b.appearanceCount - a.appearanceCount)
    .slice(0, 6);
  const completedDailyQuests = stats.dailyQuests.filter((quest) => quest.completed).length;
  const examDaysRemaining = examDate
    ? Math.ceil((Date.UTC(Number(examDate.slice(0, 4)), Number(examDate.slice(5, 7)) - 1, Number(examDate.slice(8, 10))) - Date.UTC(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) / 86400000)
    : null;

  const handleShareTelegram = () => {
    shareProgressToTelegramChat({
      overallMastery,
      netKonkorPercent,
      streakDays: stats.streakDays,
      lessonsRatedCount: stats.lessonsRatedCount,
    });
    setShareToast('گزارش پیشرفت کپی شد');
    setTimeout(() => setShareToast(null), 3000);
  };

  return (
    <div className="space-y-4">
      {activeSubTab === 'today' && (
        <div className="space-y-3">
          <section className="mentor-card" aria-label="پیام راهنما">
            <div className="mentor-mark" aria-hidden="true">A</div>
            <div className="mentor-bubble">
              <div className="mentor-head">
                <span className="mentor-name">همراه AEL <span className="mentor-tag">راهنما</span></span>
                <span className="text-xs font-bold text-amber-700 dark:text-amber-300">{toFaDigits(Math.min(90, Math.max(15, activeTargetQ * 3)))} دقیقه</span>
              </div>
              <p className="mentor-msg">
                {hasNextStep
                  ? `${toFaDigits(queue.length + dueMistakeCards)} گام برای امروز آماده است؛ با یک مرور کوتاه شروع کنید.`
                  : 'مرور امروز کامل است؛ می‌توانید یک آزمون کوتاه برای تثبیت مباحث انجام دهید.'}
              </p>
            </div>
          </section>

          <section className="goal-card" aria-label="هدف آزمون">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <Target className="h-5 w-5 shrink-0 text-slate-500 dark:text-slate-300" aria-hidden="true" />
                <div className="min-w-0">
                  <span className="block text-xs text-slate-500 dark:text-slate-400">هدف شما</span>
                  <strong className="block truncate text-sm text-slate-900 dark:text-white">
                    {BRANCH_LABELS[activeBranch]}
                  </strong>
                </div>
              </div>
              <div className="pbar-track mt-3">
                <div className="pbar-fill" style={{ width: `${overallMastery}%` }} />
              </div>
              <div className="goal-foot">
                <span>{toFaDigits(masteredOrProvenCount)} از {toFaDigits(nodes.length)} مبحث تثبیت‌شده</span>
                <span>تسلط {toFaDigits(overallMastery)}٪</span>
              </div>
            </div>
            {examDaysRemaining !== null && (
              <button
                type="button"
                onClick={() => setActiveSubTab('settings')}
                className="shrink-0 text-left"
                aria-label="ویرایش تاریخ آزمون"
              >
                <strong className="block text-2xl font-extrabold tabular-nums text-slate-700 dark:text-slate-200">
                  {toFaDigits(Math.abs(examDaysRemaining))}
                </strong>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {examDaysRemaining < 0 ? 'روز از آزمون' : 'روز مانده'}
                </span>
              </button>
            )}
          </section>

          <section className="space-y-2" aria-labelledby="today-title">
            <div className="flex items-center justify-between px-1">
              <h2 id="today-title" className="text-sm font-bold text-slate-600 dark:text-slate-300">امروز</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {toFaDigits(completedDailyQuests)} از {toFaDigits(stats.dailyQuests.length)} گام انجام‌شده
              </span>
            </div>
            <div className="glass-panel panel-hero p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">برنامهٔ امروز · متناسب با مسیر شما</span>
                  <h3 className="mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
                    {hasNextStep ? `${toFaDigits(queue.length + dueMistakeCards)} مرور و تمرین` : 'مرور امروز کامل شد'}
                  </h3>
                </div>
                <span className="shrink-0 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {toFaDigits(Math.min(90, Math.max(15, activeTargetQ * 3)))} دقیقه
                </span>
              </div>
              <div className="step-bars mt-4" aria-label={`${completedDailyQuests} گام از ${stats.dailyQuests.length} گام انجام شده`}>
                {stats.dailyQuests.slice(0, 5).map((quest, index) => (
                  <span key={quest.id} className="step-bar" data-done={quest.completed} data-current={!quest.completed && stats.dailyQuests.slice(0, index).every((item) => item.completed)} />
                ))}
              </div>
              <p className="mb-4 text-sm leading-6 text-slate-600 dark:text-slate-300">
                {nextStepReason || 'برای ساختن برنامهٔ شخصی، ابتدا تعیین سطح را انجام دهید.'}
              </p>
              <button
                type="button"
                onClick={() => {
                  tmaHaptic.impact('heavy');
                  if (hasNextStep) onStartDailySession();
                  else onStartNightQuiz();
                }}
                className="cta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-500"
              >
                {hasNextStep ? 'شروع مرور امروز' : 'شروع آزمون کوتاه'}
              </button>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <button type="button" onClick={onStartFlashcardReview} className="ael-tile min-h-[128px]">
              <span className="text-xs text-slate-500 dark:text-slate-400">مرور هوشمند</span>
              <strong className="text-lg text-slate-900 dark:text-white">{toFaDigits(dueMistakeCards)} کارت</strong>
              <span className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">کارت‌های سررسید <ChevronLeft className="h-4 w-4" aria-hidden="true" /></span>
            </button>
            <button type="button" onClick={onStartNightQuiz} className="ael-tile min-h-[128px]">
              <span className="text-xs text-slate-500 dark:text-slate-400">کوییز شبانه</span>
              <strong className="text-lg text-slate-900 dark:text-white">۱۰ سؤال</strong>
              <span className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">تثبیت مباحث <Moon className="h-4 w-4" aria-hidden="true" /></span>
            </button>
          </div>

          <section className="space-y-2" aria-label="میانبرهای مطالعه و پیشرفت">
            <button type="button" onClick={() => onNavigateTab('subject_hub')} className="ael-row-card min-h-[68px]">
              <BookOpen className="ael-icon-chip" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-slate-500 dark:text-slate-400">درسنامه‌ها و کتاب‌های مرجع</span>
                <strong className="block truncate text-sm text-slate-900 dark:text-white">ادامهٔ مطالعهٔ درس‌به‌درس</strong>
              </span>
              <ChevronLeft className="h-5 w-5 text-slate-400" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => onNavigateTab('exams')} className="ael-row-card min-h-[68px]">
              <GraduationCap className="ael-icon-chip" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-slate-500 dark:text-slate-400">آزمون‌های سالانه</span>
                <strong className="block truncate text-sm text-slate-900 dark:text-white">آرشیو و دفتر خطا</strong>
              </span>
              <ChevronLeft className="h-5 w-5 text-slate-400" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setActiveSubTab('priorities')} className="ael-row-card min-h-[68px]">
              <TrendingUp className="ael-icon-chip" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-slate-500 dark:text-slate-400">پیشنهاد متناسب با نقاط ضعف</span>
                <strong className="block truncate text-sm text-slate-900 dark:text-white">اولویت‌های مطالعه</strong>
              </span>
              <ChevronLeft className="h-5 w-5 text-slate-400" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setActiveSubTab('velocity')} className="ael-row-card min-h-[68px]">
              <Activity className="ael-icon-chip" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-slate-500 dark:text-slate-400">شواهد واقعی یادگیری</span>
                <strong className="block truncate text-sm text-slate-900 dark:text-white">روند و سرعت پیشرفت</strong>
              </span>
              <ChevronLeft className="h-5 w-5 text-slate-400" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => setActiveSubTab('settings')} className="ael-row-card min-h-[68px]">
              <SlidersHorizontal className="ael-icon-chip" aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-xs text-slate-500 dark:text-slate-400">گرایش، زمان و نوع درس</span>
                <strong className="block truncate text-sm text-slate-900 dark:text-white">تنظیم مسیر مطالعه</strong>
              </span>
              <ChevronLeft className="h-5 w-5 text-slate-400" aria-hidden="true" />
            </button>
          </section>
        </div>
      )}

      {activeSubTab !== 'today' && (
      <>
      <div className="bento-card glass-panel p-2.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 w-full">
        <div className="tab-strip" role="tablist" aria-label="بخش‌های میز کار">
          {[
            {
              id: 'today' as DashboardSubTab,
              label: 'برنامهٔ امروز',
              short: 'امروز',
              icon: Sparkles,
              badge: `${queue.length} گام`,
            },
            {
              id: 'simulator' as DashboardSubTab,
              label: 'پیشرفت مباحث',
              short: 'مباحث',
              icon: Calculator,
              badge: `${overallMastery}٪`,
            },
            {
              id: 'velocity' as DashboardSubTab,
              label: 'روند و سرعت',
              short: 'روند',
              icon: Activity,
              badge: `${overallMastery}٪ تسلط`,
            },
            {
              id: 'priorities' as DashboardSubTab,
              label: 'اولویت‌ها',
              short: 'اولویت',
              icon: TrendingUp,
              badge: `${roiRankings.length} مبحث`,
            },
            {
              id: 'settings' as DashboardSubTab,
              label: 'تنظیمات',
              short: 'تنظیمات',
              icon: SlidersHorizontal,
              badge: BRANCH_LABELS[activeBranch].replace('مدیریت ', ''),
            },
          ].filter((tab) => !(hideTodayTab && tab.id === 'today')).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  tmaHaptic.selection();
                  setActiveSubTab(tab.id);
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-teal-700 text-white shadow-sm'
                    : 'glass-subcard text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.short}</span>
                <span
                  className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-md text-[10px] tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {tab.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* خلاصه وضعیت روزانه در سمت چپ نوار تب */}
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-400">
          <span className="glass-subcard px-3 py-1.5 font-bold text-slate-900 dark:text-white tabular-nums inline-flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-amber-500" />
            <span>
              {toFaDigits(stats.streakDays)} روز پیوسته · {toFaDigits(stats.xp)} XP
            </span>
          </span>
          {examDate && (
            <span className="glass-subcard px-3 py-1.5 font-bold inline-flex items-center gap-1.5 text-blue-700 dark:text-blue-300 tabular-nums">
              <CalendarClock className="w-3.5 h-3.5" />
              <span>{examCountdownLabel(examDate)}</span>
            </span>
          )}
          {examDate && onExamDateChange && (
            <span className="inline-flex items-center gap-1">
              <input
                type="date"
                value={editExamDate}
                onChange={(e) => setEditExamDate(e.target.value)}
                className="rounded-lg bg-white/10 dark:bg-white/10 border px-2 py-1 text-xs"
                dir="ltr"
                aria-label="تغییر تاریخ آزمون"
              />
              <button type="button" onClick={() => { onExamDateChange(editExamDate || null); }} className="px-2 py-1 rounded-lg border text-xs">ذخیره</button>
            </span>
          )}
          <span className="hidden sm:inline tabular-nums">
            هدف روزانه:{' '}
            <strong className="text-slate-900 dark:text-white">
              {activeHours} ساعت ({activeTargetQ} تست)
            </strong>
          </span>
          {shareToast && (
            <span className="text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{shareToast}</span>
            </span>
          )}
        </div>
      </div>

      {/* تب ۲: پیشرفت مباحث */}
      {/* =================================================================== */}
      {activeSubTab === 'simulator' && (
        <div className="bento-grid">
          <div className="bento-span-12">
            <KonkorScoreSimulatorCard
              nodes={nodes}
              nodeStates={nodeStates}
              stats={stats}
              onUpdateBranch={(b) => onUpdateStudyPreferences({ selectedMajorBranch: b })}
              onStartPracticeNode={onStartPracticeNode}
              onOpenLessonNode={onOpenLessonNode}
              onOpenPlacementModal={onOpenPlacementModal}
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* تب ۳: نمودار ۳۰ روزه پیشرفت تسلط و سرعت یادگیری (Recharts)          */}
      {/* =================================================================== */}
      {activeSubTab === 'velocity' && (
        <div className="bento-grid">
          <div className="bento-span-12">
            <MasteryVelocityChart
              nodes={nodes}
              nodeStates={nodeStates}
              stats={stats}
              onStartDailySession={onStartDailySession}
              onOpenPlacementModal={onOpenPlacementModal}
            />
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* تب ۴: اولویت‌های پیشنهادی امروز (ROI) و فصول پرتکرار ادوار کنکور */}
      {/* =================================================================== */}
      {activeSubTab === 'priorities' && (
        <div className="bento-grid">
          {/* ۱. کاشی بنتو اولویت‌های مطالعه امروز (ROI Planner - ۵ ستون) */}
          <div className="bento-span-5 bento-card glass-panel p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  اولویت‌های پیشنهادی امروز شما (بر اساس ضریب گرایش)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('lessons')}
                className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
              >
                همه درسنامه‌ها
              </button>
            </div>

            <div className="space-y-2.5">
              {roiRankings.slice(0, 6).map((item, idx) => (
                <div
                  key={item.node.id}
                  className="glass-subcard p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {idx + 1}. {item.node.topic}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
                      {item.node.course} · تسلط: {item.state.masteryScore}٪ ·{' '}
                      {item.examFrequencyInsight.appearanceCount} دوره کنکور
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenLessonNode(item.node.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-700/70 hover:bg-blue-600 text-slate-700 dark:text-slate-200 hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      درسنامه
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPracticeNode(item.node.id, 'practice')}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600/10 hover:bg-blue-600 text-blue-600 hover:text-white dark:text-blue-400 text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      تست
                    </button>
                  </div>
                </div>
              ))}
            </div>

          </div>

          {/* ۲. کاشی بنتو رادار فصول پرتکرار ادوار کنکور (۷ ستون) */}
          <div className="bento-span-7 bento-card glass-panel p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/60 dark:border-slate-800/80">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-amber-500" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  فصول پرتکرار ادوار کنکور سراسری (مستند به کتب مرجع)
                </h2>
              </div>

              <div className="flex flex-wrap gap-1">
                {(['common', 'business', 'industrial', 'technology'] as TrackId[]).map((t) => {
                  const isActive = stats.activeTracks.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => onToggleTrack(t)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-600/15 text-blue-700 dark:text-blue-300 font-bold'
                          : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                    >
                      {TRACK_LABELS[t].title.replace('گرایش ', '')}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {topMultiYearNodes.map((freq) => {
                const node = nodes.find((n) => n.id === freq.nodeId);
                const state = nodeStates[freq.nodeId];
                if (!node) return null;

                return (
                  <div
                    key={freq.nodeId}
                    className="glass-subcard bento-card-interactive p-3.5 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="text-amber-600 dark:text-amber-400 font-bold">
                          {freq.appearanceCount} دوره کنکور ({freq.yearsAppeared.slice(-4).join('، ')})
                        </span>
                        <span>تسلط: {state?.masteryScore ?? 0}٪</span>
                      </div>

                      <h3 className="text-xs font-bold text-slate-900 dark:text-white leading-6">
                        {node.course} — {node.topic}
                      </h3>

                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 leading-5">
                        منبع: {freq.sourceBookCitation}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => onOpenLessonNode(node.id)}
                        className="font-bold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>مطالعه درسنامه</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onStartPracticeNode(node.id, 'practice')}
                        className="px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-slate-700 hover:bg-blue-600 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
                      >
                        <Play className="w-3 h-3" />
                        <span>حل تست</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* تب ۳: تنظیمات مسیر مطالعه شخصی (۴ پرسش کلیدی) و ابزارهای جانبی */}
      {/* =================================================================== */}
      {activeSubTab === 'settings' && (
        <div className="bento-grid">
          <div className="bento-span-12 bento-card glass-panel p-5 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200/60 dark:border-slate-800/80">
              <div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                  شخصی‌سازی مسیر مطالعه (گرایش، ساعت مطالعه روزانه، نوع دروس و تعداد تست)
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  دروس ضریب صفر گرایش انتخابی شما به صورت خودکار حذف شده و صف مرور امروز بر اساس بودجه زمانی شما چیده می‌شود.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    tmaHaptic.impact('medium');
                    onOpenTelegramBotSimulator();
                  }}
                  className="glass-subcard px-3.5 py-2 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-sky-400"
                >
                  <Bot className="w-3.5 h-3.5 text-sky-500" />
                  <span>شبیه‌ساز ربات تلگرام</span>
                </button>

                <button
                  type="button"
                  onClick={handleShareTelegram}
                  className="glass-subcard px-3.5 py-2 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer hover:border-sky-400"
                >
                  <Share2 className="w-3.5 h-3.5 text-sky-500" />
                  <span>اشتراک کارنامه</span>
                </button>

                {!stats.isZeroStateNewUser && (
                  <button
                    type="button"
                    onClick={() => {
                      tmaHaptic.notify('warning');
                      onResetToZeroState();
                    }}
                    className="glass-subcard px-3 py-2 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-bold flex items-center gap-1 cursor-pointer"
                    title="ریست کامل به صفر"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>بازنشانی پیشرفت به صفر</span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              {/* ۱. انتخاب گرایش — سطح‌محور: دکتری انحصاری، ارشد چندانتخابی */}
              <div className="glass-subcard p-4 space-y-2.5">
                <label className="block font-bold text-slate-800 dark:text-slate-200">
                  ۱. مقطع و گرایش(های) هدف شما؟ — ارشد: چند انتخاب مجاز؛ دکتری: انحصاری
                </label>
                {/* دکتری تخصصی (انحصاری — همه گرایش‌ها زیر مجموعهٔ ۲۱۶۲) */}
                <button
                  type="button"
                  onClick={() => {
                    tmaHaptic.selection();
                    onUpdateStudyPreferences({ selectedMajorBranch: 'phd_all', selectedMajorBranches: [] });
                    void syncExamProfile({ level: 'phd', track: 'phd_all' });
                  }}
                  className={`w-full p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                    activeBranch === 'phd_all'
                      ? 'bg-blue-600 text-white border-blue-500 font-bold shadow-xs'
                      : 'bg-white/60 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  🎓 دکتری تخصصی مدیریت — مجموعهٔ ۲۱۶۲ (همه گرایش‌ها + پیش‌نیاز ارشد)
                </button>
                {/* ارشد — چندانتخابی */}
                <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 pt-1">
                  کارشناسی ارشد (کد ۱۱۴۲) — گرایش‌ها:
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    { id: 'business', label: 'بازرگانی (بازاریابی ضریب ۴)' },
                    { id: 'industrial', label: 'صنعتی (تحقیق در عملیات ضریب ۳)' },
                    { id: 'technology', label: 'تکنولوژی (تئوری و زبان ضریب ۳)' },
                    { id: 'public', label: 'دولتی (نظریه‌های دولتی و خط‌مشی ضریب ۴)' },
                    { id: 'financial', label: 'مالی (ریسک و سرمایه‌گذاری + بازارهای مالی)' },
                    { id: 'media', label: 'رسانه و اطلاعات (MIS + مدیریت دانش ضریب ۴)' },
                    { id: 'foresight', label: 'آینده‌پژوهی (نظریه‌ها و روش‌ها ضریب ۴)' },
                    { id: 'stpolicy', label: 'سیاست‌گذاری علم و فناوری (ضریب ۴)' },
                    { id: 'amad', label: 'آماد و پشتیبانی (رفتار سازمانی + استراتژیک)' },
                  ].map((b) => {
                    const bid = b.id as MajorExamBranch;
                    const active = selectedBranches.includes(bid) || (!selectedBranches.length && activeBranch === bid);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          tmaHaptic.selection();
                          const current: MajorExamBranch[] = (selectedBranches.length ? selectedBranches : [activeBranch as MajorExamBranch]).filter((x) => x !== 'phd_all');
                          const next = current.includes(bid)
                            ? current.filter((x) => x !== bid)
                            : [...current, bid];
                          const fallback = next.length ? next : [activeBranch as MajorExamBranch];
                          onUpdateStudyPreferences({
                            selectedMajorBranch: fallback[0],
                            selectedMajorBranches: next,
                          });
                          void syncExamProfile({ level: 'arshad', track: fallback[0] });
                        }}
                        className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                          active
                            ? 'bg-blue-600 text-white border-blue-500 font-bold shadow-xs'
                            : 'bg-white/60 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ۲. نوع دروس مورد علاقه */}
              <div className="glass-subcard p-4 space-y-2.5">
                <label className="block font-bold text-slate-800 dark:text-slate-200">
                  ۲. چه نوع دروسی را می‌خواهید بخوانید؟
                </label>
                <div className="grid grid-cols-1 gap-1.5">
                  {[
                    { id: 'all', label: 'ترکیبی همه دروس (تئوری + کمی + زبان)' },
                    { id: 'conceptual', label: 'دروس مفهومی و حفظی (تئوری، بازاریابی، اسلام)' },
                    { id: 'quantitative', label: 'دروس کمی و محاسباتی (OR، آمار، اقتصاد، تولید)' },
                    { id: 'language', label: 'زبان عمومی و تخصصی انگلیسی (ضریب ۳)' },
                  ].map((cat) => {
                    const active = activeCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          tmaHaptic.selection();
                          onUpdateStudyPreferences({
                            preferredCourseCategory: cat.id as StudyCourseCategory,
                          });
                        }}
                        className={`p-2.5 rounded-xl border text-right transition-all cursor-pointer ${
                          active
                            ? 'bg-emerald-600 text-white border-emerald-500 font-bold shadow-xs'
                            : 'bg-white/60 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ۳. ساعت مطالعه روزانه */}
              <div className="glass-subcard p-4 space-y-2.5">
                <label className="block font-bold text-slate-800 dark:text-slate-200">
                  ۳. روزی چند ساعت می‌خواهید درس بخوانید؟
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[1, 2, 3, 4, 6, 8].map((hrs) => {
                    const active = activeHours === hrs;
                    return (
                      <button
                        key={hrs}
                        type="button"
                        onClick={() => {
                          tmaHaptic.selection();
                          onUpdateStudyPreferences({ dailyStudyHours: hrs });
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-center transition-all cursor-pointer tabular-nums ${
                          active
                            ? 'bg-blue-600 text-white border-blue-500 font-bold shadow-xs'
                            : 'bg-white/60 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                        }`}
                      >
                        {hrs} ساعت در روز
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* ۴. تعداد تست هدف در روز */}
              <div className="glass-subcard p-4 space-y-2.5">
                <label className="block font-bold text-slate-800 dark:text-slate-200">
                  ۴. روزی چند تست می‌خواهید بزنید؟
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[5, 10, 15, 20, 30, 50].map((qTarget) => {
                    const active = activeTargetQ === qTarget;
                    return (
                      <button
                        key={qTarget}
                        type="button"
                        onClick={() => {
                          tmaHaptic.selection();
                          onUpdateStudyPreferences({ dailyTargetQuestions: qTarget });
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-center transition-all cursor-pointer tabular-nums ${
                          active
                            ? 'bg-amber-500 text-slate-950 border-amber-500 font-bold shadow-xs'
                            : 'bg-white/60 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-amber-400'
                        }`}
                      >
                        {qTarget} تست در روز
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  );
};
