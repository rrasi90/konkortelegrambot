/**
 * پروفایل هر درس و تفکیک سطح‌های پایه، متوسط و پیشرفته.
 *
 * هر درس یک پروفایل دارد که محتوای قابل‌استفاده را در سه سطح جدا می‌کند.
 * منابع سطح صریح‌اند:
 *  - کارت: فیلد difficulty موجود (basic/intermediate/advanced).
 *  - مبحث/گره: لایهٔ برنامهٔ درسی در گراف دانش (۰ پایه، ۱ متوسط، ۲ و ۳ پیشرفته).
 *  - سؤال: فقط فیلد صریح lessonLevel؛ در غیر این صورت «بدون سطح» می‌ماند.
 *
 * این ماژول عمداً دادهٔ سنگین را import نمی‌کند تا در بخش‌های مختلف رابط
 * بدون افزودن حجم اضافه قابل استفاده باشد.
 */
import {
  LESSON_LEVEL_LABELS_FA,
  LESSON_LEVEL_ORDER,
  lessonLevelFromDifficulty,
  sortByLessonLevel,
  type LessonLevel,
  type LessonLevelSelection,
} from './lessonLevel';

export type FlashcardDifficulty = 'basic' | 'intermediate' | 'advanced';

export interface LessonProfileDefinition {
  /** شناسهٔ ثابت پروفایل؛ همان شناسهٔ بخش رسمی درس است. */
  id: string;
  /** شناسهٔ بخش آزمون که این پروفایل به آن متصل است. */
  sectionId: string;
  titleFa: string;
  /** درس‌های کاتالوگ که کاربر در تنظیمات انتخاب می‌کند. */
  subjectIds: readonly string[];
  scope: 'master' | 'doctorate' | 'tourism';
}

/**
 * فهرست پروفایل درس‌های فعال. عنوان‌ها با بخش‌های رسمی آزمون و سه بخش
 * گردشگری ۲۱۷۰ هم‌خوان‌اند؛ تست هم‌خوانی این جدول را بررسی می‌کند.
 */
export const LESSON_PROFILES: readonly LessonProfileDefinition[] = [
  { id: 'english', sectionId: 'english', titleFa: 'زبان عمومی و تخصصی (انگلیسی)', subjectIds: ['english'], scope: 'master' },
  { id: 'islamic', sectionId: 'islamic', titleFa: 'اصول و مبانی مدیریت از دیدگاه اسلام', subjectIds: ['islamic'], scope: 'master' },
  { id: 'math_stats', sectionId: 'math_stats', titleFa: 'ریاضی و آمار', subjectIds: ['math_stats'], scope: 'master' },
  { id: 'management_theories', sectionId: 'management_theories', titleFa: 'تئوری‌های مدیریت', subjectIds: ['management_theories'], scope: 'master' },
  { id: 'economics', sectionId: 'economics', titleFa: 'اقتصاد خرد و کلان', subjectIds: ['economics'], scope: 'master' },
  { id: 'public_finance', sectionId: 'public_finance', titleFa: 'مالیه عمومی و بودجه', subjectIds: ['financial_management'], scope: 'master' },
  { id: 'human_resources', sectionId: 'human_resources', titleFa: 'مدیریت منابع انسانی', subjectIds: ['management_theories'], scope: 'master' },
  { id: 'operations_research', sectionId: 'operations_research', titleFa: 'تحقیق در عملیات', subjectIds: ['or_production'], scope: 'master' },
  { id: 'financial_management', sectionId: 'financial_management', titleFa: 'مدیریت مالی', subjectIds: ['financial_management'], scope: 'master' },
  { id: 'production', sectionId: 'production', titleFa: 'مدیریت تولید', subjectIds: ['or_production'], scope: 'master' },
  { id: 'marketing', sectionId: 'marketing', titleFa: 'بازاریابی', subjectIds: ['marketing'], scope: 'master' },
  { id: 'investment_risk', sectionId: 'investment_risk', titleFa: 'مدیریت سرمایه‌گذاری و ریسک', subjectIds: ['financial_management'], scope: 'master' },
  { id: 'entrepreneurship', sectionId: 'entrepreneurship', titleFa: 'مبانی کارآفرینی', subjectIds: [], scope: 'master' },
  { id: 'accounting', sectionId: 'accounting', titleFa: 'حسابداری مالی و صنعتی', subjectIds: ['financial_management'], scope: 'master' },
  { id: 'transportation', sectionId: 'transportation', titleFa: 'دانش حمل‌ونقل', subjectIds: [], scope: 'master' },
  { id: 'business_transportation', sectionId: 'business_transportation', titleFa: 'دانش مدیریت بازرگانی و حمل‌ونقل', subjectIds: [], scope: 'master' },
  { id: 'phd_specialized', sectionId: 'phd_specialized', titleFa: 'دروس تخصصی دکتری مدیریت (بخش‌های ترکیبی چتری)', subjectIds: ['research_methodology'], scope: 'doctorate' },
  { id: 'phd_aptitude', sectionId: 'phd_aptitude', titleFa: 'آزمون استعداد تحصیلی دکتری', subjectIds: [], scope: 'doctorate' },
  { id: 'tourism_research_methods', sectionId: 'tourism_research_methods', titleFa: 'روش‌های تحقیق در گردشگری', subjectIds: ['math_stats', 'research_methodology'], scope: 'tourism' },
  { id: 'tourism_policy', sectionId: 'tourism_policy', titleFa: 'اصول و مبانی خط‌مشی‌گذاری در گردشگری', subjectIds: ['tourism_policy'], scope: 'tourism' },
  { id: 'tourism_planning_management', sectionId: 'tourism_planning_management', titleFa: 'برنامه‌ریزی توسعه و مدیریت گردشگری', subjectIds: ['tourism_planning_management'], scope: 'tourism' },
];

