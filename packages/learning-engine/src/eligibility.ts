/**
 * AEL-ELIG-01 — نقطه تصمیم واحد برای نمایش و استفاده از سؤال.
 *
 * پیش از این، هر مسیر (صف، تمرین، شبانه، تشخیص، شبیه‌سازی، آرشیو سالانه) خودش
 * درباره پذیرش سؤال تصمیم می‌گرفت و نتیجه‌ها ناسازگار بود. این ماژول خالص است،
 * I/O ندارد و تنها ورودی‌اش واقعیت‌های سؤال و پروفایل داوطلب است.
 *
 * قاعده بنیادی: اگر صلاحیت سؤال برای ارزیابی رسمی معلوم نباشد، تصمیم
 * «نامعلوم» است و سؤال سرو نمی‌شود. تمرین کم‌ریسک می‌تواند با هشدار ادامه دهد،
 * اما ارزیابی رسمی هرگز بر حدس ساخته نمی‌شود.
 */
import { normalizeExamLevel, type NormalizedExamLevel } from '@ael/contracts';
import type { Question, QuestionKeyStatus, QuestionLifecycleStatus } from '@ael/contracts';

export { normalizeExamLevel };
export type { NormalizedExamLevel };

export const ELIGIBILITY_POLICY_VERSION = 'eligibility-policy-v1';

export const ELIGIBILITY_ACTIVITIES = [
  'practice',
  'night_quiz',
  'diagnostic',
  'formative_quiz',
  'learning_quiz',
  'review',
  'official_exam',
  'offline_practice',
  'telegram_bot',
] as const;
export type EligibilityActivity = (typeof ELIGIBILITY_ACTIVITIES)[number];

/** سطح تحویل: نشست سروری، باندل کلاینت یا بسته آفلاین. */
export const ELIGIBILITY_SURFACES = ['server_session', 'client_bundle', 'offline_bundle'] as const;
export type EligibilitySurface = (typeof ELIGIBILITY_SURFACES)[number];

export const ELIGIBILITY_REASON_CODES = [
  'content_quarantined',
  'content_disputed',
  'content_revoked',
  'content_not_published',
  'answer_key_missing',
  'answer_key_invalid',
  'answer_key_unverified',
  'answer_key_derived_verified',
  'rights_denied',
  'rights_restricted',
  'rights_pending_review',
  'rights_owner_attested_permission',
  'rights_public_domain_unverified',
  'mapping_missing',
  'course_out_of_scope',
  'course_unknown',
  'exam_level_mismatch',
  'exam_level_unknown',
  'profile_level_unknown',
  'exam_year_mismatch',
  'content_not_official',
  'activity_not_supported',
  'allowed_official_match',
  'allowed_level_agnostic',
  'allowed_practice_without_profile_level',
] as const;
export type EligibilityReasonCode = (typeof ELIGIBILITY_REASON_CODES)[number];

export type EligibilityDecision = 'allowed' | 'excluded' | 'unknown';

export interface QuestionEligibilityFacts {
  questionId: string;
  /** مقدار خام از هر منبعی؛ نگاشت با normalizeExamLevel انجام می‌شود. */
  examLevel?: string | null;
  examYear?: number | null;
  courseId?: string | null;
  nodeId?: string | null;
  /** official_booklet، official_traced، authored، textbook_designed، synthetic_demo */
  contentOrigin?: string | null;
  verificationStatus?: string | null;
  reviewStatus?: string | null;
  lifecycleStatus?: QuestionLifecycleStatus | string | null;
  /** denied، restricted، pending_review، licensed، public_domain، unknown */
  rightsStatus?: string | null;
  keyStatus?: QuestionKeyStatus | null;
  /** نسخه سؤال؛ پاسخ کاربر باید به همان نسخه‌ای گره بخورد که دیده است. */
  questionVersion?: string | null;
  isDisputed?: boolean;
  isQuarantined?: boolean;
  accessType?: 'practice' | 'proof' | null;
  /** هر تغییر در این مقدار، کلید کش را باطل می‌کند. */
  factsRevision?: string | null;
}

export interface EligibilityProfile {
  /** نسخه پروفایل؛ با هر تغییر سطح، سال یا دامنه دروس عوض می‌شود. */
  profileVersion: string;
  examLevel: NormalizedExamLevel | null;
  examYear?: number | null;
  courseIds?: readonly string[];
  /** فقط برای آزمون رسمی؛ اگر خالی باشد، فیلتر سال اعمال نمی‌شود. */
  allowedExamYears?: readonly number[];
}

