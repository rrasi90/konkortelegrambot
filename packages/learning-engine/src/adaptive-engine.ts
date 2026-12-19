/**
 * موتور انتخاب تطبیقی و پوشش کامل درس (AEL Adaptive Selection & Coverage Engine)
 *
 * خالص، قطعی (deterministic) و بدون هیچ I/O.
 * بر پایهٔ شواهد پژوهشی روز دنیا:
 *   - FSRS-6/7: احتمال بازیابی (R) و فاصله‌گذاری هوشمند
 *   - Math Academy (FIRe): جریان اعتبار کسری روی پیش‌نیازها (با قفل برای یادگیرندهٔ ضعیف)
 *   - Knowledge Maximizer: تغییر فاز از پوشش تدریجی به ترمیم شکاف‌های پربازده نزدیک آزمون
 *   - CAP / ZPD: انتخاب گره و سؤال متناسب با مرز دانش (Zone of Proximal Development)
 *   - Interleaving: جلوگیری از مسدودشدن روی یک درس یا یک گره و ترکیب هوشمند منابع
 */

export type ExamPhase = 'diagnostic' | 'acquisition' | 'consolidation' | 'taper';

export type AdaptiveItemSource =
  | 'mcq_verified'
  | 'mcq_repair'
  | 'mcq_proof'
  | 'flashcard_official'
  | 'flashcard_personal'
  | 'flashcard_mistake'
  | 'audio_episode';

export type AdaptiveItemKind = 'question' | 'flashcard' | 'audio';

export type SelectionReasonCode =
  | 'repair_mistake'
  | 'due_forgetting_risk'
  | 'holdout_proof'
  | 'diagnostic_frontier'
  | 'prereq_bottleneck'
  | 'high_exam_value'
  | 'personal_card_due'
  | 'audio_bridge'
  | 'zpd_practice';

export interface AdaptiveCandidate {
  id: string;
  source: AdaptiveItemSource;
  kind: AdaptiveItemKind;
  nodeId: string;
  subjectId: string;
  /** ضریب اهمیت آزمونی نرمال‌شده (۰..۱) از روی ضریب درس و تکرار چندسالهٔ کنکور */
  examWeight: number;
  /** تسلط برآوردشده (۰..۱۰۰) یا null برای گرهٔ ارزیابی‌نشده (هرگز ۵۰ ساختگی نمی‌شود) */
  mastery: number | null;
  /** تعداد شواهد واقعی ثبت‌شده برای این گره */
  evidenceCount: number;
  /** احتمال بازیابی حافظه از FSRS (۰..۱) یا null برای آیتم جدید */
  retrievability: number | null;
  /** آیا این آیتم در دروازهٔ اصالت/سطح مجاز است؟ */
  isEligible: boolean;
  isOverdue: boolean;
  isRepair: boolean;
  isProof: boolean;
  /** آیا آیتم محاسباتی سنگین است؟ (در حالت در مسیر/commute کنار گذاشته می‌شود) */
  isHeavyComputation?: boolean;
  /** دشواری نسبی آیتم (۰..۱) برای تطبیق ZPD */
  difficulty?: number;
  /** نسبت پیش‌نیازهای ارضاشدهٔ این گره (۰..۱) */
  prereqsSatisfiedRatio?: number;
  /** میزان باز شدن گره‌های بعدی (۰..۱) — برای تشخیص گلوگاه در فاز تشخیص */
  centrality?: number;
  /** زمان برآوردی بر حسب دقیقه */
  estimatedMinutes: number;
}

export interface AdaptiveSelectionOptions {
  /** تعداد روز باقی‌مانده تا آزمون (null یعنی بدون تاریخ آزمون) */
  daysToExam: number | null;
  /** تعداد گره‌هایی که تاکنون حداقل یک شاهد واقعی دارند */
  assessedNodeCount: number;
  /** بودجهٔ زمانی روزانه به دقیقه */
  budgetMinutes: number;
  /** حداکثر تعداد آیتم خروجی */
  limit: number;
  /** محیط مطالعه: پشت میز یا در مسیر */
  mode?: 'desk' | 'commute';
  /** درس‌های انتخاب‌شده توسط کاربر؛ اگر خالی باشد همهٔ درس‌ها مجازند */
  activeSubjectIds?: string[];
  /** حداکثر تعداد آیتم پشت‌سرهم از یک درس (قانون Interleaving) */
  maxConsecutiveSameSubject?: number;
  /** حداکثر تعداد آیتم پشت‌سرهم از یک گره */
  maxConsecutiveSameNode?: number;
  /** حداقل یک فلش‌کارت در صف زمانی که فلش‌کارت واجدشرایط وجود دارد */
  preferMixedKinds?: boolean;
}

