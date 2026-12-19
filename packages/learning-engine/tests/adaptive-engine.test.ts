import { describe, expect, it } from 'vitest';
import {
  computeCourseCoveragePlan,
  detectExamPhase,
  propagateFireCredit,
  selectAdaptiveQueue,
  type AdaptiveCandidate,
} from '../src/adaptive-engine';

function makeCandidate(overrides: Partial<AdaptiveCandidate> & { id: string }): AdaptiveCandidate {
  return {
    source: 'mcq_verified',
    kind: 'question',
    nodeId: `node.${overrides.id}`,
    subjectId: 'marketing',
    examWeight: 0.7,
    mastery: 50,
    evidenceCount: 2,
    retrievability: 0.75,
    isEligible: true,
    isOverdue: false,
    isRepair: false,
    isProof: false,
    estimatedMinutes: 2,
    ...overrides,
  };
}

describe('adaptive-engine — تشخیص فاز آزمون', () => {
  it('با کمتر از ۳ گرهٔ ارزیابی‌شده وارد فاز diagnostic می‌شود', () => {
    expect(detectExamPhase(15, 0)).toBe('diagnostic');
    expect(detectExamPhase(120, 2)).toBe('diagnostic');
  });

  it('بر اساس روز باقی‌مانده تا آزمون فاز درست را برمی‌گرداند', () => {
    expect(detectExamPhase(20, 10)).toBe('taper');
    expect(detectExamPhase(45, 10)).toBe('consolidation');
    expect(detectExamPhase(90, 10)).toBe('acquisition');
    expect(detectExamPhase(null, 10)).toBe('acquisition');
  });
});

describe('adaptive-engine — انتخاب صف، درهم‌آمیزی و بودجه', () => {
  it('سؤال‌های غیرمجاز را حذف می‌کند و خطاهای قبلی را در صدر می‌گذارد', () => {
    const result = selectAdaptiveQueue(
      [
        makeCandidate({ id: 'blocked', isEligible: false, isRepair: true }),
        makeCandidate({ id: 'normal', examWeight: 0.5, retrievability: 0.9 }),
        makeCandidate({ id: 'repair', isRepair: true, source: 'mcq_repair', examWeight: 0.8 }),
      ],
      { daysToExam: 50, assessedNodeCount: 8, budgetMinutes: 10, limit: 5 },
    );

    expect(result.excludedCount).toBe(1);
    expect(result.items[0]?.candidate.id).toBe('repair');
    expect(result.items[0]?.reasonCode).toBe('repair_mistake');
    expect(result.items.some((i) => i.candidate.id === 'blocked')).toBe(false);
  });

  it('درهم‌آمیزی موضوعی مانع تکرار بیش از حد یک درس پشت‌سرهم می‌شود', () => {
    const candidates: AdaptiveCandidate[] = [
      makeCandidate({ id: 'm1', subjectId: 'marketing', nodeId: 'n1', examWeight: 0.95 }),
      makeCandidate({ id: 'm2', subjectId: 'marketing', nodeId: 'n2', examWeight: 0.94 }),
      makeCandidate({ id: 'm3', subjectId: 'marketing', nodeId: 'n3', examWeight: 0.93 }),
      makeCandidate({ id: 's1', subjectId: 'strategy', nodeId: 'n4', examWeight: 0.8 }),
    ];
    const result = selectAdaptiveQueue(candidates, {
      daysToExam: 45,
      assessedNodeCount: 10,
      budgetMinutes: 20,
      limit: 4,
      maxConsecutiveSameSubject: 2,
    });
    expect(result.items.map((i) => i.candidate.subjectId)).toEqual([
      'marketing',
      'marketing',
      'strategy',
      'marketing',
    ]);
  });

  it('بودجهٔ زمانی را هرگز رد نمی‌کند و در حالت commute محاسباتی‌ها را کنار می‌گذارد', () => {
    const result = selectAdaptiveQueue(
      [
        makeCandidate({ id: 'heavy', isHeavyComputation: true, estimatedMinutes: 3 }),
        makeCandidate({ id: 'c1', estimatedMinutes: 3 }),
        makeCandidate({ id: 'c2', estimatedMinutes: 3 }),
        makeCandidate({ id: 'c3', estimatedMinutes: 3 }),
      ],
      { daysToExam: 40, assessedNodeCount: 8, budgetMinutes: 6, limit: 5, mode: 'commute' },
    );
    expect(result.usedMinutes).toBeLessThanOrEqual(6);
    expect(result.items.length).toBe(2);
    expect(result.items.some((i) => i.candidate.id === 'heavy')).toBe(false);
  });

  it('اگر در درس‌های انتخاب‌شده آیتمی نباشد با پرچم usedSubjectFallback به کل بانک برمی‌گردد', () => {
    const result = selectAdaptiveQueue(
      [makeCandidate({ id: 'q1', subjectId: 'strategy' })],
      {
        daysToExam: 80,
        assessedNodeCount: 5,
        budgetMinutes: 10,
        limit: 5,
        activeSubjectIds: ['marketing'],
      },
    );
    expect(result.usedSubjectFallback).toBe(true);
    expect(result.items[0]?.candidate.id).toBe('q1');
  });

  it('تنوع نوع (فلش‌کارت در کنار سؤال) را وقتی preferMixedKinds روشن است رعایت می‌کند', () => {
    const result = selectAdaptiveQueue(
      [
        makeCandidate({ id: 'q1', nodeId: 'n1', kind: 'question', examWeight: 0.9 }),
        makeCandidate({ id: 'q2', nodeId: 'n2', kind: 'question', examWeight: 0.89 }),
        makeCandidate({ id: 'q3', nodeId: 'n3', kind: 'question', examWeight: 0.88 }),
        makeCandidate({
          id: 'f1',
          nodeId: 'n4',
          kind: 'flashcard',
          source: 'flashcard_personal',
          isOverdue: false,
          examWeight: 0.4,
          estimatedMinutes: 1,
        }),
      ],
      {
        daysToExam: 50,
        assessedNodeCount: 10,
        budgetMinutes: 10,
        limit: 4,
        preferMixedKinds: true,
      },
    );
    expect(result.items.slice(0, 3).some((i) => i.candidate.kind === 'flashcard')).toBe(true);
  });
});

