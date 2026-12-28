import React, { useState, useEffect } from 'react';
import { GradingUnavailableError, gradeAnswerOnServer } from '../lib/serverGrading';
import { SectionHeader } from './ui';
import confetti from 'canvas-confetti';
import {
  KnowledgeNode,
  QuestionItem,
  InteractiveLesson,
  COMPARISON_TABLES,
} from '../data/konkorData';
import {
  ReviewCard,
  LearnerSixDState,
  RippleReport,
  SnapshotForRollback,
  MultiYearFrequencyInsight,
  findLegacyCardQuestion,
} from '../engine/aelEngine';
import { MathText } from './MathText';
import { ContentReportButton } from './ContentReportButton';
import { SessionReport } from './SessionReportView';
import type { MistakeReviewOutcome } from '../utils/mistakeReview';
import type { MistakeErrorType } from '../utils/mistakeNotebook';
import {
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RotateCcw,
  BookOpen,
  ChevronDown,
  ChevronUp,
  ArrowLeft,
  Scale,
  ShieldAlert,
  MinusCircle,
  Star,
  Flame,
  Target,
  HelpCircle,
  Layers,
} from 'lucide-react';

interface StudySessionViewProps {
  queue: ReviewCard[];
  nodes: KnowledgeNode[];
  questions: QuestionItem[];
  lessons: Record<string, InteractiveLesson>;
  nodeStates: Record<string, LearnerSixDState>;
  examFrequencyMap: Record<string, MultiYearFrequencyInsight>;
  isNightQuiz?: boolean;
  onSubmitAnswer: (params: {
    card: ReviewCard;
    selectedOption: number | null;
    confidence: 'high' | 'low';
    responseTimeMs: number;
  }) => Promise<{ report: RippleReport; snapshot: SnapshotForRollback; reveal?: { correctOption: number; acceptedCorrectOptions?: number[]; explanation: string; trapNote: string; keySource?: 'official' | 'derived' }; reviewCard?: MistakeReviewOutcome | null }>;
  onRollbackSlip: (snapshot: SnapshotForRollback, report: RippleReport) => RippleReport;
  onRateLessonInSession: (nodeId: string, rating: 1 | 2 | 3 | 4 | 5) => string;
  onDismissNonQuestionCard: (cardId: string) => void;
  onExitSession: () => void;
  onOpenLessonNode: (nodeId: string) => void;
  onOpenMistakeNotebook: () => void;
  onRestartMistakes: (questionIds: string[]) => void;
  onRecordMistakeReason: (questionId: string, errorType: MistakeErrorType) => void;
  nextSegmentLabel?: string;
}

interface SessionAnswerResult {
  cardId: string;
  nodeId: string;
  course: string;
  topic: string;
  questionId: string;
  wasCorrect: boolean;
  wasSkipped: boolean;
  errorType: string;
  seconds: number;
}