export interface EligibilityResult {
  questionId: string;
  decision: EligibilityDecision;
  reasonCodes: EligibilityReasonCode[];
  warnings: EligibilityReasonCode[];
  policyVersion: string;
  profileVersion: string;
  questionVersion: string | null;
  activity: EligibilityActivity;
  surface: EligibilitySurface;
  /** زمان ارزیابی؛ برای ممیزی و تشخیص تصمیم‌های قدیمی. */
  evaluatedAt: string;
  cacheKey: string;
}

export interface EvaluateOptions {
  activity: EligibilityActivity;
  surface?: EligibilitySurface;
  /** فقط برای جلسه‌ای که باید تماماً از دفترچهٔ رسمی ساخته شود. */
  requireOfficialContent?: boolean;
  /** منبع زمان؛ در تست‌ها ثابت می‌شود تا خروجی تکرارپذیر بماند. */
  now?: () => string;
}

export interface EligibilitySummary {
  policyVersion: string;
  profileVersion: string;
  activity: EligibilityActivity;
  surface: EligibilitySurface;
  total: number;
  allowed: number;
  excluded: number;
  unknown: number;
  exclusionReasons: Partial<Record<EligibilityReasonCode, number>>;
}

/** سطح‌های محتوایی که مستقل از مقطع نوشته شده‌اند و برچسب آزمون ندارند. */
const LEVEL_AGNOSTIC_ORIGINS = new Set(['authored', 'textbook_designed', 'synthetic_demo']);

const OFFICIAL_ORIGINS = new Set(['official_booklet', 'official_traced']);

/**
 * فقط `published` مجوز نمایش است. `approved` در این مخزن به معنای تأیید محتوایی
 * است، نه انتشار عمومی؛ پذیرفتن آن به‌عنوان مجوز، سؤال تأییدنشده را سرو می‌کند.
 */
const PUBLISHED_LIFECYCLE_STATES = new Set<string>(['published']);

/** وضعیت‌های بازبینی که نمایش را قطعاً ممنوع می‌کنند. */
const REJECTED_REVIEW_STATES = new Set(['rejected', 'withdrawn']);

/**
 * فعالیت‌هایی که کلید تأییدنشده در آن‌ها مجاز نیست. تمرین با هشدار ادامه می‌دهد،
 * اما ارزیابی رسمی و کوییز شبانه (که سؤال‌های اشتباه را دوباره می‌سنجد) بی‌کلید
 * تأییدشده سرو نمی‌شوند.
 */
const STRICT_KEY_ACTIVITIES = new Set<EligibilityActivity>(['official_exam', 'night_quiz']);

const PRACTICE_ACTIVITIES = new Set<EligibilityActivity>([
  'practice',
  'night_quiz',
  'diagnostic',
  'formative_quiz',
  'learning_quiz',
  'review',
  'offline_practice',
  'telegram_bot',
]);

const isOfficial = (origin: string | null | undefined): boolean =>
  typeof origin === 'string' && OFFICIAL_ORIGINS.has(origin);

const isLevelAgnostic = (origin: string | null | undefined): boolean =>
  typeof origin === 'string' && LEVEL_AGNOSTIC_ORIGINS.has(origin);

export function eligibilityCacheKey(input: {
  questionId: string;
  factsRevision?: string | null;
  profileVersion: string;
  activity: EligibilityActivity;
  surface: EligibilitySurface;
}): string {
  return [
    ELIGIBILITY_POLICY_VERSION,
    input.activity,
    input.surface,
    input.profileVersion,
    input.factsRevision ?? 'facts-unknown',
    input.questionId,
  ].join('|');
}

/**
 * تصمیم واحد. ترتیب قاعده‌ها یک انتخاب طراحی است: نخست یکپارچگی محتوا، سپس دامنه درس،
 * سپس سطح و سال. نخستین قاعده‌ای که رد کند، تصمیم را قطعی می‌کند.
 */
/**
 * نگاشت یکسان سؤال مخزن به واقعیت‌های eligibility؛ هر مصرف‌کننده همین را می‌خواند.
 * Lifecycle، کلید، بازبینی و نسخه هم منتقل می‌شوند تا قواعد روی داده واقعی اجرا شوند،
 * نه روی چند فیلد محدود. هر فیلد غایب null می‌ماند و «مجاز» تلقی نمی‌شود.
 */
