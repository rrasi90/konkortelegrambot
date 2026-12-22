/**
 * AER-04 — قرارداد و دادهٔ رجیستری canonical بانک سؤال کلاینت.
 *
 * این تست‌ها سه چیز را قفل می‌کنند: پوشش کامل دنیای شناسه‌ها، fail-closed بودن
 * رکوردهای ناقص/قرنطینه، و تازگی/قطعی‌بودن فایل تولیدشده نسبت به منابع.
 */
import { describe, expect, it } from 'vitest';
import {
  CANONICAL_REGISTRY_YEAR_MAX,
  CANONICAL_REGISTRY_YEAR_MIN,
  isRecordExamScoped,
  isRecordIssuable,
  resolveCanonicalRecord,
  validateCanonicalQuestionRecord,
  validateCanonicalRegistry,
  type CanonicalQuestionRecord,
  type CanonicalRegistryFile,
} from '@ael/contracts';
import registryJson from '../../../apps/worker/src/data/canonical-question-registry.json';
import { CLIENT_BANK_ANSWER_KEYS } from '../../../apps/worker/src/data/client-bank-keys.server';
import { YEARLY_KONKOR_QUESTIONS } from '../../data/yearlyKonkorExams';
import { EXAM_QUESTION_QUARANTINE, EXAM_QUESTION_QUARANTINE_IDS } from '../../data/examQuestionQuarantine';
import { EXAM_ARCHIVE_DOCX_QUESTIONS } from '../../data/examArchiveDocx';
import { PHD_EXAM_ARCHIVE_DOCX_QUESTIONS } from '../../data/phdExamArchiveDocx';
import { PHD_TOURISM_2170_DOCX_QUESTIONS } from '../../data/phdTourism2170Docx';
import { PHD_2107_DOCX_QUESTIONS } from '../../data/phd2107Docx';
import { PHD_ENGLISH_DOCX_QUESTIONS } from '../../data/phdEnglishDocx';
import { buildCanonicalRegistry, registryEssence } from '../../../scripts/exams/lib/canonical-registry.mts';
import debtBaseline from '../../../content/exam-key-evidence/canonical-registry-debt-baseline.json';

const registry = registryJson as unknown as CanonicalRegistryFile;
const recordsById = new Map(registry.records.map((record) => [record.questionId, record]));
const keyRows = CLIENT_BANK_ANSWER_KEYS.filter((key) => !key.id.startsWith('sec.'));
const keyIds = new Set(keyRows.map((key) => key.id));
const phdArchiveIds = new Set(
  [
    ...PHD_EXAM_ARCHIVE_DOCX_QUESTIONS,
    ...PHD_TOURISM_2170_DOCX_QUESTIONS,
    ...PHD_2107_DOCX_QUESTIONS,
    ...PHD_ENGLISH_DOCX_QUESTIONS,
  ].map((question) => String(question.id)),
);
const unkeyedDocxIds = new Set(
  [...PHD_TOURISM_2170_DOCX_QUESTIONS, ...PHD_2107_DOCX_QUESTIONS, ...PHD_ENGLISH_DOCX_QUESTIONS].map(
    (question) => String(question.id),
  ),
);
const registryUniverseIds = new Set([...keyIds, ...phdArchiveIds]);
const docxIds = new Set(
  [
    ...EXAM_ARCHIVE_DOCX_QUESTIONS,
    ...PHD_EXAM_ARCHIVE_DOCX_QUESTIONS,
    ...PHD_TOURISM_2170_DOCX_QUESTIONS,
    ...PHD_2107_DOCX_QUESTIONS,
    ...PHD_ENGLISH_DOCX_QUESTIONS,
  ].map((question) => String(question.id)),
);
const policy = { yearMin: CANONICAL_REGISTRY_YEAR_MIN, yearMax: CANONICAL_REGISTRY_YEAR_MAX };

