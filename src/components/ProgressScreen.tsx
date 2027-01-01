import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpLeft,
  CalendarClock,
  Flame,
  Play,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  LearnerSixDState,
  MultiYearFrequencyInsight,
  ROINodeRanking,
  ReviewCard,
  UserStats,
} from '../engine/aelEngine';
import type {
  InteractiveLesson,
  KnowledgeNode,
  NodeDependency,
  QuestionItem,
  TrackId,
} from '../data/konkorData';
import type { StudyPlan } from '../lib/studyPlan';
import {
  SUBJECT_COURSE_DEFINITIONS,
  getCourseSectionForNode,
} from '../data/subjectHubMeta';
import type { KonkorCourseSectionId } from '../data/yearlyKonkorExams';
import { toFaDigits } from '../utils/persianDigits';
import { StudyPlanCard } from './StudyPlanCard';
import { MasteryVelocityChart } from './MasteryVelocityChart';
import { GlassButton } from './ui/glass-button';
import { Page, PageHeader, Section, Segmented, type SubjectKey } from './ui';

export type ProgressSubTab = 'summary' | 'priorities' | 'velocity';

interface ProgressScreenProps {
  examDate: string | null;
  onExamDateChange: (iso: string | null) => void;
  showWeeklyPlan: boolean;
  weeklyPlan: StudyPlan;
  budgetMinutes: number;
  onApplyDailyMinutes: (minutes: number) => void;
  nodes: KnowledgeNode[];
  dependencies: NodeDependency[];
  questions: QuestionItem[];
  lessons: Record<string, InteractiveLesson>;
  stats: UserStats;
  nodeStates: Record<string, LearnerSixDState>;
  queue: ReviewCard[];
  dueMistakeCards: number;
  roiRankings: ROINodeRanking[];
  examFrequencyList: MultiYearFrequencyInsight[];
  examFrequencyMap: Record<string, MultiYearFrequencyInsight>;
  onStartDailySession: () => void;
  onStartFlashcardReview: () => void;
  onStartNightQuiz: () => void;
  onOpenPlacementModal: () => void;
  onOpenTelegramBotSimulator: () => void;
  onOpenYearlyExam: (year?: number) => void;
  onChangeStudyMode: (mode: UserStats['studyMode']) => void;
  onUpdateStudyPreferences: (prefs: Partial<UserStats>) => void;
  onToggleTrack: (track: TrackId) => void;
  onUseStreakFreeze: () => void;
  onStartPracticeNode: (nodeId: string, mode: 'practice' | 'proof' | 'remedial') => void;
  onOpenLessonNode?: (nodeId: string) => void;
  onNavigateTab: (tab: 'study' | 'map' | 'lessons' | 'exams' | 'notebook' | 'patches' | 'subject_hub') => void;
  onSelectSubject: (subjectId: KonkorCourseSectionId) => void;
  onResetToZeroState: () => void;
  /** جای کارت لیگ مطالعه؛ از App تزریق می‌شود. */
  leagueSlot?: React.ReactNode;
}

function getDaysUntil(iso: string | null): number | null {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const target = Date.UTC(
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)) - 1,
    Number(iso.slice(8, 10)),
  );
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / 86400000);
}

function masteryStatusLabel(score: number): string {
  if (score >= 80) return 'مسلط';
  if (score >= 55) return 'در حال تثبیت';
  if (score >= 25) return 'نیازمند تمرین';
  return 'شروع نشده';
}

