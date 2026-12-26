import React, { useMemo, useState } from 'react';
import { toFaDigits } from '../utils/persianDigits';
import {
  BUILDER_SIZE_OPTIONS,
  BUILDER_STEPS,
  EMPTY_BUILDER_DRAFT,
  buildSessionCandidates,
  builderStepIndex,
  canAdvanceBuilder,
  estimateSessionMinutes,
  evaluateEligibility,
  nextBuilderStep,
  previousBuilderStep,
  type BuilderCandidate,
  type BuilderDraft,
  type BuilderStepId,
} from '../lib/examBuilder';
import {
  PRACTICE_MODE_DESCRIPTIONS,
  PRACTICE_MODE_LABELS,
  PRACTICE_MODE_ORDER,
} from '../lib/practiceModes';
import type { KnowledgeNode, QuestionItem } from '../data/konkorData';
import { getCourseSectionForNode, getCourseSectionForQuestion } from '../data/subjectHubMeta';
import { isNodeAllowedBySubjects, isSectionAllowedBySubjects } from '../lib/subjectFilter';
import { ChevronLeft, ChevronRight, Play, Filter, Clock } from 'lucide-react';

interface ExamBuilderViewProps {
  nodes: KnowledgeNode[];
  questions: QuestionItem[];
  selectedSubjectIds?: string[];
  onStart: (questions: QuestionItem[]) => void;
  onCancel?: () => void;
}

/**
 * آزمون‌ساز چهارگامی.
 *
 * گام‌ها: دامنهٔ درس، مبحث، اندازه و حالت، پیش‌نمایش. شمارش هر گام پیش از
 * رفتن به گام بعد دیده می‌شود تا جلسهٔ خالی ساخته نشود. هیچ سؤالی از دامنهٔ
 * انتخاب‌شده بیرون نمی‌رود.
 */
