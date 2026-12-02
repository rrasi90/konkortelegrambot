/**
 * AER-04 — قرارداد رجیستری canonical بانک سؤال کلاینت.
 *
 * هر شناسه‌ای که Worker می‌تواند برای آن بلیت تمرین صادر کند باید دقیقاً یک رکورد
 * canonical داشته باشد: مقطع/سال، هویت دفترچه، منبع، وضعیت کلید و دلیل block.
 * رکورد ناقص هرگز verified نمی‌شود و رکورد blocked/unknown هرگز مجوز استفاده ندارد.
 * هیچ فیلدی از نام فایل یا حدس پر نمی‌شود؛ نبود شاهد یعنی null، نه مقدار تازه.
 */
import type { QuestionContentOrigin, QuestionLifecycleStatus } from './index';

export const CANONICAL_REGISTRY_SCHEMA_VERSION = 'canonical-question-registry-v1' as const;

export const CANONICAL_REGISTRY_YEAR_MIN = 1390;
export const CANONICAL_REGISTRY_YEAR_MAX = 1420;

export const CANONICAL_RECORD_VERSION_PATTERN = /^vr-[0-9a-f]{16}$/;
export const CANONICAL_QUESTION_ID_PATTERN = /^[A-Za-z0-9._:#-]{1,128}$/;

export const CANONICAL_RECORD_STATUSES = [
  /** هویت کامل و شاهد اولیه دارد؛ تنها وضعیتی که «verified» محسوب می‌شود. */
  'verified',
  /** بخشی از هویت (مقطع/سال/دفترچه) ناقص است؛ فقط با شاهد ثانویه. */
  'partial',
  /** محتوای تألیفی؛ عمداً بی‌مقطع و بی‌سال. */
  'authored',
  /** قرنطینه یا باطل؛ صدور بلیت ممنوع. */
  'blocked',
  /** هیچ شاهد قابل اتکایی ندارد؛ صدور بلیت ممنوع. */
  'unknown',
] as const;
export type CanonicalRecordStatus = (typeof CANONICAL_RECORD_STATUSES)[number];

export const CANONICAL_USAGE_POLICIES = ['exam_scoped', 'practice_only', 'none'] as const;
export type CanonicalUsagePolicy = (typeof CANONICAL_USAGE_POLICIES)[number];

export const CANONICAL_SOURCE_KINDS = [
  'official_docx',
  'official_archive_transcription',
  'authored_bank',
  'none',
] as const;
export type CanonicalSourceKind = (typeof CANONICAL_SOURCE_KINDS)[number];

export const CANONICAL_SOURCE_GRADES = ['primary', 'secondary', 'none'] as const;
export type CanonicalSourceGrade = (typeof CANONICAL_SOURCE_GRADES)[number];

export const CANONICAL_METADATA_STATUSES = [
  /** رکورد و شاهدش با بازبینی مستقیم تطبیق داده شده‌اند. */
  'verified',
  /** فراداده از منبع استخراج شده ولی بازبینی مستقل نشده است. */
  'reported',
  /** نیازمند بررسی؛ شاهد ناقص یا متناقض. */
  'needs_check',
  /** هیچ ادعای فراداده‌ای پشتیبانی نمی‌شود. */
  'unverified',
] as const;
export type CanonicalMetadataStatus = (typeof CANONICAL_METADATA_STATUSES)[number];

export const CANONICAL_ENTRY_METHODS = ['import', 'classify', 'adjudication'] as const;
export type CanonicalEntryMethod = (typeof CANONICAL_ENTRY_METHODS)[number];

export interface CanonicalQuestionSource {
  kind: CanonicalSourceKind;
  grade: CanonicalSourceGrade;
  /** ارجاع متنی قابل ردیابی؛ null یعنی شاهدی ثبت نشده است. */
  reference: string | null;
  /** مکان دقیق در منبع (کد دفترچه/شماره)؛ null یعنی هویت دفترچه ناقص است. */
  locator: string | null;
}

export interface CanonicalQuestionRecord {
  /** شناسهٔ canonical برای ارجاع داخلی رجیستری. */
  questionId: string;
  /** شناسه‌های دیگر همان سؤال (مهاجرت/ادغام)؛ حل از طریق alias مجاز است. */
  aliases: readonly string[];
  status: CanonicalRecordStatus;
  usagePolicy: CanonicalUsagePolicy;
  contentOrigin: QuestionContentOrigin | null;
  examLevel: 'master' | 'doctorate' | null;
  examYear: number | null;
  bookletCode: string | null;
  bookletQuestionNumber: number | null;
  examSetCode: string | null;
  bookletControlCode: string | null;
  /** زیرگروه/ترکیب فقط وقتی ثبت می‌شود که خود سؤال آن را حمل کند؛ وگرنه null/خالی. */
  subGroupId: string | null;
  combinationCodes: readonly string[];
  nodeId: string | null;
  source: CanonicalQuestionSource;
  metadataStatus: CanonicalMetadataStatus;
  /** بانک کلیدی که شاهد کلید از آن آمده است؛ «داشتن شاهد» ≠ «کلید تأییدشده». */
  keyEvidence: string | null;
  lifecycleStatus: QuestionLifecycleStatus | null;
  reviewStatus: string | null;
  rightsStatus: string | null;
  /** دلیلِ ثبت‌نشدنِ هویت کامل؛ برای partial الزامی است. */
  ambiguityReason: string | null;
  /** دلیل مسدودسازی؛ برای blocked/unknown الزامی است. */
  blockReason: string | null;
  recordVersion: string;
  /** تاریخ ورود رکورد به رجیستری (YYYY-MM-DD)؛ بخشی از hash نسخه نیست. */
  enteredAt: string;
  entryMethod: CanonicalEntryMethod;
}

export interface CanonicalRegistryPolicy {
  yearMin: number;
  yearMax: number;
}

export interface CanonicalRegistryCounts {
  total: number;
  byStatus: Record<CanonicalRecordStatus, number>;
  byLevel: { master: number; doctorate: number; unknown: number };
}

export interface CanonicalRegistryFile {
  schema: typeof CANONICAL_REGISTRY_SCHEMA_VERSION;
  generatedAt: string;
  policy: CanonicalRegistryPolicy;
  counts: CanonicalRegistryCounts;
  records: CanonicalQuestionRecord[];
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const STATUS_SET: ReadonlySet<string> = new Set(CANONICAL_RECORD_STATUSES);
const USAGE_SET: ReadonlySet<string> = new Set(CANONICAL_USAGE_POLICIES);
const SOURCE_KIND_SET: ReadonlySet<string> = new Set(CANONICAL_SOURCE_KINDS);
const SOURCE_GRADE_SET: ReadonlySet<string> = new Set(CANONICAL_SOURCE_GRADES);
const METADATA_SET: ReadonlySet<string> = new Set(CANONICAL_METADATA_STATUSES);
const ENTRY_METHOD_SET: ReadonlySet<string> = new Set(CANONICAL_ENTRY_METHODS);
const LIFECYCLE_SET: ReadonlySet<string> = new Set([
  'draft',
  'pending_review',
  'approved',
  'published',
  'quarantined',
  'revoked',
  'superseded',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringOrNull(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

/**
 * اعتبارسنجی ساختاری یک رکورد. خطاها برگردانده می‌شوند، پرتاب نمی‌شود؛
 * تا هم مولد و هم audit بتوانند فهرست کامل نقض‌ها را گزارش کنند.
 */
export function validateCanonicalQuestionRecord(
  input: unknown,
  policy: CanonicalRegistryPolicy = {
    yearMin: CANONICAL_REGISTRY_YEAR_MIN,
    yearMax: CANONICAL_REGISTRY_YEAR_MAX,
  },
): string[] {
  const errors: string[] = [];
  if (!isRecord(input)) return ['record:not_an_object'];

  const id = input.questionId;
  if (typeof id !== 'string' || !CANONICAL_QUESTION_ID_PATTERN.test(id)) {
    errors.push('questionId:invalid');
  }

  if (!isStringArray(input.aliases)) {
    errors.push('aliases:not_string_array');
  } else {
    if (new Set(input.aliases).size !== input.aliases.length) errors.push('aliases:duplicate');
    if (typeof id === 'string' && input.aliases.includes(id)) errors.push('aliases:contains_self');
    if (input.aliases.some((alias) => !CANONICAL_QUESTION_ID_PATTERN.test(alias))) {
      errors.push('aliases:invalid_id');
    }
  }

  const status = input.status;
  if (typeof status !== 'string' || !STATUS_SET.has(status)) errors.push('status:invalid');

  const usage = input.usagePolicy;
  if (typeof usage !== 'string' || !USAGE_SET.has(usage)) errors.push('usagePolicy:invalid');

  if (!isStringOrNull(input.contentOrigin)) errors.push('contentOrigin:invalid');

  const level = input.examLevel;
  if (!(level === null || level === 'master' || level === 'doctorate')) {
    errors.push('examLevel:invalid');
  }

  const year = input.examYear;
  if (year !== null) {
    if (
      typeof year !== 'number' ||
      !Number.isInteger(year) ||
      year < policy.yearMin ||
      year > policy.yearMax
    ) {
      errors.push('examYear:out_of_policy');
    }
  }

  for (const key of [
    'bookletCode',
    'examSetCode',
    'bookletControlCode',
    'subGroupId',
    'nodeId',
    'keyEvidence',
    'reviewStatus',
    'rightsStatus',
  ] as const) {
    if (!isStringOrNull(input[key])) errors.push(`${key}:invalid`);
  }

  const number = input.bookletQuestionNumber;
  if (
    number !== null &&
    (typeof number !== 'number' || !Number.isInteger(number) || number < 1 || number > 400)
  ) {
    errors.push('bookletQuestionNumber:invalid');
  }

  if (!isStringArray(input.combinationCodes)) errors.push('combinationCodes:not_string_array');

  const source = input.source;
  if (!isRecord(source)) {
    errors.push('source:not_an_object');
  } else {
    if (typeof source.kind !== 'string' || !SOURCE_KIND_SET.has(source.kind)) {
      errors.push('source.kind:invalid');
    }
    if (typeof source.grade !== 'string' || !SOURCE_GRADE_SET.has(source.grade)) {
      errors.push('source.grade:invalid');
    }
    if (!isStringOrNull(source.reference)) errors.push('source.reference:invalid');
    if (!isStringOrNull(source.locator)) errors.push('source.locator:invalid');
    if (typeof source.reference === 'string' && source.reference.length > 2000) {
      errors.push('source.reference:too_long');
    }
  }

  if (typeof input.metadataStatus !== 'string' || !METADATA_SET.has(input.metadataStatus)) {
    errors.push('metadataStatus:invalid');
  }

  const lifecycle = input.lifecycleStatus;
  if (!(lifecycle === null || (typeof lifecycle === 'string' && LIFECYCLE_SET.has(lifecycle)))) {
    errors.push('lifecycleStatus:invalid');
  }

  const blockReason = input.blockReason;
  if (!isStringOrNull(blockReason)) errors.push('blockReason:invalid');

  const ambiguityReason = input.ambiguityReason;
  if (!isStringOrNull(ambiguityReason)) errors.push('ambiguityReason:invalid');

  const recordVersion = input.recordVersion;
  if (typeof recordVersion !== 'string' || !CANONICAL_RECORD_VERSION_PATTERN.test(recordVersion)) {
    errors.push('recordVersion:invalid');
  }

  const enteredAt = input.enteredAt;
  if (typeof enteredAt !== 'string' || !DATE_PATTERN.test(enteredAt)) {
    errors.push('enteredAt:invalid');
  }

  if (typeof input.entryMethod !== 'string' || !ENTRY_METHOD_SET.has(input.entryMethod)) {
    errors.push('entryMethod:invalid');
  }

  // قواعد وضعیت: هر وضعیت فقط با سیگنال روشن مجاز است.
  if (typeof status === 'string' && STATUS_SET.has(status)) {
    if (status === 'verified') {
      if (usage !== 'exam_scoped') errors.push('verified:usage_must_be_exam_scoped');
      if (level !== 'master' && level !== 'doctorate') errors.push('verified:needs_exam_level');
      if (year === null) errors.push('verified:needs_exam_year');
      if (isRecord(source)) {
        if (source.kind !== 'official_docx' && source.kind !== 'official_archive_transcription') {
          errors.push('verified:needs_official_source');
        }
        if (source.grade !== 'primary') errors.push('verified:needs_primary_source');
        if (typeof source.reference !== 'string' || source.reference.trim() === '') {
          errors.push('verified:needs_source_reference');
        }
      }
      if (blockReason !== null) errors.push('verified:no_block_reason');
      if (ambiguityReason !== null) errors.push('verified:no_ambiguity_reason');
    }
    if (status === 'partial') {
      if (usage !== 'exam_scoped') errors.push('partial:usage_must_be_exam_scoped');
      if (level !== 'master' && level !== 'doctorate') errors.push('partial:needs_exam_level');
      if (year === null) errors.push('partial:needs_exam_year');
      if (isRecord(source)) {
        if (source.kind !== 'official_docx' && source.kind !== 'official_archive_transcription') {
          errors.push('partial:needs_official_source');
        }
        if (source.grade === 'none') errors.push('partial:needs_source_grade');
      }
      if (blockReason !== null) errors.push('partial:no_block_reason');
      if (typeof ambiguityReason !== 'string' || ambiguityReason.trim() === '') {
        errors.push('partial:needs_ambiguity_reason');
      }
    }
    if (status === 'authored') {
      if (usage !== 'practice_only') errors.push('authored:usage_must_be_practice_only');
      if (level !== null) errors.push('authored:no_exam_level');
      if (year !== null) errors.push('authored:no_exam_year');
      if (blockReason !== null) errors.push('authored:no_block_reason');
      if (ambiguityReason !== null) errors.push('authored:no_ambiguity_reason');
    }
    if (status === 'blocked') {
      if (usage !== 'none') errors.push('blocked:usage_must_be_none');
      if (typeof blockReason !== 'string' || blockReason.trim() === '') {
        errors.push('blocked:needs_block_reason');
      }
      if (
        lifecycle !== 'quarantined' &&
        lifecycle !== 'revoked' &&
        lifecycle !== 'superseded' &&
        lifecycle !== 'pending_review' &&
        lifecycle !== 'draft'
      ) {
        errors.push('blocked:needs_blocking_lifecycle');
      }
    }
    if (status === 'unknown') {
      if (usage !== 'none') errors.push('unknown:usage_must_be_none');
      if (typeof blockReason !== 'string' || blockReason.trim() === '') {
        errors.push('unknown:needs_block_reason');
      }
    }
    if ((status === 'verified' || status === 'partial') && (year === null) !== (level === null)) {
      errors.push('level_year:must_be_both_or_neither');
    }
  }

  return errors;
}

/** اعتبارسنجی کل فایل: schema، سیاست سال، یگانگی شناسه/alias و تطبیق counts. */
export function validateCanonicalRegistry(input: unknown): string[] {
  const errors: string[] = [];
  if (!isRecord(input)) return ['registry:not_an_object'];

  if (input.schema !== CANONICAL_REGISTRY_SCHEMA_VERSION) errors.push('schema:mismatch');

  const policy = input.policy;
  let policyValue: CanonicalRegistryPolicy = {
    yearMin: CANONICAL_REGISTRY_YEAR_MIN,
    yearMax: CANONICAL_REGISTRY_YEAR_MAX,
  };
  if (!isRecord(policy)) {
    errors.push('policy:not_an_object');
  } else {
    const { yearMin, yearMax } = policy;
    if (
      typeof yearMin !== 'number' ||
      typeof yearMax !== 'number' ||
      !Number.isInteger(yearMin) ||
      !Number.isInteger(yearMax) ||
      yearMin > yearMax
    ) {
      errors.push('policy:invalid_years');
    } else {
      policyValue = { yearMin, yearMax };
    }
  }

  if (typeof input.generatedAt !== 'string' || input.generatedAt === '') {
    errors.push('generatedAt:invalid');
  }

  const records = input.records;
  if (!Array.isArray(records)) {
    errors.push('records:not_an_array');
    return errors;
  }

  const seenIds = new Set<string>();
  const seenAliases = new Map<string, string>();
  const byStatus: Record<CanonicalRecordStatus, number> = {
    verified: 0,
    partial: 0,
    authored: 0,
    blocked: 0,
    unknown: 0,
  };
  const byLevel = { master: 0, doctorate: 0, unknown: 0 };

  for (const [index, record] of records.entries()) {
    const recordErrors = validateCanonicalQuestionRecord(record, policyValue);
    for (const error of recordErrors) errors.push(`records[${index}]:${error}`);
    if (!isRecord(record)) continue;

    if (typeof record.questionId === 'string') {
      if (seenIds.has(record.questionId)) errors.push(`records[${index}]:duplicate_id`);
      seenIds.add(record.questionId);
    }
    if (isStringArray(record.aliases)) {
      for (const alias of record.aliases) {
        if (seenIds.has(alias) || seenAliases.has(alias)) {
          errors.push(`records[${index}]:alias_collision:${alias}`);
        }
        if (typeof record.questionId === 'string') seenAliases.set(alias, record.questionId);
      }
    }

    if (typeof record.status === 'string' && STATUS_SET.has(record.status)) {
      byStatus[record.status as CanonicalRecordStatus] += 1;
    }
    if (record.examLevel === 'master') byLevel.master += 1;
    else if (record.examLevel === 'doctorate') byLevel.doctorate += 1;
    else byLevel.unknown += 1;
  }

  const counts = input.counts;
  if (!isRecord(counts)) {
    errors.push('counts:not_an_object');
  } else {
    if (counts.total !== records.length) errors.push('counts:total_mismatch');
    const recordedStatus = counts.byStatus;
    if (!isRecord(recordedStatus)) {
      errors.push('counts.byStatus:not_an_object');
    } else {
      for (const status of CANONICAL_RECORD_STATUSES) {
        if (recordedStatus[status] !== byStatus[status]) {
          errors.push(`counts.byStatus.${status}:mismatch`);
        }
      }
    }
    const recordedLevel = counts.byLevel;
    if (!isRecord(recordedLevel)) {
      errors.push('counts.byLevel:not_an_object');
    } else if (
      recordedLevel.master !== byLevel.master ||
      recordedLevel.doctorate !== byLevel.doctorate ||
      recordedLevel.unknown !== byLevel.unknown
    ) {
      errors.push('counts.byLevel:mismatch');
    }
  }

  return errors;
}

/** آیا رکورد مجوز صدور بلیت/پاسخ دارد؟ blocked و unknown و usage=none هرگز. */
export function isRecordIssuable(record: CanonicalQuestionRecord | null | undefined): boolean {
  if (!record) return false;
  if (record.status === 'blocked' || record.status === 'unknown') return false;
  if (record.usagePolicy === 'none') return false;
  return true;
}

/** فقط رکوردهای exam_scoped اجازهٔ ورود به جلسهٔ آزمون سطح‌دار را دارند. */
export function isRecordExamScoped(record: CanonicalQuestionRecord | null | undefined): boolean {
  return (
    !!record && (record.status === 'verified' || record.status === 'partial') &&
    record.usagePolicy === 'exam_scoped'
  );
}

export interface CanonicalRecordResolution {
  record: CanonicalQuestionRecord;
  via: 'canonical' | 'alias';
}

/**
 * حل شناسه به رکورد canonical. ابتدا شناسهٔ اصلی، سپس alias.
 * alias فقط نگاشت است؛ فیلدهای یکسان با رکورد canonical برمی‌گردد و provenance حفظ می‌شود.
 */
export function resolveCanonicalRecord(
  records: readonly CanonicalQuestionRecord[],
  questionId: string,
): CanonicalRecordResolution | null {
  for (const record of records) {
    if (record.questionId === questionId) return { record, via: 'canonical' };
  }
  for (const record of records) {
    if (record.aliases.includes(questionId)) return { record, via: 'alias' };
  }
  return null;
}