function baseRecord(overrides: Partial<CanonicalQuestionRecord>): CanonicalQuestionRecord {
  return {
    questionId: 'q.test.1',
    aliases: [],
    status: 'verified',
    usagePolicy: 'exam_scoped',
    contentOrigin: 'official_traced',
    examLevel: 'master',
    examYear: 1405,
    bookletCode: '319A',
    bookletQuestionNumber: 1,
    examSetCode: null,
    bookletControlCode: null,
    subGroupId: null,
    combinationCodes: [],
    nodeId: null,
    source: {
      kind: 'official_docx',
      grade: 'primary',
      reference: 'دفترچهٔ رسمی ۱۴۰۵',
      locator: 'master:1405#319A',
    },
    metadataStatus: 'reported',
    keyEvidence: 'examArchiveDocx',
    lifecycleStatus: 'published',
    reviewStatus: 'not_reviewed',
    rightsStatus: 'pending_review',
    ambiguityReason: null,
    blockReason: null,
    recordVersion: 'vr-0123456789abcdef',
    enteredAt: '2026-12-02',
    entryMethod: 'classify',
    ...overrides,
  };
}

describe('canonical registry file', () => {
  it('با قرارداد AER-04 سازگار است', () => {
    expect(validateCanonicalRegistry(registry)).toEqual([]);
    expect(registry.schema).toBe('canonical-question-registry-v1');
  });

  it('با منابع فعلی تازه و قطعی است', () => {
    const rebuilt = buildCanonicalRegistry(registry.generatedAt);
    expect(registryEssence(rebuilt.file)).toBe(registryEssence(registry));
    const again = buildCanonicalRegistry(registry.generatedAt);
    expect(again.file.records).toEqual(rebuilt.file.records);
  });

  it('پوشش دنیای شناسه‌ها شامل آرشیو دکتری بدون کلید است و رکورد یتیم ندارد', () => {
    expect(registry.counts.total).toBe(registryUniverseIds.size);
    for (const id of registryUniverseIds) expect(recordsById.has(id)).toBe(true);
    for (const id of recordsById.keys()) expect(registryUniverseIds.has(id)).toBe(true);
  });

  it('سؤالات آرشیوی دکتری بدون کلید، هویت منبع دارند اما کلید جعل نمی‌شود', () => {
    const unkeyed = PHD_EXAM_ARCHIVE_DOCX_QUESTIONS.filter((question) => !keyIds.has(String(question.id)));
    expect(unkeyed).toHaveLength(17);
    for (const question of unkeyed) {
      const id = String(question.id);
      const record = recordsById.get(id);
      expect(record, id).toBeDefined();
      expect(record!.keyEvidence, id).toBeNull();
      expect(record!.status, id).toBe('blocked');
      expect(record!.usagePolicy, id).toBe('none');
      expect(record!.lifecycleStatus, id).toBe('quarantined');
      expect(record!.blockReason, id).toBe('quarantined:needs_answer_key_research');
      expect(record!.source.kind, id).toBe('official_docx');
      expect(record!.source.grade, id).toBe('primary');
      expect(record!.source.reference, id).toContain('کلید رسمی در دسترس نیست');
      expect(record!.examYear, id).toBe(question.examYear);
      expect(record!.examLevel, id).toBe('doctorate');
      expect(record!.bookletQuestionNumber, id).toBe(question.bookletQuestionNumber);
      expect(isRecordIssuable(record), id).toBe(false);
      expect(isRecordExamScoped(record), id).toBe(false);
    }
  });

  it('شمارش وضعیت‌ها با snapshot محتوا می‌خواند', () => {
    expect(registry.counts.byStatus).toEqual({
      verified: 5761,
      // ۵۰ رکورد partial پیشین + ۷۶۰ سؤال گردشگری ۲۱۷۰ + ۷۵ سؤال مدیریت ۲۱۰۷ + ۹۰ سؤال
      // زبان انگلیسی عمومی (۱۳۹۸، ۱۴۰۰ و ۱۴۰۱) بدون کلید رسمی.
      partial: 975,
      authored: 377,
      // ۲۸ قرنطینهٔ پیشین + ۴۶۳ سؤال دکتری که پاسخ تحلیلی مشتق‌شده گرفتند اما
      // همچنان تا بازبینی منبع/حقوق در قرنطینه می‌مانند.
      blocked: 508,
      unknown: 0,
    });
    expect(registry.counts.byLevel).toEqual({ master: 4480, doctorate: 2764, unknown: 377 });
  });

  it('هر رکورد نسخهٔ یکتا و معتبر دارد', () => {
    const versions = registry.records.map((record) => record.recordVersion);
    expect(new Set(versions).size).toBe(versions.length);
    for (const record of registry.records) {
      expect(record.recordVersion).toMatch(/^vr-[0-9a-f]{16}$/);
      expect(validateCanonicalQuestionRecord(record, policy)).toEqual([]);
    }
  });
});

