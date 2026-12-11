/**
 * AER-04 — دسترسی Worker به رجیستری canonical بانک سؤال کلاینت.
 *
 * تنها منبع واقعیت برای «این شناسه چه سؤالی است و مجاز به صدور بلیت هست یا نه».
 * رکورد blocked/unknown با isQuarantined یا رد صریح مسیر، fail-closed است؛
 * نسخهٔ رکورد (recordVersion) همان itemVersion بلیت است تا تغییر رجیستری پس از
 * صدور بلیت در مصرف آن دیده شود.
 */
import {
  isRecordIssuable,
  type CanonicalQuestionRecord,
  type CanonicalRegistryFile,
} from '@ael/contracts';
import { questionFactsRevision, type QuestionEligibilityFacts } from '@ael/engine';
import registryJson from './data/canonical-question-registry.json';
import rightsOverrideJson from './data/rights-attestation-overrides.json';

const registry = registryJson as unknown as CanonicalRegistryFile;
const rightsOverrides = rightsOverrideJson as {
  records?: Record<string, { rightsStatus: string; recordVersion: string }>;
};
const effectiveRecords = registry.records.map((record) => {
  const override = rightsOverrides.records?.[record.questionId];
  return override ? { ...record, ...override } : record;
});

const recordsById = new Map<string, CanonicalQuestionRecord>();
const canonicalIdByAlias = new Map<string, string>();
for (const record of effectiveRecords) {
  recordsById.set(record.questionId, record);
  for (const alias of record.aliases) canonicalIdByAlias.set(alias, record.questionId);
}

export function getCanonicalRecord(questionId: string): CanonicalQuestionRecord | null {
  const direct = recordsById.get(questionId);
  if (direct) return direct;
  const canonicalId = canonicalIdByAlias.get(questionId);
  return canonicalId ? (recordsById.get(canonicalId) ?? null) : null;
}

export function canonicalRecordVersion(questionId: string): string | null {
  return getCanonicalRecord(questionId)?.recordVersion ?? null;
}

/** رکوردی که وضعیتش اجازهٔ استفاده می‌دهد؛ blocked/unknown/usage=none هرگز. */
export function isCanonicalQuestionIssuable(questionId: string): boolean {
  return isRecordIssuable(getCanonicalRecord(questionId));
}

/**
 * واقعیت‌های eligibility از رکورد رجیستری. عمداً keyStatus اعلام نمی‌شود:
 * «وجود شاهد کلید» در keyEvidence یک تأیید کلید نیست.
 */
export function canonicalFactsFor(questionId: string): QuestionEligibilityFacts | null {
  const record = getCanonicalRecord(questionId);
  if (!record) return null;
  const facts: QuestionEligibilityFacts = {
    questionId: record.questionId,
    examLevel: record.examLevel,
    examYear: record.examYear,
    courseId: null,
    nodeId: record.nodeId,
    contentOrigin: record.contentOrigin,
    reviewStatus: record.reviewStatus,
    lifecycleStatus: record.lifecycleStatus,
    rightsStatus: record.rightsStatus,
    keyStatus: null,
    questionVersion: record.recordVersion,
    isDisputed: false,
    isQuarantined: record.status === 'blocked' || record.lifecycleStatus === 'quarantined',
    accessType: 'practice',
  };
  facts.factsRevision = questionFactsRevision(facts);
  return facts;
}

/** خلاصه برای health/audit؛ نسخه‌های ثبت‌شده در فایل تولیدی. */
export function canonicalRegistrySummary(): {
  schema: string;
  generatedAt: string;
  total: number;
  byStatus: Record<string, number>;
} {
  return {
    schema: registry.schema,
    generatedAt: registry.generatedAt,
    total: registry.counts.total,
    byStatus: { ...registry.counts.byStatus },
  };
}