export const StudySessionView: React.FC<StudySessionViewProps> = ({
  queue,
  nodes,
  questions,
  lessons,
  examFrequencyMap,
  isNightQuiz = false,
  onSubmitAnswer,
  onRollbackSlip,
  onRateLessonInSession,
  onDismissNonQuestionCard,
  onExitSession,
  onOpenLessonNode,
  onOpenMistakeNotebook,
  onRestartMistakes,
  onRecordMistakeReason,
  nextSegmentLabel,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [sessionResults, setSessionResults] = useState<SessionAnswerResult[]>([]);
  const [isFinished, setIsFinished] = useState(false);
  const [confidence, setConfidence] = useState<'high' | 'low'>('high');
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [questionReveals, setQuestionReveals] = useState<Record<string, { correctOption: number; acceptedCorrectOptions?: number[]; explanation: string; trapNote: string; keySource?: 'official' | 'derived' }>>({});
  const [gradingNotice, setGradingNotice] = useState<string | null>(null);
  const [isGrading, setIsGrading] = useState(false);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [mistakeReasonSaved, setMistakeReasonSaved] = useState<MistakeErrorType | null>(null);
  const [activeReport, setActiveReport] = useState<RippleReport | null>(null);
  const [activeSnapshot, setActiveSnapshot] = useState<SnapshotForRollback | null>(null);
  const [lessonDrawerOpen, setLessonDrawerOpen] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [conceptCheckChoice, setConceptCheckChoice] = useState<number | null>(null);
  const [ccReveal, setCcReveal] = useState<{ correctOption: number; explanation: string } | null>(null);
  const [ccChecking, setCcChecking] = useState(false);
  const handleConceptCheck = (idx: number) => {
    if (!node) return;
    setConceptCheckChoice(idx);
    void (async () => {
      try {
        const reveal = await gradeAnswerOnServer(`${node.id}#conceptCheck`, idx);
        setCcReveal({ correctOption: reveal.correctOption, explanation: reveal.explanation });
      } catch {
        setCcReveal(null);
        setGradingNotice('اتصال قطع شد؛ برای بررسی مفهوم به اینترنت نیاز است. دوباره تلاش کن.');
      }
    })();
  };
  const [lessonRatingChosen, setLessonRatingChosen] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const [lessonRatingMsg, setLessonRatingMsg] = useState<string | null>(null);

  const currentCard = queue[currentIndex];

  useEffect(() => {
    setSelectedOption(null);
    setActiveReport(null);
    setReviewNotice(null);
    setMistakeReasonSaved(null);
    setActiveSnapshot(null);
    setLessonDrawerOpen(false);
    setConceptCheckChoice(null);
    setLessonRatingChosen(null);
    setLessonRatingMsg(null);
    setElapsedSeconds(0);
    setGradingNotice(null);
    setIsGrading(false);
    setCcReveal(null);
    setCcChecking(false);
  }, [currentIndex, currentCard?.id]);

  useEffect(() => {
    if (activeReport || !currentCard) return;
    const timer = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [activeReport, currentCard]);

  if (isFinished) {
    return (
      <SessionReport
        results={sessionResults}
        totalCards={queue.length}
        nodes={nodes}
        onOpenLessonNode={onOpenLessonNode}
        onOpenMistakeNotebook={onOpenMistakeNotebook}
        onRestartMistakes={onRestartMistakes}
        onExitSession={onExitSession}
        nextStepLabel={nextSegmentLabel}
        exitLabel={nextSegmentLabel ? 'ادامه به کارت‌ها' : 'بازگشت به میز کار'}
      />
    );
  }

  if (!currentCard || currentIndex >= queue.length) {
    return (
      <div className="glass max-w-xl mx-auto p-8 text-center my-8">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-[var(--success-soft)] text-[var(--success)] flex items-center justify-center mb-4">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold text-[var(--text)]">
          مرور این نوبت کامل شد!
        </h2>
        <p className="text-sm text-[var(--text-2)] mt-2 leading-relaxed">
          نتایج پاسخ‌های شما و زمان‌بندی مرورهای بعدی در پروفایل تسلط ثبت شد.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMistakeNotebook}
            className="cta-secondary min-h-[44px] px-5 text-sm font-bold text-[var(--danger)]"
          >
            مرور دفتر خطا
          </button>
          <button
            type="button"
            onClick={onExitSession}
            className="min-h-[44px] px-6 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-sm font-bold shadow-md transition-transform hover:brightness-105 active:scale-[0.97] cursor-pointer"
          >
            بازگشت به میز کار
          </button>
        </div>
      </div>
    );
  }

  const node = nodes.find((item) => item.id === currentCard.nodeId);
  const question = findLegacyCardQuestion(currentCard, questions);
  const requiresQuestion = currentCard.cardType !== 'remedial_lesson' && currentCard.cardType !== 'comparison_card';
  if (!node || (requiresQuestion && !question)) {
    return (
      <div role="status" className="bento-card glass-panel p-5 space-y-3">
        <p>این فعالیت در این نسخه در دسترس نیست.</p>
        <button type="button" onClick={() => setCurrentIndex((index) => index + 1)}>فعالیت بعدی</button>
        <button type="button" onClick={onExitSession}>بازگشت به میز کار</button>
      </div>
    );
  }
  const activeReveal = question ? questionReveals[question.id] : undefined;
  const lesson = lessons[node.id];
  const freqInsight = examFrequencyMap[node.id];
  const compTable =
    (currentCard.comparisonId &&
      Object.values(COMPARISON_TABLES).find((c) => c.id === currentCard.comparisonId)) ||
    COMPARISON_TABLES[node.id] ||
    COMPARISON_TABLES['sm.rbv'];

  const handleAnswerSubmit = (choice: number | null) => {
    if (activeReport || isGrading) return;
    if (gradingNotice) setGradingNotice(null);
    setSelectedOption(choice);
    // پاسخ فوری لمسی: قبل از رسیدن پاسخ سرور، گزینه انتخاب‌شده برجسته می‌شود
    // تا کلیک کاربر «بی‌پاسخ» به‌نظر نرسد (کلید همچنان فقط از سرور می‌آید).
    try {
      const tg = (typeof window !== 'undefined' ? (window as any) : undefined)?.Telegram?.WebApp;
      if (tg?.HapticFeedback) tg.HapticFeedback.selectionChanged();
    } catch {
      // نادیده گرفتن هپتیک در نبود تلگرام
    }
    setIsGrading(true);

    void (async () => {
    let reveal: { correctOption: number; acceptedCorrectOptions?: number[]; explanation: string; trapNote: string; keySource?: 'official' | 'derived' } | undefined;
    try {
      const out = await onSubmitAnswer({
      card: currentCard,
      selectedOption: choice,
      confidence,
      responseTimeMs: elapsedSeconds * 1000,
      });
      var report = out.report;
      var snapshot = out.snapshot;
      reveal = out.reveal;
      setReviewNotice(
        out.reviewCard?.queued
          ? out.reviewCard.created
            ? 'این پرسش به کارت‌های مرور اضافه شد و در جلسهٔ بعدی مرور دیده می‌شود.'
            : 'کارت این پرسش از قبل بود؛ برای مرور بعدی دوباره در صف قرار گرفت.'
          : null,
      );
    } catch (err) {
      if (err instanceof GradingUnavailableError) {
        setIsGrading(false);
        setGradingNotice('اتصال قطع شد؛ این پاسخ ثبت نشد. اینترنت را بررسی کن و دوباره تلاش کن.');
        return;
      }
      setIsGrading(false);
      setGradingNotice('ثبت پاسخ انجام نشد؛ دوباره تلاش کن.');
      return;
    }

    if (reveal) setQuestionReveals((prev) => ({ ...prev, [currentCard.questionId ?? '']: reveal! }));

    setActiveReport(report);
    setActiveSnapshot(snapshot);
    setIsGrading(false);

    if (
      currentCard.cardType === 'question' ||
      currentCard.cardType === 'diagnostic_probe' ||
      currentCard.cardType === 'proof_1404'
    ) {
      setSessionResults((prev) => [
        ...prev,
        {
          cardId: currentCard.id,
          nodeId: node.id,
          course: node.course,
          topic: node.topic,
          questionId: report.questionId,
          wasCorrect: report.wasCorrect,
          wasSkipped: report.wasSkipped,
          errorType: report.errorType,
          seconds: elapsedSeconds,
        },
      ]);
    }

    const tg = (window as any).Telegram?.WebApp;
    if (tg?.HapticFeedback) {
      tg.HapticFeedback.notificationOccurred(report.wasCorrect ? 'success' : 'error');
    }

    if (
      report.wasCorrect &&
      (currentCard.cardType === 'proof_1404' ||
        currentCard.attemptType === 'proof' ||
        report.topicDelta.after >= 85)
    ) {
      try {
        confetti({
          particleCount: 65,
          spread: 60,
          origin: { y: 0.65 },
        });
      } catch {
        // ignore
      }
    }
    })();
  };

  const handleSlipRollback = () => {
    if (!activeSnapshot || !activeReport || !activeReport.canRollbackAsSlip) return;
    const restoredReport = onRollbackSlip(activeSnapshot, activeReport);
    setActiveReport(restoredReport);
    setSessionResults((prev) =>
      prev.map((r) =>
        r.questionId === restoredReport.questionId
          ? { ...r, errorType: 'slip', wasCorrect: false }
          : r
      )
    );
  };

  const handleNextCard = () => {
    if (currentIndex + 1 < queue.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsFinished(true);
    }
  };

  const getCardTypeHeader = () => {
    switch (currentCard.cardType) {
      case 'proof_1404':
        return {
          title: 'تست تثبیت تسلط کنکور',
          tone: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
        };
      case 'diagnostic_probe':
        return {
          title: 'تست سنجش پیش‌نیاز',
          tone: 'text-rose-700 dark:text-rose-300 bg-rose-500/10 border-rose-500/30',
        };
      case 'remedial_lesson':
        return {
          title: 'درسنامه گام‌به‌گام مبحث',
          tone: 'text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
        };
      case 'comparison_card':
        return {
          title: 'مقایسه دو مفهوم مشابه',
          tone: 'text-[var(--brand)] bg-[var(--brand-soft)] border-[var(--brand-border)]',
        };
      case 'trap_note':
        return {
          title: 'دام پرتکرار طراح کنکور',
          tone: 'text-amber-700 dark:text-amber-300 bg-amber-500/10 border-amber-500/30',
        };
      default:
        return {
          title: isNightQuiz ? 'کوییز مرور شبانه' : 'تست کنکور',
          tone: 'text-[var(--brand)] bg-[var(--brand-soft)] border-[var(--brand-border)]',
        };
    }
  };

  const badge = getCardTypeHeader();

  return (
    <div className="w-full max-w-3xl mx-auto pb-24 min-w-0">
      <SectionHeader title="جلسهٔ تست" accent="var(--ael-accent-teal)" />
      {/* ۱. هدر جلسه با نوار پیشرفت */}
      <div className="glass p-4 mb-4">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-2)]">
            <span className="font-bold text-[var(--text)] tabular-nums">
              گام {currentIndex + 1} از {queue.length}
            </span>
            <span aria-hidden="true">·</span>
            <span>{node.course}</span>
            <span aria-hidden="true">·</span>
            <span className="font-bold text-[var(--text)]">{node.topic}</span>
            {freqInsight?.isHighYieldCritical && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--attention)] font-bold flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  <span>{freqInsight.appearanceCount} دوره تکرار</span>
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-[var(--text-2)]">
              <Clock className="w-3.5 h-3.5 text-[var(--brand)]" />
              <span>
                {String(Math.floor(elapsedSeconds / 60)).padStart(2, '0')}:
                {String(elapsedSeconds % 60).padStart(2, '0')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsFinished(true)}
              className="text-xs text-[var(--text-3)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              پایان جلسه
            </button>
          </div>
        </div>

        <div
          className="grid gap-1"
          style={{ gridTemplateColumns: `repeat(${queue.length}, minmax(0, 1fr))` }}
        >
          {queue.map((item, idx) => (
            <div
              key={item.id + idx}
              className={`h-1.5 rounded-full transition-all ${
                idx < currentIndex
                  ? 'bg-[var(--success)]'
                  : idx === currentIndex
                  ? 'bg-[var(--brand)]'
                  : 'bg-[var(--border-strong)]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* ۲. کارت درسنامه گام‌به‌گام تعاملی */}
      {currentCard.cardType === 'remedial_lesson' && lesson && (
        <div className="glass p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <span className={`text-xs font-bold px-3 py-1 rounded-full border ${badge.tone}`}>
              {badge.title}
            </span>
            <span className="text-xs text-[var(--text-3)]">
              منبع: {node.sourceBookCitation}
            </span>
          </div>

          <div>
            <h3 className="text-lg font-bold text-[var(--text)] mb-2">
              {lesson.topic}
            </h3>
            <p className="text-sm text-[var(--text-2)] leading-7 whitespace-pre-line">
              <MathText text={lesson.summary} />
            </p>
          </div>

          {lesson.microSteps && lesson.microSteps.length > 0 && (
            <div className="space-y-2.5">
              {lesson.microSteps.map((step) => (
                <div
                  key={step.stepNumber}
                  className="glass-subcard p-3.5 space-y-1.5"
                >
                  <div className="text-xs font-bold text-[var(--brand)]">
                    {step.title}
                  </div>
                  <div className="text-xs text-[var(--text-2)] leading-6 whitespace-pre-line">
                    <MathText text={step.content} />
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="glass bg-[var(--attention-soft)] ring-1 ring-[var(--attention-border)] p-4 space-y-2">
            <h4 className="text-xs font-bold text-[var(--attention)] flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>نکات و دام‌های کنکوری:</span>
            </h4>
            <ul className="space-y-1.5 text-xs text-[var(--text)] leading-6 list-disc list-inside">
              {lesson.konkoorTips.map((tip, i) => (
                <li key={i}>
                  <MathText text={tip} />
                </li>
              ))}
            </ul>
          </div>

          <div className="glass-subcard p-4 space-y-3">
            <h4 className="text-xs font-bold text-[var(--text)]">
              سنجش سریع مفهوم:
            </h4>
            <p className="text-sm font-medium text-[var(--text)]">
              <MathText text={lesson.conceptCheck.prompt} />
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {lesson.conceptCheck.options.map((opt, idx) => {
                const isChosen = conceptCheckChoice === idx;
                const isCorrect = idx === ccReveal?.correctOption;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleConceptCheck(idx)}
                    className={`w-full text-right p-3.5 rounded-2xl text-xs font-medium transition-all cursor-pointer flex items-center justify-between gap-3 ${
                      conceptCheckChoice === null
                        ? 'glass-subcard hover:border-[var(--brand-border)] text-[var(--text)]'
                        : isCorrect
                        ? 'glass bg-[var(--success-soft)] ring-1 ring-[var(--success)] text-[var(--text)] font-bold'
                        : isChosen
                        ? 'glass bg-[var(--danger-soft)] ring-1 ring-[var(--danger)] text-[var(--text)]'
                        : 'glass-subcard opacity-55 text-[var(--text-3)]'
                    }`}
                  >
                    <span>
                      <MathText text={opt} />
                    </span>
                    {ccReveal !== null && isCorrect && (
                      <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
            {ccReveal !== null && (
              <div className="text-xs text-[var(--text-2)] pt-2 border-t border-[var(--border)]">
                <span className="font-bold text-[var(--success)]">توضیح: </span>
                {ccReveal?.explanation && ccReveal.explanation.trim().length > 0 ? (
                  <MathText text={ccReveal.explanation} />
                ) : (
                  <span className="text-[var(--text-3)]">
                    توضیح تشریحی برای این سؤال ثبت نشده است؛ گزینهٔ صحیح ثبت شد.
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="glass bg-[var(--brand-soft)] ring-1 ring-[var(--brand-border)] p-4 space-y-3">
            <h4 className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
              <Star className="w-4 h-4 text-[var(--attention)] fill-[var(--attention)]" />
              <span>میزان تسلط خود بر این درسنامه را ثبت کنید:</span>
            </h4>
            <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5 sm:gap-2">
              {([1, 2, 3, 4, 5] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setLessonRatingChosen(r);
                    const msg = onRateLessonInSession(node.id, r);
                    setLessonRatingMsg(msg);
                  }}
                  className={`min-h-[52px] py-2 px-2 rounded-2xl text-sm font-bold transition-all cursor-pointer ${
                    lessonRatingChosen === r
                      ? 'bg-[var(--brand)] text-[var(--brand-ink)] shadow-sm'
                      : 'glass-subcard text-[var(--text)]'
                  }`}
                >
                  <div>{r} از ۵</div>
                  <div className="text-xs font-normal opacity-80 mt-0.5">
                    {r === 1
                      ? 'نیاز به مرور'
                      : r === 2
                      ? 'ناقص'
                      : r === 3
                      ? 'متوسط'
                      : r === 4
                      ? 'خوب'
                      : 'عالی'}
                  </div>
                </button>
              ))}
            </div>
            {lessonRatingMsg && (
              <div className="text-xs text-[var(--success)] font-medium pt-1">
                ✓ {lessonRatingMsg}
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              disabled={lessonRatingChosen === null}
              onClick={handleNextCard}
              className="min-h-[44px] px-6 rounded-full bg-[var(--brand)] disabled:opacity-40 text-[var(--brand-ink)] text-sm font-bold shadow-md transition-all cursor-pointer"
            >
              ادامه به گام بعدی ←
            </button>
          </div>
        </div>
      )}

      {currentCard.cardType === 'remedial_lesson' && !lesson && (
        <div className="glass p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <span className={`text-xs font-bold px-3 py-1 rounded-full border ${badge.tone}`}>
              {badge.title}
            </span>
            <span className="text-xs text-[var(--text-3)]">
              منبع: {node.sourceBookCitation}
            </span>
          </div>
          <p className="text-sm leading-7 text-[var(--text-2)]">
            برای مبحث «{node.topic}» درسنامهٔ تعاملی ثبت نشده است. می‌توانید تست‌های همین مبحث را در
            جلسهٔ تمرین بزنید.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                onDismissNonQuestionCard(currentCard.id);
                handleNextCard();
              }}
              className="min-h-[44px] px-5 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-xs font-bold shadow-md transition-transform hover:brightness-105 active:scale-[0.97] cursor-pointer"
            >
              ادامه ←
            </button>
          </div>
        </div>
      )}

      {/* ب) کارت مقایسه دو مفهوم متشابه */}
      {currentCard.cardType === 'comparison_card' && compTable && (
        <div className="glass p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <span className={`text-xs font-bold px-3 py-1 rounded-full border ${badge.tone}`}>
              {badge.title}
            </span>
            <Scale className="w-4 h-4 text-[var(--brand)]" />
          </div>

          <div>
            <h3 className="text-lg font-bold text-[var(--text)]">{compTable.title}</h3>
            <p className="text-xs text-[var(--text-2)] mt-1">{compTable.subtitle}</p>
          </div>

          <div className="glass-subcard overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="border-b border-[var(--border)] text-[var(--text)]">
                <tr>
                  <th className="p-3 font-bold border-l border-[var(--border)]">
                    محور مقایسه
                  </th>
                  <th className="p-3 font-bold border-l border-[var(--border)] text-[var(--brand)]">
                    {compTable.nodeA}
                  </th>
                  <th className="p-3 font-bold text-[var(--text)]">
                    {compTable.nodeB}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {compTable.dimensions.map((row, idx) => (
                  <tr key={idx}>
                    <td className="p-3 font-semibold text-[var(--text)] border-l border-[var(--border)]">
                      {row.criterion}
                    </td>
                    <td className="p-3 text-[var(--text-2)] border-l border-[var(--border)] leading-6">
                      <MathText text={row.conceptA} />
                    </td>
                    <td className="p-3 text-[var(--text-2)] leading-6">
                      <MathText text={row.conceptB} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="glass-subcard p-4 text-xs text-[var(--text)] leading-6">
            <span className="font-bold text-[var(--brand)]">نکته کلیدی تفکیک در کنکور: </span>
            <MathText text={compTable.diagnosticTakeaway} />
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onDismissNonQuestionCard(currentCard.id);
                handleNextCard();
              }}
              className="min-h-[44px] px-6 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-xs font-bold shadow-md transition-transform hover:brightness-105 active:scale-[0.97] cursor-pointer"
            >
              مطالعه شد — کارت بعدی ←
            </button>
          </div>
        </div>
      )}

      {/* ج) کارت مرور دام طراح */}
      {currentCard.cardType === 'trap_note' && question && (
        <div className="glass p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <span className={`text-xs font-bold px-3 py-1 rounded-full border ${badge.tone}`}>
              {badge.title}
            </span>
            <AlertTriangle className="w-4 h-4 text-[var(--attention)]" />
          </div>

          <div className="glass bg-[var(--attention-soft)] ring-1 ring-[var(--attention-border)] p-5 space-y-3">
            <h3 className="text-base font-bold text-[var(--attention)]">
              دام تستی در مبحث «{node.topic}»
            </h3>
            <p className="text-sm text-[var(--text)] leading-7">
              {activeReveal?.trapNote && activeReveal.trapNote.trim().length > 0 ? (
                <MathText text={activeReveal.trapNote} />
              ) : (
                <span className="text-[var(--text-2)]">
                  دام طراح برای این سؤال ثبت نشده است.
                </span>
              )}
            </p>
          </div>

          <div className="text-xs text-[var(--text-2)] leading-6">
            {activeReveal?.keySource && (
              <div className="mb-2 chip text-[11px] font-bold text-[var(--text-2)]">
                <span>{activeReveal.keySource === 'derived' ? 'پاسخ پیشنهادی علمی' : 'کلید رسمی'}</span>
              </div>
            )}
            <span className="font-bold text-[var(--text)]">پاسخ تشریحی تست مرجع: </span>
            {activeReveal?.explanation && activeReveal.explanation.trim().length > 0 ? (
              <MathText text={activeReveal.explanation} />
            ) : (
              <span className="text-[var(--text-3)]">
                توضیح تشریحی برای این سؤال ثبت نشده است.
              </span>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                onDismissNonQuestionCard(currentCard.id);
                handleNextCard();
              }}
              className="min-h-[44px] px-6 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-xs font-bold shadow-md transition-transform hover:brightness-105 active:scale-[0.97] cursor-pointer"
            >
              متوجه شدم — گام بعدی ←
            </button>
          </div>
        </div>
      )}

      {/* د) کارت سؤال چهارگزینه‌ای */}
      {question && (currentCard.cardType === 'question' || currentCard.cardType === 'diagnostic_probe') && (
        <div className="glass p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
            <span className={`text-xs font-bold px-3 py-1 rounded-full border ${badge.tone}`}>
              {badge.title}
            </span>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-2)]">
              {question.bookletQuestionNumber ? (
                <span className="chip text-[var(--brand)] font-bold tabular-nums">
                  سؤال {question.bookletQuestionNumber} دفترچه کنکور {question.examYear}
                </span>
              ) : question.examYear ? (
                <span>کنکور {question.examYear}</span>
              ) : null}
              {question.courseSectionTitle && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-bold text-[var(--text)]">
                    {question.courseSectionTitle}
                  </span>
                </>
              )}
            </div>
          </div>

          {/* شناسنامه منبع طراحی سؤال */}
          <div className="glass-subcard px-3.5 py-2.5 text-xs text-[var(--text-2)] flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-[var(--brand)]">منبع طرح سؤال:</strong>{' '}
              {question.designedFromTextbook || question.sourceReference || node.sourceBookCitation}
            </span>
            {question.designedFromTextbook && question.sourceReference && (
              <span className="text-[11px] text-[var(--text-3)]">{question.sourceReference}</span>
            )}
          </div>

          {/* صورت سؤال */}
          <div className="text-base font-medium text-[var(--text)] leading-8">
            <MathText text={question.text} />
          </div>

          {/* نوار سنجش اطمینان پیش از پاسخ و دکمه نزده */}
          {!activeReport && (
            <div className="glass-subcard flex flex-wrap items-center justify-between gap-3 p-3">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-[var(--text)]">
                  اطمینان از پاسخ:
                </span>
                <div className="flex items-center gap-1 p-1 bg-[var(--surface-2)] rounded-full">
                  <button
                    type="button"
                    onClick={() => setConfidence('high')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                      confidence === 'high'
                        ? 'bg-[var(--brand)] text-[var(--brand-ink)] shadow-sm'
                        : 'text-[var(--text-2)]'
                    }`}
                  >
                    <Target className="w-3.5 h-3.5" />
                    <span>مطمئنم</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfidence('low')}
                    className={`px-3 py-1 rounded-full text-xs font-bold transition-colors flex items-center gap-1 cursor-pointer ${
                      confidence === 'low'
                        ? 'bg-[var(--attention)] text-white shadow-sm'
                        : 'text-[var(--text-2)]'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>شک دارم</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleAnswerSubmit(null)}
                className="cta-secondary min-h-[36px] px-3.5 text-xs font-medium flex items-center gap-1.5"
              >
                <MinusCircle className="w-3.5 h-3.5 text-[var(--text-3)]" />
                <span>نزده (بدون نمره منفی)</span>
              </button>
            </div>
          )}

          {/* گزینه‌ها */}
          <div className="space-y-2.5">
            {question.options.map((opt, idx) => {
              const isSelected = selectedOption === idx;
              const isCorrectOption = (activeReveal?.acceptedCorrectOptions ?? (activeReveal ? [activeReveal.correctOption] : [])).includes(idx);

              let optionStyle =
                'glass-subcard hover:border-[var(--brand-border)] text-[var(--text)]';

              if (isSelected && !activeReport) {
                optionStyle =
                  'glass bg-[var(--brand-soft)] ring-2 ring-[var(--brand-border)] text-[var(--text)] font-bold';
              }

              if (activeReport) {
                if (isCorrectOption) {
                  optionStyle =
                    'glass bg-[var(--success-soft)] ring-1 ring-[var(--success)] text-[var(--text)] font-bold';
                } else if (isSelected && !isCorrectOption) {
                  optionStyle =
                    'glass bg-[var(--danger-soft)] ring-1 ring-[var(--danger)] text-[var(--text)]';
                } else {
                  optionStyle =
                    'glass-subcard opacity-50 text-[var(--text-3)]';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!!activeReport || isGrading}
                  aria-pressed={isSelected}
                  onClick={() => handleAnswerSubmit(idx)}
                  className={`w-full text-right p-4 rounded-2xl text-sm leading-7 transition-[background-color,border-color,opacity,transform] duration-150 flex items-start justify-between gap-3 cursor-pointer disabled:cursor-default active:scale-[0.99] ${optionStyle}`}
                >
                  <div className="flex items-start gap-3">
                    <span className="w-7 h-7 rounded-full bg-[var(--surface-2)] text-[var(--text)] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                      {idx + 1}
                    </span>
                    <span>
                      <MathText text={opt} />
                    </span>
                  </div>

                  {activeReport && isCorrectOption && (
                    <CheckCircle2 className="w-5 h-5 text-[var(--success)] shrink-0 mt-1" />
                  )}
                  {activeReport && isSelected && !isCorrectOption && (
                    <XCircle className="w-5 h-5 text-[var(--danger)] shrink-0 mt-1" />
                  )}
                  {!activeReport && isSelected && isGrading && (
                    <span className="text-[11px] font-bold text-[var(--brand)] shrink-0 mt-1 animate-pulse">در حال تصحیح…</span>
                  )}
                </button>
              );
            })}
          </div>

          {isGrading && !activeReport && gradingNotice === null && (
            <div role="status" className="text-center text-xs font-bold text-[var(--text-2)]">پاسخ شما در حال ثبت و تصحیح است…</div>
          )}

          {gradingNotice && (
            <div role="alert" className="rounded-2xl bg-[var(--danger-soft)] ring-1 ring-[var(--danger)]/40 px-4 py-3 space-y-2">
              <p className="text-xs leading-6 text-[var(--text)]">{gradingNotice}</p>
              <button
                type="button"
                onClick={() => {
                  setGradingNotice(null);
                  setIsGrading(false);
                  handleAnswerSubmit(selectedOption);
                }}
                className="min-h-[44px] px-4 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-xs font-bold cursor-pointer active:scale-[0.97] transition-transform"
              >
                تلاش دوباره
              </button>
            </div>
          )}

          {/* ۳. پنل بازخورد و پاسخ تشریحی یکپارچه */}
          <div className="mt-3 flex justify-end">
            <ContentReportButton
              contentType="question"
              contentId={question.id}
              screen="جلسهٔ مرور"
              label="اعلام مشکل این سؤال"
            />
          </div>

          {activeReport && (
            <div className="mt-5 pt-5 border-t border-[var(--border)] space-y-4">
              {/* وضعیت پاسخ و دکمه بی‌دقتی */}
              <div
                className={`glass p-4 ${
                  activeReport.wasCorrect
                    ? 'bg-[var(--success-soft)] ring-1 ring-[var(--success)]/40 text-[var(--text)]'
                    : activeReport.wasSkipped
                    ? 'bg-[var(--brand-soft)] ring-1 ring-[var(--brand-border)] text-[var(--text)]'
                    : activeReport.rolledBack
                    ? 'bg-[var(--attention-soft)] ring-1 ring-[var(--attention-border)] text-[var(--text)]'
                    : 'bg-[var(--danger-soft)] ring-1 ring-[var(--danger)]/40 text-[var(--text)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="text-sm font-bold flex items-center gap-1.5">
                    {activeReport.wasCorrect ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0" />
                        <span>پاسخ صحیح (+{activeReport.xpEarned} امتیاز)</span>
                      </>
                    ) : activeReport.wasSkipped ? (
                      <>
                        <MinusCircle className="w-4 h-4 text-[var(--brand)] shrink-0" />
                        <span>ثبت به عنوان نزده</span>
                      </>
                    ) : activeReport.rolledBack ? (
                      <>
                        <RotateCcw className="w-4 h-4 text-[var(--attention)] shrink-0" />
                        <span>ثبت به عنوان بی‌دقتی؛ جریمه پس گرفته شد</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                        <span>پاسخ نادرست</span>
                      </>
                    )}
                  </span>
                  <span className="text-xs font-mono tabular-nums font-bold">
                    تسلط این مبحث: {activeReport.masteryDeltas[0]?.before}٪ ←{' '}
                    {activeReport.masteryDeltas[0]?.after}٪
                  </span>
                </div>
                <p className="text-xs leading-6 opacity-95">{activeReport.mentorMessage}</p>
                {!activeReport.wasCorrect && !activeReport.wasSkipped && reviewNotice && (
                  <div className="mt-2 glass-subcard flex items-start gap-2 px-3 py-2 text-xs leading-6">
                    <Layers className="w-4 h-4 shrink-0 mt-0.5 text-[var(--danger)]" />
                    <span>{reviewNotice}</span>
                  </div>
                )}

                {!activeReport.wasCorrect && !activeReport.wasSkipped && (
                  <div className="mt-3 glass-subcard p-3.5">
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
                            onRecordMistakeReason(activeReport.questionId, reason);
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
                      <div className="mt-2 text-sm font-medium text-[var(--success)]">ثبت شد؛ پرسش بعدی این کارت بر همین علت تمرکز می‌کند.</div>
                    )}
                  </div>
                )}

                {!activeReport.wasCorrect &&
                  !activeReport.wasSkipped &&
                  activeReport.canRollbackAsSlip && (
                    <div className="mt-3 pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[var(--text-2)]">
                        مفهوم را بلد بودید و فقط گزینه را اشتباه دیدید؟
                      </span>
                      <button
                        type="button"
                        onClick={handleSlipRollback}
                        className="cta-secondary min-h-[36px] px-3.5 text-xs font-bold flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>این را اشتباه خواندم</span>
                      </button>
                    </div>
                  )}
              </div>

              {/* پاسخ تشریحی جامع مستخرج از منابع کنکور */}
              <div className="glass bg-[var(--brand-soft)] ring-1 ring-[var(--brand-border)] p-5 space-y-4 text-xs leading-7">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
                  <div className="font-bold text-sm text-[var(--text)] flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--brand)] shrink-0" />
                    <span>
                      {(() => {
                        const accepted = activeReveal?.acceptedCorrectOptions ?? [activeReveal?.correctOption ?? 0];
                        return accepted.length > 1
                          ? `پاسخ تشریحی کامل (گزینه‌های هم‌متن پذیرفته‌شده: ${accepted.map((option) => option + 1).join(' و ')})`
                          : `پاسخ تشریحی کامل (گزینه صحیح: گزینه ${accepted[0] + 1})`;
                      })()}
                    </span>
                  </div>
                  <span className="text-[11px] text-[var(--text-3)]">
                    {question.designedFromTextbook || question.sourceReference || node.sourceBookCitation}
                  </span>
                </div>

                <div className="text-[var(--text)] leading-7 whitespace-pre-line">
                  {activeReveal?.keySource && (
                    <div className="mb-2 chip text-[11px] font-bold text-[var(--text-2)]">
                      <span>{activeReveal.keySource === 'derived' ? 'پاسخ پیشنهادی علمی' : 'کلید رسمی'}</span>
                    </div>
                  )}
                  <MathText text={activeReveal?.explanation ?? ''} />
                </div>
                <p className="text-[11px] leading-6 text-[var(--text-3)]">
                  این توضیح برای یادگیری است؛ گزینهٔ درست را دوباره با کلمات خودت توضیح بده تا در ذهن بماند.
                </p>

                {(activeReveal?.trapNote && (
                  <div className="glass bg-[var(--attention-soft)] ring-1 ring-[var(--attention-border)] p-3.5 text-[var(--text)] space-y-1">
                    <div className="font-bold flex items-center gap-1.5 text-[var(--attention)]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>دام طراح کنکور:</span>
                    </div>
                    <div className="leading-6">
                      <MathText text={activeReveal?.trapNote ?? ''} />
                    </div>
                  </div>
                ))}
              </div>

              {/* کشوی بازشونده درسنامه و نکات مرجع مبحث */}
              {lesson && (
                <div className="glass-subcard overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setLessonDrawerOpen((prev) => !prev)}
                    className="w-full px-4 py-3.5 flex items-center justify-between text-xs font-bold text-[var(--text)] transition-colors cursor-pointer hover:bg-[var(--surface-2)]/60"
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[var(--brand)]" />
                      <span>
                        مرور درسنامه و نکات کلیدی مبحث «{lesson.topic}»
                      </span>
                    </div>
                    {lessonDrawerOpen ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {lessonDrawerOpen && (
                    <div className="p-4 border-t border-[var(--border)] space-y-4 text-xs leading-7 text-[var(--text-2)]">
                      <p className="whitespace-pre-line">
                        <MathText text={lesson.summary} />
                      </p>

                      {lesson.microSteps?.map((st) => (
                        <div
                          key={st.stepNumber}
                          className="glass-subcard p-3"
                        >
                          <div className="font-bold text-[var(--brand)]">
                            {st.title}
                          </div>
                          <div className="whitespace-pre-line mt-1">
                            <MathText text={st.content} />
                          </div>
                        </div>
                      ))}

                      <div className="glass bg-[var(--brand-soft)] ring-1 ring-[var(--brand-border)] p-3.5 space-y-2">
                        <div className="font-bold text-[var(--text)]">
                          تسلط شما بر این درسنامه (۱ تا ۵):
                        </div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {([1, 2, 3, 4, 5] as const).map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => {
                                setLessonRatingChosen(r);
                                const msg = onRateLessonInSession(node.id, r);
                                setLessonRatingMsg(msg);
                              }}
                              className={`py-2 px-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                                lessonRatingChosen === r
                                  ? 'bg-[var(--brand)] text-[var(--brand-ink)] shadow-sm'
                                  : 'glass-subcard text-[var(--text)]'
                              }`}
                            >
                              {r} از ۵
                            </button>
                          ))}
                        </div>
                        {lessonRatingMsg && (
                          <div className="text-[var(--success)] font-medium">
                            ✓ {lessonRatingMsg}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ۴. نوار چسبان پایین صفحه */}
      {activeReport && (
        <div className="fixed bottom-16 md:bottom-4 inset-x-3 z-30">
          <div className="glass max-w-3xl mx-auto py-3 px-4 flex items-center justify-between gap-4">
            <div className="text-xs text-[var(--text-2)] truncate">
              {activeReport.spawnedCards.length > 0
                ? `${activeReport.spawnedCards.length} کارت تقویتی مرتبط به صف مرور اضافه شد`
                : `گام ${currentIndex + 1} از ${queue.length} تکمیل شد`}
            </div>
            <button
              type="button"
              onClick={handleNextCard}
              className="min-h-[44px] px-6 rounded-full bg-[var(--brand)] text-[var(--brand-ink)] text-xs font-bold flex items-center gap-2 transition-transform hover:brightness-105 active:scale-[0.97] shadow-md shrink-0 cursor-pointer"
            >
              <span>سؤال بعدی</span>
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