describe('adaptive-engine — FIRe و نقشهٔ پوشش درس', () => {
  const edges = [{ prerequisiteNodeId: 'pre.1', advancedNodeId: 'adv.1', weight: 0.8 }];

  it('اعتبار ضمنی FIRe برای یادگیرندهٔ قوی به پیش‌نیاز می‌رسد و برای ضعیف متوقف می‌شود', () => {
    const strong = propagateFireCredit({
      sourceNodeId: 'adv.1',
      wasCorrect: true,
      learningSpeed: 1.2,
      edges,
    });
    expect(strong).toEqual([{ nodeId: 'pre.1', deltaMastery: 4.8, forceExplicitReview: false }]);

    const weak = propagateFireCredit({
      sourceNodeId: 'adv.1',
      wasCorrect: true,
      learningSpeed: 0.7,
      edges,
    });
    expect(weak).toEqual([]);
  });

  it('شکست در پیش‌نیاز گرهٔ پیشرفته را برای مرور صریح علامت می‌زند', () => {
    const penalty = propagateFireCredit({
      sourceNodeId: 'pre.1',
      wasCorrect: false,
      learningSpeed: 1,
      edges,
    });
    expect(penalty).toEqual([{ nodeId: 'adv.1', deltaMastery: -6.4, forceExplicitReview: true }]);
  });

  it('نقشهٔ پوشش درس مرز دانش، گلوگاه و اقدام بعدی را دقیق محاسبه می‌کند', () => {
    const plan = computeCourseCoveragePlan('marketing', [
      { id: 'n1', subjectId: 'marketing', prerequisiteIds: [], mastery: 85, evidenceCount: 4, isProven: true, hasDueReview: false },
      { id: 'n2', subjectId: 'marketing', prerequisiteIds: ['n1'], mastery: 40, evidenceCount: 2, isProven: false, hasDueReview: false },
      { id: 'n3', subjectId: 'marketing', prerequisiteIds: ['n2'], mastery: null, evidenceCount: 0, isProven: false, hasDueReview: false },
    ]);
    expect(plan.totalNodes).toBe(3);
    expect(plan.visitedNodes).toBe(2);
    expect(plan.masteredNodes).toBe(1);
    expect(plan.provenNodes).toBe(1);
    expect(plan.frontierNodeIds).toEqual(['n2']);
    expect(plan.bottleneckNodeIds).toEqual(['n2']);
    expect(plan.nextRecommendedAction).toBe('repair_prereq');
  });
});