const PROFILE_BY_ID = new Map(LESSON_PROFILES.map((profile) => [profile.id, profile]));

export function getLessonProfile(profileOrSectionOrSubjectId: string): LessonProfileDefinition | undefined {
  const direct = PROFILE_BY_ID.get(profileOrSectionOrSubjectId);
  if (direct) return direct;
  return LESSON_PROFILES.find((profile) => profile.subjectIds.includes(profileOrSectionOrSubjectId));
}

export function getLessonProfilesForSubject(subjectId: string): LessonProfileDefinition[] {
  return LESSON_PROFILES.filter((profile) => profile.subjectIds.includes(subjectId));
}

export interface FlashcardLevelSummary {
  foundation: number;
  intermediate: number;
  advanced: number;
  total: number;
}

export function summarizeFlashcardLevels(
  cards: readonly { difficulty: FlashcardDifficulty }[],
): FlashcardLevelSummary {
  const summary: FlashcardLevelSummary = {
    foundation: 0,
    intermediate: 0,
    advanced: 0,
    total: cards.length,
  };
  for (const card of cards) {
    summary[lessonLevelFromDifficulty(card.difficulty)] += 1;
  }
  return summary;
}

export interface LessonLevelRow {
  id: LessonLevel;
  labelFa: string;
  count: number;
}

export function buildLessonLevelRows(
  cards: readonly { difficulty: FlashcardDifficulty }[],
): LessonLevelRow[] {
  const summary = summarizeFlashcardLevels(cards);
  return LESSON_LEVEL_ORDER.map((level) => ({
    id: level,
    labelFa: LESSON_LEVEL_LABELS_FA[level],
    count: summary[level],
  }));
}

export interface QuestionLevelSummary {
  foundation: number;
  intermediate: number;
  advanced: number;
  unclassified: number;
  total: number;
}

/**
 * فقط سطح صریح سؤال را می‌پذیرد. سؤال بدون lessonLevel در دستهٔ «بدون سطح»
 * می‌ماند و از روی حدس، سال آزمون یا شمارهٔ دفترچه سطح‌بندی نمی‌شود.
 */
export function resolveQuestionLessonLevel(question: {
  lessonLevel?: LessonLevel | null;
}): LessonLevel | null {
  return question.lessonLevel ?? null;
}

export function summarizeQuestionLevels(
  questions: readonly { lessonLevel?: LessonLevel | null }[],
): QuestionLevelSummary {
  const summary: QuestionLevelSummary = {
    foundation: 0,
    intermediate: 0,
    advanced: 0,
    unclassified: 0,
    total: questions.length,
  };
  for (const question of questions) {
    const level = resolveQuestionLessonLevel(question);
    if (level) summary[level] += 1;
    else summary.unclassified += 1;
  }
  return summary;
}

export function orderCardsByLevel<T extends { difficulty: FlashcardDifficulty }>(
  cards: readonly T[],
  level: LessonLevelSelection = 'all',
): T[] {
  const filtered =
    level === 'all' ? [...cards] : cards.filter((card) => lessonLevelFromDifficulty(card.difficulty) === level);
  return sortByLessonLevel(filtered, (card) => lessonLevelFromDifficulty(card.difficulty));
}

export function filterCardsByLessonLevel<T extends { difficulty: FlashcardDifficulty }>(
  cards: readonly T[],
  level: LessonLevelSelection = 'all',
): T[] {
  if (level === 'all') return [...cards];
  return cards.filter((card) => lessonLevelFromDifficulty(card.difficulty) === level);
}
