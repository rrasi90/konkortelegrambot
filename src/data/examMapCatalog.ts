/**
 * کاتالوگ اجرایی نقشهٔ ملی آزمون (مقطع/مجموعه ← درس ← موضوع ← جایگذاری سؤال).
 *
 * منبع این ماژول `content/exam-map/taxonomy/app-catalog.json` است که با اسکریپت
 * `content/exam-map/scripts/build-knowledge-map.mjs` از تاکسونومی رسمی ساخته
 * می‌شود. اینجا هیچ درس، موضوع یا جایگذاری‌ای حدس زده نمی‌شود؛ فقط دادهٔ
 * تولیدشده نرمال و برای رابط کاربری و ورکری خوانا می‌شود.
 */
import rawCatalog from '../../content/exam-map/taxonomy/app-catalog.json';

export type ExamMapScopeLevel = 'level.master' | 'level.doctorate' | 'level.bachelor' | string;
export type ExamMapPlacementStatus =
  | 'single_lesson'
  | 'multi_lesson_range'
  | 'partial_lesson_range'
  | 'no_booklet_evidence'
  | 'no_collection'
  | string;

export interface ExamMapScope {
  id: string;
  scopeId: string;
  collectionId: string | null;
  familyId: string | null;
  levelId: ExamMapScopeLevel;
  examKey: string | null;
  officialCode: string | null;
  titleFa: string;
  shortTitleFa: string;
  cycleFa: string | null;
  kind: 'collection' | 'exam';
  displayOrder: number;
  lessonCount: number;
  lessonWithQuestionsCount: number;
  questionCount: number;
  placedQuestionCount: number;
  editionCount: number;
  rangeCount: number;
  years: number[];
  foundationScopeId: string | null;
  sourceCoverage: string;
}

export interface ExamMapLesson {
  id: string;
  scopeId: string;
  collectionId: string | null;
  familyId: string | null;
  levelId: ExamMapScopeLevel;
  examKey: string | null;
  officialCode: string | null;
  kind: 'bundle' | 'component' | 'subject' | 'booklet_derived' | string;
  titleFa: string;
  aliases: string[];
  topicGroupId: string | null;
  parentLessonId: string | null;
  componentLessonIds: string[];
  officialMeta: Record<string, unknown> | null;
  status: string;
}

export interface ExamMapTopic {
  id: string;
  titleFa: string;
  lessonIds: string[];
}

export interface ExamMapPlacement {
  questionId: string;
  scopeId: string | null;
  examLevel: string | null;
  examYear: number | null;
  placementStatus: ExamMapPlacementStatus;
  primaryLessonId: string | null;
  lessonIds: string[];
  bundleLessonId: string | null;
}

export interface ExamMapLessonStats {
  questionCount: number;
  directQuestionCount: number;
  multiRangeQuestionCount: number;
  byYear: Record<string, number>;
  questionIds: string[];
  directQuestionIds: string[];
  multiRangeQuestionIds: string[];
}

export interface ExamMapFoundation {
  scopeId: string;
  relation: 'study_foundation';
  titleFa: string;
  noteFa: string;
}

type RawCatalog = {
  schemaVersion: string;
  generatedAt: string;
  note: string;
  placementFields: string[];
  summary: {
    scopes: number;
    collections: number;
    lessons: number;
    topics: number;
    placements: number;
    placedInCollection: number;
    placedInLesson: number;
    lessonsWithQuestions: number;
    foundations: number;
  };
  trackScopeMap: Record<string, string>;
  foundations: Record<string, ExamMapFoundation>;
  scopes: ExamMapScope[];
  lessons: ExamMapLesson[];
  topics: ExamMapTopic[];
  subjectLessons: Record<string, Record<string, string[]>>;
  scopeSubjectIds: Record<string, string[]>;
  questionPlacements: Record<string, unknown[]>;
};

const catalog = rawCatalog as unknown as RawCatalog;