export const ProgressScreen: React.FC<ProgressScreenProps> = ({
  examDate,
  showWeeklyPlan,
  weeklyPlan,
  budgetMinutes,
  onApplyDailyMinutes,
  nodes,
  stats,
  nodeStates,
  queue,
  dueMistakeCards,
  roiRankings,
  examFrequencyList,
  onStartDailySession,
  onOpenPlacementModal,
  onStartPracticeNode,
  onNavigateTab,
  onSelectSubject,
  leagueSlot,
}) => {
  const [subTab, setSubTab] = useState<ProgressSubTab>('summary');

  const totalAnswered = stats.correctCount + stats.wrongCount;
  const avgMastery = useMemo(() => {
    if (nodes.length === 0) return 0;
    const sum = nodes.reduce((acc, node) => acc + (nodeStates[node.id]?.masteryScore ?? 0), 0);
    return Math.round(sum / nodes.length);
  }, [nodes, nodeStates]);

  const accuracy = useMemo(() => {
    if (totalAnswered === 0) return 0;
    return Math.round((stats.correctCount / totalAnswered) * 100);
  }, [stats.correctCount, totalAnswered]);

  const daysLeft = getDaysUntil(examDate);

  const subjectRows = useMemo(() => {
    return SUBJECT_COURSE_DEFINITIONS.map((subject) => {
      const subjectNodes = nodes.filter(
        (node) => getCourseSectionForNode(node) === subject.id,
      );
      if (subjectNodes.length === 0) return null;
      const masteredCount = subjectNodes.filter(
        (n) => (nodeStates[n.id]?.masteryScore ?? 0) >= 75,
      ).length;
      const mastery = Math.round(
        subjectNodes.reduce(
          (sum, node) => sum + (nodeStates[node.id]?.masteryScore ?? 0),
          0,
        ) / subjectNodes.length,
      );
      return {
        id: subject.id,
        title: subject.shortTitle,
        mastery,
        masteredCount,
        totalTopics: subjectNodes.length,
      };
    }).filter((item): item is NonNullable<typeof item> => item !== null);
  }, [nodes, nodeStates]);

  const weakTopics = useMemo(() => {
    return [...roiRankings]
      .sort((a, b) => a.state.masteryScore - b.state.masteryScore)
      .slice(0, 3);
  }, [roiRankings]);

  const highFreqTopics = useMemo(() => {
    return [...examFrequencyList]
      .sort((a, b) => b.appearanceCount - a.appearanceCount)
      .slice(0, 6);
  }, [examFrequencyList]);

  const nodeById = useMemo(() => {
    return new Map(nodes.map((n) => [n.id, n]));
  }, [nodes]);

  const ringRadius = 38;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.min(Math.max(avgMastery, 0), 100) / 100);

  return (
    <Page wide className="px-0 pt-1">
      <PageHeader
        title="پیشرفت و تحلیل"
        subtitle="میزان تسلط درس‌ها، اولویت‌های پربازده و روند پاسخ‌دهی"
      />

      <div className="mb-5">
        <Segmented<ProgressSubTab>
          ariaLabel="بخش‌های پیشرفت"
          value={subTab}
          onChange={setSubTab}
          options={[
            { id: 'summary', label: 'خلاصه' },
            { id: 'priorities', label: 'اولویت‌ها' },
            { id: 'velocity', label: 'روند' },
          ]}
        />
      </div>

      {subTab === 'summary' && (
        <div className="space-y-5">
          {leagueSlot}
          {/* کارت اصلی آمادگی با فرمول شیشهٔ مایع ۲۰۲۶ */}
          <section className="glass p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-5">
              <div className="flex items-center gap-4 min-w-0">
                <div className="relative h-24 w-24 shrink-0 flex items-center justify-center">
                  <svg viewBox="0 0 96 96" className="h-24 w-24 -rotate-90" aria-hidden="true">
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      className="text-[var(--border-strong)] opacity-45"
                    />
                    <circle
                      cx="48"
                      cy="48"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--brand)"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      style={{ transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)' }}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-xl font-extrabold tabular-nums text-[var(--text)]">
                      {toFaDigits(avgMastery)}٪
                    </span>
                    <span className="text-[11px] text-[var(--text-3)]">تسلط</span>
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--brand)]">
                    <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{masteryStatusLabel(avgMastery)}</span>
                  </span>
                  <h2 className="text-lg font-extrabold text-[var(--text)] leading-snug">
                    {totalAnswered > 0
                      ? `${toFaDigits(totalAnswered)} پاسخ ثبت شده`
                      : 'آمادهٔ شروع سنجش'}
                  </h2>
                  <p className="text-xs leading-6 text-[var(--text-2)]">
                    {totalAnswered > 0
                      ? `از ${toFaDigits(totalAnswered)} تست، ${toFaDigits(stats.correctCount)} پاسخ درست و ${toFaDigits(stats.wrongCount)} پاسخ غلط ثبت شده است.`
                      : 'با حل چند تست، وضعیت واقعی تسلط درس‌ها در این بخش شکل می‌گیرد.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                <GlassButton
                  type="button"
                  size="md"
                  material="tinted"
                  onClick={onStartDailySession}
                  className="w-full sm:w-auto"
                >
                  <Play className="h-4 w-4" aria-hidden="true" />
                  <span>{queue.length > 0 ? 'ادامهٔ مرور امروز' : 'شروع تمرین'}</span>
                </GlassButton>
              </div>
            </div>

            {/* ردیف ۳ ستونهٔ شاخص‌های کلیدی */}
            <div className="mt-5 grid grid-cols-3 gap-2.5 pt-4 border-t border-[var(--border)]">
              <div className="text-center">
                <div className="text-lg font-extrabold tabular-nums text-[var(--text)]">
                  {toFaDigits(accuracy)}٪
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-3)]">دقت پاسخ</div>
              </div>
              <div className="text-center border-x border-[var(--border)]">
                <div className="inline-flex items-center justify-center gap-1 text-lg font-extrabold tabular-nums text-[var(--attention)]">
                  <Flame className="h-4 w-4" aria-hidden="true" />
                  <span>{toFaDigits(stats.streakDays)}</span>
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-3)]">روز پیاپی</div>
              </div>
              <div className="text-center">
                <div className="inline-flex items-center justify-center gap-1 text-lg font-extrabold tabular-nums text-[var(--text)]">
                  <CalendarClock className="h-4 w-4 text-[var(--brand)]" aria-hidden="true" />
                  <span>
                    {daysLeft !== null && daysLeft >= 0 ? toFaDigits(daysLeft) : '—'}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[var(--text-3)]">
                  {daysLeft !== null && daysLeft >= 0 ? 'روز تا آزمون' : 'زمان آزمون'}
                </div>
              </div>
            </div>
          </section>

          {/* هشدار مرور اشتباه‌ها در صورت وجود سررسید */}
          {dueMistakeCards > 0 && (
            <button
              type="button"
              onClick={() => onNavigateTab('notebook')}
              className="glass flex w-full items-center justify-between gap-3 p-4 text-start transition-transform active:scale-[0.985]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--attention-soft)] text-[var(--attention)]">
                  <AlertCircle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-bold text-[var(--text)]">
                    {toFaDigits(dueMistakeCards)} اشتباه آمادهٔ مرور است
                  </div>
                  <div className="text-xs text-[var(--text-2)]">
                    بازبینی سؤال‌های غلط، بیشترین اثر را روی درصد آزمون دارد.
                  </div>
                </div>
              </div>
              <ArrowUpLeft className="h-4 w-4 shrink-0 text-[var(--text-3)]" aria-hidden="true" />
            </button>
          )}

          {showWeeklyPlan && (
            <StudyPlanCard
              plan={weeklyPlan}
              dailyMinutes={budgetMinutes}
              onApply={onApplyDailyMinutes}
            />
          )}

          {/* وضعیت درس به درس */}
          <Section title="وضعیت درس به درس">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {subjectRows.map((subject) => (
                <button
                  key={subject.id}
                  type="button"
                  data-subject={subject.id as SubjectKey}
                  onClick={() => onSelectSubject(subject.id)}
                  className="subject-row"
                >
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-2 text-sm font-bold text-[var(--text)]">
                      <span className="subj-dot" aria-hidden="true" />
                      <span className="truncate">{subject.title}</span>
                    </span>
                    <span className="shrink-0 text-sm font-extrabold tabular-nums text-[var(--text)]">
                      {toFaDigits(subject.mastery)}٪
                    </span>
                  </div>
                  <div className="pbar-track block mb-2">
                    <span
                      className="pbar-fill block"
                      style={{
                        width: `${subject.mastery}%`,
                        background: 'var(--subject-line)',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[var(--text-3)]">
                    <span>{masteryStatusLabel(subject.mastery)}</span>
                    <span className="tabular-nums">
                      {toFaDigits(subject.masteredCount)} از {toFaDigits(subject.totalTopics)} مبحث
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </Section>

          {/* ضعیف‌ترین مباحث برای اقدام سریع */}
          {weakTopics.length > 0 && (
            <Section title="پیشنهاد برای تمرین بعدی">
              <div className="space-y-2.5">
                {weakTopics.map((item) => (
                  <div
                    key={item.node.id}
                    className="glass flex items-center justify-between gap-3 p-4"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="truncate text-sm font-bold text-[var(--text)]">
                        {item.node.topic}
                      </div>
                      <div className="truncate text-xs text-[var(--text-2)] tabular-nums">
                        {item.node.course} · تسلط {toFaDigits(item.state.masteryScore)}٪
                      </div>
                    </div>
                    <GlassButton
                      type="button"
                      size="sm"
                      material="tinted"
                      onClick={() => onStartPracticeNode(item.node.id, 'practice')}
                      className="shrink-0"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>تمرین</span>
                    </GlassButton>
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>
      )}

      {subTab === 'priorities' && (
        <div className="space-y-5">
          <Section title="مباحث پربازده برای تمرین">
            <div className="space-y-2.5">
              {roiRankings.slice(0, 8).map((item, idx) => (
                <div
                  key={item.node.id}
                  className="glass flex items-center justify-between gap-3 p-4"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--brand-soft)] text-xs font-extrabold tabular-nums text-[var(--brand)]">
                      {toFaDigits(idx + 1)}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-bold text-[var(--text)] truncate">
                        {item.node.topic}
                      </div>
                      <div className="text-xs text-[var(--text-2)] truncate tabular-nums">
                        {item.node.course} · تسلط {toFaDigits(item.state.masteryScore)}٪ ·{' '}
                        {toFaDigits(item.examFrequencyInsight.appearanceCount)} دوره تکرار
                      </div>
                    </div>
                  </div>
                  <GlassButton
                    type="button"
                    size="sm"
                    material="tinted"
                    onClick={() => onStartPracticeNode(item.node.id, 'practice')}
                    className="shrink-0"
                  >
                    <Target className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>حل تست</span>
                  </GlassButton>
                </div>
              ))}
            </div>
          </Section>

          <Section title="پرتکرارترین مباحث آزمون‌های گذشته">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {highFreqTopics.map((freq) => {
                const node = nodeById.get(freq.nodeId);
                if (!node) return null;
                return (
                  <div
                    key={freq.nodeId}
                    className="glass flex flex-col justify-between gap-3 p-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="chip">{toFaDigits(freq.appearanceCount)} دوره کنکور</span>
                        <span className="text-[11px] text-[var(--text-3)]">
                          تسلط {toFaDigits(nodeStates[node.id]?.masteryScore ?? 0)}٪
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[var(--text)] leading-6">
                        {node.topic}
                      </h3>
                      <p className="text-xs text-[var(--text-2)] truncate">{node.course}</p>
                    </div>
                    <GlassButton
                      type="button"
                      size="sm"
                      material="clear"
                      onClick={() => onStartPracticeNode(node.id, 'practice')}
                      className="w-full"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>شروع تست این مبحث</span>
                    </GlassButton>
                  </div>
                );
              })}
            </div>
          </Section>
        </div>
      )}

      {subTab === 'velocity' && (
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-3">
            <div className="glass p-4 text-center">
              <div className="text-xl font-extrabold tabular-nums text-[var(--success)]">
                {toFaDigits(stats.correctCount)}
              </div>
              <div className="mt-1 text-xs text-[var(--text-3)]">پاسخ درست</div>
            </div>
            <div className="glass p-4 text-center">
              <div className="text-xl font-extrabold tabular-nums text-[var(--danger)]">
                {toFaDigits(stats.wrongCount)}
              </div>
              <div className="mt-1 text-xs text-[var(--text-3)]">پاسخ غلط</div>
            </div>
            <div className="glass p-4 text-center">
              <div className="text-xl font-extrabold tabular-nums text-[var(--attention)]">
                {toFaDigits(dueMistakeCards)}
              </div>
              <div className="mt-1 text-xs text-[var(--text-3)]">نیازمند ترمیم</div>
            </div>
          </div>

          <section className="glass p-4 sm:p-5">
            <h2 className="mb-3 text-sm font-bold text-[var(--text)]">روند تسلط و سرعت پیشرفت</h2>
            <MasteryVelocityChart
              nodes={nodes}
              nodeStates={nodeStates}
              stats={stats}
              onStartDailySession={onStartDailySession}
              onOpenPlacementModal={onOpenPlacementModal}
            />
          </section>
        </div>
      )}
    </Page>
  );
};
