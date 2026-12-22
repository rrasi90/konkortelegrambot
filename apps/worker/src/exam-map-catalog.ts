/**
 * دسترسی ورکر به کاتالوگ اجرایی نقشهٔ ملی آزمون.
 *
 * منبع همان `content/exam-map/taxonomy/app-catalog.json` است که مینی‌اپ هم
 * مصرف می‌کند؛ بنابراین یک حقیقت واحد برای درس‌ها، مجموعه‌ها، جایگذاری سؤال و
 * لایهٔ پایهٔ ارشد دکتری وجود دارد.
 */
import rawCatalog from '../../../content/exam-map/taxonomy/app-catalog.json';

export interface WorkerExamMapPlacement {
  questionId: string;
  scopeId: string | null;
  examLevel: string | null;
  examYear: number | null;
  placementStatus: string;
  primaryLessonId: string | null;
  lessonIds: string[];
  bundleLessonId: string | null;
}

type WorkerExamMapRaw = {
  schemaVersion: string;
  generatedAt: string;
  summary: Record<string, number>;
  trackScopeMap: Record<string, string>;
  foundations: Record<
    string,
    { scopeId: string; relation: string; titleFa: string; noteFa: string }
  >;
  scopes: unknown[];
  lessons: unknown[];
  topics: unknown[];
  subjectLessons: Record<string, Record<string, string[]>>;
  scopeSubjectIds: Record<string, string[]>;
  questionPlacements: Record<string, unknown[]>;
};

const catalog = rawCatalog as unknown as WorkerExamMapRaw;

const placementByQuestion = new Map<string, WorkerExamMapPlacement>();
for (const [questionId, row] of Object.entries(catalog.questionPlacements)) {
  if (!Array.isArray(row)) continue;
  const [scopeId, examLevel, examYear, placementStatus, primaryLessonId, lessonIds, bundleLessonId] =
    row;
  placementByQuestion.set(questionId, {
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
  });
}

export function getWorkerExamMapPlacement(questionId: string): WorkerExamMapPlacement | null {
  return placementByQuestion.get(questionId) ?? null;
}

/**
 * سؤال پایهٔ کارشناسی ارشد (۱۱۴۲) که در کاتالوگ به‌عنوان foundation برای
 * مجموعه‌های دکتری ثبت شده است. فقط در حالت مطالعهٔ صریح (studyFoundation)
 * برای داوطلب دکتری مجاز می‌شود؛ آزمون رسمی و تمرین عادی همچنان سطح‌سخت‌گیر است.
 */
export function isWorkerFoundationMasterQuestion(questionId: string): boolean {
  const placement = placementByQuestion.get(questionId);
  if (!placement) return false;
  if (placement.examLevel !== 'master') return false;
  if (placement.scopeId !== 'collection.master.1142') return false;
  return Object.values(catalog.foundations).some(
    (foundation) => foundation.scopeId === placement.scopeId,
  );
}

export function getWorkerExamMapSummary() {
  return {
    schemaVersion: catalog.schemaVersion,
    generatedAt: catalog.generatedAt,
    summary: catalog.summary,
    scopes: catalog.scopes,
    lessonCount: catalog.lessons.length,
    topicCount: catalog.topics.length,
  };
}

export function getWorkerExamMapCatalog() {
  return {
    schemaVersion: catalog.schemaVersion,
    generatedAt: catalog.generatedAt,
    summary: catalog.summary,
    trackScopeMap: catalog.trackScopeMap,
    foundations: catalog.foundations,
    scopes: catalog.scopes,
    lessons: catalog.lessons,
    topics: catalog.topics,
    subjectLessons: catalog.subjectLessons,
    scopeSubjectIds: catalog.scopeSubjectIds,
    placementFields: ['scopeId', 'examLevel', 'examYear', 'placementStatus', 'primaryLessonId', 'lessonIds', 'bundleLessonId'],
    questionPlacements: catalog.questionPlacements,
  };
}