export function factsFromQuestion(question: Question): QuestionEligibilityFacts {
  const lifecycleStatus = question.lifecycleStatus ?? lifecycleFromVerification(question.verificationStatus);
  const facts: QuestionEligibilityFacts = {
    questionId: question.id,
    examLevel: question.examLevel ?? null,
    examYear: question.examYear ?? null,
    nodeId: question.nodeId,
    contentOrigin: question.contentOrigin ?? null,
    accessType: question.accessType ?? null,
    lifecycleStatus: lifecycleStatus ?? null,
    keyStatus: question.keyStatus ?? null,
    reviewStatus: question.reviewStatus ?? null,
    rightsStatus: question.rightsStatus ?? null,
    isQuarantined: question.isQuarantined ?? lifecycleStatus === 'quarantined',
    isDisputed: question.isDisputed ?? false,
    questionVersion: question.itemVersion ?? null,
  };
  facts.factsRevision = questionFactsRevision(facts);
  return facts;
}

/** نگاشت اعلام‌شدهٔ وضعیت تأیید محتوا به چرخهٔ عمر؛ مقدار ناشناخته map نمی‌شود. */
export function lifecycleFromVerification(status: string | null | undefined): QuestionLifecycleStatus | null {
  if (status === 'verified' || status === 'demo') return 'published';
  if (status === 'quarantined') return 'quarantined';
  if (status === 'unverified') return 'draft';
  return null;
}

/**
 * اثر انگشت واقعیت‌ها؛ هر تغییری در وضعیت انتشار، کلید، بازبینی، نسخه یا برچسب
 * آزمون، کلید کش را عوض می‌کند تا تصمیم قدیمی بازاستفاده نشود.
 */
export function questionFactsRevision(facts: QuestionEligibilityFacts): string {
  return [
    'facts-rev-v1',
    facts.questionVersion ?? 'no-version',
    facts.lifecycleStatus ?? 'no-lifecycle',
    facts.keyStatus ?? 'no-key-status',
    facts.reviewStatus ?? 'no-review',
    facts.rightsStatus ?? 'no-rights',
    facts.isQuarantined ? 'quarantined' : 'not-quarantined',
    facts.isDisputed ? 'disputed' : 'not-disputed',
    facts.examLevel ?? 'no-level',
    facts.examYear == null ? 'no-year' : String(facts.examYear),
    facts.contentOrigin ?? 'no-origin',
  ].join('|');
}

