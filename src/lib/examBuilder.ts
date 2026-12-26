/**
 * آزمون‌ساز مرحله‌ای.
 *
 * ساخت تمرین سفارشی پیش از این وجود نداشت: یا آزمون سالانه بود یا تمرین یک
 * مبحث. این ماژول چهار گام را به‌صورت داده تعریف می‌کند تا رابط کاربری فقط
 * وضعیت را نشان دهد و شمارش eligibility دوباره در کامپوننت نوشته نشود.
 */
import type { PracticeMode } from './practiceModes';
import {
  sortByLessonLevel,
  type LessonLevel,
} from '../data/lessonLevel';
import { toFaDigits } from '../utils/persianDigits';

export type BuilderStepId = 'scope' | 'topic' | 'size' | 'review';

export interface BuilderStep {
  id: BuilderStepId;
  title: string;
  hint: string;
}

export const BUILDER_STEPS: BuilderStep[] = [
  { id: 'scope', title: 'دامنهٔ درس', hint: 'یک یا چند درس را انتخاب کن.' },
  { id: 'topic', title: 'مبحث', hint: 'مباحث همان درس را ببین و محدود کن.' },
  { id: 'size', title: 'اندازه و حالت', hint: 'تعداد سؤال و حالت تمرین را تعیین کن.' },
  { id: 'review', title: 'پیش‌نمایش', hint: 'پیش از شروع، شمارش و زمان تخمینی را ببین.' },
];

export interface BuilderDraft {
  courseSectionIds: string[];
  nodeIds: string[];
  mode: PracticeMode;
  size: number;
}

export const EMPTY_BUILDER_DRAFT: BuilderDraft = {
  courseSectionIds: [],
  nodeIds: [],
  mode: 'tutor',
  size: 20,
};

export const BUILDER_SIZE_OPTIONS = [10, 20, 30, 60] as const;

export interface BuilderCandidate {
  id: string;
  nodeId: string;
  courseSectionId?: string;
  expectedTimeMs?: number;
  /** سطح صریح سؤال؛ بدون آن سؤال در بخش «بدون سطح» می‌ماند. */
  lessonLevel?: LessonLevel;
}

export interface BuilderEligibility {
  /** تعداد کل سؤال‌های در دسترس. */
  total: number;
  /** تعداد پس از فیلتر درس. */
  afterScope: number;
  /** تعداد پس از فیلتر مبحث. */
  afterTopic: number;
  /** تعداد واقعی جلسه؛ هرگز از موجودی بیشتر نیست. */
  selected: number;
  /** هشدارهای صادقانه برای نمایش در گام پیش‌نمایش. */
  warnings: string[];
  /** شمار سؤال‌های واجد شرایط به تفکیک سطح؛ سؤال بدون سطح در unclassified می‌آید. */
  levelCounts: {
    foundation: number;
    intermediate: number;
    advanced: number;
    unclassified: number;
  };
}

const DEFAULT_SECONDS_BY_MODE: Record<PracticeMode, number> = {
  tutor: 90,
  timed: 75,
  official: 80,
};

export function evaluateEligibility(
  candidates: BuilderCandidate[],
  draft: BuilderDraft,
): BuilderEligibility {
  const total = candidates.length;
  const afterScope =
    draft.courseSectionIds.length === 0
      ? total
      : candidates.filter((item) => item.courseSectionId && draft.courseSectionIds.includes(item.courseSectionId)).length;
  const scoped =
    draft.courseSectionIds.length === 0
      ? candidates
      : candidates.filter((item) => item.courseSectionId && draft.courseSectionIds.includes(item.courseSectionId));
  const afterTopic =
    draft.nodeIds.length === 0
      ? scoped.length
      : scoped.filter((item) => draft.nodeIds.includes(item.nodeId)).length;
  const available = Math.max(0, afterTopic);
  const requested = Math.max(1, Math.round(draft.size));
  const selected = Math.min(requested, available);
  const filtered =
    draft.nodeIds.length === 0 ? scoped : scoped.filter((item) => draft.nodeIds.includes(item.nodeId));
  const levelCounts = {
    foundation: 0,
    intermediate: 0,
    advanced: 0,
    unclassified: 0,
  };
  for (const item of filtered) {
    if (item.lessonLevel) levelCounts[item.lessonLevel] += 1;
    else levelCounts.unclassified += 1;
  }
  const warnings: string[] = [];
  if (total === 0) {
    warnings.push('هیچ سؤالی در دسترس نیست؛ اول یک درس با بانک تست انتخاب کن.');
  } else if (available === 0) {
    warnings.push('با این فیلترها سؤالی نمی‌ماند؛ مبحث یا درس را بازتر کن.');
  } else if (available < requested) {
    warnings.push(`فقط ${toFaDigits(available)} سؤال با این فیلترها موجود است؛ جلسه با همین تعداد ساخته می‌شود.`);
  }
  return { total, afterScope, afterTopic, selected, warnings, levelCounts };
}

