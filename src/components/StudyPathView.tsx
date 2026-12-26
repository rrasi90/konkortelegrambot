import React, { useMemo, useState } from 'react';
import type { InteractiveLesson, KnowledgeNode, NodeDependency } from '../data/konkorData';
import type { LearnerSixDState } from '../engine/aelEngine';
import { toFaDigits } from '../utils/persianDigits';
import { MathText } from './MathText';
import { lessonLevelFromNodeLayer, lessonLevelRank } from '../data/lessonLevel';
import { BookOpen, ChevronLeft, Layers, Play, ShieldCheck, Link2 } from 'lucide-react';

interface StudyPathViewProps {
  nodes: KnowledgeNode[];
  lessons: Record<string, InteractiveLesson>;
  dependencies: NodeDependency[];
  nodeStates: Record<string, LearnerSixDState>;
  onStartPractice: (nodeId: string) => void;
}

interface ChapterGroup {
  key: string;
  course: string;
  chapter: string;
  nodes: KnowledgeNode[];
  prerequisites: string[];
  provenCount: number;
}

const COVERAGE_LABELS: Record<string, string> = {
  unseen: 'دیده‌نشده',
  weak: 'ضعیف',
  learning: 'در حال یادگیری',
  needs_proof: 'نیازمند اثبات',
  proven: 'اثبات‌شده',
  mastered: 'تثبیت‌شده',
};

/**
 * مسیر فصل.
 *
 * ورود به درس از مسیر فصل انجام می‌شود، نه از فهرست کتاب. هر فصل پیش‌نیازهای
 * مفهومی و تعداد مباحث تثبیت‌شده را نشان می‌دهد. صفحهٔ مبحث همان‌جا باز می‌شود
 * و چهار بخش دارد: هدف، آموزش، نکتهٔ کنکوری و منبع.
 */