export interface SelectedAdaptiveItem {
  candidate: AdaptiveCandidate;
  score: number;
  phase: ExamPhase;
  reasonCode: SelectionReasonCode;
  reasonFa: string;
}

export interface AdaptiveSelectionResult {
  phase: ExamPhase;
  items: SelectedAdaptiveItem[];
  usedMinutes: number;
  /** اگر هیچ آیتمی در دامنهٔ درس‌های انتخاب‌شده نبود و به کل بانک برگشتیم، true می‌شود */
  usedSubjectFallback: boolean;
  excludedCount: number;
}

export function detectExamPhase(
  daysToExam: number | null,
  assessedNodeCount: number,
): ExamPhase {
  if (assessedNodeCount < 3) return 'diagnostic';
  if (daysToExam !== null && Number.isFinite(daysToExam)) {
    if (daysToExam <= 30) return 'taper';
    if (daysToExam <= 60) return 'consolidation';
  }
  return 'acquisition';
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function reasonLabelFa(code: SelectionReasonCode): string {
  switch (code) {
    case 'repair_mistake':
      return 'رفع خطای قبلی؛ اولویت اول';
    case 'due_forgetting_risk':
      return 'مرور ضدفراموشی؛ احتمال یادآوری پایین آمده است';
    case 'holdout_proof':
      return 'آزمونک اثبات تسلط با سؤال دیده‌نشده';
    case 'diagnostic_frontier':
      return 'نقطهٔ شروع تشخیص سطح در این درس';
    case 'prereq_bottleneck':
      return 'پیش‌نیاز کلیدی برای باز شدن مباحث بعدی';
    case 'high_exam_value':
      return 'پرتکرار در آزمون‌ها؛ ارزش نمره‌ای بالا';
    case 'personal_card_due':
      return 'مرور فلش‌کارت شخصی موعدرسیده';
    case 'audio_bridge':
      return 'شنیدن مرور داستانی برای تثبیت مفهوم';
    case 'zpd_practice':
      return 'تمرین متناسب با مرز دانش فعلی شما';
  }
}

export function scoreAdaptiveCandidate(
  candidate: AdaptiveCandidate,
  phase: ExamPhase,
): { score: number; reasonCode: SelectionReasonCode; reasonFa: string } {
  const examWeight = clamp01(candidate.examWeight);
  const prereqRatio = clamp01(candidate.prereqsSatisfiedRatio ?? 1);
  const centrality = clamp01(candidate.centrality ?? 0.3);
  const isUnassessed = candidate.mastery === null || candidate.evidenceCount === 0;
  const mastery01 = isUnassessed ? 0 : clamp01(candidate.mastery! / 100);
  const gap01 = isUnassessed ? 1 : 1 - mastery01;
  const forgettingRisk =
    candidate.retrievability === null
      ? candidate.isOverdue
        ? 0.65
        : 0.1
      : clamp01(1 - candidate.retrievability);

  // تطبیق دشواری با مرز دانش (ZPD): بهترین دشواری کمی بالاتر از تسلط فعلی (~ +0.12)
  const itemDifficulty = clamp01(candidate.difficulty ?? 0.5);
  const targetDifficulty = isUnassessed ? 0.45 : clamp01(mastery01 + 0.12);
  const zpdMatch = 1 - Math.abs(itemDifficulty - targetDifficulty);

  // ضریب پیش‌نیاز: مانع ورود بی‌مقدمه به مبحث پیشرفته بدون قفل کردن کامل صف
  const prereqMultiplier = 0.25 + 0.75 * prereqRatio;

  let baseScore = 0;
  let reasonCode: SelectionReasonCode = 'zpd_practice';

  if (candidate.isRepair || candidate.source === 'mcq_repair' || candidate.source === 'flashcard_mistake') {
    baseScore = 95 + examWeight * 20 + forgettingRisk * 15;
    reasonCode = 'repair_mistake';
  } else if (candidate.isProof || candidate.source === 'mcq_proof') {
    baseScore = 88 + examWeight * 18;
    reasonCode = 'holdout_proof';
  } else if (phase === 'diagnostic') {
    baseScore = (50 + centrality * 35 + examWeight * 20) * (isUnassessed ? 1.15 : 0.75);
    reasonCode = isUnassessed ? 'diagnostic_frontier' : 'zpd_practice';
  } else if (phase === 'taper') {
    // Knowledge Maximizer: نزدیک آزمون تمرکز روی شکاف‌های پربازده و ریسک فراموشی؛
    // مباحث کم‌ضریبِ شروع‌نشده متوقف می‌شوند تا زمان هدر نرود.
    const lowYieldPenalty = isUnassessed && examWeight < 0.35 ? 0.4 : 1;
    baseScore = (40 + examWeight * 40 + forgettingRisk * 35 + gap01 * 20) * prereqMultiplier * lowYieldPenalty;
    reasonCode = forgettingRisk >= 0.25 ? 'due_forgetting_risk' : 'high_exam_value';
  } else if (phase === 'consolidation') {
    baseScore = (35 + forgettingRisk * 35 + gap01 * 25 + examWeight * 25 + zpdMatch * 10) * prereqMultiplier;
    reasonCode = forgettingRisk >= 0.2 ? 'due_forgetting_risk' : 'zpd_practice';
  } else {
    // acquisition: پوشش گام‌به‌گام بر اساس پیش‌نیاز + مرور ضدفراموشی
    baseScore = (30 + prereqRatio * 25 + examWeight * 25 + gap01 * 20 + forgettingRisk * 25 + zpdMatch * 8) * prereqMultiplier;
    if (forgettingRisk >= 0.2) {
      reasonCode = 'due_forgetting_risk';
    } else if (centrality >= 0.65 && isUnassessed) {
      reasonCode = 'prereq_bottleneck';
    } else if (examWeight >= 0.7) {
      reasonCode = 'high_exam_value';
    } else {
      reasonCode = 'zpd_practice';
    }
  }

  if (candidate.source === 'flashcard_personal' && candidate.isOverdue) {
    baseScore = Math.max(baseScore, 78 + forgettingRisk * 18);
    reasonCode = 'personal_card_due';
  } else if (candidate.kind === 'audio' && phase !== 'taper') {
    baseScore *= 0.85;
    if (reasonCode === 'zpd_practice') reasonCode = 'audio_bridge';
  }

  // نرمال‌سازی بر اساس دقیقه (ارزش یادگیری به ازای واحد زمان)
  const mins = Math.max(0.5, candidate.estimatedMinutes);
  const efficiencyFactor = 1 / Math.pow(mins, 0.25);
  const score = Math.round(baseScore * efficiencyFactor * 100) / 100;

  return { score, reasonCode, reasonFa: reasonLabelFa(reasonCode) };
}

/**
 * انتخاب و درهم‌آمیزی نهایی صف مطالعه با رعایت بودجه، واجدشرایط‌بودن و تنوع موضوعی.
 */
export function selectAdaptiveQueue(
  candidates: AdaptiveCandidate[],
  options: AdaptiveSelectionOptions,
): AdaptiveSelectionResult {
  const phase = detectExamPhase(options.daysToExam, options.assessedNodeCount);
  const mode = options.mode ?? 'desk';
  const maxSameSubject = options.maxConsecutiveSameSubject ?? 2;
  const maxSameNode = options.maxConsecutiveSameNode ?? 1;
  const budget = Math.max(0, options.budgetMinutes);
  const limit = Math.max(0, Math.floor(options.limit));

  const eligible = candidates.filter((c) => {
    if (!c.isEligible) return false;
    if (mode === 'commute' && (c.isHeavyComputation || c.isProof)) return false;
    return true;
  });
  const excludedCount = candidates.length - eligible.length;

  const activeSet = new Set(options.activeSubjectIds ?? []);
  let pool = eligible;
  let usedSubjectFallback = false;
  if (activeSet.size > 0) {
    const scoped = eligible.filter((c) => activeSet.has(c.subjectId));
    if (scoped.length > 0) {
      pool = scoped;
    } else {
      usedSubjectFallback = true;
    }
  }

  const scored: SelectedAdaptiveItem[] = pool.map((candidate) => {
    const { score, reasonCode, reasonFa } = scoreAdaptiveCandidate(candidate, phase);
    return { candidate, score, phase, reasonCode, reasonFa };
  });
  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.candidate.id.localeCompare(b.candidate.id);
  });

  // درهم‌آمیزی حریصانه (greedy interleaving) با محدودیت پشت‌سرهم‌بودن درس/گره و بودجهٔ دقیقه
  const remaining = [...scored];
  const selected: SelectedAdaptiveItem[] = [];
  let usedMinutes = 0;

  while (selected.length < limit && remaining.length > 0) {
    let chosenIdx = -1;

    // بررسی تنوع نوع (سؤال + فلش‌کارت) اگر preferMixedKinds فعال باشد
    const needsFlashcardVariety =
      options.preferMixedKinds === true &&
      selected.length >= 2 &&
      !selected.some((item) => item.candidate.kind === 'flashcard') &&
      remaining.some((item) => item.candidate.kind === 'flashcard');

    for (let i = 0; i < remaining.length; i += 1) {
      const item = remaining[i]!;
      const est = Math.max(0, item.candidate.estimatedMinutes);
      if (usedMinutes + est > budget) continue;
      if (needsFlashcardVariety && item.candidate.kind !== 'flashcard') continue;

      const tailNodes = selected.slice(-maxSameNode);
      if (
        maxSameNode > 0 &&
        tailNodes.length === maxSameNode &&
        tailNodes.every((prev) => prev.candidate.nodeId === item.candidate.nodeId)
      ) {
        continue;
      }

      const tailSubjects = selected.slice(-maxSameSubject);
      if (
        maxSameSubject > 0 &&
        tailSubjects.length === maxSameSubject &&
        tailSubjects.every((prev) => prev.candidate.subjectId === item.candidate.subjectId)
      ) {
        continue;
      }

      chosenIdx = i;
      break;
    }

    // اگر هیچ گزینه‌ای قید تنوع را رعایت نکرد، بهترین گزینهٔ سازگار با بودجه انتخاب می‌شود
    if (chosenIdx === -1) {
      chosenIdx = remaining.findIndex(
        (item) => usedMinutes + Math.max(0, item.candidate.estimatedMinutes) <= budget,
      );
    }

    if (chosenIdx === -1) break;
    const [picked] = remaining.splice(chosenIdx, 1);
    if (!picked) break;
    selected.push(picked);
    usedMinutes += Math.max(0, picked.candidate.estimatedMinutes);
  }

  return {
    phase,
    items: selected,
    usedMinutes: Math.round(usedMinutes * 100) / 100,
    usedSubjectFallback,
    excludedCount,
  };
}

