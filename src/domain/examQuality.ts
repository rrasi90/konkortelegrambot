/**
 * کیفیت دفترچهٔ آزمون: تصمیم خالص و قابل‌تست، جدا از داده و گزارش.
 *
 * قاعدهٔ مالک: دفترچه‌ای که بیش از ۲۰ سؤال مشکل‌دار دارد «problematic_exam» است.
 * مرز سخت‌گیرانه است: ۲۰ مشکل هنوز problematic نیست و ۲۱ مشکل هست. مشکل حقوقی
 * (انتشار) با نقص علمی/داده‌ای یکی نیست و در شمارش مشکل سؤال نمی‌آید.
 */

export type ExamQualityStatus =
  | 'verified_exam'
  | 'limited_exam'
  | 'problematic_exam'
  | 'blocked_exam';

/** مشکلاتی که استفاده، صحت یا نمره‌دهی سؤال را واقعاً مختل می‌کنند. */
export const MATERIAL_ISSUE_KINDS = [
  'question_defective',
  'missing_options',
  'source_text_lost',
  'missing_answer_key',
  'key_conflict',
  'no_correct_option',
  'identity_conflict',
] as const;

/**
 * مواردی که به‌تنهایی «سؤال مشکل‌دار» نیستند: نبود فصل، کارت، locator صفحه،
 * وضعیت حقوق یا تکرار در چند دفترچه.
 */
export const NON_MATERIAL_ISSUE_KINDS = [
  'rights_pending',
  'chapter_missing',
  'card_missing',
  'page_locator_missing',
  'duplicate_appearance',
] as const;

export const PROBLEMATIC_THRESHOLD = 20;

export type MaterialIssueKind = (typeof MATERIAL_ISSUE_KINDS)[number];
export type NonMaterialIssueKind = (typeof NON_MATERIAL_ISSUE_KINDS)[number];

export type QuestionIssues = Record<string, string[]>;

/** یک سؤال با چند مشکل فقط یک بار در problemCount شمرده می‌شود. */
export function countProblemQuestions(issuesByQuestion: QuestionIssues): {
  problemQuestionIds: string[];
  ignoredOnlyIds: string[];
  issueKindCounts: Record<string, number>;
} {
  const material = new Set<string>(MATERIAL_ISSUE_KINDS);
  const problemQuestionIds: string[] = [];
  const ignoredOnlyIds: string[] = [];
  const issueKindCounts: Record<string, number> = {};
  for (const [questionId, kinds] of Object.entries(issuesByQuestion)) {
    for (const kind of kinds) issueKindCounts[kind] = (issueKindCounts[kind] ?? 0) + 1;
    if (kinds.some((kind) => material.has(kind))) problemQuestionIds.push(questionId);
    else if (kinds.length > 0) ignoredOnlyIds.push(questionId);
  }
  problemQuestionIds.sort();
  ignoredOnlyIds.sort();
  return { problemQuestionIds, ignoredOnlyIds, issueKindCounts };
}

/** آستانهٔ strictly greater than 20؛ مرز ۱۹/۲۰/۲۱ صریح است. */
export function classifyExamStatus(
  problemCount: number,
  options: { blocked?: boolean; hasQuestionCoverage?: boolean } = {}
): ExamQualityStatus {
  if (options.blocked) return 'blocked_exam';
  if (problemCount > PROBLEMATIC_THRESHOLD) return 'problematic_exam';
  if (problemCount === 0 && options.hasQuestionCoverage !== false) return 'verified_exam';
  return 'limited_exam';
}