export const ExamBuilderView: React.FC<ExamBuilderViewProps> = ({
  nodes,
  questions,
  selectedSubjectIds = [],
  onStart,
  onCancel,
}) => {
  const [step, setStep] = useState<BuilderStepId>('scope');
  const [draft, setDraft] = useState<BuilderDraft>(EMPTY_BUILDER_DRAFT);

  const allowedNodes = useMemo(
    () => nodes.filter((node) => isNodeAllowedBySubjects(node, selectedSubjectIds)),
    [nodes, selectedSubjectIds],
  );

  const allowedNodeIds = useMemo(() => new Set(allowedNodes.map((n) => n.id)), [allowedNodes]);

  const candidates = useMemo<BuilderCandidate[]>(
    () =>
      questions
        .filter((question) => !question.isQuarantinedProof)
        .filter((question) => selectedSubjectIds.length === 0 || allowedNodeIds.has(question.nodeId))
        .map((question) => {
          const sectionId = getCourseSectionForQuestion(question, allowedNodes);
          return {
            id: question.id,
            nodeId: question.nodeId,
            // سؤال بدون نگاشت در هیچ فیلتر درسی پیشنهاد نمی‌شود.
            courseSectionId: sectionId === 'unmapped' ? undefined : sectionId,
            expectedTimeMs: question.expectedTimeMs,
            lessonLevel: question.lessonLevel,
          };
        })
        .filter((candidate) => !candidate.courseSectionId || isSectionAllowedBySubjects(candidate.courseSectionId, selectedSubjectIds)),
    [questions, allowedNodes, allowedNodeIds, selectedSubjectIds],
  );

  const courses = useMemo(() => {
    const seen = new Map<string, { id: string; label: string }>();
    for (const node of allowedNodes) {
      const sectionId = getCourseSectionForNode(node);
      if (sectionId === 'unmapped') continue;
      if (!seen.has(sectionId)) seen.set(sectionId, { id: sectionId, label: node.course });
    }
    return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label, 'fa'));
  }, [allowedNodes]);

  const scopedNodes = useMemo(() => {
    const scopedIds = new Set(
      candidates
        .filter(
          (candidate) =>
            draft.courseSectionIds.length === 0 ||
            (candidate.courseSectionId && draft.courseSectionIds.includes(candidate.courseSectionId)),
        )
        .map((candidate) => candidate.nodeId),
    );
    return nodes.filter((node) => scopedIds.has(node.id));
  }, [nodes, candidates, draft.courseSectionIds]);

  const eligibility = useMemo(() => evaluateEligibility(candidates, draft), [candidates, draft]);
  const estimatedMinutes = useMemo(() => estimateSessionMinutes(candidates, draft), [candidates, draft]);
  const selectedIds = useMemo(
    () => new Set(buildSessionCandidates(candidates, draft).map((item) => item.id)),
    [candidates, draft],
  );

  const toggleCourse = (course: string) => {
    setDraft((prev) => ({
      ...prev,
      courseSectionIds: prev.courseSectionIds.includes(course)
        ? prev.courseSectionIds.filter((item) => item !== course)
        : [...prev.courseSectionIds, course],
      nodeIds: [],
    }));
  };

  const toggleNode = (nodeId: string) => {
    setDraft((prev) => ({
      ...prev,
      nodeIds: prev.nodeIds.includes(nodeId)
        ? prev.nodeIds.filter((item) => item !== nodeId)
        : [...prev.nodeIds, nodeId],
    }));
  };

  const start = () => {
    const chosen = questions.filter((question) => selectedIds.has(question.id));
    if (chosen.length > 0) onStart(chosen);
  };

  const stepIndex = builderStepIndex(step);

  return (
    <div className="space-y-3">
      <div className="panel p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-extrabold text-slate-900 dark:text-white">ساخت آزمون سفارشی</h2>
            <p className="mt-1 text-xs leading-6 text-slate-500 dark:text-slate-400">
              چهار گام؛ در هر گام تعداد سؤال‌های واجد شرایط را می‌بینی.
            </p>
          </div>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] rounded-xl border border-[var(--card-outline)] px-3 text-xs font-bold text-slate-600 dark:text-slate-300"
            >
              بستن
            </button>
          )}
        </div>

        <ol className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4" aria-label="گام‌های ساخت آزمون">
          {BUILDER_STEPS.map((item, index) => (
            <li key={item.id}>
              <span
                aria-current={item.id === step ? 'step' : undefined}
                className={`block rounded-lg px-2 py-1.5 text-center text-xs font-bold ${
                  item.id === step
                    ? 'bg-[var(--brand)] text-[var(--brand-ink)]'
                    : index < stepIndex
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[var(--paper)] text-slate-500 dark:text-slate-400'
                }`}
              >
                {toFaDigits(index + 1)}. {item.title}
              </span>
            </li>
          ))}
        </ol>
      </div>

      {step === 'scope' && (
        <section className="panel space-y-2 p-4" aria-label="دامنهٔ درس">
          <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
            {BUILDER_STEPS[0].hint} نبود انتخاب یعنی همهٔ درس‌ها.
          </p>
          <div className="flex flex-wrap gap-2">
            {courses.map((course) => (
              <button
                key={course.id}
                type="button"
                aria-pressed={draft.courseSectionIds.includes(course.id)}
                onClick={() => toggleCourse(course.id)}
                className={`min-h-[44px] rounded-xl border px-3 text-xs font-bold ${
                  draft.courseSectionIds.includes(course.id)
                    ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-slate-900 dark:text-white'
                    : 'border-[var(--card-outline)] text-slate-600 dark:text-slate-300'
                }`}
              >
                {course.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            <Filter className="ml-1 inline h-3.5 w-3.5" aria-hidden="true" />
            {toFaDigits(eligibility.afterScope)} سؤال در این دامنه
          </p>
        </section>
      )}

      {step === 'topic' && (
        <section className="panel space-y-2 p-4" aria-label="انتخاب مبحث">
          <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
            {BUILDER_STEPS[1].hint} نبود انتخاب یعنی همهٔ مباحث همین دامنه.
          </p>
          <div className="flex max-h-[320px] flex-wrap gap-2 overflow-y-auto">
            {scopedNodes.map((node) => (
              <button
                key={node.id}
                type="button"
                aria-pressed={draft.nodeIds.includes(node.id)}
                onClick={() => toggleNode(node.id)}
                className={`min-h-[44px] rounded-xl border px-3 text-right text-xs font-bold ${
                  draft.nodeIds.includes(node.id)
                    ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-slate-900 dark:text-white'
                    : 'border-[var(--card-outline)] text-slate-600 dark:text-slate-300'
                }`}
              >
                {node.topic}
              </button>
            ))}
            {scopedNodes.length === 0 && (
              <p className="text-xs text-slate-500 dark:text-slate-400">در این دامنه مبحثی ثبت نشده است.</p>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {toFaDigits(eligibility.afterTopic)} سؤال با این مباحث
          </p>
        </section>
      )}

      {step === 'size' && (
        <section className="panel space-y-3 p-4" aria-label="اندازه و حالت جلسه">
          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">تعداد سؤال</h3>
            <div className="mt-2 flex flex-wrap gap-2">
              {BUILDER_SIZE_OPTIONS.map((size) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={draft.size === size}
                  onClick={() => setDraft((prev) => ({ ...prev, size }))}
                  className={`min-h-[44px] min-w-[64px] rounded-xl border px-3 text-sm font-bold tabular-nums ${
                    draft.size === size
                      ? 'border-[var(--brand)] bg-[var(--brand)]/10 text-slate-900 dark:text-white'
                      : 'border-[var(--card-outline)] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {toFaDigits(size)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold text-slate-900 dark:text-white">حالت تمرین</h3>
            <div className="mt-2 space-y-2">
              {PRACTICE_MODE_ORDER.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={draft.mode === mode}
                  onClick={() => setDraft((prev) => ({ ...prev, mode }))}
                  className={`min-h-[44px] w-full rounded-xl border px-3 py-2 text-right ${
                    draft.mode === mode
                      ? 'border-[var(--brand)] bg-[var(--brand)]/10'
                      : 'border-[var(--card-outline)]'
                  }`}
                >
                  <strong className="block text-xs text-slate-900 dark:text-white">
                    {PRACTICE_MODE_LABELS[mode]}
                  </strong>
                  <span className="block text-[11px] leading-5 text-slate-500 dark:text-slate-400">
                    {PRACTICE_MODE_DESCRIPTIONS[mode]}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {step === 'review' && (
        <section className="panel space-y-3 p-4" aria-label="پیش‌نمایش جلسه">
          <div className="grid grid-cols-2 gap-2">
            <div className="panel-inset p-3">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">سؤال جلسه</span>
              <strong className="mt-1 block text-xl tabular-nums text-slate-900 dark:text-white">
                {toFaDigits(eligibility.selected)}
              </strong>
            </div>
            <div className="panel-inset p-3">
              <span className="block text-[11px] text-slate-500 dark:text-slate-400">زمان تخمینی</span>
              <strong className="mt-1 block text-xl tabular-nums text-slate-900 dark:text-white">
                {toFaDigits(estimatedMinutes)} دقیقه
              </strong>
            </div>
          </div>
          <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">
            حالت: {PRACTICE_MODE_LABELS[draft.mode]} · {PRACTICE_MODE_DESCRIPTIONS[draft.mode]}
          </p>
          <p className="rounded-xl bg-[var(--paper)] px-3 py-2 text-[11px] leading-6 text-slate-600 dark:text-slate-300">
            {eligibility.levelCounts.foundation +
              eligibility.levelCounts.intermediate +
              eligibility.levelCounts.advanced >
            0
              ? `ترتیب جلسه از پایه به پیشرفته است؛ ${toFaDigits(eligibility.levelCounts.unclassified)} سؤال بدون سطح در پایان می‌آید.`
              : 'سطح سؤال‌های این جلسه هنوز ثبت نشده است؛ ترتیب آن‌ها بر پایهٔ دادهٔ جلسه می‌ماند و برچسب سطح جعل نمی‌شود.'}
          </p>
          {eligibility.warnings.length > 0 && (
            <ul className="space-y-1 rounded-xl bg-amber-500/10 p-3 text-[11px] leading-6 text-amber-800 dark:text-amber-300">
              {eligibility.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
          )}
          <button
            type="button"
            disabled={eligibility.selected === 0}
            onClick={start}
            className="cta disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            شروع جلسه ({toFaDigits(eligibility.selected)} سؤال)
          </button>
          <p className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            زمان از دادهٔ هر سؤال خوانده می‌شود، نه از تخمین ثابت.
          </p>
        </section>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          disabled={stepIndex === 0}
          onClick={() => setStep(previousBuilderStep(step))}
          className="min-h-[44px] rounded-xl border border-[var(--card-outline)] px-4 text-xs font-bold text-slate-600 disabled:opacity-40 dark:text-slate-300"
        >
          <ChevronRight className="ml-1 inline h-4 w-4" aria-hidden="true" />
          گام قبل
        </button>
        {step !== 'review' && (
          <button
            type="button"
            disabled={!canAdvanceBuilder(step, draft, eligibility)}
            onClick={() => setStep(nextBuilderStep(step))}
            className="min-h-[44px] rounded-xl bg-[var(--brand)] px-4 text-xs font-bold text-[var(--brand-ink)] disabled:opacity-40"
          >
            گام بعد
            <ChevronLeft className="mr-1 inline h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
