import React, { useState, useMemo, useEffect } from 'react';
import { gradeAnswerOnServer } from '../lib/serverGrading';
import { SectionHeader } from './ui';
import {
  YEARLY_KONKOR_BOOKLETS,
  MASTER_YEARLY_KONKOR_QUESTIONS,
  KONKOR_COURSE_SECTIONS,
  KonkorCourseSectionId,
  YearlyKonkorQuestion,
} from '../data/yearlyKonkorExams';
import { KnowledgeNode, InteractiveLesson } from '../data/konkorData';
import { MajorExamBranch } from '../engine/aelEngine';
import { MathText } from './MathText';
import { ContentReportButton } from './ContentReportButton';
import { TopicDiagramVisualizer } from './TopicDiagramVisualizer';
import { queueMistakeReview } from '../utils/mistakeReview';
import { TourismYearlyExamView } from './TourismYearlyExamView';
import type { MistakeErrorType } from '../utils/mistakeNotebook';
import { toFaDigits } from '../utils/persianDigits';
import { AnswerSheet } from './AnswerSheet';
import { isFlagEnabled } from '../lib/flags';
import { isSectionAllowedBySubjects, getUncoveredSubjectsForSections } from '../lib/subjectFilter';
import { PRACTICE_MODE_LABELS, practiceModeFromView } from '../lib/practiceModes';
import {
  EXAM_SESSION_STATUS_LABELS,
  fetchExamSessionHistory,
  loadExamSession,
  type ExamSessionSummary,
} from '../lib/examSessions';
import {
  FileText,
  Play,
  Pause,
  CheckCircle2,
  XCircle,
  BookOpen,
  Award,
  Clock,
  Sparkles,
  AlertTriangle,
  Eye,
  RotateCcw,
  Layers,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
} from 'lucide-react';

interface YearlyKonkorExamViewProps {
  nodes: KnowledgeNode[];
  lessons: Record<string, InteractiveLesson>;
  initialYear?: number;
  selectedBranch: MajorExamBranch;
  selectedSubjectIds?: string[];
  onChangeBranch: (branch: MajorExamBranch) => void;
  onStartYearAdaptiveSession: (year: number, sectionId: KonkorCourseSectionId | 'all') => void;
  onRecordQuestionAttempt?: (question: YearlyKonkorQuestion, selectedOption: number) => void;
  onRecordMistakeReason?: (questionId: string, errorType: MistakeErrorType) => void;
  onOpenLessonNode: (nodeId: string) => void;
}