/* ------------------------------------------------------------------ */
/* FIRe — Fractional Implicit Repetition (Math Academy inspired)       */
/* ------------------------------------------------------------------ */

export interface FirePropagationEdge {
  /** گرهٔ پیش‌نیاز ساده‌تر (encompassed) */
  prerequisiteNodeId: string;
  /** گرهٔ پیشرفته‌تر (encompassing) */
  advancedNodeId: string;
  /** وزن پوشش ضمنی (۰..۱) */
  weight: number;
}

export interface FireUpdate {
  nodeId: string;
  deltaMastery: number;
  forceExplicitReview: boolean;
}

/**
 * انتشار اعتبار یا جریمهٔ کسری روی گراف پوشش (FIRe):
 *   - در پاسخ درست روی گرهٔ پیشرفته: اعتبار کسری به پیش‌نیازها می‌رسد؛ اما فقط اگر
 *     سرعت یادگیری/تسلط کاربر کافی باشد (`learningSpeed >= 1`). برای یادگیرندهٔ
 *     ضعیف اعتبار ضمنی دور ریخته می‌شود تا مرور صریح اجباری بماند.
 *   - در پاسخ غلط روی پیش‌نیاز: گره‌های پیشرفته‌تر علامت `forceExplicitReview` می‌گیرند.
 */