/** زمان تخمینی جلسه به دقیقه؛ از زمان ثبت‌شدهٔ سؤال استفاده می‌کند و اگر نبود، پیش‌فرض حالت. */
export function estimateSessionMinutes(
  candidates: BuilderCandidate[],
  draft: BuilderDraft,
): number {
  const eligibility = evaluateEligibility(candidates, draft);
  const scoped =
    draft.courseSectionIds.length === 0
      ? candidates
      : candidates.filter((item) => item.courseSectionId && draft.courseSectionIds.includes(item.courseSectionId));
  const filtered =
    draft.nodeIds.length === 0 ? scoped : scoped.filter((item) => draft.nodeIds.includes(item.nodeId));
  const chosen = filtered.slice(0, eligibility.selected);
  const seconds = chosen.reduce(
    (sum, item) =>
      sum +
      (typeof item.expectedTimeMs === 'number' && item.expectedTimeMs > 0
        ? item.expectedTimeMs / 1000
        : DEFAULT_SECONDS_BY_MODE[draft.mode]),
    0,
  );
  return Math.max(1, Math.ceil(seconds / 60));
}

/** سؤال‌های جلسه به همان ترتیبی که در فهرست آمده‌اند؛ هیچ انتخاب تصادفی بی‌seed. */
export function buildSessionCandidates(
  candidates: BuilderCandidate[],
  draft: BuilderDraft,
): BuilderCandidate[] {
  const eligibility = evaluateEligibility(candidates, draft);
  const scoped =
    draft.courseSectionIds.length === 0
      ? candidates
      : candidates.filter((item) => item.courseSectionId && draft.courseSectionIds.includes(item.courseSectionId));
  const filtered =
    draft.nodeIds.length === 0 ? scoped : scoped.filter((item) => draft.nodeIds.includes(item.nodeId));
  // ترتیب پیش‌فرض: پایه، متوسط، پیشرفته؛ سؤال بدون سطح پس از آن‌ها و با ترتیب اصلی.
  const ordered = sortByLessonLevel(filtered, (item) => item.lessonLevel);
  return ordered.slice(0, eligibility.selected);
}

export function builderStepIndex(step: BuilderStepId): number {
  return Math.max(0, BUILDER_STEPS.findIndex((item) => item.id === step));
}

export function nextBuilderStep(step: BuilderStepId): BuilderStepId {
  const index = builderStepIndex(step);
  return BUILDER_STEPS[Math.min(BUILDER_STEPS.length - 1, index + 1)].id;
}

export function previousBuilderStep(step: BuilderStepId): BuilderStepId {
  const index = builderStepIndex(step);
  return BUILDER_STEPS[Math.max(0, index - 1)].id;
}

/** آیا گام فعلی اجازهٔ رفتن به گام بعد را می‌دهد؟ */
export function canAdvanceBuilder(
  step: BuilderStepId,
  draft: BuilderDraft,
  eligibility: BuilderEligibility,
): boolean {
  if (step === 'scope') return draft.courseSectionIds.length > 0 && eligibility.afterScope > 0;
  if (step === 'topic') return eligibility.afterTopic > 0;
  if (step === 'size') return eligibility.selected > 0;
  return eligibility.selected > 0;
}