export const YearlyKonkorExamView: React.FC<YearlyKonkorExamViewProps> = ({
  nodes,
  lessons,
  initialYear = 1405,
  selectedBranch,
  selectedSubjectIds = [],
  onChangeBranch,
  onStartYearAdaptiveSession,
  onRecordQuestionAttempt,
  onRecordMistakeReason,
  onOpenLessonNode,
}) => {
  const [stage, setStage] = useState<'courses' | 'years' | 'session'>('courses');
  const [selectedYear, setSelectedYear] = useState<number>(initialYear);
  const [selectedYears, setSelectedYears] = useState<number[]>([initialYear]);
  const [selectedSection, setSelectedSection] = useState<KonkorCourseSectionId | 'all'>('all');
  const [viewMode, setViewMode] = useState<'simulator' | 'descriptive' | 'pdf_split'>('simulator');
  const [userAnswers, setUserAnswers] = useState<Record<string, number | null>>({});
  const [revealedQuestions, setRevealedQuestions] = useState<Record<string, boolean>>({});
  const [gradingStatus, setGradingStatus] = useState<Record<string, 'pending' | 'graded' | 'failed'>>({});
  const [activeQuestionIndex, setActiveQuestionIndex] = useState<number>(0);
  const [showBudgetTable, setShowBudgetTable] = useState<boolean>(false);
  const [questionReveals, setQuestionReveals] = useState<Record<string, { correctOption: number; acceptedCorrectOptions?: number[]; explanation: string; trapNote: string }>>({});
  const [gradingNotice, setGradingNotice] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [mistakeReasonSaved, setMistakeReasonSaved] = useState<MistakeErrorType | null>(null);
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<string, boolean>>({});
  const answerSheetEnabled = isFlagEnabled('ia.answer_sheet');
  const practiceMode = practiceModeFromView(viewMode);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<ExamSessionSummary[] | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);

  const refreshHistory = async () => {
    setHistoryBusy(true);
    const sessions = await fetchExamSessionHistory();
    setHistory(sessions);
    setHistoryBusy(false);
  };

  const resumeSession = async (sessionId: string) => {
    setHistoryBusy(true);
    const loaded = await loadExamSession(sessionId);
    if (loaded) {
      setSelectedYear(loaded.examYear);
      setSelectedYears([loaded.examYear]);
      setSelectedSection('all');
      setStage('session');
      setUserAnswers((prev) => ({ ...prev, ...loaded.answers }));
      setViewMode('simulator');
      const resumedQuestions = MASTER_YEARLY_KONKOR_QUESTIONS.filter(
        (question) => question.examYear === loaded.examYear && !question.isQuarantinedProof,
      ).sort((a, b) => a.bookletQuestionNumber - b.bookletQuestionNumber);
      const firstOpen = resumedQuestions.findIndex(
        (question) => loaded.answers[question.id] === undefined,
      );
      setActiveQuestionIndex(firstOpen >= 0 ? firstOpen : 0);
    }
    setHistoryBusy(false);
  };

  // تایمر شبیه‌ساز جلسه کنکور
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  // زمان رسمی دفترچه از دادهٔ canonical خوانده می‌شود؛ تخمین «۸۰ ثانیه برای هر سؤال» حذف شد.
  const [remainingSeconds, setRemainingSeconds] = useState<number>(150 * 60);

  useEffect(() => {
    if (initialYear) {
      setSelectedYear(initialYear);
      setSelectedYears([initialYear]);
      setActiveQuestionIndex(0);
    }
  }, [initialYear]);

  // اگر کاربر دروس انتخابی را تغییر داد و درس فعلی دیگر مجاز نبود، برگرد به فهرست درس‌ها
  useEffect(() => {
    if (selectedSubjectIds.length === 0 && stage !== 'courses') {
      setSelectedSection('all');
      setStage('courses');
      return;
    }
    if (
      selectedSection !== 'all' &&
      !isSectionAllowedBySubjects(selectedSection, selectedSubjectIds)
    ) {
      setSelectedSection('all');
      setStage('courses');
    }
  }, [selectedSubjectIds, selectedSection, stage]);

  const currentBooklet = useMemo(
    () =>
      YEARLY_KONKOR_BOOKLETS.find((b) => b.year === selectedYear) ??
      YEARLY_KONKOR_BOOKLETS[0],
    [selectedYear]
  );

  useEffect(() => {
    setMistakeReasonSaved(null);
    setReviewNotice(null);
  }, [activeQuestionIndex, selectedYear]);

  useEffect(() => {
    setIsTimerRunning(false);
    // زمان رسمی همان سال؛ اگر بانک ناقص باشد، برچسب «پوشش جزئی» این را صریح می‌گوید.
    setRemainingSeconds(Math.max(5 * 60, currentBooklet.durationMinutes * 60));
  }, [currentBooklet, selectedYear]);

  useEffect(() => {
    if (!isTimerRunning) return;
    const interval = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [isTimerRunning]);

  // سؤالات سال انتخابی به ترتیب دقیق شماره سؤال در دفترچه کنکور (فیلترشده به دروس انتخابی کاربر)
  const yearQuestions = useMemo(() => {
    return MASTER_YEARLY_KONKOR_QUESTIONS.filter((q) => {
      if (typeof q.examYear !== 'number' || !selectedYears.includes(q.examYear)) return false;
      if (!isSectionAllowedBySubjects(q.courseSectionId, selectedSubjectIds)) return false;
      if (selectedSection !== 'all' && q.courseSectionId !== selectedSection) return false;
      return true;
    }).sort(
      (a, b) => (b.examYear ?? 0) - (a.examYear ?? 0) || a.bookletQuestionNumber - b.bookletQuestionNumber
    );
  }, [selectedYears, selectedSection, selectedSubjectIds]);

  // تعداد سؤالات موجود در بانک تشریحی برای هر سال (فقط دروس انتخابی)
  const questionsPerYear = useMemo(() => {
    const map: Record<number, number> = {};
    for (const q of MASTER_YEARLY_KONKOR_QUESTIONS) {
      if (q.isQuarantinedProof || typeof q.examYear !== 'number') continue;
      if (!isSectionAllowedBySubjects(q.courseSectionId, selectedSubjectIds)) continue;
      map[q.examYear] = (map[q.examYear] ?? 0) + 1;
    }
    return map;
  }, [selectedSubjectIds]);

  // تمام سؤالات سال انتخابی در دروس مجاز کاربر
  const allQuestionsOfSelectedYear = useMemo(() => {
    return MASTER_YEARLY_KONKOR_QUESTIONS.filter(
      (q) =>
        typeof q.examYear === 'number' &&
        selectedYears.includes(q.examYear) &&
        !q.isQuarantinedProof &&
        isSectionAllowedBySubjects(q.courseSectionId, selectedSubjectIds)
    ).sort(
      (a, b) => (b.examYear ?? 0) - (a.examYear ?? 0) || a.bookletQuestionNumber - b.bookletQuestionNumber
    );
  }, [selectedYears, selectedSubjectIds]);

  // محاسبه کارنامه زنده کنکور برای سال انتخابی (با نمره منفی ۳ به ۱ و ضرایب گرایش)
  const yearsLabel =
    selectedYears.length > 1
      ? selectedYears.map((year) => toFaDigits(year)).join('، ')
      : toFaDigits(selectedYear);
  const activeCourseTitle =
    KONKOR_COURSE_SECTIONS.find((section) => section.id === selectedSection)?.title ?? 'همهٔ درس‌ها';

  const examScoreReport = useMemo(() => {
    let totalAnswered = 0;
    let totalCorrect = 0;
    let totalWrong = 0;

    const sectionStats: Record<
      KonkorCourseSectionId,
      {
        title: string;
        coeff: number;
        total: number;
        answered: number;
        correct: number;
        wrong: number;
        rawPercent: number;
      }
    > = {} as any;

    for (const sec of KONKOR_COURSE_SECTIONS) {
      const rangeInfo = currentBooklet.subjectRanges.find((r) => r.sectionId === sec.id);
      const coeff =
        selectedBranch === 'business'
          ? rangeInfo?.coeffBusiness ?? 2
          : selectedBranch === 'industrial'
          ? rangeInfo?.coeffIndustrial ?? 2
          : rangeInfo?.coeffTechnology ?? 2;

      const secQuestions = allQuestionsOfSelectedYear.filter(
        (q) => q.courseSectionId === sec.id
      );
      let c = 0;
      let w = 0;
      for (const q of secQuestions) {
        const ans = userAnswers[q.id];
        // R-036: صحت فقط با نتیجهٔ سمت سرور (reveal) محاسبه می‌شود — نه کلید محلی
        const reveal = questionReveals[q.id];
        if (ans !== undefined && ans !== null && reveal) {
          const accepted = reveal.acceptedCorrectOptions ?? [reveal.correctOption];
          if (accepted.includes(ans)) c++;
          else w++;
        }
      }
      const totalQ = secQuestions.length;
      const netPercent =
        totalQ > 0 ? Math.max(-33.3, ((c * 3 - w) / (totalQ * 3)) * 100) : 0;

      sectionStats[sec.id] = {
        title: sec.title,
        coeff,
        total: totalQ,
        answered: c + w,
        correct: c,
        wrong: w,
        rawPercent: Number(netPercent.toFixed(1)),
      };

      totalAnswered += c + w;
      totalCorrect += c;
      totalWrong += w;
    }

    let weightedSum = 0;
    let coeffSum = 0;
    Object.values(sectionStats).forEach((st) => {
      if (st.coeff > 0 && st.total > 0) {
        weightedSum += st.rawPercent * st.coeff;
        coeffSum += st.coeff;
      }
    });

    const weightedAveragePercent =
      coeffSum > 0 ? Number((weightedSum / coeffSum).toFixed(1)) : 0;

    return {
      totalQuestions: allQuestionsOfSelectedYear.length,
      totalAnswered,
      totalCorrect,
      totalWrong,
      weightedAveragePercent,
      sectionStats,
    };
  }, [allQuestionsOfSelectedYear, currentBooklet, selectedBranch, userAnswers, questionReveals]);

  const handleSelectOption = (q: YearlyKonkorQuestion, optIdx: number) => {
    const status = gradingStatus[q.id];
    // جلوگیری از درخواست هم‌زمان / دوبارکلیک روی همان سؤال در حال ارزیابی
    if (status === 'pending') return;
    const alreadyGraded = status === 'graded' || !!questionReveals[q.id];
    setUserAnswers((prev) => ({
      ...prev,
      [q.id]: optIdx,
    }));
    // R-036 / Server-authoritative: پاسخ صحیح و توضیح تشریحی فقط پس از تأیید
    // واقعی سرور نمایش داده می‌شوند؛ پیش از آن هیچ reveal یا پیام «ثبت شد» نشان نده.
    if (!alreadyGraded) {
      setGradingStatus((prev) => ({ ...prev, [q.id]: 'pending' }));
      setGradingNotice('در حال ارسال و بررسی پاسخ توسط سرور…');
      setReviewNotice(null);
      void (async () => {
        try {
          const reveal = await gradeAnswerOnServer(q.id, optIdx);
          setQuestionReveals((prev) => ({
            ...prev,
            [q.id]: { correctOption: reveal.correctOption, acceptedCorrectOptions: reveal.acceptedCorrectOptions, explanation: reveal.explanation, trapNote: reveal.trapNote },
          }));
          setGradingStatus((prev) => ({ ...prev, [q.id]: 'graded' }));
          setRevealedQuestions((prev) => ({ ...prev, [q.id]: true }));
          setGradingNotice(null);
          if (onRecordQuestionAttempt) {
            onRecordQuestionAttempt(q, optIdx);
          }
          if (!(reveal.acceptedCorrectOptions ?? [reveal.correctOption]).includes(optIdx)) {
            const outcome = queueMistakeReview(q, optIdx, reveal);
            if (outcome.queued) {
              setReviewNotice(
                outcome.created
                  ? 'این پرسش به کارت‌های مرور اضافه شد و در جلسهٔ بعدی مرور دیده می‌شود.'
                  : 'کارت این پرسش از قبل بود؛ برای مرور بعدی دوباره در صف قرار گرفت.',
              );
            }
          }
        } catch {
          setGradingStatus((prev) => ({ ...prev, [q.id]: 'failed' }));
          setRevealedQuestions((prev) => ({ ...prev, [q.id]: false }));
          setGradingNotice('اتصال قطع شد؛ این پاسخ هنوز ثبت نشده است. اینترنت را بررسی کن و دوباره تلاش کن.');
        }
      })();
    }
  };

  const handleClearOption = (qId: string) => {
    setUserAnswers((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
  };

  const handleResetYearExam = () => {
    const nextAnswers = { ...userAnswers };
    const nextRevealed = { ...revealedQuestions };
    const nextServerReveals = { ...questionReveals };
    for (const q of allQuestionsOfSelectedYear) {
      delete nextAnswers[q.id];
      delete nextRevealed[q.id];
      delete nextServerReveals[q.id];
    }
    setUserAnswers(nextAnswers);
    setRevealedQuestions(nextRevealed);
    setQuestionReveals(nextServerReveals);
    setGradingNotice(null);
    setReviewNotice(null);
    setActiveQuestionIndex(0);
    setIsTimerRunning(false);
    setRemainingSeconds(Math.max(5 * 60, currentBooklet.durationMinutes * 60));
  };

  const handleViewYearBookletSummary = () => {
    setViewMode('descriptive');
  };

  const currentQuestion = yearQuestions[activeQuestionIndex] ?? yearQuestions[0];

  const formatTimer = (sec: number) => {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (String(selectedBranch) === 'phd_tourism_management') {
    return <TourismYearlyExamView selectedSubjectIds={selectedSubjectIds} initialYear={initialYear} />;
  }

  if (selectedBranch === 'phd_all') {
    return (
      <section className="bento-card glass-panel p-5 space-y-3">
        <p>محاسبهٔ درصد آزمون دکتری پس از تأیید دفترچه، مواد و ضرایب رسمی فعال می‌شود.</p>
        <button type="button" onClick={() => onChangeBranch('business')}>مشاهدهٔ تمرین دفترچه‌های ارشد مدیریت</button>
      </section>
    );
  }

  /* صفحهٔ یکم: انتخاب درس */
  if (stage === 'courses') {
    const courseIds = Array.from(
      new Set(
        MASTER_YEARLY_KONKOR_QUESTIONS.filter((question) => !question.isQuarantinedProof).map(
          (question) => question.courseSectionId
        )
      )
    );
    const courseSections =
      selectedSubjectIds.length === 0
        ? []
        : KONKOR_COURSE_SECTIONS.filter(
            (section) =>
              courseIds.includes(section.id) &&
              isSectionAllowedBySubjects(section.id, selectedSubjectIds)
          );
    const uncoveredSubjects = getUncoveredSubjectsForSections(selectedSubjectIds, courseIds);
    return (
      <div className="space-y-4 pb-20">
        <SectionHeader title="کنکورهای سالانه" accent="var(--ael-accent-blue)" />
        <p className="text-xs leading-6 text-[var(--text-2)]">
          فقط درس‌هایی که انتخاب کرده‌اید نمایش داده می‌شوند. روی هر درس بزنید تا سال‌ها و تست‌ها باز شوند.
        </p>
        {courseSections.length === 0 ? (
          <div className="glass p-6 text-center space-y-2">
            <div className="text-sm font-bold text-[var(--text)]">
              {selectedSubjectIds.length === 0
                ? 'هنوز درسی انتخاب نشده است'
                : 'برای درس‌های انتخابی شما کنکور سالانه‌ای ثبت نشده است'}
            </div>
            <p className="text-xs leading-6 text-[var(--text-2)]">
              {selectedSubjectIds.length === 0
                ? 'برای دیدن کنکورهای سالانه، از بخش تنظیمات (بالای صفحه) درس‌های خود را انتخاب کنید.'
                : 'در بانک فعلی برای این درس‌ها دفترچهٔ آزمون سالانه‌ای موجود نیست. از بخش تنظیمات می‌توانید درس‌های دیگری هم انتخاب کنید.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {courseSections.map((section) => {
              const count = MASTER_YEARLY_KONKOR_QUESTIONS.filter(
                (question) =>
                  !question.isQuarantinedProof && question.courseSectionId === section.id
              ).length;
              return (
                <button
                  key={section.id}
                  type="button"
                  data-subject={section.id}
                  onClick={() => {
                    setSelectedSection(section.id);
                    setSelectedYears((previous) => (previous.length > 0 ? previous : [selectedYear]));
                    setStage('years');
                  }}
                  className="glass subject-spine group p-4 text-right transition-transform active:scale-[0.985]"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="min-w-0">
                      <span className="block text-[11px] font-bold text-[color:var(--subject-text)]">
                        درس کنکوری
                      </span>
                      <span className="mt-0.5 block text-sm font-bold leading-6 text-[var(--text)]">
                        {section.title}
                      </span>
                      <span className="mt-1 block text-xs tabular-nums text-[var(--text-2)]">
                        {toFaDigits(count)} تست از ۱۵ سال
                      </span>
                    </span>
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--subject-soft)] text-[color:var(--subject-text)] transition-transform group-hover:-translate-x-0.5 motion-reduce:group-hover:translate-x-0">
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {selectedSubjectIds.length > 0 && uncoveredSubjects.length > 0 && (
          <div className="glass p-3.5 text-xs leading-6 text-[var(--text-2)]">
            برای این درس‌های انتخابی در بانک فعلی دفترچهٔ آزمون سالانه ثبت نشده است:{' '}
            <span className="font-bold text-[var(--text)]">{uncoveredSubjects.join('، ')}</span>
          </div>
        )}
      </div>
    );
  }

  /* صفحهٔ دوم: انتخاب یک یا چند سال برای همان درس */
  if (stage === 'years') {
    const sectionTitle =
      KONKOR_COURSE_SECTIONS.find((section) => section.id === selectedSection)?.title ?? 'همهٔ درس‌ها';
    const toggleYear = (year: number) =>
      setSelectedYears((previous) =>
        previous.includes(year)
          ? previous.filter((item) => item !== year)
          : [...previous, year].sort((a, b) => b - a)
      );
    return (
      <div className="space-y-4 pb-20">
        <SectionHeader title={sectionTitle} accent="var(--ael-accent-blue)" />
        <button
          type="button"
          onClick={() => setStage('courses')}
          className="min-h-[44px] text-xs font-bold text-[var(--brand)] cursor-pointer"
        >
          انتخاب درس دیگر
        </button>
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">
          یک یا چند سال را انتخاب کن؛ تست‌ها به ترتیب سال و شمارهٔ دفترچه می‌آیند.
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {YEARLY_KONKOR_BOOKLETS.map((booklet) => {
            const isSelected = selectedYears.includes(booklet.year);
            const count = MASTER_YEARLY_KONKOR_QUESTIONS.filter(
              (question) =>
                !question.isQuarantinedProof &&
                question.examYear === booklet.year &&
                (selectedSection === 'all' || question.courseSectionId === selectedSection)
            ).length;
            return (
              <button
                key={booklet.year}
                type="button"
                aria-pressed={isSelected}
                onClick={() => toggleYear(booklet.year)}
                className={`min-h-[84px] rounded-[20px] p-3.5 text-right transition-all cursor-pointer active:scale-[0.98] ${
                  isSelected
                    ? 'glass bg-[var(--brand-soft)] text-[var(--text)] ring-2 ring-[var(--brand)]'
                    : 'glass text-[var(--text)]'
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-base font-extrabold tabular-nums">{toFaDigits(booklet.year)}</span>
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 items-center justify-center rounded-full border text-[10px] font-bold ${
                      isSelected
                        ? 'border-[var(--brand)] bg-[var(--brand)] text-[var(--brand-ink)]'
                        : 'border-[var(--border-strong)] text-transparent'
                    }`}
                  >
                    {isSelected ? '✓' : ''}
                  </span>
                </span>
                <span
                  className={`mt-1 block text-[11px] tabular-nums ${
                    isSelected ? 'font-semibold text-[var(--brand)]' : 'text-[var(--text-2)]'
                  }`}
                >
                  {toFaDigits(count)} تست
                </span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          disabled={selectedYears.length === 0}
          onClick={() => {
            setViewMode('simulator');
            setActiveQuestionIndex(0);
            setStage('session');
          }}
          className="cta disabled:cursor-not-allowed disabled:opacity-50"
        >
          {selectedYears.length > 0
            ? `شروع با ${toFaDigits(selectedYears.length)} سال`
            : 'یک سال را انتخاب کن'}
        </button>
        <p className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
          تعداد تست‌ها بر اساس بانک تشریحی همین درس در سال‌های انتخاب‌شده است.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-20">
      <SectionHeader title="جلسهٔ آزمون" accent="var(--ael-accent-blue)" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setStage('years')}
            className="min-h-[44px] text-xs font-bold text-[var(--brand)] cursor-pointer"
          >
            بازگشت به انتخاب سال‌ها
          </button>
          <span className="rounded-full bg-[var(--subject-soft)] px-2.5 py-1 text-[11px] font-bold text-[color:var(--subject-text)]">
            {activeCourseTitle} · {yearsLabel}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs tabular-nums text-slate-600 dark:text-slate-300" dir="ltr">
            {String(Math.floor(remainingSeconds / 60)).padStart(2, '0')}:
            {String(remainingSeconds % 60).padStart(2, '0')}
          </span>
          <button
            type="button"
            onClick={() => setIsTimerRunning((running) => !running)}
            className="cta-secondary min-h-[44px] px-3.5 text-xs font-bold"
          >
            {isTimerRunning ? 'توقف تایمر' : 'شروع تایمر'}
          </button>
        </div>
      </div>
      <div className="glass p-3.5 space-y-2">
        <button
          type="button"
          onClick={() => {
            const next = !historyOpen;
            setHistoryOpen(next);
            if (next && history === null && !historyBusy) void refreshHistory();
          }}
          className="min-h-[44px] w-full flex items-center justify-between gap-2 text-xs font-bold text-[var(--text)] cursor-pointer"
        >
          <span>تاریخچهٔ آزمون‌های من</span>
          {historyOpen ? (
            <ChevronUp className="w-4 h-4 text-[var(--text-2)]" aria-hidden="true" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[var(--text-2)]" aria-hidden="true" />
          )}
        </button>
        {historyOpen && (
          <div className="space-y-2">
            {historyBusy && history === null ? (
              <div className="text-xs text-[var(--text-2)]">در حال بارگذاری…</div>
            ) : history && history.length > 0 ? (
              history.map((session) => (
                <div
                  key={session.id}
                  className="glass-subcard flex flex-wrap items-center justify-between gap-2 p-2.5 text-xs"
                >
                  <span className="text-[var(--text)]">
                    کنکور {toFaDigits(session.examYear)} ·{' '}
                    {EXAM_SESSION_STATUS_LABELS[session.status] ?? session.status}
                  </span>
                  {session.resumable && (
                    <button
                      type="button"
                      onClick={() => void resumeSession(session.id)}
                      disabled={historyBusy}
                      className="cta-secondary min-h-[44px] px-3 text-xs font-bold"
                    >
                      ادامهٔ جلسه
                    </button>
                  )}
                </div>
              ))
            ) : (
              <div className="text-xs leading-6 text-[var(--text-2)]">
                هنوز جلسهٔ ذخیره‌شده‌ای وجود ندارد. جلسه‌های شبیه‌سازی‌شده از بخش آزمون‌ساز اینجا نمایش داده می‌شوند.
              </div>
            )}
          </div>
        )}
      </div>
      {gradingNotice && (
        <div className="glass p-3.5 text-xs text-[var(--attention)] ring-1 ring-[var(--attention-border)]">
          {gradingNotice}
        </div>
      )}
      {/* نوار خلاصه کارنامه زنده */}
      <div className="glass px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          <span className="text-slate-600 dark:text-slate-400">
            پاسخ‌برگ {yearsLabel}:{' '}
            <strong className="text-slate-900 dark:text-white">
              {examScoreReport.totalAnswered} از {yearQuestions.length}
            </strong>
          </span>
          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
            {examScoreReport.totalCorrect} صحیح
          </span>
          <span className="text-rose-600 dark:text-rose-400 font-bold">
            {examScoreReport.totalWrong} غلط
          </span>
          <span className="font-bold text-[var(--brand)]">
            میانگین وزنی: {examScoreReport.weightedAveragePercent}٪
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {examScoreReport.totalAnswered > 0 && (
            <button
              type="button"
              onClick={handleResetYearExam}
              className="px-2.5 py-1 rounded-[var(--card-radius-xs)] text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>پاک کردن پاسخ‌برگ</span>
            </button>
          )}
        </div>
      </div>

      {viewMode === 'simulator' && answerSheetEnabled && yearQuestions.length > 0 && (
        <details className="glass p-3.5">
          <summary className="min-h-[44px] flex items-center cursor-pointer text-xs font-bold text-[var(--text)]">
            پاسخ‌برگ کنکور {toFaDigits(selectedYear)} ·{' '}
            {toFaDigits(Object.values(userAnswers).filter((answer) => answer !== null && answer !== undefined).length)} از{' '}
            {toFaDigits(yearQuestions.length)} پاسخ‌داده
          </summary>
          <div className="pt-3">
        <AnswerSheet
          title={`پاسخ‌برگ کنکور ${toFaDigits(selectedYear)}`}
          questions={yearQuestions.map((question) => ({
            id: question.id,
            number: question.bookletQuestionNumber,
          }))}
          answers={userAnswers}
          flags={flaggedQuestions}
          activeIndex={activeQuestionIndex}
          onSelect={setActiveQuestionIndex}
          onToggleFlag={(questionId) =>
            setFlaggedQuestions((prev) => ({ ...prev, [questionId]: !prev[questionId] }))
          }
          revealed={Object.fromEntries(Object.keys(questionReveals).map((id) => [id, true]))}
          correctOptions={Object.fromEntries(
            Object.entries(questionReveals).map(([id, reveal]) => [
              id,
              (reveal.acceptedCorrectOptions ?? [reveal.correctOption])[0] ?? null,
            ]),
          )}
        />
          </div>
        </details>
      )}

      {/* ۲. حالت اول: شبیه‌ساز تعاملی گام‌به‌گام به ترتیب شماره دفترچه */}
      {viewMode === 'simulator' && currentQuestion && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* ناوبری قدیمی فقط وقتی پاسخ‌برگ تازه خاموش است؛ دو پاسخ‌برگ هم‌زمان نشان داده نمی‌شود. */}
          {!answerSheetEnabled && (
          <div className="lg:col-span-4 panel p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                پاسخ‌برگ کنکور {yearsLabel} (به ترتیب دفترچه)
              </h3>
              <span className="text-[11px] text-slate-500 tabular-nums">
                {yearQuestions.length} سؤال
              </span>
            </div>

            <div className="space-y-1.5 max-h-[480px] overflow-y-auto pl-1">
              {yearQuestions.map((q, idx) => {
                const ans = userAnswers[q.id];
                const isAnswered = ans !== undefined && ans !== null;
                const navReveal = questionReveals[q.id];
                const isCorrect = isAnswered && !!navReveal && (navReveal.acceptedCorrectOptions ?? [navReveal.correctOption]).includes(ans);
                const isActive = idx === activeQuestionIndex;

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveQuestionIndex(idx)}
                    className={`w-full p-2.5 rounded-[var(--card-radius-sm)] border text-right transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      isActive
                        ? 'bg-[var(--brand-soft)] border-[var(--brand-border)] text-[var(--text)] font-bold'
                        : isAnswered
                        ? isCorrect
                          ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-900 dark:text-emerald-200'
                          : 'bg-rose-500/10 border-rose-500/40 text-rose-900 dark:text-rose-200'
                        : 'bg-[var(--paper)] border-[var(--card-outline)] text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="px-2 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 text-[11px] font-mono font-bold tabular-nums shrink-0">
                        سؤال {q.bookletQuestionNumber}
                      </span>
                      <span className="text-xs truncate">{q.courseSectionTitle}</span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isAnswered ? (
                        isCorrect ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                        ) : (
                          <XCircle className="w-4 h-4 text-rose-500" />
                        )
                      ) : (
                        <span className="text-[10px] text-slate-400">نزده</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          )}

          {/* ستون سمت چپ: کارت سؤال فعال + منبع دقیق طرح سؤال + پاسخ تشریحی کامل */}
          <div className={`${answerSheetEnabled ? 'lg:col-span-12' : 'lg:col-span-8'} glass p-5 sm:p-6 space-y-5`}>
            {/* نوار شناسنامه سؤال در دفترچه */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-[var(--border)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-xs font-bold tabular-nums">
                  سؤال شماره {currentQuestion.bookletQuestionNumber} دفترچه {currentQuestion.examYear}
                </span>
                <span
                  className={`chip ${
                    currentQuestion.examLevel === 'دکتری'
                      ? 'text-[var(--brand)]'
                      : 'text-[var(--success)]'
                  }`}
                >
                  {currentQuestion.examLevel === 'دکتری' ? 'کنکور دکتری تخصصی' : 'کنکور کارشناسی ارشد'}
                </span>
                <span className="chip text-[var(--text)]">
                  {currentQuestion.courseSectionTitle}
                </span>
              </div>
            </div>

            {/* کادر مشخص‌کننده اینکه این سؤال کنکور دقیقاً از کجا طراحی شده است */}
            <div className="glass-subcard p-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="text-[var(--text-2)] leading-6">
                <strong className="text-[var(--brand)] inline-flex items-center gap-1 ml-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>منبع طرح سؤال:</span>
                </strong>
                {currentQuestion.designedFromTextbook}
              </div>
              <span className="text-[11px] text-[var(--text-3)]">
                {currentQuestion.sourceReference}
              </span>
            </div>

            {/* صورت سؤال */}
            <div className="text-base font-medium text-[var(--text)] leading-8">
              <MathText text={currentQuestion.text} />
            </div>

            {/* گزینه‌های چهارگانه */}
            <div className="space-y-2.5">
              {currentQuestion.options.map((opt, optIdx) => {
                const selectedOpt = userAnswers[currentQuestion.id];
                const isRevealed = !!revealedQuestions[currentQuestion.id];
                const isSelected = selectedOpt === optIdx;
                const currentReveal = questionReveals[currentQuestion.id];
                const isCorrect = !!currentReveal && (currentReveal.acceptedCorrectOptions ?? [currentReveal.correctOption]).includes(optIdx);

                let style =
                  'glass-subcard hover:border-[var(--brand-border)] text-[var(--text)]';
                if (isRevealed) {
                  if (isCorrect) {
                    style =
                      'glass bg-[var(--success-soft)] ring-1 ring-[var(--success)] text-[var(--text)] font-bold';
                  } else if (isSelected && !isCorrect) {
                    style =
                      'glass bg-[var(--danger-soft)] ring-1 ring-[var(--danger)] text-[var(--text)]';
                  }
                }

                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() => handleSelectOption(currentQuestion, optIdx)}
                    className={`w-full text-right p-4 rounded-2xl text-sm leading-7 transition-all flex items-start justify-between gap-3 cursor-pointer active:scale-[0.99] ${style}`}
                  >
                    <div className="flex items-start gap-3">
                      <span className="w-7 h-7 rounded-full bg-[var(--surface-2)] text-[var(--text)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {optIdx + 1}
                      </span>
                      <span>
                        <MathText text={opt} />
                      </span>
                    </div>
                    {isRevealed && isCorrect && (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-1" />
                    )}
                    {isRevealed && isSelected && !isCorrect && (
                      <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-1" />
                    )}
                  </button>
                );
              })}
            </div>

            {reviewNotice && (
              <div className="glass flex items-start gap-2 bg-[var(--danger-soft)] ring-1 ring-[var(--danger)]/30 px-3.5 py-2.5 text-xs leading-6 text-[var(--text)]">
                <Layers className="w-4 h-4 shrink-0 mt-0.5 text-[var(--danger)]" />
                <span>{reviewNotice}</span>
              </div>
            )}

            {reviewNotice && onRecordMistakeReason && (
              <div className="glass p-4">
                <div className="text-base font-bold text-[var(--text)]">چرا اشتباه شد؟</div>
                <p className="mt-1 text-sm leading-6 text-[var(--text-2)]">یکی از سه گزینه را بزن تا مرور بعدی روی همان نقطه تمرکز کند.</p>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  {([
                    { reason: 'concept_gap' as MistakeErrorType, label: 'نمی‌دانستم' },
                    { reason: 'misread' as MistakeErrorType, label: 'اشتباه خواندم' },
                    { reason: 'slip' as MistakeErrorType, label: 'بی‌دقتی کردم' },
                  ]).map(({ reason, label }) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => {
                        onRecordMistakeReason(currentQuestion.id, reason);
                        setMistakeReasonSaved(reason);
                      }}
                      className={`min-h-[44px] rounded-2xl px-3 py-2 text-sm font-bold cursor-pointer transition-all ${
                        mistakeReasonSaved === reason
                          ? 'glass bg-[var(--danger-soft)] ring-1 ring-[var(--danger)] text-[var(--text)]'
                          : 'glass-subcard text-[var(--text-2)] hover:text-[var(--text)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {mistakeReasonSaved && (
                  <div className="mt-2 text-sm font-medium text-[var(--success)]">ثبت شد؛ کارت مرور این پرسش بر همین علت تمرکز می‌کند.</div>
                )}
              </div>
            )}

            {/* دکمه‌های نمایش پاسخ تشریحی و حرکت بین سؤالات به ترتیب دفترچه */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setRevealedQuestions((prev) => ({
                      ...prev,
                      [currentQuestion.id]: !prev[currentQuestion.id],
                    }))
                  }
                  className="cta-secondary min-h-[44px] px-4 text-xs font-bold"
                >
                  {revealedQuestions[currentQuestion.id]
                    ? 'پنهان کردن پاسخ تشریحی'
                    : 'نمایش کلید و پاسخ تشریحی'}
                </button>

                <ContentReportButton contentType="question" contentId={currentQuestion.id} />

                {userAnswers[currentQuestion.id] !== undefined && (
                  <button
                    type="button"
                    onClick={() => handleClearOption(currentQuestion.id)}
                    className="px-2.5 py-2 rounded-full text-xs text-[var(--text-3)] hover:text-[var(--danger)] cursor-pointer"
                  >
                    ثبت به عنوان نزده
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeQuestionIndex === 0}
                  onClick={() => setActiveQuestionIndex((i) => Math.max(0, i - 1))}
                  className="cta-secondary min-h-[44px] px-4 text-xs font-bold disabled:opacity-40"
                >
                  سؤال قبلی
                </button>
                <button
                  type="button"
                  disabled={activeQuestionIndex + 1 >= yearQuestions.length}
                  onClick={() =>
                    setActiveQuestionIndex((i) =>
                      Math.min(yearQuestions.length - 1, i + 1)
                    )
                  }
                  className="min-h-[44px] rounded-full bg-[var(--brand)] px-4 text-xs font-bold text-[var(--brand-ink)] shadow-md transition-transform hover:brightness-105 active:scale-[0.97] disabled:opacity-40 cursor-pointer"
                >
                  سؤال بعدی در دفترچه ←
                </button>
              </div>
            </div>

            {/* پاسخ تشریحی کامل مستخرج از کتب مرجع کنکور + دام طراح */}
            {revealedQuestions[currentQuestion.id] && (
              <div className="mt-4 pt-4 border-t border-[var(--border)] space-y-3">
                {(() => {
                  const serverReveal = questionReveals[currentQuestion.id]; // R-036: کلید فقط از reveal سرور
                  if (!serverReveal) {
                    return (
                      <div className="glass-subcard p-4 text-xs text-[var(--text-2)]">
                        پاسخ تشریحی و کلید پس از تأیید سمت سرور نمایش داده می‌شود.
                      </div>
                    );
                  }
                  return (
                    <>
                      <div className="glass bg-[var(--brand-soft)] ring-1 ring-[var(--brand-border)] p-4 sm:p-5 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--brand)] flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4" />
                            <span>
                              {(serverReveal.acceptedCorrectOptions ?? [serverReveal.correctOption]).length > 1
                                ? `پاسخ تشریحی کامل (گزینه‌های هم‌متن پذیرفته‌شده: ${(serverReveal.acceptedCorrectOptions ?? [serverReveal.correctOption]).map((option) => option + 1).join(' و ')})`
                                : `پاسخ تشریحی کامل (گزینه صحیح: گزینه ${serverReveal.correctOption + 1})`}
                            </span>
                          </span>
                          <span className="text-[11px] text-[var(--text-3)]">
                            منبع: {currentQuestion.designedFromTextbook}
                          </span>
                        </div>
                        <div className="text-sm text-[var(--text)] leading-7 whitespace-pre-line">
                          {serverReveal.explanation && serverReveal.explanation.trim().length > 0 ? (
                            <MathText text={serverReveal.explanation} />
                          ) : (
                            <span className="text-[var(--text-2)]">
                              توضیح تشریحی برای این سؤال ثبت نشده است.
                            </span>
                          )}
                        </div>
                      </div>

                      {serverReveal.trapNote && (
                        <div className="glass bg-[var(--attention-soft)] ring-1 ring-[var(--attention-border)] p-4 text-xs space-y-1.5">
                          <div className="font-bold text-[var(--attention)] flex items-center gap-1.5">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>دام طراح کنکور:</span>
                          </div>
                          <div className="text-[var(--text)] leading-7">
                            <MathText text={serverReveal.trapNote} />
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* نمودار مفهومی وکتوری متناسب با موضوع سوال */}
                <TopicDiagramVisualizer
                  courseId={currentQuestion.courseSectionId}
                  nodeId={currentQuestion.nodeId}
                  topic={`${currentQuestion.courseSectionTitle} ${currentQuestion.text} ${currentQuestion.designedFromTextbook}`}
                />

                {lessons[currentQuestion.nodeId] && (
                  <div className="glass-subcard p-4 text-xs space-y-1.5">
                    <div className="font-bold text-[var(--text)] flex items-center justify-between">
                      <span>
                        نکات کلیدی مبحث ({lessons[currentQuestion.nodeId].topic}):
                      </span>
                    </div>
                    <p className="text-[var(--text-2)] leading-6">
                      <MathText text={lessons[currentQuestion.nodeId].summary} />
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ۳. حالت دوم: لیست کامل و پشت‌سرهم تمام سؤالات سال انتخابی به همراه پاسخ تشریحی */}
      {viewMode === 'descriptive' && (
        <div className="space-y-4">
          {yearQuestions.map((q) => {
            const node = nodes.find((n) => n.id === q.nodeId);
            const activeReveal = questionReveals[q.id]; // R-036: کلید فقط از reveal سرور
            return (
              <div
                key={q.id}
                className="glass p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-xs font-bold tabular-nums">
                      سؤال شماره {q.bookletQuestionNumber} دفترچه کنکور {q.examYear}
                    </span>
                    <span className="chip text-[var(--text)]">
                      {q.courseSectionTitle}
                    </span>
                    {node && (
                      <span className="chip text-[var(--success)]">
                        {node.topic}
                      </span>
                    )}
                  </div>
                </div>

                <div className="glass-subcard px-3.5 py-2.5 text-xs text-[var(--text-2)]">
                  <strong className="text-[var(--brand)]">منبع طرح سؤال:</strong> {q.designedFromTextbook} ({q.sourceReference})
                </div>

                <div className="text-sm sm:text-base font-medium text-[var(--text)] leading-8">
                  <MathText text={q.text} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {q.options.map((opt, idx) => {
                    const isCorrect = !!activeReveal && (activeReveal.acceptedCorrectOptions ?? [activeReveal.correctOption]).includes(idx);
                    return (
                      <div
                        key={idx}
                        className={`p-3.5 rounded-2xl text-xs leading-6 flex items-start gap-2.5 ${
                          isCorrect
                            ? 'glass bg-[var(--success-soft)] ring-1 ring-[var(--success)] text-[var(--text)] font-bold'
                            : 'glass-subcard text-[var(--text-2)]'
                        }`}
                      >
                        <span className="w-6 h-6 rounded-full bg-[var(--surface-2)] text-[var(--text)] flex items-center justify-center shrink-0 font-bold tabular-nums">
                          {idx + 1}
                        </span>
                        <span className="flex-1">
                          <MathText text={opt} />
                        </span>
                        {isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="glass bg-[var(--brand-soft)] ring-1 ring-[var(--brand-border)] p-4 sm:p-5 text-xs space-y-2.5">
                  {activeReveal ? (
                    <>
                      <div className="font-bold text-[var(--brand)]">
                        {(activeReveal.acceptedCorrectOptions ?? [activeReveal.correctOption]).length > 1
                          ? `پاسخ تشریحی کامل (گزینه‌های هم‌متن پذیرفته‌شده: ${(activeReveal.acceptedCorrectOptions ?? [activeReveal.correctOption]).map((option) => option + 1).join(' و ')}):`
                          : `پاسخ تشریحی کامل (گزینه ${activeReveal.correctOption + 1}):`}
                      </div>
                      <div className="text-[var(--text)] leading-7 whitespace-pre-line">
                        {activeReveal.explanation && activeReveal.explanation.trim().length > 0 ? (
                          <MathText text={activeReveal.explanation} />
                        ) : (
                          <span className="text-[var(--text-2)]">
                            توضیح تشریحی برای این سؤال ثبت نشده است.
                          </span>
                        )}
                      </div>
                      {activeReveal.trapNote && (
                        <div className="pt-2.5 border-t border-[var(--border)] text-[var(--attention)]">
                          <strong>دام طراح کنکور:</strong> <MathText text={activeReveal.trapNote} />
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-[var(--text-2)]">
                      پاسخ تشریحی پس از برقراری اتصال نمایش داده می‌شود؛ اینترنت را بررسی کن و دوباره تلاش کن.
                    </div>
                  )}

                  {/* نمودار مفهومی وکتوری کم‌حجم مرتبط با سوال */}
                  <TopicDiagramVisualizer
                    courseId={q.courseSectionId}
                    nodeId={q.nodeId}
                    topic={`${q.courseSectionTitle} ${q.text} ${q.designedFromTextbook}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ۴. حالت سوم: مشاهده مستقیم فایل PDF دفترچه اصلی کنکور در کنار تست‌های تعاملی همان سال */}
      {viewMode === 'pdf_split' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 glass p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
                <FileText className="w-4 h-4 text-[var(--brand)]" />
                <span>
                  فایل PDF دفترچه اصلی کنکور مدیریت سال {selectedYear} (کد{' '}
                  {currentBooklet.bookletCode})
                </span>
              </h3>
              <span className="chip text-[11px] font-bold text-[var(--success)] flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-[var(--success)]" />
                <span>مشاهده برخط در سامانه</span>
              </span>
            </div>
            <iframe
              src={`${currentBooklet.pdfAssetUrl}#toolbar=0&navpanes=0`}
              title={`دفترچه کنکور مدیریت سال ${selectedYear}`}
              className="w-full h-[680px] rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]"
            />
          </div>

          <div className="lg:col-span-5 glass p-4 space-y-3 max-h-[740px] overflow-y-auto">
            <h3 className="text-xs font-bold text-[var(--text)] sticky top-0 py-2 border-b border-[var(--border)] backdrop-blur-md">
              کلید، منبع طرح سؤال و پاسخ تشریحی سؤالات منتخب سال {selectedYear}
            </h3>
            {yearQuestions.map((q) => {
              const activeReveal = questionReveals[q.id]; // R-036: کلید فقط از reveal سرور
              return (
              <div
                key={q.id}
                className="glass-subcard p-3.5 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between font-bold">
                  <span className="text-[var(--brand)]">
                    سؤال شماره {q.bookletQuestionNumber} ({q.courseSectionTitle})
                  </span>
                  {activeReveal && (
                    <span className="chip text-[var(--success)]">
                      کلید: گزینه {activeReveal.correctOption + 1}
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-[var(--text-3)]">
                  <strong>منبع طراحی:</strong> {q.designedFromTextbook}
                </div>
                <div className="text-[var(--text)] leading-6">
                  <MathText text={q.text} />
                </div>
                <div className="pt-2 border-t border-[var(--border)] text-[var(--text-2)] leading-6">
                  {activeReveal ? (
                    <>
                      <strong className="text-[var(--text)]">پاسخ تشریحی:</strong>{' '}
                      {activeReveal.explanation && activeReveal.explanation.trim().length > 0 ? (
                        <MathText text={activeReveal.explanation} />
                      ) : (
                        <span className="text-[var(--text-3)]">
                          توضیح تشریحی برای این سؤال ثبت نشده است؛ کلید سرور نمایش داده می‌شود.
                        </span>
                      )}
                    </>
                  ) : (
                    <span className="text-[var(--text-3)]">کلید و تشریح پس از تأیید سمت سرور نمایش داده می‌شود.</span>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

    </div>
  );
};
