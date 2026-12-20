import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  CheckCircle2,
  XCircle,
  Loader2,
  Search,
  Layers,
  GraduationCap,
  Info,
} from 'lucide-react';
import { GlassSelect } from './ui/glass-select';
import { MathText } from './MathText';
import { toFaDigits } from '../utils/persianDigits';
import {
  YEARLY_KONKOR_QUESTIONS,
  type YearlyKonkorQuestion,
} from '../data/yearlyKonkorExams';
import {
  EXAM_MAP_SCOPES,
  EXAM_MAP_TOPICS,
  getExamMapLesson,
  getExamMapLessonStats,
  getExamMapPlacement,
  getExamMapScope,
  getExamMapTopicTitle,
  getLessonKindLabel,
  getPlacementStatusLabel,
  getStudyLessons,
  isFoundationQuestionForScope,
  resolveExamMapScopeId,
  type ExamMapLesson,
  type ExamMapLessonStats,
} from '../data/examMapCatalog';
import {
  gradeAnswerOnServer,
  type PracticeReveal,
} from '../lib/serverGrading';
import {
  fetchPublicExamQuestion,
  getExamContentApiMode,
  type PublicExamQuestion,
} from '../lib/examContentApi';

const LOCAL_QUESTION_BY_ID = new Map<string, YearlyKonkorQuestion>(
  YEARLY_KONKOR_QUESTIONS.map((question) => [question.id, question]),
);

const KIND_OPTIONS: { value: string; label: string }[] = [
  { value: 'all', label: 'همه انواع' },
  { value: 'bundle', label: 'بستهٔ درسی' },
  { value: 'component', label: 'درس مؤلفه' },
  { value: 'subject', label: 'درس رسمی' },
  { value: 'booklet_derived', label: 'استخراج از دفترچه' },
];

const KIND_ORDER: Record<string, number> = {
  bundle: 0,
  subject: 1,
  component: 2,
  booklet_derived: 3,
};

interface QuestionAttemptState {
  selected?: number;
  status: 'pending' | 'graded' | 'failed';
  reveal?: PracticeReveal;
  error?: string;
}

interface ApiQuestionState {
  status: 'loading' | 'ready' | 'withheld' | 'error';
  question?: PublicExamQuestion | null;
  error?: string;
}

interface LessonCardProps {
  lesson: ExamMapLesson;
  scopeId: string;
  isFoundation?: boolean;
  expanded: boolean;
  onToggle: () => void;
}