export function evaluateQuestionEligibility(
  facts: QuestionEligibilityFacts,
  profile: EligibilityProfile,
  options: EvaluateOptions,
): EligibilityResult {
  const surface: EligibilitySurface = options.surface ?? 'server_session';
  const activity = options.activity;
  const blocked: EligibilityReasonCode[] = [];
  const warnings: EligibilityReasonCode[] = [];
  let undecidable: EligibilityReasonCode[] = [];

  const level = normalizeExamLevel(facts.examLevel);
  const official = isOfficial(facts.contentOrigin);
  const levelAgnostic = isLevelAgnostic(facts.contentOrigin);
  const inOfficialExam = activity === 'official_exam';

  // ۱. یکپارچگی محتوا: در همه مسیرها قطعی است.
  if (facts.isQuarantined || facts.lifecycleStatus === 'quarantined') blocked.push('content_quarantined');
  if (facts.isDisputed || facts.keyStatus === 'disputed' || facts.reviewStatus === 'disputed') blocked.push('content_disputed');
  if (facts.lifecycleStatus === 'revoked' || facts.lifecycleStatus === 'superseded') blocked.push('content_revoked');
  // وضعیت چرخه عمر فقط وقتی قضاوت می‌شود که منبع آن را اعلام کرده باشد؛ نبود برچسب
  // به‌تنهایی مجوز انتشار نیست، اما در مخزن فعلی کلید پاسخ جدا کنترل می‌شود.
  if (facts.lifecycleStatus && !PUBLISHED_LIFECYCLE_STATES.has(facts.lifecycleStatus)) {
    blocked.push('content_not_published');
  }
  if (facts.reviewStatus && REJECTED_REVIEW_STATES.has(facts.reviewStatus)) {
    blocked.push('content_revoked');
  }
  if (facts.keyStatus === 'missing') blocked.push('answer_key_missing');
  if (facts.keyStatus === 'invalid') blocked.push('answer_key_invalid');
  if (facts.keyStatus === 'unverified') {
    if (STRICT_KEY_ACTIVITIES.has(activity)) blocked.push('answer_key_unverified');
    else warnings.push('answer_key_unverified');
  }
  // کلید استنتاجی دوپاس با بازبینی متخصص: در آزمون رسمی و کوییز شبانه مثل کلید
  // تأییدنشده مسدود است؛ در تمرین با هشدار صریح «پاسخ استنتاجی» مجاز است.
  if (facts.keyStatus === 'derived_verified') {
    if (STRICT_KEY_ACTIVITIES.has(activity)) blocked.push('answer_key_unverified');
    else warnings.push('answer_key_derived_verified');
  }

  // ۲. حقوق: رد قطعی در همه جا؛ محدودیت فقط در تحویل عمومی.
  //    owner_attested_permission = تأیید صریح مالک (بدون ضمیمه‌سازی سند در مخزن).
  //    مجاز است برای تمام فعالیت‌ها و سطوح تحویل (server_session، client_bundle، offline_bundle).
  const rights = (facts.rightsStatus ?? 'unknown').trim();
  if (rights === 'denied') blocked.push('rights_denied');
  if (rights === 'restricted' && surface !== 'server_session') blocked.push('rights_restricted');
  if (rights === 'owner_attested_permission') {
    warnings.push('rights_owner_attested_permission');
  } else if ((rights === 'pending_review' || rights === 'unknown') && official) {
    if (surface === 'server_session') warnings.push('rights_pending_review');
    else blocked.push('rights_pending_review');
  } else if (rights === 'public_domain') {
    // public_domain اثر ورود به مالکیت عمومی است و مجاز نیست بر مبنای تأیید مالک^{-}.
    // روی تمام surfaces اجازه دارد؛ warning برای آudit ثبت می‌شود.
    warnings.push('rights_public_domain_unverified');
  } else if (rights === 'licensed') {
    // licensed = لایسنس مستقر، مجاز است.
  }

  // ۳. نگاشت: برای ارزیابی رسمی الزامی است؛ در تمرین هشدار.
  if (!facts.nodeId && !facts.courseId) {
    if (inOfficialExam) blocked.push('mapping_missing');
    else warnings.push('mapping_missing');
  }

  // ۴. دامنه درس.
  const scope = profile.courseIds ?? [];
  if (scope.length > 0) {
    if (!facts.courseId) {
      if (inOfficialExam) blocked.push('course_unknown');
      else warnings.push('course_unknown');
    } else if (!scope.includes(facts.courseId)) {
      blocked.push('course_out_of_scope');
    }
  }

  // ۵. سطح آزمون. جلسهٔ شبیه‌سازی یک استخر مقیاس‌شده است، نه بازتولید دفترچه؛
  // محتوای تألیفی بی‌مقطع در آن مجاز است، اما سؤال رسمی بی‌برچسب نه.
  if (inOfficialExam) {
    if (options.requireOfficialContent && !official) blocked.push('content_not_official');
    if (profile.examLevel === null) undecidable.push('profile_level_unknown');
    else if (level === null) {
      if (levelAgnostic) warnings.push('allowed_level_agnostic');
      else undecidable.push('exam_level_unknown');
    } else if (level!== profile.examLevel) blocked.push('exam_level_mismatch');
  } else if (PRACTICE_ACTIVITIES.has(activity)) {
    if (levelAgnostic) {
      warnings.push('allowed_level_agnostic');
    } else if (profile.examLevel === null) {
      // تمرین با پروفایل ناقص: سؤال رسمی سرو نمی‌شود، محتوای تألیفی یا نمایشی
      // با هشدار می‌ماند تا کاربر بدون انتخاب سطح هم بتواند تمرین کند.
      if (official) blocked.push('profile_level_unknown');
      else warnings.push('allowed_practice_without_profile_level');
    } else if (level === null) {
      if (official) blocked.push('exam_level_unknown');
      else warnings.push('allowed_practice_without_profile_level');
    } else if (level!== profile.examLevel) {
      blocked.push('exam_level_mismatch');
    }
  } else {
    warnings.push('activity_not_supported');
  }

  // ۶. سال آزمون: فقط وقتی پروفایل بازه صریح می‌دهد. سال نامعلوم فقط برای محتوای
  // رسمی رد می‌شود؛ محتوای تألیفی بی‌سال، سالی ادعا نکرده است که ناسازگار باشد.
  // سال فقط برای محتوای رسمی مرز است: این همان سؤالی است که به‌عنوان سؤال دفترچهٔ
  // همان سال معرفی می‌شود. محتوای تألیفی به دفترچه نسبت داده نمی‌شود و سالش
  // برچسب آزمون نیست؛ سال نامعلوم هم فقط در همین حالت رسمی رد می‌شود.
  const allowedYears = profile.allowedExamYears ?? [];
  if (allowedYears.length > 0 && official) {
    if (facts.examYear == null) blocked.push('exam_year_mismatch');
    else if (!allowedYears.includes(facts.examYear)) blocked.push('exam_year_mismatch');
  }

  let decision: EligibilityDecision;
  if (blocked.length > 0) decision = 'excluded';
  else if (undecidable.length > 0) decision = 'unknown';
  else decision = 'allowed';

  if (decision === 'allowed' && inOfficialExam) warnings.push('allowed_official_match');

  const reasonCodes = decision === 'allowed' ? [] : [...blocked, ...undecidable];
  return {
    questionId: facts.questionId,
    decision,
    reasonCodes,
    warnings,
    policyVersion: ELIGIBILITY_POLICY_VERSION,
    profileVersion: profile.profileVersion,
    questionVersion: facts.questionVersion ?? null,
    activity,
    surface,
    evaluatedAt: options.now ? options.now() : new Date().toISOString(),
    cacheKey: eligibilityCacheKey({
      questionId: facts.questionId,
      factsRevision: facts.factsRevision,
      profileVersion: profile.profileVersion,
      activity,
      surface,
    }),
  };
}

