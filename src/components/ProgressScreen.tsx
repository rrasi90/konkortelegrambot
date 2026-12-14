import React, { Suspense, useState } from 'react';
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
import { DashboardView } from './DashboardView';
import { MasteryVelocityChart } from './MasteryVelocityChart';
import { Page, PageHeader, Section, Segmented, StatStrip, Surface, type SubjectKey } from './ui';

const SkillTreeGraph = React.lazy(() =>
  import('./SkillTreeGraph').then((m) => ({ default: m.SkillTreeGraph })),
);

export type ProgressSubTab = 'summary' | 'priorities' | 'velocity' | 'map';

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
  onOpenLessonNode: (nodeId: string) => void;
  onNavigateTab: (tab: 'study' | 'map' | 'lessons' | 'exams' | 'notebook' | 'patches' | 'subject_hub') => void;
  onSelectSubject: (subjectId: KonkorCourseSectionId) => void;
  onResetToZeroState: () => void;
}

export const ProgressScreen: React.FC<ProgressScreenProps> = ({
  examDate,
  onExamDateChange,
  showWeeklyPlan,
  weeklyPlan,
  budgetMinutes,
  onApplyDailyMinutes,
  nodes,
  dependencies,
  questions,
  lessons,
  stats,
  nodeStates,
  queue,
  dueMistakeCards,
  roiRankings,
  examFrequencyList,
  examFrequencyMap,
  onStartDailySession,
  onStartFlashcardReview,
  onStartNightQuiz,
  onOpenPlacementModal,
  onOpenTelegramBotSimulator,
  onOpenYearlyExam,
  onChangeStudyMode,
  onUpdateStudyPreferences,
  onToggleTrack,
  onUseStreakFreeze,
  onStartPracticeNode,
  onOpenLessonNode,
  onNavigateTab,
  onSelectSubject,
  onResetToZeroState,
}) => {
  const [subTab, setSubTab] = useState<ProgressSubTab>('summary');

  const avgMastery = Math.round(
    nodes.reduce((sum, node) => sum + (nodeStates[node.id]?.masteryScore ?? 0), 0) /
      Math.max(nodes.length, 1),
  );
  const accuracy = Math.round(
    (stats.correctCount / Math.max(stats.correctCount + stats.wrongCount, 1)) * 100,
  );

  return (
    <Page wide className="px-0 pt-1">
      <PageHeader
        title="پیشرفت و تحلیل"
        subtitle="تصویر دقیق تسلط درس‌ها، اولویت‌های پربازده و نقشهٔ مهارت"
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
            { id: 'map', label: 'نقشهٔ مهارت' },
          ]}
        />
      </div>

      {subTab === 'summary' && (
        <div className="space-y-5">
          {showWeeklyPlan && (
            <StudyPlanCard
              plan={weeklyPlan}
              dailyMinutes={budgetMinutes}
              onApply={onApplyDailyMinutes}
            />
          )}

          <StatStrip
            items={[
              { label: 'میانگین تسلط', value: `${toFaDigits(avgMastery)}٪`, tone: 'brand' },
              { label: 'دقت پاسخ‌ها', value: `${toFaDigits(accuracy)}٪` },
              {
                label: 'روزهای پیاپی',
                value: toFaDigits(stats.streakDays),
                tone: stats.streakDays > 0 ? 'attention' : 'default',
              },
            ]}
          />

          <Section title="وضعیت درس به درس">
            <div className="space-y-2.5">
              {SUBJECT_COURSE_DEFINITIONS.map((subject) => {
                const subjectNodes = nodes.filter(
                  (node) => getCourseSectionForNode(node) === subject.id,
                );
                if (subjectNodes.length === 0) return null;
                const subjectMastery = Math.round(
                  subjectNodes.reduce(
                    (sum, node) => sum + (nodeStates[node.id]?.masteryScore ?? 0),
                    0,
                  ) / subjectNodes.length,
                );
                return (
                  <button
                    key={subject.id}
                    type="button"
                    data-subject={subject.id as SubjectKey}
                    onClick={() => onSelectSubject(subject.id)}
                    className="subject-row"
                  >
                    <span className="mb-2 flex items-center justify-between gap-2 text-sm font-bold text-[var(--text)]">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <span className="subj-dot" aria-hidden="true" />
                        <span className="truncate">{subject.shortTitle}</span>
                      </span>
                      <span className="shrink-0 text-xs font-bold tabular-nums text-[var(--text-2)]">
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
          </Section>
        </div>
      )}

      {subTab === 'priorities' && (
        <DashboardView
          examDate={examDate}
          initialSubTab="priorities"
          hideTodayTab
          onExamDateChange={onExamDateChange}
          nodes={nodes}
          stats={stats}
          nodeStates={nodeStates}
          queue={queue}
          dueMistakeCards={dueMistakeCards}
          onStartFlashcardReview={onStartFlashcardReview}
          roiRankings={roiRankings}
          examFrequencyList={examFrequencyList}
          onStartDailySession={onStartDailySession}
          onStartNightQuiz={onStartNightQuiz}
          onOpenPlacementModal={onOpenPlacementModal}
          onOpenTelegramBotSimulator={onOpenTelegramBotSimulator}
          onOpenYearlyExam={onOpenYearlyExam}
          onChangeStudyMode={onChangeStudyMode}
          onUpdateStudyPreferences={onUpdateStudyPreferences}
          onToggleTrack={onToggleTrack}
          onUseStreakFreeze={onUseStreakFreeze}
          onStartPracticeNode={onStartPracticeNode}
          onOpenLessonNode={onOpenLessonNode}
          onNavigateTab={onNavigateTab}
          onSelectSubject={onSelectSubject}
          onResetToZeroState={onResetToZeroState}
        />
      )}

      {subTab === 'velocity' && (
        <Surface>
          <h2 className="mb-3 text-sm font-bold text-[var(--text)]">روند تسلط و سرعت پیشرفت</h2>
          <MasteryVelocityChart
            nodes={nodes}
            nodeStates={nodeStates}
            stats={stats}
            onStartDailySession={onStartDailySession}
            onOpenPlacementModal={onOpenPlacementModal}
          />
        </Surface>
      )}

      {subTab === 'map' && (
        <Surface>
          <h2 className="mb-3 text-sm font-bold text-[var(--text)]">نقشهٔ پیش‌نیازها و مهارت</h2>
          <Suspense
            fallback={
              <div className="py-10 text-center text-sm text-[var(--text-2)]">
                در حال آماده‌سازی نقشهٔ مهارت…
              </div>
            }
          >
            <SkillTreeGraph
              nodes={nodes}
              dependencies={dependencies}
              questions={questions}
              lessons={lessons}
              nodeStates={nodeStates}
              roiRankings={roiRankings}
              examFrequencyMap={examFrequencyMap}
              onStartPracticeNode={onStartPracticeNode}
              onOpenLessonNode={onOpenLessonNode}
            />
          </Suspense>
        </Surface>
      )}
    </Page>
  );
};