describe('exam rows follow their sources', () => {
  it('هر سؤال سالانه رکورد exam_scoped هم‌سطح و هم‌سال دارد', () => {
    for (const question of YEARLY_KONKOR_QUESTIONS) {
      const id = String(question.id);
      const record = recordsById.get(id);
      expect(record, id).toBeDefined();
      expect(record!.usagePolicy, id).toBe('exam_scoped');
      expect(['verified', 'partial'], id).toContain(record!.status);
      expect(record!.examLevel, id).toBe(question.examLevel === 'دکتری' ? 'doctorate' : 'master');
      expect(record!.examYear, id).toBe(question.examYear);
      expect(record!.source.reference, id).toBeTruthy();
    }
  });

  it('سؤال بی‌کلید ۲۱۷۰/۲۱۰۷ partial با missing_answer_key است، DOCX کلیددار verified و بقیه partial با دلیل ابهام', () => {
    for (const question of YEARLY_KONKOR_QUESTIONS) {
      const record = recordsById.get(String(question.id))!;
      if (unkeyedDocxIds.has(String(question.id))) {
        expect(record.status, String(question.id)).toBe('partial');
        expect(record.ambiguityReason, String(question.id)).toBe('missing_answer_key');
        expect(record.source.kind).toBe('official_docx');
        expect(record.source.grade).toBe('primary');
      } else if (docxIds.has(String(question.id))) {
        expect(record.status, String(question.id)).toBe('verified');
        expect(record.source.kind).toBe('official_docx');
        expect(record.source.grade).toBe('primary');
      } else {
        expect(record.status, String(question.id)).toBe('partial');
        expect(record.ambiguityReason).toBeTruthy();
      }
    }
  });

  it('زیرگروه/ترکیب از شناسه یا حدس ساخته نشده است', () => {
    for (const record of registry.records) {
      if (record.usagePolicy !== 'exam_scoped') continue;
      expect(record.subGroupId).toBeNull();
      expect(record.combinationCodes).toEqual([]);
    }
  });
});

describe('quarantine stays blocked', () => {
  it('هر شناسهٔ کلیددار قرنطینه blocked با دلیل و چرخهٔ quarantined است', () => {
    const keyedQuarantine = [...EXAM_QUESTION_QUARANTINE_IDS].filter((id) => keyIds.has(id));
    expect(keyedQuarantine).toHaveLength(491);
    for (const id of keyedQuarantine) {
      const record = recordsById.get(id);
      expect(record, id).toBeDefined();
      expect(record!.status, id).toBe('blocked');
      expect(record!.usagePolicy, id).toBe('none');
      expect(record!.lifecycleStatus, id).toBe('quarantined');
      expect(record!.blockReason, id).toMatch(/^quarantined:/);
      expect(isRecordIssuable(record), id).toBe(false);
      expect(isRecordExamScoped(record), id).toBe(false);
    }
  });

  it('هیچ رکورد blocked خارج از فهرست قرنطینه نداریم', () => {
    for (const record of registry.records) {
      if (record.status === 'blocked') {
        expect(EXAM_QUESTION_QUARANTINE_IDS.has(record.questionId), record.questionId).toBe(true);
      }
    }
    expect(EXAM_QUESTION_QUARANTINE.some((entry) => entry.disposition === 'question_defective')).toBe(true);
  });
});

describe('authored rows are practice-only and level-free', () => {
  it('فقط بانک‌های تألیفی، بدون مقطع و سال', () => {
    const authored = registry.records.filter((record) => record.status === 'authored');
    expect(authored).toHaveLength(377);
    for (const record of authored) {
      expect(record.usagePolicy).toBe('practice_only');
      expect(record.examLevel).toBeNull();
      expect(record.examYear).toBeNull();
      expect(['konkorData', 'referenceBooksRepo']).toContain(record.keyEvidence);
      expect(isRecordIssuable(record)).toBe(true);
      expect(isRecordExamScoped(record)).toBe(false);
    }
  });
});