export const EXAM_MAP_SCHEMA_VERSION = catalog.schemaVersion;
export const EXAM_MAP_GENERATED_AT = catalog.generatedAt;
export const EXAM_MAP_SUMMARY = catalog.summary;
export const EXAM_MAP_SCOPES: ExamMapScope[] = [...catalog.scopes].sort(
  (a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id),
);
export const EXAM_MAP_LESSONS: ExamMapLesson[] = [...catalog.lessons].sort((a, b) =>
  a.id.localeCompare(b.id),
);
export const EXAM_MAP_TOPICS: ExamMapTopic[] = [...catalog.topics].sort((a, b) =>
  a.id.localeCompare(b.id),
);
export const EXAM_MAP_SUBJECT_LESSONS = catalog.subjectLessons;
export const EXAM_MAP_SCOPE_SUBJECT_IDS = catalog.scopeSubjectIds;
export const EXAM_MAP_FOUNDATIONS = catalog.foundations;
export const EXAM_MAP_TRACK_SCOPE_MAP = catalog.trackScopeMap;

const scopeById = new Map(EXAM_MAP_SCOPES.map((scope) => [scope.id, scope]));
const lessonById = new Map(EXAM_MAP_LESSONS.map((lesson) => [lesson.id, lesson]));
const topicById = new Map(EXAM_MAP_TOPICS.map((topic) => [topic.id, topic]));

function parsePlacementRow(questionId: string, row: unknown[]): ExamMapPlacement {
  const [
    scopeId,
    examLevel,
    examYear,
    placementStatus,
    primaryLessonId,
    lessonIds,
    bundleLessonId,
  ] = row;
  return {
    questionId,
    scopeId: typeof scopeId === 'string' ? scopeId : null,
    examLevel: typeof examLevel === 'string' ? examLevel : null,
    examYear: typeof examYear === 'number' ? examYear : null,
    placementStatus: typeof placementStatus === 'string' ? placementStatus : 'unknown',
    primaryLessonId: typeof primaryLessonId === 'string' ? primaryLessonId : null,
    lessonIds: Array.isArray(lessonIds)
      ? lessonIds.filter((item): item is string => typeof item === 'string')
      : [],
    bundleLessonId: typeof bundleLessonId === 'string' ? bundleLessonId : null,
  };
}

export const EXAM_MAP_QUESTION_PLACEMENTS: ReadonlyMap<string, ExamMapPlacement> = new Map(
  Object.entries(catalog.questionPlacements).map(([questionId, row]) => [
    questionId,
    parsePlacementRow(questionId, row),
  ]),
);

function buildLessonStats(): Record<string, ExamMapLessonStats> {
  const buckets = new Map<
    string,
    { all: Set<string>; direct: Set<string>; multi: Set<string> }
  >();
  for (const lesson of EXAM_MAP_LESSONS) {
    buckets.set(lesson.id, { all: new Set(), direct: new Set(), multi: new Set() });
  }
  const add = (lessonId: string | null, questionId: string, kind: 'direct' | 'multi' | 'bundle') => {
    if (!lessonId) return;
    const bucket = buckets.get(lessonId);
    if (!bucket) return;
    bucket.all.add(questionId);
    if (kind === 'direct') bucket.direct.add(questionId);
    if (kind === 'multi') bucket.multi.add(questionId);
  };
  for (const placement of EXAM_MAP_QUESTION_PLACEMENTS.values()) {
    if (placement.primaryLessonId) {
      add(placement.primaryLessonId, placement.questionId, 'direct');
    }
    for (const lessonId of placement.lessonIds) {
      add(lessonId, placement.questionId, placement.primaryLessonId ? 'direct' : 'multi');
    }
    if (placement.bundleLessonId) {
      add(placement.bundleLessonId, placement.questionId, 'bundle');
    }
  }
  const result: Record<string, ExamMapLessonStats> = {};
  for (const lesson of EXAM_MAP_LESSONS) {
    const bucket = buckets.get(lesson.id)!;
    const byYear: Record<string, number> = {};
    for (const questionId of bucket.all) {
      const year = EXAM_MAP_QUESTION_PLACEMENTS.get(questionId)?.examYear;
      if (year === null || year === undefined) continue;
      const key = String(year);
      byYear[key] = (byYear[key] ?? 0) + 1;
    }
    result[lesson.id] = {
      questionCount: bucket.all.size,
      directQuestionCount: bucket.direct.size,
      multiRangeQuestionCount: bucket.multi.size,
      byYear,
      questionIds: [...bucket.all].sort(),
      directQuestionIds: [...bucket.direct].sort(),
      multiRangeQuestionIds: [...bucket.multi].sort(),
    };
  }
  return result;
}