export function propagateFireCredit(params: {
  sourceNodeId: string;
  wasCorrect: boolean;
  learningSpeed: number;
  edges: FirePropagationEdge[];
}): FireUpdate[] {
  const { sourceNodeId, wasCorrect, learningSpeed, edges } = params;
  const updates: FireUpdate[] = [];

  if (wasCorrect) {
    if (learningSpeed < 1) return updates;
    for (const edge of edges) {
      if (edge.advancedNodeId !== sourceNodeId) continue;
      const w = clamp01(edge.weight);
      if (w <= 0) continue;
      const delta = Math.round(6 * w * 10) / 10;
      updates.push({
        nodeId: edge.prerequisiteNodeId,
        deltaMastery: delta,
        forceExplicitReview: false,
      });
    }
  } else {
    for (const edge of edges) {
      if (edge.prerequisiteNodeId !== sourceNodeId) continue;
      const w = clamp01(edge.weight);
      if (w <= 0) continue;
      const delta = -Math.round(8 * w * 10) / 10;
      updates.push({
        nodeId: edge.advancedNodeId,
        deltaMastery: delta,
        forceExplicitReview: true,
      });
    }
  }

  return updates;
}

/* ------------------------------------------------------------------ */
/* نقشهٔ پوشش درس (Course Coverage Plan)                               */
/* ------------------------------------------------------------------ */