describe('debt ratchet', () => {
  it('مجموعهٔ بدهی با baseline یکی است', () => {
    const currentDebt = registry.records
      .filter((record) => record.status !== 'verified' && record.status !== 'authored')
      .map((record) => record.questionId)
      .sort();
    const baselineIds = (debtBaseline.debt as { questionId: string }[])
      .map((entry) => entry.questionId)
      .sort();
    expect(currentDebt).toEqual(baselineIds);
    // ۹۷۵ partial (۵۰ پیشین + ۷۶۰ گردشگری ۲۱۷۰ + ۷۵ مدیریت ۲۱۰۷ + ۹۰ زبان عمومی) + ۵۰۸ blocked؛
    // ۴۶۳ شناسهٔ دکتری تازه با پاسخ تحلیلی مشتق‌شده ثبت شدند و عامدانه تا بازبینی منبع/حقوق در قرنطینه‌اند.
    expect(currentDebt).toHaveLength(1483);
  });
});

describe('alias resolution', () => {
  const canonical = baseRecord({});
  const withAlias = baseRecord({
    questionId: 'q.canonical.2',
    aliases: ['q.legacy.2', 'q.moved.2'],
    recordVersion: 'vr-fedcba9876543210',
  });

  it('شناسهٔ canonical مستقیم حل می‌شود', () => {
    const resolved = resolveCanonicalRecord([canonical, withAlias], 'q.canonical.2');
    expect(resolved?.via).toBe('canonical');
    expect(resolved?.record).toBe(withAlias);
  });

  it('alias به همان رکورد canonical نگاشت می‌شود و فراداده حفظ می‌شود', () => {
    const resolved = resolveCanonicalRecord([canonical, withAlias], 'q.legacy.2');
    expect(resolved?.via).toBe('alias');
    expect(resolved?.record.questionId).toBe('q.canonical.2');
    expect(resolved?.record.examYear).toBe(1405);
  });

  it('شناسهٔ ناشناخته null برمی‌گرداند', () => {
    expect(resolveCanonicalRecord([canonical], 'q.nope')).toBeNull();
  });

  it('alias تکراری در اعتبارسنجی کل فایل رد می‌شود', () => {
    const colliding = baseRecord({
      questionId: 'q.canonical.3',
      aliases: ['q.legacy.2'],
      recordVersion: 'vr-0011223344556677',
    });
    const errors = validateCanonicalRegistry({
      schema: 'canonical-question-registry-v1',
      generatedAt: '2026-12-02T00:00:00.000Z',
      policy,
      counts: {
        total: 3,
        byStatus: { verified: 3, partial: 0, authored: 0, blocked: 0, unknown: 0 },
        byLevel: { master: 3, doctorate: 0, unknown: 0 },
      },
      records: [canonical, withAlias, colliding],
    });
    expect(errors.some((error) => error.includes('alias_collision'))).toBe(true);
  });
});

describe('fail-closed validation', () => {
  const cases: [string, CanonicalQuestionRecord, string][] = [
    ['verified بدون مقطع', baseRecord({ examLevel: null }), 'verified:needs_exam_level'],
    ['verified بدون سال', baseRecord({ examYear: null }), 'verified:needs_exam_year'],
    [
      'verified بدون شاهد اولیه',
      baseRecord({ source: { kind: 'authored_bank', grade: 'primary', reference: 'x', locator: null } }),
      'verified:needs_official_source',
    ],
    [
      'blocked با usage مجاز',
      baseRecord({
        status: 'blocked',
        usagePolicy: 'practice_only',
        lifecycleStatus: 'quarantined',
        blockReason: 'quarantined:question_defective',
      }),
      'blocked:usage_must_be_none',
    ],
    [
      'partial بدون دلیل ابهام',
      baseRecord({ status: 'partial', ambiguityReason: null }),
      'partial:needs_ambiguity_reason',
    ],
    [
      'authored با سال آزمون',
      baseRecord({ status: 'authored', usagePolicy: 'practice_only', contentOrigin: 'authored', examYear: 1405 }),
      'authored:no_exam_year',
    ],
  ];

  for (const [name, record, expected] of cases) {
    it(name, () => {
      expect(validateCanonicalQuestionRecord(record, policy)).toContain(expected);
    });
  }

  it('blocked و unknown هرگز قابل صدور نیستند', () => {
    expect(isRecordIssuable(null)).toBe(false);
    expect(isRecordIssuable(baseRecord({ status: 'blocked', usagePolicy: 'none', lifecycleStatus: 'quarantined', blockReason: 'x' }))).toBe(false);
    expect(isRecordIssuable(baseRecord({ status: 'unknown', usagePolicy: 'none', examLevel: null, examYear: null, contentOrigin: null, blockReason: 'x' }))).toBe(false);
    expect(isRecordIssuable(baseRecord({}))).toBe(true);
  });
});