export const EXAM_MAP_LESSON_STATS: Record<string, ExamMapLessonStats> = buildLessonStats();

export function getExamMapScope(scopeId: string | null | undefined): ExamMapScope | null {
  if (!scopeId) return null;
  return scopeById.get(scopeId) ?? null;
}

export function getExamMapLesson(lessonId: string | null | undefined): ExamMapLesson | null {
  if (!lessonId) return null;
  return lessonById.get(lessonId) ?? null;
}

export function getExamMapTopic(topicId: string | null | undefined): ExamMapTopic | null {
  if (!topicId) return null;
  return topicById.get(topicId) ?? null;
}

export function getExamMapTopicTitle(topicId: string | null | undefined): string {
  if (!topicId) return 'بدون موضوع';
  return topicById.get(topicId)?.titleFa ?? 'بدون موضوع';
}

export function getExamMapLessonStats(lessonId: string): ExamMapLessonStats {
  return (
    EXAM_MAP_LESSON_STATS[lessonId] ?? {
      questionCount: 0,
      directQuestionCount: 0,
      multiRangeQuestionCount: 0,
      byYear: {},
      questionIds: [],
      directQuestionIds: [],
      multiRangeQuestionIds: [],
    }
  );
}

export function getExamMapPlacement(
  questionId: string | null | undefined,
): ExamMapPlacement | null {
  if (!questionId) return null;
  return EXAM_MAP_QUESTION_PLACEMENTS.get(questionId) ?? null;
}

/**
 * نگاشت رشتهٔ محلی به مجموعهٔ نقشهٔ آزمون. برای دکتری گردشگری، مجموعهٔ ۲۱۷۰
 * و برای دکتری مدیریت، مجموعهٔ جاری ۲۱۶۲ برمی‌گردد؛ ۲۱۰۷ مجموعهٔ تاریخی است.
 */
export function resolveExamMapScopeId(
  track?: string | null,
  level?: string | null,
): string {
  if (track) {
    const mapped = catalog.trackScopeMap[track];
    if (mapped && scopeById.has(mapped)) return mapped;
  }
  if (level === 'phd' || level === 'doctorate') return 'collection.phd-msrt.2162';
  if (level === 'bachelor') return 'exam.sanjesh.sarasi.1404';
  return 'collection.master.1142';
}

export function getFoundationScopeId(scopeId: string | null | undefined): string | null {
  const scope = getExamMapScope(scopeId);
  return scope?.foundationScopeId ?? null;
}

export function getFoundationInfo(scopeId: string | null | undefined): ExamMapFoundation | null {
  if (!scopeId) return null;
  return catalog.foundations[scopeId] ?? null;
}

export function getScopeLessons(scopeId: string): ExamMapLesson[] {
  return EXAM_MAP_LESSONS.filter((lesson) => lesson.scopeId === scopeId);
}

export function getStudyLessons(scopeId: string): {
  own: ExamMapLesson[];
  foundation: ExamMapLesson[];
  foundationScope: ExamMapScope | null;
  foundationInfo: ExamMapFoundation | null;
} {
  const own = getScopeLessons(scopeId);
  const foundationScopeId = getFoundationScopeId(scopeId);
  const foundationScope = getExamMapScope(foundationScopeId);
  return {
    own,
    foundation: foundationScope ? getScopeLessons(foundationScope.id) : [],
    foundationScope,
    foundationInfo: getFoundationInfo(scopeId),
  };
}

