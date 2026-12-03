import { describe, expect, it } from 'vitest';
import {
  practiceModeFromView,
  modeTimeLimitSeconds,
  PRACTICE_MODE_ORDER,
  isPracticeMode,
} from '../../lib/practiceModes';
import {
  answerSheetSummary,
  buildAnswerSheetRows,
  firstUnansweredIndex,
  jumpToRow,
} from '../../lib/answerSheet';
import { classifyErrorCause, errorCauseSentence } from '../../lib/errorCause';
import { assessIndependence, assessTopicIndependence } from '../../lib/independentAssessment';
import {
  BUILDER_STEPS,
  buildSessionCandidates,
  canAdvanceBuilder,
  EMPTY_BUILDER_DRAFT,
  estimateSessionMinutes,
  evaluateEligibility,
  nextBuilderStep,
  previousBuilderStep,
  type BuilderCandidate,
  type BuilderDraft,
} from '../../lib/examBuilder';
import {
  buildWeeklyPlan,
  daysUntil,
  replanWeek,
} from '../../lib/studyPlan';

describe('واژگان واحد تمرین', () => {
  it('تنها سه حالت مجاز دارد', () => {
    expect(PRACTICE_MODE_ORDER).toEqual(['tutor', 'timed', 'official']);
    expect(isPracticeMode('official')).toBe(true);
    expect(isPracticeMode('simulator')).toBe(false);
  });

  it('نام‌های قدیمی را بدون حذف به سه حالت نگاشت می‌کند', () => {
    expect(practiceModeFromView('descriptive')).toBe('tutor');
    expect(practiceModeFromView('simulator')).toBe('official');
    expect(practiceModeFromView('pdf_split')).toBe('official');
  });

  it('سقف زمان را بر اساس حالت می‌دهد', () => {
    expect(modeTimeLimitSeconds('tutor')).toBeNull();
    expect(modeTimeLimitSeconds('official', { officialMinutes: 150 })).toBe(9000);
    expect(modeTimeLimitSeconds('timed', { questionCount: 10 })).toBe(750);
    expect(modeTimeLimitSeconds('official', { officialMinutes: null })).toBeNull();
  });
});

describe('پاسخ‌برگ', () => {
  const rows = buildAnswerSheetRows(
    [
      { id: 'q1', number: 1 },
      { id: 'q2', number: 2 },
      { id: 'q3', number: 3 },
    ],
    { q1: 0, q2: null },
    { q3: true },
  );

  it('گزینهٔ صفر را پاسخ‌داده می‌شمارد، نه بی‌پاسخ', () => {
    expect(rows[0].status).toBe('answered');
    expect(rows[1].status).toBe('unanswered');
  });

  it('خلاصهٔ شمارش را درست می‌سازد', () => {
    expect(answerSheetSummary(rows)).toEqual({ total: 3, answered: 1, unanswered: 2, flagged: 1 });
    expect(firstUnansweredIndex(rows)).toBe(1);
  });

  it('پرش حلقه‌ای به سؤال علامت‌دار می‌دهد', () => {
    const flagged = jumpToRow(rows, 0, (row) => row.flagged);
    expect(flagged).toBe(2);
    expect(jumpToRow(rows, 2, (row) => row.flagged)).toBe(2);
  });
});

describe('علت خطا با شاهد', () => {
  it('ثبت دستی را مقدم می‌داند', () => {
    const finding = classifyErrorCause({
      selectedOption: 2,
      wrongCount: 1,
      sameNodeErrors: 1,
      explicitReason: 'misread',
    });
    expect(finding.cause).toBe('misread');
    expect(finding.origin).toBe('explicit');
  });

  it('بی‌پاسخی را شاهد قطعی می‌داند', () => {
    const finding = classifyErrorCause({ selectedOption: null, wrongCount: 1, sameNodeErrors: 1 });
    expect(finding.cause).toBe('skipped');
    expect(finding.evidence).toContain('بی‌پاسخ');
  });

  it('بدون شاهد، علت را نامشخص می‌گذارد', () => {
    const finding = classifyErrorCause({ selectedOption: 1, wrongCount: 1, sameNodeErrors: 1 });
    expect(finding.cause).toBe('none');
    expect(finding.origin).toBe('unknown');
    expect(errorCauseSentence(finding)).toContain('مشخص نیست');
  });

  it('تکرار خطا در یک مبحث را با شاهد خلأ مفهومی می‌داند', () => {
    const finding = classifyErrorCause({ selectedOption: 1, wrongCount: 2, sameNodeErrors: 3 });
    expect(finding.cause).toBe('concept_gap');
    expect(finding.evidence).toContain('۳ خطا');
  });
});

describe('سنجش مستقل', () => {
  it('زیر حداقل نمونه، در انتظار شواهد می‌ماند', () => {
    const result = assessIndependence({ attempts: 4, correct: 4 });
    expect(result.state).toBe('insufficient');
    expect(result.label).toBe('در انتظار شواهد');
    expect(result.accuracyPercent).toBeNull();
  });

  it('با نمونهٔ کافی، دقت را داوری می‌کند', () => {
    expect(assessIndependence({ attempts: 10, correct: 9 }).state).toBe('independent');
    expect(assessIndependence({ attempts: 10, correct: 6 }).state).toBe('developing');
    expect(assessIndependence({ attempts: 10, correct: 2 }).state).toBe('weak');
  });

  it('پاسخ بی‌پاسخ را در نمونه نمی‌شمارد', () => {
    const result = assessTopicIndependence(
      [
        { nodeId: 'n1', wasCorrect: true, wasSkipped: false },
        { nodeId: 'n1', wasCorrect: false, wasSkipped: true },
      ],
      'n1',
    );
    expect(result.state).toBe('insufficient');
  });
});