export const StudyPathView: React.FC<StudyPathViewProps> = ({
  nodes,
  lessons,
  dependencies,
  nodeStates,
  onStartPractice,
}) => {
  const [openChapter, setOpenChapter] = useState<string | null>(null);
  const [openNodeId, setOpenNodeId] = useState<string | null>(null);

  const chapters = useMemo<ChapterGroup[]>(() => {
    const groups = new Map<string, KnowledgeNode[]>();
    for (const node of nodes) {
      const key = `${node.course} · ${node.chapter}`;
      const list = groups.get(key) ?? [];
      list.push(node);
      groups.set(key, list);
    }
    return [...groups.entries()].map(([key, chapterNodes]) => {
      const ids = new Set(chapterNodes.map((node) => node.id));
      const prerequisites = [
        ...new Set(
          dependencies
            .filter(
              (dependency) =>
                dependency.relation === 'prerequisite' &&
                ids.has(dependency.target) &&
                !ids.has(dependency.source),
            )
            .map((dependency) => nodes.find((node) => node.id === dependency.source)?.topic)
            .filter((topic): topic is string => typeof topic === 'string'),
        ),
      ];
      const provenCount = chapterNodes.filter((node) => {
        const status = nodeStates[node.id]?.coverageStatus;
        return status === 'proven' || status === 'mastered';
      }).length;
      return {
        key,
        course: chapterNodes[0].course,
        chapter: chapterNodes[0].chapter,
        nodes: [...chapterNodes].sort(
          (a, b) =>
            lessonLevelRank(lessonLevelFromNodeLayer(a.graphPos.layer)) -
            lessonLevelRank(lessonLevelFromNodeLayer(b.graphPos.layer)),
        ),
        prerequisites,
        provenCount,
      };
    });
  }, [nodes, dependencies, nodeStates]);

  const activeNode = nodes.find((node) => node.id === openNodeId) ?? null;
  const activeLesson = activeNode ? lessons[activeNode.id] : undefined;

  return (
    <div className="space-y-3">
      <section className="panel p-4">
        <h2 className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
          <Layers className="h-4 w-4 text-slate-500" aria-hidden="true" />
          مسیر فصل
        </h2>
        <p className="mt-1 text-xs leading-6 text-slate-500 dark:text-slate-400">
          هر فصل با پیش‌نیاز و شمار مباحث تثبیت‌شده می‌آید؛ از همین‌جا وارد مبحث شو.
        </p>
        <p className="mt-2 rounded-lg bg-amber-500/10 px-3 py-2 text-[11px] leading-6 text-amber-800 dark:text-amber-300">
          محدودیت منبع: هر کتاب فقط ده فصل کلیدی دارد و فراوانی سؤال از دفترچه‌های
          کارشناسی ارشد برآورد شده است؛ این عدد اهمیت دکتری نیست.
        </p>
      </section>

      <div className="space-y-2">
        {chapters.map((chapter) => {
          const isOpen = openChapter === chapter.key;
          return (
            <div key={chapter.key} className="panel overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenChapter(isOpen ? null : chapter.key)}
                aria-expanded={isOpen}
                className="flex min-h-[44px] w-full items-start justify-between gap-3 p-4 text-right"
              >
                <span className="min-w-0">
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">{chapter.course}</span>
                  <strong className="mt-0.5 block text-sm text-slate-900 dark:text-white">{chapter.chapter}</strong>
                  <span className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{toFaDigits(chapter.nodes.length)} مبحث</span>
                    <span>·</span>
                    <span className="text-emerald-700 dark:text-emerald-300">
                      {toFaDigits(chapter.provenCount)} تثبیت‌شده
                    </span>
                    {chapter.prerequisites.length > 0 && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Link2 className="h-3 w-3" aria-hidden="true" />
                          {toFaDigits(chapter.prerequisites.length)} پیش‌نیاز
                        </span>
                      </>
                    )}
                  </span>
                </span>
                <ChevronLeft
                  className={`mt-1 h-4 w-4 shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${
                    isOpen ? '-rotate-90' : ''
                  }`}
                  aria-hidden="true"
                />
              </button>

              {isOpen && (
                <div className="space-y-2 border-t border-[var(--card-outline)] p-3">
                  {chapter.prerequisites.length > 0 && (
                    <p className="text-[11px] leading-6 text-slate-500 dark:text-slate-400">
                      پیش‌نیاز پیشنهادی: {chapter.prerequisites.slice(0, 4).join('، ')}
                    </p>
                  )}
                  {chapter.nodes.map((node) => {
                    const status = nodeStates[node.id]?.coverageStatus ?? 'unseen';
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() => setOpenNodeId(openNodeId === node.id ? null : node.id)}
                        className={`flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right ${
                          openNodeId === node.id
                            ? 'border-[var(--brand)] bg-[var(--brand)]/10'
                            : 'border-[var(--card-outline)]'
                        }`}
                      >
                        <span className="min-w-0">
                          <strong className="block truncate text-xs text-slate-900 dark:text-white">
                            {node.topic}
                          </strong>
                          <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                            {COVERAGE_LABELS[status] ?? status} · {node.chapter}
                          </span>
                        </span>
                        <ChevronLeft className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {activeNode && (
        <section className="panel space-y-3 p-4" aria-label={`مبحث ${activeNode.topic}`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">مبحث</span>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">{activeNode.topic}</h3>
            </div>
            <button
              type="button"
              onClick={() => setOpenNodeId(null)}
              className="min-h-[44px] rounded-xl border border-[var(--card-outline)] px-3 text-[11px] font-bold text-slate-600 dark:text-slate-300"
            >
              بستن
            </button>
          </div>

          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">هدف</h4>
            <p className="mt-1 text-xs leading-6 text-slate-600 dark:text-slate-300">
              {activeLesson?.summary ?? `این مبحث با تسلط بر «${activeNode.topic}» و تمرین کوتاه بسته می‌شود.`}
            </p>
          </div>

          {activeLesson && activeLesson.microSteps.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">آموزش</h4>
              <ol className="mt-1 space-y-2">
                {activeLesson.microSteps.slice(0, 4).map((step) => (
                  <li key={step.stepNumber} className="panel-inset p-2.5">
                    <span className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                      گام {toFaDigits(step.stepNumber)}: {step.title}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-6 text-slate-600 dark:text-slate-300">
                      <MathText text={step.content} />
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {activeLesson && activeLesson.konkoorTips.length > 0 && (
            <div>
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">نکتهٔ کنکوری</h4>
              <ul className="mt-1 space-y-1 text-[11px] leading-6 text-slate-600 dark:text-slate-300">
                {activeLesson.konkoorTips.slice(0, 3).map((tip) => (
                  <li key={tip}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-start gap-1.5 text-[11px] leading-6 text-slate-500 dark:text-slate-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            منبع: {activeNode.sourceBookCitation}
          </div>

          <button
            type="button"
            onClick={() => onStartPractice(activeNode.id)}
            className="cta"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            تمرین کوتاه همین مبحث
          </button>
        </section>
      )}

      {chapters.length === 0 && (
        <div className="panel p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          <BookOpen className="mx-auto mb-2 h-6 w-6" aria-hidden="true" />
          برای این درس فصلی ثبت نشده است.
        </div>
      )}
    </div>
  );
};