export function getScopeSubjectIds(scopeId: string): string[] {
  return catalog.scopeSubjectIds[scopeId] ?? [];
}

export function getFoundationSubjectIds(scopeId: string): string[] {
  const foundationScopeId = getFoundationScopeId(scopeId);
  if (!foundationScopeId) return [];
  return catalog.scopeSubjectIds[foundationScopeId] ?? [];
}

/**
 * درس‌های پایهٔ ارشد را به فیلتر درس‌های کاربر دکتری اضافه می‌کند تا فلش‌کارت‌ها
 * و تست‌های مباحث پایه هم در اختیار داوطلب دکتری باشند. انتخاب‌های خود کاربر
 * حفظ می‌شوند و این تابع فقط اجتماع آن‌ها با درس‌های پایه را برمی‌گرداند.
 */
export function getEffectiveSubjectIds(
  selectedSubjectIds: string[],
  scopeId: string | null | undefined,
): string[] {
  if (!selectedSubjectIds || selectedSubjectIds.length === 0) return selectedSubjectIds ?? [];
  const foundation = getFoundationSubjectIds(scopeId ?? '');
  if (foundation.length === 0) return selectedSubjectIds;
  return [...new Set([...selectedSubjectIds, ...foundation])];
}

export function getSubjectLessonIds(subjectId: string, scopeId: string): string[] {
  return catalog.subjectLessons[subjectId]?.[scopeId] ?? [];
}

/**
 * تنها سؤال‌هایی که به‌عنوان «پایهٔ ارشد» در مجموعه‌های دکتری مطالعه می‌شوند.
 * استفادهٔ اصلی در ورکر برای اجازهٔ تمرین درس‌های پایه به داوطلب دکتری است؛
 * مرز رسمی آزمون دکتری و آزمون شبیه‌ساز هرگز این تابع را تغییر نمی‌دهد.
 */
export const FOUNDATION_MASTER_SCOPE_IDS = new Set(['collection.master.1142']);

export function isFoundationQuestionForDoctorate(questionId: string): boolean {
  const placement = getExamMapPlacement(questionId);
  if (!placement) return false;
  if (placement.examLevel !== 'master') return false;
  if (!placement.scopeId || !FOUNDATION_MASTER_SCOPE_IDS.has(placement.scopeId)) return false;
  return Object.values(catalog.foundations).some(
    (foundation) => foundation.scopeId === placement.scopeId,
  );
}

export function isFoundationQuestionForScope(
  questionId: string,
  scopeId: string | null | undefined,
): boolean {
  const placement = getExamMapPlacement(questionId);
  if (!placement) return false;
  const foundationScopeId = getFoundationScopeId(scopeId);
  if (!foundationScopeId) return false;
  return placement.scopeId === foundationScopeId;
}

export const EXAM_MAP_PLACEMENT_STATUS_LABELS: Record<string, string> = {
  single_lesson: 'یک درس مشخص',
  multi_lesson_range: 'بازهٔ چنددرسی',
  partial_lesson_range: 'نگاشت ناقص عنوان',
  no_booklet_evidence: 'بدون شاهد دفترچه',
  no_collection: 'بدون مجموعهٔ شناخته‌شده',
};

export function getPlacementStatusLabel(status: string): string {
  return EXAM_MAP_PLACEMENT_STATUS_LABELS[status] ?? status;
}

export function getLessonKindLabel(kind: string): string {
  if (kind === 'bundle') return 'بستهٔ درسی';
  if (kind === 'component') return 'درس مؤلفه';
  if (kind === 'subject') return 'درس رسمی';
  if (kind === 'booklet_derived') return 'درس استخراج‌شده از دفترچه';
  return kind;
}