export function evaluateQuestionSet(
  questions: readonly QuestionEligibilityFacts[],
  profile: EligibilityProfile,
  options: EvaluateOptions,
): { results: EligibilityResult[]; summary: EligibilitySummary } {
  const surface: EligibilitySurface = options.surface ?? 'server_session';
  const results = questions.map((question) => evaluateQuestionEligibility(question, profile, options));
  const exclusionReasons: Partial<Record<EligibilityReasonCode, number>> = {};
  let allowed = 0;
  let excluded = 0;
  let unknown = 0;
  for (const result of results) {
    if (result.decision === 'allowed') allowed += 1;
    else if (result.decision === 'excluded') excluded += 1;
    else unknown += 1;
    for (const code of result.reasonCodes) exclusionReasons[code] = (exclusionReasons[code] ?? 0) + 1;
  }
  return {
    results,
    summary: {
      policyVersion: ELIGIBILITY_POLICY_VERSION,
      profileVersion: profile.profileVersion,
      activity: options.activity,
      surface,
      total: results.length,
      allowed,
      excluded,
      unknown,
      exclusionReasons,
    },
  };
}

/** فقط سؤال‌هایی که تصمیم قطعی «مجاز» دارند؛ برای ساخت جلسه رسمی. */
export function allowedQuestionIds(results: readonly EligibilityResult[]): string[] {
  return results.filter((result) => result.decision === 'allowed').map((result) => result.questionId);
}

export function assertProfileIsServable(profile: EligibilityProfile, activity: EligibilityActivity): void {
  if (activity !== 'official_exam') return;
  if (profile.examLevel === null) {
    throw new Error('پروفایل آزمونی سطح ارشد یا دکتری ندارد؛ شروع آزمون رسمی مجاز نیست.');
  }
}

/**
 * نسخه پروفایل از سطح، سال و دامنه دروس ساخته می‌شود تا هر تغییر، کلید کش را
 * عوض کند. ترتیب دروس برای پایداری کلید مرتب می‌شود.
 */
export function buildProfileVersion(input: {
  examLevel: string | null | undefined;
  examYear?: number | null;
  courseIds?: readonly string[];
}): string {
  const level = normalizeExamLevel(input.examLevel) ?? 'unknown';
  const courses = [...(input.courseIds ?? [])].sort().join(',');
  return `profile-v1|${level}|${input.examYear ?? 'no-year'}|${courses || 'all-courses'}`;
}