describe('آزمون‌ساز مرحله‌ای', () => {
  const candidates: BuilderCandidate[] = [
    { id: 'a1', nodeId: 'n1', courseSectionId: 'management_theories', expectedTimeMs: 90_000 },
    { id: 'a2', nodeId: 'n1', courseSectionId: 'management_theories', expectedTimeMs: 90_000 },
    { id: 'b1', nodeId: 'n2', courseSectionId: 'economics', expectedTimeMs: 120_000 },
  ];
  const draft: BuilderDraft = {
    ...EMPTY_BUILDER_DRAFT,
    courseSectionIds: ['management_theories'],
    nodeIds: ['n1'],
    size: 10,
  };

  it('چهار گام ثابت دارد', () => {
    expect(BUILDER_STEPS.map((step) => step.id)).toEqual(['scope', 'topic', 'size', 'review']);
  });

  it('شمارش هر مرحله را جدا می‌دهد', () => {
    const eligibility = evaluateEligibility(candidates, draft);
    expect(eligibility.total).toBe(3);
    expect(eligibility.afterScope).toBe(2);
    expect(eligibility.afterTopic).toBe(2);
    expect(eligibility.selected).toBe(2);
  });

  it('هشدار صادقانه می‌دهد وقتی موجودی کمتر از درخواست است', () => {
    const eligibility = evaluateEligibility(candidates, draft);
    expect(eligibility.warnings[0]).toContain('فقط ۲ سؤال');
  });

  it('زمان تخمینی را از زمان ثبت‌شدهٔ سؤال می‌گیرد', () => {
    expect(estimateSessionMinutes(candidates, draft)).toBe(3);
  });

  it('جلسه را بدون عبور از موجودی می‌سازد', () => {
    expect(buildSessionCandidates(candidates, draft).map((item) => item.id)).toEqual(['a1', 'a2']);
  });

  it('گام‌ها را به ترتیب جلو و عقب می‌برد', () => {
    expect(nextBuilderStep('scope')).toBe('topic');
    expect(nextBuilderStep('review')).toBe('review');
    expect(previousBuilderStep('review')).toBe('size');
    expect(canAdvanceBuilder('scope', EMPTY_BUILDER_DRAFT, evaluateEligibility(candidates, EMPTY_BUILDER_DRAFT))).toBe(false);
  });
});

describe('برنامهٔ هفته', () => {
  const base = {
    todayIso: '2026-12-03',
    examDate: '2027-06-25',
    dailyMinutes: 60,
    studyDays: [0, 1, 2, 3, 4, 5, 6],
    plannedMinutesLastWeek: 420,
    completedMinutesLastWeek: 300,
  };

  it('هفت روز می‌سازد و دقیقهٔ هفته را جمع می‌زند', () => {
    const plan = buildWeeklyPlan(base);
    expect(plan.days).toHaveLength(7);
    expect(plan.weeklyMinutes).toBeGreaterThan(0);
    expect(plan.finalReviewActive).toBe(false);
  });

  it('روز غیرفعال را استراحت نگه می‌دارد', () => {
    const plan = buildWeeklyPlan({ ...base, studyDays: [0, 2] });
    expect(plan.days.filter((day) => day.minutes === 0).length).toBe(5);
  });

  it('عقب‌ماندگی را با سقف جبران می‌کند', () => {
    const plan = buildWeeklyPlan(base);
    expect(plan.catchUp.needed).toBe(true);
    expect(plan.catchUp.missedMinutes).toBe(120);
    expect(plan.catchUp.extraMinutesPerDay).toBeLessThanOrEqual(30);
  });

  it('در چهار هفتهٔ آخر، مرور نهایی را فعال می‌کند', () => {
    const plan = buildWeeklyPlan({ ...base, examDate: '2026-12-20' });
    expect(plan.finalReviewActive).toBe(true);
    expect(plan.days.some((day) => day.focus === 'final_review')).toBe(true);
  });

  it('روز آزمون را بدون دقیقهٔ مطالعه نشان می‌دهد', () => {
    const plan = buildWeeklyPlan({ ...base, examDate: '2026-12-05' });
    const examDay = plan.days.find((day) => day.isExamDay);
    expect(examDay?.minutes).toBe(0);
  });

  it('بازتنظیم بدون تأیید انجام نمی‌شود', () => {
    const plan = buildWeeklyPlan(base);
    const refused = replanWeek(plan, { ...base, dailyMinutes: 90 }, false);
    expect(refused.changed).toBe(false);
    expect(refused.plan).toBeNull();
    const accepted = replanWeek(plan, { ...base, dailyMinutes: 90 }, true);
    expect(accepted.plan?.weeklyMinutes).toBeGreaterThan(plan.weeklyMinutes);
  });

  it('فاصلهٔ روزها را درست می‌شمارد', () => {
    expect(daysUntil('2026-12-03', '2026-12-10')).toBe(7);
    expect(daysUntil('2026-12-03', null)).toBeNull();
  });
});