const LessonCard: React.FC<LessonCardProps> = ({
  lesson,
  scopeId,
  isFoundation = false,
  expanded,
  onToggle,
}) => {
  const stats = getExamMapLessonStats(lesson.id);
  const [attempts, setAttempts] = useState<Record<string, QuestionAttemptState>>({});
  const [showAllQuestions, setShowAllQuestions] = useState(false);
  const apiMode = getExamContentApiMode();
  const [apiQuestions, setApiQuestions] = useState<Record<string, ApiQuestionState>>({});
  const [apiRetryToken, setApiRetryToken] = useState(0);

  const localQuestions = useMemo(
    () =>
      stats.questionIds
        .map((id) => LOCAL_QUESTION_BY_ID.get(id))
        .filter((question): question is YearlyKonkorQuestion => Boolean(question)),
    [stats.questionIds],
  );
  const years = useMemo(
    () =>
      Object.entries(stats.byYear)
        .map(([year, count]) => ({ year: Number(year), count }))
        .sort((a, b) => b.year - a.year),
    [stats.byYear],
  );

  const visibleQuestions = showAllQuestions ? localQuestions : localQuestions.slice(0, 6);
  const visibleQuestionIds = visibleQuestions.map((q) => q.id).join(',');

  // مسیر مهاجرت مرحله‌ای: در حالت api فقط از API امن خوانده می‌شود؛ هیچ fallback
  // خاموشی به بانک دیگر وجود ندارد و خطا صریح نمایش داده می‌شود.
  useEffect(() => {
    if (!expanded || apiMode !== 'api') return;
    let cancelled = false;
    const ids = visibleQuestionIds ? visibleQuestionIds.split(',') : [];
    for (const id of ids) {
      if (apiQuestions[id] && apiQuestions[id].status !== 'loading') continue;
      setApiQuestions((prev) => (prev[id] ? prev : { ...prev, [id]: { status: 'loading' } }));
      fetchPublicExamQuestion(id)
        .then((response) => {
          if (cancelled) return;
          setApiQuestions((prev) => ({
            ...prev,
            [id]: response.question
              ? { status: 'ready', question: response.question }
              : { status: 'withheld', question: null },
          }));
        })
        .catch((error: unknown) => {
          if (cancelled) return;
          setApiQuestions((prev) => ({
            ...prev,
            [id]: {
              status: 'error',
              error: error instanceof Error ? error.message : 'EXAM_CONTENT_API_UNREACHABLE',
            },
          }));
        });
    }
    return () => {
      cancelled = true;
    };
  }, [expanded, apiMode, visibleQuestionIds, apiRetryToken]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSelectOption = (question: YearlyKonkorQuestion, optionIndex: number) => {
    const current = attempts[question.id];
    if (question.answerKeyStatus === 'missing') return;
    if (current?.status === 'pending' || current?.status === 'graded') return;
    setAttempts((prev) => ({
      ...prev,
      [question.id]: { selected: optionIndex, status: 'pending' },
    }));
    void gradeAnswerOnServer(question.id, optionIndex, {
      studyFoundation: isFoundationQuestionForScope(question.id, scopeId),
    })
      .then((reveal) => {
        setAttempts((prev) => ({
          ...prev,
          [question.id]: { selected: optionIndex, status: 'graded', reveal },
        }));
      })
      .catch((error: unknown) => {
        setAttempts((prev) => ({
          ...prev,
          [question.id]: {
            selected: optionIndex,
            status: 'failed',
            error:
              error instanceof Error
                ? error.message
                : 'تصحیح آنلاین در دسترس نیست؛ پاسخ شما هنوز توسط سرور تأیید نشده است.',
          },
        }));
      });
  };

  return (
    <article
      className={`overflow-hidden rounded-2xl border transition-colors ${
        expanded
          ? 'border-[var(--brand-border)] bg-[var(--surface)]'
          : 'border-[var(--border)] bg-[var(--surface)]/70'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full min-h-[56px] items-start justify-between gap-3 px-4 py-3 text-start cursor-pointer"
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-2)]">
              {getLessonKindLabel(lesson.kind)}
            </span>
            {isFoundation && (
              <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-bold text-[var(--brand)]">
                پایهٔ ارشد
              </span>
            )}
            {lesson.officialCode && (
              <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[var(--text-3)]">
                کد {toFaDigits(lesson.officialCode)}
              </span>
            )}
            {lesson.kind === 'bundle' && lesson.componentLessonIds.length > 0 && (
              <span className="text-[11px] text-[var(--text-3)]">
                شامل {toFaDigits(lesson.componentLessonIds.length)} مؤلفه
              </span>
            )}
          </div>
          <h3 className="text-sm font-bold leading-6 text-[var(--text)]">{lesson.titleFa}</h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--text-3)]">
            <span>موضوع: {getExamMapTopicTitle(lesson.topicGroupId)}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {stats.questionCount > 0
                ? `${toFaDigits(stats.questionCount)} سؤال ثبت‌شده`
                : 'بدون سؤال ثبت‌شده'}
            </span>
            {stats.directQuestionCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {toFaDigits(stats.directQuestionCount)} سؤال یک‌درسی
                </span>
              </>
            )}
            {stats.multiRangeQuestionCount > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {toFaDigits(stats.multiRangeQuestionCount)} سؤال بازهٔ چنددرسی
                </span>
              </>
            )}
          </div>
        </div>
        <span className="mt-1 shrink-0 text-[var(--text-3)]">
          {expanded ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          )}
        </span>
      </button>

      {expanded && (
        <div className="space-y-3 border-t border-[var(--border)] px-4 py-4">
          {lesson.componentLessonIds.length > 0 && (
            <div className="rounded-xl bg-[var(--surface-2)] px-3 py-2 text-xs leading-6 text-[var(--text-2)]">
              این بسته در نقشه به مؤلفه‌های زیر وصل است:
              <div className="mt-1 flex flex-wrap gap-1.5">
                {lesson.componentLessonIds.map((componentId) => (
                  <span
                    key={componentId}
                    className="rounded-full bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold"
                  >
                    {getExamMapLesson(componentId)?.titleFa ?? componentId}
                  </span>
                ))}
              </div>
            </div>
          )}

          {years.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="font-bold text-[var(--text-2)]">پراکندگی سال:</span>
              {years.slice(0, 12).map(({ year, count }) => (
                <span
                  key={year}
                  className="rounded-full border border-[var(--border)] px-2 py-0.5 tabular-nums text-[var(--text-2)]"
                >
                  {toFaDigits(year)}: {toFaDigits(count)}
                </span>
              ))}
            </div>
          )}

          {stats.questionCount === 0 && (
            <p className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-xs leading-6 text-amber-800 dark:text-amber-200">
              {lesson.scopeId === 'collection.phd-msrt.2170'
                ? 'برای این مؤلفهٔ گردشگری (۲۱۷۰) سؤال canonical با شاهد بخش Word ثبت نشده است؛ هیچ سؤالی جعل نمی‌شود.'
                : lesson.scopeId === 'collection.phd-msrt.2107'
                  ? 'برای مجموعهٔ تاریخی ۲۱۰۷ هنوز سؤال canonical با شاهد دفترچه ثبت نشده است؛ درس‌ها بدون سؤال نمایش داده می‌شوند.'
                  : 'برای این درس هنوز سؤال آزمونی در نقشهٔ ملی ثبت نشده است.'}
            </p>
          )}

          {stats.questionCount > 0 && localQuestions.length === 0 && (
            <p className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 py-3 text-xs leading-6 text-[var(--text-2)]">
              {toFaDigits(stats.questionCount)} سؤال در نقشهٔ ملی برای این درس ثبت شده است،
              اما متن آن‌ها در بانک سؤال محلی برنامه موجود نیست؛ بنابراین تمرین داخل این صفحه
              فعال نمی‌شود.
            </p>
          )}

          {localQuestions.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-2)]">
                <span className="font-bold">
                  سؤال‌های قابل تمرین ({toFaDigits(localQuestions.length)} از{' '}
                  {toFaDigits(stats.questionCount)})
                </span>
                {localQuestions.length < stats.questionCount && (
                  <span className="text-[11px] text-[var(--text-3)]">
                    بقیه فقط در رجیستری canonical هستند
                  </span>
                )}
              </div>
              {visibleQuestions.map((question, index) => {
                const attempt = attempts[question.id];
                const reveal = attempt?.reveal;
                const accepted = reveal
                  ? reveal.acceptedCorrectOptions ?? [reveal.correctOption]
                  : [];
                const isCorrect =
                  attempt?.selected !== undefined &&
                  accepted.includes(attempt.selected);
                const isPending = attempt?.status === 'pending';
                const keyless = question.answerKeyStatus === 'missing';
                const placement = getExamMapPlacement(question.id);
                const apiState = apiMode === 'api' ? apiQuestions[question.id] : undefined;
                if (apiMode === 'api' && (!apiState || apiState.status === 'loading')) {
                  return (
                    <div key={question.id} className="flex items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 text-xs text-[var(--text-3)]">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      در حال دریافت سؤال از API امن محتوای آزمون…
                    </div>
                  );
                }
                if (apiMode === 'api' && apiState?.status === 'error') {
                  return (
                    <div key={question.id} className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs leading-6 text-rose-700 dark:text-rose-300">
                      دریافت سؤال {toFaDigits(index + 1)} از API ممکن نشد ({apiState.error}). دادهٔ جایگزین به‌صورت خودکار نمایش داده نمی‌شود.
                      <button
                        type="button"
                        onClick={() => {
                          setApiQuestions((prev) => ({ ...prev, [question.id]: { status: 'loading' } }));
                          setApiRetryToken((n) => n + 1);
                        }}
                        className="ms-2 rounded-lg border border-current px-2 py-0.5 text-[11px] font-bold"
                      >
                        تلاش دوباره
                      </button>
                    </div>
                  );
                }
                if (apiMode === 'api' && apiState?.status === 'withheld') {
                  return (
                    <div key={question.id} className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs leading-6 text-amber-800 dark:text-amber-200">
                      سؤال {toFaDigits(index + 1)} در API عمومی منتشر نشده است (حقوق/بازبینی یا کلید)؛ متن جایگزین نمایش داده نمی‌شود.
                    </div>
                  );
                }
                const shownText = apiMode === 'api' ? apiState?.question?.original_text ?? '' : question.text;
                const shownOptions = apiMode === 'api' ? apiState?.question?.options ?? [] : question.options ?? [];
                return (
                  <div
                    key={question.id}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3"
                  >
                    <div className="mb-2 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-3)]">
                      <span className="font-bold text-[var(--text-2)]">
                        سؤال {toFaDigits(index + 1)}
                      </span>
                      {question.examYear && (
                        <span className="tabular-nums">
                          سال {toFaDigits(question.examYear)}
                        </span>
                      )}
                      {question.bookletQuestionNumber && (
                        <span className="tabular-nums">
                          شمارهٔ دفترچه {toFaDigits(question.bookletQuestionNumber)}
                        </span>
                      )}
                      {placement && (
                        <span className="text-[var(--text-3)]">
                          {getPlacementStatusLabel(placement.placementStatus)}
                        </span>
                      )}
                    </div>
                    <div className="text-sm leading-7 text-[var(--text)]">
                      <MathText text={shownText} />
                    </div>
                    {keyless && (
                      <p className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-5 text-amber-800 dark:text-amber-200">
                        کلید رسمی پاسخ برای این دفترچه در منابع بررسی‌شده موجود نیست؛ پاسخ‌نامه حدس زده نمی‌شود و تمرین تعاملی غیرفعال است.
                      </p>
                    )}
                    <div className="mt-2 grid grid-cols-1 gap-2">
                      {shownOptions.map((option, optionIndex) => {
                        const isSelected = attempt?.selected === optionIndex;
                        const isCorrectOption =
                          !!reveal && accepted.includes(optionIndex);
                        const isWrongSelected =
                          !!reveal && isSelected && !isCorrectOption;
                        return (
                          <button
                            key={`${question.id}-${optionIndex}`}
                            type="button"
                            disabled={keyless || isPending || attempt?.status === 'graded'}
                            onClick={() => handleSelectOption(question, optionIndex)}
                            className={`flex w-full items-start justify-between gap-2 rounded-lg border px-3 py-2 text-start text-xs leading-6 transition-colors ${
                              isCorrectOption
                                ? 'border-emerald-500/60 bg-emerald-500/10 text-[var(--text)]'
                                : isWrongSelected
                                  ? 'border-rose-500/60 bg-rose-500/10 text-[var(--text)]'
                                  : isSelected
                                    ? 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[var(--text)]'
                                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-2)] hover:border-[var(--brand-border)]'
                            } ${attempt?.status === 'graded' ? 'cursor-default' : 'cursor-pointer'}`}
                          >
                            <span className="flex items-start gap-2">
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[10px] font-bold tabular-nums">
                                {toFaDigits(optionIndex + 1)}
                              </span>
                              <MathText text={option} />
                            </span>
                            {isCorrectOption && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
                            )}
                            {isWrongSelected && (
                              <XCircle className="h-4 w-4 shrink-0 text-rose-500" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {isPending && (
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-[var(--text-3)]">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        در حال تصحیح سمت سرور…
                      </div>
                    )}
                    {attempt?.status === 'failed' && (
                      <p className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-2 text-[11px] leading-5 text-rose-700 dark:text-rose-300">
                        {attempt.error}
                      </p>
                    )}
                    {reveal && (
                      <div className="mt-2 space-y-1.5 rounded-lg bg-[var(--surface)] px-3 py-2 text-[11px] leading-6 text-[var(--text-2)]">
                        <p className="font-bold text-[var(--text)]">
                          {isCorrect ? 'پاسخ درست است.' : 'پاسخ نادرست است.'}
                          {reveal.keySource === 'derived' ? ' (کلید استنباطی)' : ''}
                        </p>
                        {reveal.explanation && <p>{reveal.explanation}</p>}
                        {reveal.trapNote && <p>دام: {reveal.trapNote}</p>}
                      </div>
                    )}
                  </div>
                );
              })}
              {localQuestions.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllQuestions((prev) => !prev)}
                  className="min-h-[40px] rounded-xl border border-[var(--border)] px-3 text-xs font-bold text-[var(--text-2)] hover:border-[var(--brand-border)] cursor-pointer"
                >
                  {showAllQuestions
                    ? 'نمایش کمتر'
                    : `نمایش همهٔ ${toFaDigits(localQuestions.length)} سؤال`}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
};

interface LessonGroupProps {
  title: string;
  description?: string;
  lessons: ExamMapLesson[];
  scopeId: string;
  isFoundation?: boolean;
  expandedLessonId: string | null;
  onToggleLesson: (lessonId: string) => void;
}

const LessonGroup: React.FC<LessonGroupProps> = ({
  title,
  description,
  lessons,
  scopeId,
  isFoundation = false,
  expandedLessonId,
  onToggleLesson,
}) => {
  const grouped = useMemo(() => {
    const byTopic = new Map<string, ExamMapLesson[]>();
    for (const lesson of lessons) {
      const topicId = lesson.topicGroupId ?? 'topic.other';
      const list = byTopic.get(topicId) ?? [];
      list.push(lesson);
      byTopic.set(topicId, list);
    }
    return [...byTopic.entries()]
      .map(([topicId, topicLessons]) => ({
        topicId,
        titleFa: getExamMapTopicTitle(topicId),
        lessons: [...topicLessons].sort(
          (a, b) =>
            (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) ||
            a.titleFa.localeCompare(b.titleFa, 'fa'),
        ),
      }))
      .sort((a, b) => b.lessons.length - a.lessons.length);
  }, [lessons]);

  if (lessons.length === 0) return null;

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex items-start gap-2">
        <div className="mt-0.5 text-[var(--brand)]">
          {isFoundation ? (
            <GraduationCap className="h-4 w-4" aria-hidden="true" />
          ) : (
            <BookOpen className="h-4 w-4" aria-hidden="true" />
          )}
        </div>
        <div>
          <h2 className="text-sm font-extrabold text-[var(--text)]">
            {title}{' '}
            <span className="text-xs font-semibold tabular-nums text-[var(--text-3)]">
              ({toFaDigits(lessons.length)} درس)
            </span>
          </h2>
          {description && (
            <p className="mt-1 text-xs leading-6 text-[var(--text-3)]">{description}</p>
          )}
        </div>
      </div>
      <div className="space-y-4">
        {grouped.map((topic) => (
          <div key={topic.topicId} className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-2)]">
              <Layers className="h-3.5 w-3.5 text-[var(--brand)]" aria-hidden="true" />
              <span>{topic.titleFa}</span>
              <span className="text-[11px] font-normal tabular-nums text-[var(--text-3)]">
                {toFaDigits(topic.lessons.length)} درس
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2">
              {topic.lessons.map((lesson) => (
                <LessonCard
                  key={lesson.id}
                  lesson={lesson}
                  scopeId={scopeId}
                  isFoundation={isFoundation}
                  expanded={expandedLessonId === lesson.id}
                  onToggle={() => onToggleLesson(lesson.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

interface ExamMapLessonsViewProps {
  track?: string | null;
  level?: string | null;
  isDark?: boolean;
}

export const ExamMapLessonsView: React.FC<ExamMapLessonsViewProps> = ({
  track,
  level,
}) => {
  const defaultScopeId = useMemo(() => resolveExamMapScopeId(track, level), [track, level]);
  const [scopeId, setScopeId] = useState(defaultScopeId);
  const [query, setQuery] = useState('');
  const [topicFilter, setTopicFilter] = useState('all');
  const [kindFilter, setKindFilter] = useState('all');
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);

  useEffect(() => {
    setScopeId(defaultScopeId);
    setExpandedLessonId(null);
  }, [defaultScopeId]);

  const scope = getExamMapScope(scopeId);
  const study = useMemo(() => getStudyLessons(scopeId), [scopeId]);

  const relevantTopics = useMemo(() => {
    const ids = new Set(
      [...study.own, ...study.foundation]
        .map((lesson) => lesson.topicGroupId)
        .filter((id): id is string => Boolean(id)),
    );
    return EXAM_MAP_TOPICS.filter((topic) => ids.has(topic.id));
  }, [study]);

  const filterLessons = (lessons: ExamMapLesson[]) => {
    const needle = query.trim().toLowerCase();
    return lessons.filter((lesson) => {
      if (topicFilter !== 'all' && lesson.topicGroupId !== topicFilter) return false;
      if (kindFilter !== 'all' && lesson.kind !== kindFilter) return false;
      if (!needle) return true;
      return (
        lesson.titleFa.toLowerCase().includes(needle) ||
        lesson.aliases.some((alias) => alias.toLowerCase().includes(needle))
      );
    });
  };

  const filteredOwn = useMemo(
    () => filterLessons(study.own),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [study.own, query, topicFilter, kindFilter],
  );
  const filteredFoundation = useMemo(
    () => filterLessons(study.foundation),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [study.foundation, query, topicFilter, kindFilter],
  );

  const foundationQuestionCount = study.foundationScope?.questionCount ?? 0;
  const scopeOptions = EXAM_MAP_SCOPES.map((item) => ({
    value: item.id,
    label: `${item.shortTitleFa} — ${toFaDigits(item.lessonCount)} درس · ${toFaDigits(item.questionCount)} سؤال`,
  }));
  const topicOptions = [
    { value: 'all', label: 'همه موضوع‌ها' },
    ...relevantTopics.map((topic) => ({
      value: topic.id,
      label: topic.titleFa,
    })),
  ];
  const kindOptions = KIND_OPTIONS;

  return (
    <div className="space-y-4">
      <section className="glass-panel panel-hero space-y-3 p-4" aria-label="کتابخانهٔ درس‌ها">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--brand-soft)] text-[var(--brand)]">
            <BookOpen className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold leading-7 text-[var(--text)]">
              نقشهٔ درس‌های آزمون
            </h2>
            <p className="mt-1 text-xs leading-6 text-[var(--text-2)]">
              همهٔ درس‌ها، موضوع‌ها و جایگذاری سؤال‌ها از معماری ملی داده خوانده می‌شوند.
              هر درس فقط داخل مجموعهٔ رسمی خودش نگاشت می‌شود.
            </p>
          </div>
        </div>

        <GlassSelect
          label="مجموعهٔ آزمون"
          value={scopeId}
          options={scopeOptions}
          onValueChange={(value) => {
            setScopeId(value);
            setExpandedLessonId(null);
          }}
          ariaLabel="انتخاب مجموعهٔ آزمون"
          size="md"
        />

        {scope && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 px-3 py-2">
              <div className="text-[11px] text-[var(--text-3)]">درس‌های مجموعه</div>
              <div className="text-sm font-extrabold tabular-nums text-[var(--text)]">
                {toFaDigits(scope.lessonCount)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 px-3 py-2">
              <div className="text-[11px] text-[var(--text-3)]">سؤال‌های جایگذاری‌شده</div>
              <div className="text-sm font-extrabold tabular-nums text-[var(--text)]">
                {toFaDigits(scope.placedQuestionCount)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 px-3 py-2">
              <div className="text-[11px] text-[var(--text-3)]">ویرایش‌ها</div>
              <div className="text-sm font-extrabold tabular-nums text-[var(--text)]">
                {toFaDigits(scope.editionCount)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)]/70 px-3 py-2">
              <div className="text-[11px] text-[var(--text-3)]">سال‌های ثبت‌شده</div>
              <div className="text-sm font-extrabold tabular-nums text-[var(--text)]">
                {scope.years.length > 0
                  ? scope.years.map((year) => toFaDigits(year)).join('، ')
                  : 'ثبت نشده'}
              </div>
            </div>
          </div>
        )}

        {scope && scope.questionCount === 0 && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs leading-6 text-amber-800 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              برای «{scope.shortTitleFa}» هنوز سؤال canonical در مخزن ثبت نشده است؛ درس‌ها و
              جایگذاری آماده‌اند و هیچ سؤالی جعل نمی‌شود.
            </span>
          </div>
        )}

        {study.foundationScope && study.foundationInfo && (
          <div className="flex items-start gap-2 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)]/60 px-3 py-2.5 text-xs leading-6 text-[var(--text-2)]">
            <GraduationCap className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" aria-hidden="true" />
            <div>
              <div className="font-bold text-[var(--text)]">
                این مسیر شامل مباحث پایهٔ کارشناسی ارشد هم می‌شود
              </div>
              <div>
                {study.foundationScope.shortTitleFa}: {toFaDigits(study.foundation.length)} درس و{' '}
                {toFaDigits(foundationQuestionCount)} سؤال برای مرور پیش‌نیاز. {study.foundationInfo.noteFa}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="glass-panel space-y-3 p-4" aria-label="جست‌وجو و فیلتر درس‌ها">
        <label className="relative block">
          <span className="sr-only">جست‌وجوی درس</span>
          <Search
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-3)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="جست‌وجوی نام درس یا مترادف آن…"
            className="min-h-[44px] w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pr-9 pl-3 text-xs text-[var(--text)] placeholder:text-[var(--text-3)] focus:border-[var(--brand-border)] focus:outline-none"
          />
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <GlassSelect
            label="موضوع"
            value={topicFilter}
            options={topicOptions}
            onValueChange={setTopicFilter}
            ariaLabel="فیلتر موضوع"
            size="sm"
          />
          <GlassSelect
            label="نوع درس"
            value={kindFilter}
            options={kindOptions}
            onValueChange={setKindFilter}
            ariaLabel="فیلتر نوع درس"
            size="sm"
          />
        </div>
        <div className="text-[11px] text-[var(--text-3)]">
          نمایش {toFaDigits(filteredOwn.length)} درس از این مجموعه
          {study.foundationScope
            ? ` و ${toFaDigits(filteredFoundation.length)} درس پایهٔ ارشد`
            : ''}
        </div>
      </section>

      {filteredOwn.length === 0 && filteredFoundation.length === 0 && (
        <div className="glass-panel px-4 py-8 text-center text-xs leading-6 text-[var(--text-2)]">
          درسی با این فیلتر در این مجموعه پیدا نشد. فیلترها را پاک کنید یا مجموعهٔ دیگری را
          انتخاب کنید.
        </div>
      )}

      <LessonGroup
        title="درس‌های این مجموعه"
        description={
          scope?.collectionId
            ? `مجموعهٔ رسمی ${scope.shortTitleFa} — ${toFaDigits(scope.editionCount)} ویرایش و ${toFaDigits(scope.rangeCount)} بازهٔ دفترچه`
            : scope
              ? `آزمون ${scope.shortTitleFa}`
              : undefined
        }
        lessons={filteredOwn}
        scopeId={scopeId}
        expandedLessonId={expandedLessonId}
        onToggleLesson={(lessonId) =>
          setExpandedLessonId((prev) => (prev === lessonId ? null : lessonId))
        }
      />

      <LessonGroup
        title="مباحث پایهٔ کارشناسی ارشد برای مطالعهٔ دکتری"
        description={
          study.foundationInfo?.noteFa ??
          'این درس‌ها پیش‌نیاز مطالعهٔ دکتری هستند و هویت رسمی مجموعهٔ دکتری را تغییر نمی‌دهند.'
        }
        lessons={filteredFoundation}
        scopeId={scopeId}
        isFoundation
        expandedLessonId={expandedLessonId}
        onToggleLesson={(lessonId) =>
          setExpandedLessonId((prev) => (prev === lessonId ? null : lessonId))
        }
      />
    </div>
  );
};