export interface CoverageNodeInput {
  id: string;
  subjectId: string;
  prerequisiteIds: string[];
  mastery: number | null;
  evidenceCount: number;
  isProven: boolean;
  hasDueReview: boolean;
}

export interface CourseCoveragePlan {
  subjectId: string;
  totalNodes: number;
  visitedNodes: number;
  masteredNodes: number;
  provenNodes: number;
  coverageRatio: number;
  masteryRatio: number;
  proofRatio: number;
  /** گره‌های شروع‌نشده یا نیمه‌تسلط که همهٔ پیش‌نیازهایشان ارضا شده است */
  frontierNodeIds: string[];
  /** گره‌های نامتسلطی که بیشترین مبحث بعدی را باز می‌کنند */
  bottleneckNodeIds: string[];
  nextRecommendedAction:
    | 'diagnostic'
    | 'repair_prereq'
    | 'review_due'
    | 'learn_frontier'
    | 'prove_mastery'
    | 'complete';
}

export function computeCourseCoveragePlan(
  subjectId: string,
  nodes: CoverageNodeInput[],
  masteryThreshold = 75,
): CourseCoveragePlan {
  const scoped = nodes.filter((n) => n.subjectId === subjectId);
  const totalNodes = scoped.length;
  if (totalNodes === 0) {
    return {
      subjectId,
      totalNodes: 0,
      visitedNodes: 0,
      masteredNodes: 0,
      provenNodes: 0,
      coverageRatio: 0,
      masteryRatio: 0,
      proofRatio: 0,
      frontierNodeIds: [],
      bottleneckNodeIds: [],
      nextRecommendedAction: 'complete',
    };
  }

  const byId = new Map(scoped.map((n) => [n.id, n]));
  const dependentsCount = new Map<string, number>();
  for (const node of scoped) {
    for (const pid of node.prerequisiteIds) {
      if (byId.has(pid)) {
        dependentsCount.set(pid, (dependentsCount.get(pid) ?? 0) + 1);
      }
    }
  }

  let visitedNodes = 0;
  let masteredNodes = 0;
  let provenNodes = 0;
  let hasDue = false;
  let hasNeedsProof = false;
  let hasBrokenPrereq = false;

  const frontierNodeIds: string[] = [];
  const bottleneckCandidates: Array<{ id: string; count: number }> = [];

  for (const node of scoped) {
    const visited = node.mastery !== null && node.evidenceCount > 0;
    const mastered = visited && (node.mastery ?? 0) >= masteryThreshold;
    if (visited) visitedNodes += 1;
    if (mastered) masteredNodes += 1;
    if (node.isProven) provenNodes += 1;
    if (node.hasDueReview) hasDue = true;
    if (mastered && !node.isProven) hasNeedsProof = true;

    const prereqsInSubject = node.prerequisiteIds.filter((pid) => byId.has(pid));
    const prereqsMet = prereqsInSubject.every((pid) => {
      const pre = byId.get(pid);
      return pre !== undefined && pre.mastery !== null && pre.mastery >= masteryThreshold;
    });

    if (!mastered && prereqsMet) {
      frontierNodeIds.push(node.id);
    }

    const blocks = dependentsCount.get(node.id) ?? 0;
    if (!mastered && blocks > 0) {
      bottleneckCandidates.push({ id: node.id, count: blocks });
      if (visited && (node.mastery ?? 0) < 50) hasBrokenPrereq = true;
    }
  }

  bottleneckCandidates.sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
  frontierNodeIds.sort((a, b) => (dependentsCount.get(b) ?? 0) - (dependentsCount.get(a) ?? 0) || a.localeCompare(b));

  const nextRecommendedAction: CourseCoveragePlan['nextRecommendedAction'] =
    visitedNodes === 0
      ? 'diagnostic'
      : hasBrokenPrereq
        ? 'repair_prereq'
        : hasDue
          ? 'review_due'
          : frontierNodeIds.length > 0
            ? 'learn_frontier'
            : hasNeedsProof
              ? 'prove_mastery'
              : 'complete';

  const round3 = (n: number) => Math.round(n * 1000) / 1000;
  return {
    subjectId,
    totalNodes,
    visitedNodes,
    masteredNodes,
    provenNodes,
    coverageRatio: round3(visitedNodes / totalNodes),
    masteryRatio: round3(masteredNodes / totalNodes),
    proofRatio: round3(provenNodes / totalNodes),
    frontierNodeIds,
    bottleneckNodeIds: bottleneckCandidates.map((c) => c.id),
    nextRecommendedAction,
  };
}
