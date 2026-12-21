/**
 * AER-04 — مولد رجیستری canonical بانک سؤال کلاینت.
 *
 * ورودی‌ها فقط شواهد موجود در مخزن‌اند: بانک کلید سرور (دنیای شناسه‌ها)، سؤال‌های
 * سالانهٔ واردشده، رجیستر دفترچه‌های ارشد/دکتری، و فهرست قرنطینه. هویت هر سؤال از
 * فیلدهای خود سؤال (examLevel/examYear) و رجیستر دفترچه گرفته می‌شود؛ شناسه فقط
 * برای یافتن مدخل رجیستر استفاده می‌شود و هر ناسازگاری به partial با دلیل ابهام
 * تبدیل می‌شود، نه به حدس.
 *
 * خروجی قطعی است: دو اجرا با دادهٔ یکسان، بایت‌به‌بایت یکسان تولید می‌کند
 * (به‌جز generatedAt که در مقایسهٔ تازگی نادیده گرفته می‌شود).
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  CANONICAL_REGISTRY_SCHEMA_VERSION,
  CANONICAL_REGISTRY_YEAR_MAX,
  CANONICAL_REGISTRY_YEAR_MIN,
  type CanonicalQuestionRecord,
  type CanonicalRecordStatus,
  type CanonicalRegistryCounts,
  type CanonicalRegistryFile,
  type CanonicalRegistryPolicy,
  validateCanonicalQuestionRecord,
} from '@ael/contracts';
import {
  YEARLY_KONKOR_BOOKLETS,
  YEARLY_KONKOR_QUESTIONS,
} from '../../../src/data/yearlyKonkorExams';
import { YEARLY_PHD_BOOKLETS } from '../../../src/data/phdKonkorBooklets';
import {
  EXAM_QUESTION_QUARANTINE,
  EXAM_QUESTION_QUARANTINE_IDS,
} from '../../../src/data/examQuestionQuarantine';
import { EXAM_ARCHIVE_DOCX_QUESTIONS } from '../../../src/data/examArchiveDocx';
import { PHD_EXAM_ARCHIVE_DOCX_QUESTIONS } from '../../../src/data/phdExamArchiveDocx';
import {
  PHD_TOURISM_2170_BOOKLETS,
  PHD_TOURISM_2170_DOCX_QUESTIONS,
} from '../../../src/data/phdTourism2170Docx';
import {
  PHD_2107_BOOKLETS,
  PHD_2107_DOCX_QUESTIONS,
} from '../../../src/data/phd2107Docx';
import {
  PHD_ENGLISH_BOOKLETS,
  PHD_ENGLISH_DOCX_QUESTIONS,
} from '../../../src/data/phdEnglishDocx';
import { INITIAL_QUESTION_BANK } from '../../../src/data/konkorData';
import { CLIENT_BANK_ANSWER_KEYS } from '../../../apps/worker/src/data/client-bank-keys.server';

export const REGISTRY_ENTRY_DATE = '2026-12-02';
/** تاریخ قطعی تولید رجیستری تا خروجی مولد بین اجراها یکسان بماند. */
export const REGISTRY_GENERATED_AT = '2026-12-20';
export const REGISTRY_OUTPUT_PATH = 'apps/worker/src/data/canonical-question-registry.json';
export const REGISTRY_DEBT_BASELINE_PATH =
  'content/exam-key-evidence/canonical-registry-debt-baseline.json';

const POLICY: CanonicalRegistryPolicy = {
  yearMin: CANONICAL_REGISTRY_YEAR_MIN,
  yearMax: CANONICAL_REGISTRY_YEAR_MAX,
};

const AUTHORED_BANKS = new Set(['konkorData', 'referenceBooksRepo']);
const CANARY_PREFIX = 'sec.';

export interface RegistryDebtEntry {
  questionId: string;
  status: CanonicalRecordStatus;
  reason: string;
}

export interface RegistryBuildResult {
  file: CanonicalRegistryFile;
  /** بدهی شناخته‌شده: رکوردهای partial و blocked و unknown با دلیل. */
  debt: RegistryDebtEntry[];
}

interface ResolvedIdentity {
  bookletCode: string | null;
  bookletQuestionNumber: number | null;
  examSetCode: string | null;
  bookletControlCode: string | null;
  locator: string | null;
  /** هویت از رجیستر دفترچه تأیید شده است. */
  resolved: boolean;
  /** دلیل نبودِ هویت کامل؛ فقط وقتی resolved=false. */
  ambiguity: string | null;
}

const MASTER_ID = /^q\.k(\d{4})\.(\d+)$/;
const PHD_ID = /^q\.phd([0-9]+)\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/;
const PHD_ENGLISH_ID = /^q\.phdeng\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/;
const PHD_LEGACY_ID = /^q\.phd(\d{4})\.(\d+)$/;

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

function toAsciiDigits(value: string): string {
  return value.replace(/[۰-۹]/g, (digit) => String(PERSIAN_DIGITS.indexOf(digit)));
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** هستهٔ نسخه: هر تغییر در هویت/وضعیت/منبع باید itemVersion را عوض کند. */
export function canonicalRecordVersion(
  core: Omit<CanonicalQuestionRecord, 'recordVersion' | 'enteredAt' | 'entryMethod'>,
): string {
  const payload = JSON.stringify([
    core.questionId,
    core.aliases,
    core.status,
    core.usagePolicy,
    core.contentOrigin,
    core.examLevel,
    core.examYear,
    core.bookletCode,
    core.bookletQuestionNumber,
    core.examSetCode,
    core.bookletControlCode,
    core.subGroupId,
    core.combinationCodes,
    core.nodeId,
    core.source.kind,
    core.source.grade,
    core.source.reference,
    core.source.locator,
    core.metadataStatus,
    core.lifecycleStatus,
    core.reviewStatus,
    core.rightsStatus,
    core.ambiguityReason,
    core.blockReason,
  ]);
  return `vr-${createHash('sha256').update(payload).digest('hex').slice(0, 16)}`;
}

function masterBookletByYear(): Map<number, (typeof YEARLY_KONKOR_BOOKLETS)[number]> {
  const map = new Map<number, (typeof YEARLY_KONKOR_BOOKLETS)[number]>();
  for (const booklet of YEARLY_KONKOR_BOOKLETS) {
    if (map.has(booklet.year)) {
      throw new Error(`AER-04: چند دفترچهٔ ارشد برای سال ${booklet.year} ثبت شده است.`);
    }
    map.set(booklet.year, booklet);
  }
  return map;
}

type PhdBookletIdentity = { examSetCode: string; year: number; bookletControlCode: string };

function phdBookletByIdentity(): Map<string, PhdBookletIdentity> {
  const map = new Map<string, PhdBookletIdentity>();
  for (const booklet of [...YEARLY_PHD_BOOKLETS, ...PHD_TOURISM_2170_BOOKLETS, ...PHD_2107_BOOKLETS]) {
    const key = `${booklet.examSetCode}|${booklet.year}|${booklet.bookletControlCode}`;
    if (map.has(key)) throw new Error(`AER-04: مدخل تکراری رجیستر دکتری: ${key}`);
    map.set(key, booklet);
  }
  return map;
}

type PhdEnglishBookletIdentity = {
  examSetCode: null;
  year: number;
  bookletNumber: string;
  bookletControlCode: string;
};

/** دفترچه‌های زبان عمومی دکتری examSetCode ندارند؛ کلید هویت سال|کنترل است. */
function phdEnglishBookletByIdentity(): Map<string, PhdEnglishBookletIdentity> {
  const map = new Map<string, PhdEnglishBookletIdentity>();
  for (const booklet of PHD_ENGLISH_BOOKLETS) {
    const key = `${booklet.year}|${booklet.bookletControlCode}`;
    if (map.has(key)) throw new Error(`AER-04: مدخل تکراری رجیستر زبان عمومی دکتری: ${key}`);
    map.set(key, booklet);
  }
  return map;
}

/**
 * نگاشت حقوق از بانک سؤال. رجیستری از دادهٔ کلاینت ساخته می‌شود و فیلد حقوق را
 * ندارد؛ بدون این نگاشت، تأیید مالک به رکوردهای سرو‌شده نمی‌رسد.
 */
function loadBankRights(): Map<string, string> {
  const dir = resolve(import.meta.dirname, '../../../content/questions');
  const rights = new Map<string, string>();
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.json'))) {
    const doc = JSON.parse(readFileSync(join(dir, file), 'utf8')) as {
      questions?: Array<{ id?: unknown; copyrightStatus?: unknown }>;
    };
    for (const question of doc.questions ?? []) {
      if (typeof question.id === 'string' && typeof question.copyrightStatus === 'string') {
        rights.set(question.id, question.copyrightStatus);
      }
    }
  }
  return rights;
}

export function buildCanonicalRegistry(now: string = REGISTRY_GENERATED_AT): RegistryBuildResult {
  const masterBooklets = masterBookletByYear();
  const phdBooklets = phdBookletByIdentity();
  const phdEnglishBooklets = phdEnglishBookletByIdentity();
  const bankRights = loadBankRights();

  const docxIds = new Set(
    [
      ...EXAM_ARCHIVE_DOCX_QUESTIONS,
      ...PHD_EXAM_ARCHIVE_DOCX_QUESTIONS,
      ...PHD_TOURISM_2170_DOCX_QUESTIONS,
      ...PHD_2107_DOCX_QUESTIONS,
      ...PHD_ENGLISH_DOCX_QUESTIONS,
    ].map((q) => String(q.id)),
  );
  const yearlyById = new Map(YEARLY_KONKOR_QUESTIONS.map((q) => [String(q.id), q]));
  const quarantineById = new Map<string, (typeof EXAM_QUESTION_QUARANTINE)[number]>(
    EXAM_QUESTION_QUARANTINE.map((entry) => [entry.id, entry]),
  );
  const quarantineIds = new Set<string>([...EXAM_QUESTION_QUARANTINE_IDS]);
  const initialById = new Map(INITIAL_QUESTION_BANK.map((q) => [String(q.id), q]));

  const keyRows = CLIENT_BANK_ANSWER_KEYS.filter((key) => !key.id.startsWith(CANARY_PREFIX));
  const keyIds = new Set<string>();
  const keyById = new Map<string, (typeof CLIENT_BANK_ANSWER_KEYS)[number]>();
  for (const key of keyRows) {
    if (keyIds.has(key.id)) throw new Error(`AER-04: شناسهٔ تکراری در بانک کلید: ${key.id}`);
    keyIds.add(key.id);
    keyById.set(key.id, key);
  }
  for (const id of quarantineIds) {
    if (!keyIds.has(id) && yearlyById.has(id)) {
      throw new Error(`AER-04: شناسهٔ قرنطینه هم‌زمان در بانک سالانه است: ${id}`);
    }
  }

  const records: CanonicalQuestionRecord[] = [];
  const debt: RegistryDebtEntry[] = [];

  const push = (core: Omit<CanonicalQuestionRecord, 'recordVersion' | 'enteredAt' | 'entryMethod'>) => {
    const record: CanonicalQuestionRecord = {
      ...core,
      recordVersion: canonicalRecordVersion(core),
      enteredAt: REGISTRY_ENTRY_DATE,
      entryMethod: 'classify',
    };
    const errors = validateCanonicalQuestionRecord(record, POLICY);
    if (errors.length > 0) {
      throw new Error(`AER-04: رکورد نامعتبر ${record.questionId}: ${errors.join(', ')}`);
    }
    records.push(record);
    if (record.status === 'partial') {
      debt.push({
        questionId: record.questionId,
        status: record.status,
        reason: record.ambiguityReason ?? 'unknown_ambiguity',
      });
    } else if (record.status === 'blocked' || record.status === 'unknown') {
      debt.push({
        questionId: record.questionId,
        status: record.status,
        reason: record.blockReason ?? 'missing_block_reason',
      });
    }
  };

  for (const id of [...keyIds].sort(compareIds)) {
    const key = keyById.get(id)!;
    const yearly = yearlyById.get(id);

    if (yearly) {
      push(
        buildExamRecord(
          yearly,
          id,
          key.bank,
          docxIds,
          masterBooklets,
          phdBooklets,
          phdEnglishBooklets,
          bankRights,
        ),
      );
      continue;
    }

    const quarantined = quarantineById.get(id);
    if (quarantined) {
      push(buildQuarantineRecord(quarantined, key.bank, bankRights));
      continue;
    }

    if (AUTHORED_BANKS.has(key.bank)) {
      const initial = initialById.get(id);
      push({
        questionId: id,
        aliases: [],
        status: 'authored',
        usagePolicy: 'practice_only',
        contentOrigin: 'authored',
        examLevel: null,
        examYear: null,
        bookletCode: null,
        bookletQuestionNumber: null,
        examSetCode: null,
        bookletControlCode: null,
        subGroupId: null,
        combinationCodes: [],
        nodeId: initial ? String(initial.nodeId) : null,
        source: { kind: 'authored_bank', grade: 'none', reference: null, locator: null },
        metadataStatus: 'unverified',
        keyEvidence: key.bank,
        lifecycleStatus: 'published',
        reviewStatus: 'not_reviewed',
        rightsStatus: bankRights.get(id) ?? 'pending_review',
        ambiguityReason: null,
        blockReason: null,
      });
      continue;
    }

    push({
      questionId: id,
      aliases: [],
      status: 'unknown',
      usagePolicy: 'none',
      contentOrigin: null,
      examLevel: null,
      examYear: null,
      bookletCode: null,
      bookletQuestionNumber: null,
      examSetCode: null,
      bookletControlCode: null,
      subGroupId: null,
      combinationCodes: [],
      nodeId: null,
      source: { kind: 'none', grade: 'none', reference: null, locator: null },
      metadataStatus: 'unverified',
      keyEvidence: key.bank,
      lifecycleStatus: null,
      reviewStatus: 'not_reviewed',
      rightsStatus: 'pending_review',
      ambiguityReason: null,
      blockReason: `unclassified_key_bank:${key.bank}`,
    });
  }

  // پرسش‌های DOCX دکتری بدون ردیف کلید نیز باید هویت canonical داشته باشند؛
  // فقدان کلید به معنی فقدان خودِ سؤال نیست و هرگز با گزینهٔ حدسی پر نمی‌شود.
  // گردشگری ۲۱۷۰، مدیریت ۲۱۰۷ و زبان عمومی دکتری ۱۳۹۸–۱۴۰۱: هویت سند و بخش رسمی
  // تأیید شده اما در هیچ منبع موجودی کلید پاسخ نیست؛ این رکوردها با وضعیت partial و
  // دلیل missing_answer_key ثبت می‌شوند و هرگز کلید حدسی نمی‌گیرند.
  const unkeyedDocxIds = new Set(
    [...PHD_TOURISM_2170_DOCX_QUESTIONS, ...PHD_2107_DOCX_QUESTIONS, ...PHD_ENGLISH_DOCX_QUESTIONS].map(
      (question) => String(question.id),
    ),
  );
  const unkeyedDocxQuestions = [
    ...PHD_TOURISM_2170_DOCX_QUESTIONS,
    ...PHD_2107_DOCX_QUESTIONS,
    ...PHD_ENGLISH_DOCX_QUESTIONS,
  ]
    .filter((question) => !keyIds.has(String(question.id)))
    .sort((a, b) => compareIds(String(a.id), String(b.id)));
  for (const question of unkeyedDocxQuestions) {
    const id = String(question.id);
    if (keyIds.has(id)) continue;
    const sourceRecord = buildExamRecord(
      question,
      id,
      null,
      docxIds,
      masterBooklets,
      phdBooklets,
      phdEnglishBooklets,
      bankRights,
    );
    push({
      ...sourceRecord,
      status: 'partial',
      usagePolicy: 'exam_scoped',
      lifecycleStatus: 'published',
      ambiguityReason: 'missing_answer_key',
      blockReason: null,
    });
  }

  const unkeyedPHDQuestions = [...PHD_EXAM_ARCHIVE_DOCX_QUESTIONS]
    .filter((question) => !keyIds.has(String(question.id)) && !unkeyedDocxIds.has(String(question.id)))
    .sort((a, b) => compareIds(String(a.id), String(b.id)));
  for (const question of unkeyedPHDQuestions) {
    const id = String(question.id);
    const quarantined = quarantineById.get(id);
    if (!quarantined) {
      throw new Error(`AER-04: سؤال دکتری بدون کلید خارج از فهرست قرنطینه است: ${id}`);
    }
    const sourceRecord = buildExamRecord(
      question,
      id,
      null,
      docxIds,
      masterBooklets,
      phdBooklets,
      phdEnglishBooklets,
      bankRights,
    );
    // هویت/منبع رسمی را حفظ می‌کنیم، اما به‌دلیل نبود کلید پاسخ، سؤال blocked می‌ماند.
    push({
      ...sourceRecord,
      status: 'blocked',
      usagePolicy: 'none',
      lifecycleStatus: 'quarantined',
      ambiguityReason: null,
      blockReason: `quarantined:${quarantined.disposition}`,
    });
  }

  const counts = computeCounts(records);
  const file: CanonicalRegistryFile = {
    schema: CANONICAL_REGISTRY_SCHEMA_VERSION,
    generatedAt: now,
    policy: POLICY,
    counts,
    records,
  };

  debt.sort((a, b) => compareIds(a.questionId, b.questionId));
  return { file, debt };
}

type YearlyQuestion = (typeof YEARLY_KONKOR_QUESTIONS)[number];

function buildExamRecord(
  question: YearlyQuestion,
  id: string,
  bank: string | null,
  docxIds: ReadonlySet<string>,
  masterBooklets: ReadonlyMap<number, { bookletCode: string }>,
  phdBooklets: ReadonlyMap<string, { examSetCode: string | null; bookletControlCode: string; year: number }>,
  phdEnglishBooklets: ReadonlyMap<string, { examSetCode: null; bookletControlCode: string; year: number }>,
  bankRights: ReadonlyMap<string, string>,
): Omit<CanonicalQuestionRecord, 'recordVersion' | 'enteredAt' | 'entryMethod'> {
  const level = question.examLevel === 'دکتری' ? 'doctorate' : question.examLevel === 'ارشد' ? 'master' : null;
  const year = typeof question.examYear === 'number' ? question.examYear : null;
  const sourceReference =
    typeof question.sourceReference === 'string' && question.sourceReference.trim() !== ''
      ? question.sourceReference.trim()
      : null;
  const isDocx = docxIds.has(id);
  const identity = resolveIdentity(
    id,
    question,
    level,
    year,
    masterBooklets,
    phdBooklets,
    phdEnglishBooklets,
  );

  const verified = identity.resolved && isDocx;
  const ambiguity = verified
    ? null
    : identity.resolved
      ? 'source_not_primary_docx'
      : (identity.ambiguity ?? 'booklet_identity_unresolved');

  return {
    questionId: id,
    aliases: [],
    status: verified ? 'verified' : 'partial',
    usagePolicy: 'exam_scoped',
    contentOrigin: 'official_traced',
    examLevel: level,
    examYear: year,
    bookletCode: identity.bookletCode,
    bookletQuestionNumber: identity.bookletQuestionNumber,
    examSetCode: identity.examSetCode,
    bookletControlCode: identity.bookletControlCode,
    subGroupId: null,
    combinationCodes: [],
    nodeId: typeof question.nodeId === 'string' && question.nodeId.trim() !== '' ? question.nodeId : null,
    source: {
      kind: isDocx ? 'official_docx' : 'official_archive_transcription',
      grade: isDocx ? 'primary' : 'secondary',
      reference: sourceReference,
      locator: identity.locator,
    },
    metadataStatus: 'reported',
    keyEvidence: bank,
    lifecycleStatus: 'published',
    reviewStatus: 'not_reviewed',
    rightsStatus: bankRights.get(id) ?? 'pending_review',
    ambiguityReason: ambiguity,
    blockReason: null,
  };
}

function resolveIdentity(
  id: string,
  question: YearlyQuestion,
  level: 'master' | 'doctorate' | null,
  year: number | null,
  masterBooklets: ReadonlyMap<number, { bookletCode: string }>,
  phdBooklets: ReadonlyMap<string, { examSetCode: string | null; bookletControlCode: string; year: number }>,
  phdEnglishBooklets: ReadonlyMap<string, { examSetCode: null; bookletControlCode: string; year: number }>,
): ResolvedIdentity {
  const questionNumber =
    typeof question.bookletQuestionNumber === 'number' ? question.bookletQuestionNumber : null;
  const levelYearMismatch = level === null || year === null;

  const masterMatch = MASTER_ID.exec(id);
  if (masterMatch) {
    const idYear = Number(masterMatch[1]);
    if (levelYearMismatch) {
      return emptyIdentity('exam_identity_missing', questionNumber);
    }
    if (level !== 'master' || idYear !== year) {
      return emptyIdentity('id_year_mismatch', questionNumber);
    }
    const booklet = masterBooklets.get(year);
    if (!booklet) return emptyIdentity('booklet_register_entry_missing', questionNumber);
    return {
      bookletCode: booklet.bookletCode,
      bookletQuestionNumber: questionNumber,
      examSetCode: null,
      bookletControlCode: null,
      locator: `master:${year}#${booklet.bookletCode}`,
      resolved: true,
      ambiguity: null,
    };
  }

  const phdMatch = PHD_ID.exec(id);
  if (phdMatch) {
    if (levelYearMismatch) return emptyIdentity('exam_identity_missing', questionNumber);
    const idYear = Number(phdMatch[2]);
    if (level !== 'doctorate' || idYear !== year) {
      return emptyIdentity('id_year_mismatch', questionNumber);
    }
    const setCode = phdMatch[1]!;
    const control = phdMatch[3]!;
    const booklet = phdBooklets.get(`${setCode}|${year}|${control}`);
    if (!booklet) return emptyIdentity('booklet_register_entry_missing', questionNumber);
    return {
      bookletCode: null,
      bookletQuestionNumber: questionNumber,
      examSetCode: booklet.examSetCode,
      bookletControlCode: booklet.bookletControlCode,
      locator: `phd:${booklet.examSetCode}/${booklet.year}/${booklet.bookletControlCode}#${questionNumber ?? '?'}`,
      resolved: true,
      ambiguity: null,
    };
  }

  const englishMatch = PHD_ENGLISH_ID.exec(id);
  if (englishMatch) {
    if (levelYearMismatch) return emptyIdentity('exam_identity_missing', questionNumber);
    const idYear = Number(englishMatch[1]);
    if (level !== 'doctorate' || idYear !== year) {
      return emptyIdentity('id_year_mismatch', questionNumber);
    }
    const control = englishMatch[2]!;
    const booklet = phdEnglishBooklets.get(`${year}|${control}`);
    if (!booklet) return emptyIdentity('booklet_register_entry_missing', questionNumber);
    return {
      bookletCode: null,
      bookletQuestionNumber: questionNumber,
      examSetCode: null,
      bookletControlCode: booklet.bookletControlCode,
      locator: `phdeng:${year}/${booklet.bookletControlCode}#${questionNumber ?? '?'}`,
      resolved: true,
      ambiguity: null,
    };
  }

  const legacyMatch = PHD_LEGACY_ID.exec(id);
  if (legacyMatch) {
    if (levelYearMismatch) return emptyIdentity('exam_identity_missing', questionNumber);
    const idYear = Number(legacyMatch[1]);
    if (level !== 'doctorate' || idYear !== year) {
      return emptyIdentity('id_year_mismatch', questionNumber);
    }
    // هویت دفترچه در شناسهٔ قدیمی نیست؛ فقط ارجاع متنی ثبت‌شده گزارش می‌شود.
    const reference =
      typeof question.sourceReference === 'string' ? toAsciiDigits(question.sourceReference) : '';
    const setCodeMatch = /کد\s*\(?\s*([0-9]{4})/.exec(reference);
    const controlMatch = /([0-9]{3}[A-Z])/.exec(reference);
    return {
      bookletCode: null,
      bookletQuestionNumber: questionNumber,
      examSetCode: setCodeMatch ? setCodeMatch[1]! : null,
      bookletControlCode: controlMatch ? controlMatch[1]! : null,
      locator: null,
      resolved: false,
      ambiguity: 'legacy_phd_id_without_register_booklet',
    };
  }

  return emptyIdentity('id_format_unrecognized', questionNumber);
}

function emptyIdentity(ambiguity: string, questionNumber: number | null): ResolvedIdentity {
  return {
    bookletCode: null,
    bookletQuestionNumber: questionNumber,
    examSetCode: null,
    bookletControlCode: null,
    locator: null,
    resolved: false,
    ambiguity,
  };
}

function buildQuarantineRecord(
  quarantined: (typeof EXAM_QUESTION_QUARANTINE)[number],
  bank: string,
  bankRights: ReadonlyMap<string, string>,
): Omit<CanonicalQuestionRecord, 'recordVersion' | 'enteredAt' | 'entryMethod'> {
  const level =
    quarantined.level === 'دکتری' ? 'doctorate' : quarantined.level === 'ارشد' ? 'master' : null;
  const year = typeof quarantined.year === 'number' ? quarantined.year : null;
  const hasExamIdentity = level !== null && year !== null;
  return {
    questionId: quarantined.id,
    aliases: [],
    status: 'blocked',
    usagePolicy: 'none',
    contentOrigin: hasExamIdentity ? 'official_traced' : null,
    examLevel: level,
    examYear: year,
    bookletCode: null,
    bookletQuestionNumber:
      typeof quarantined.questionNumber === 'number' ? quarantined.questionNumber : null,
    examSetCode: null,
    bookletControlCode: null,
    subGroupId: null,
    combinationCodes: [],
    nodeId: null,
    source: {
      kind: hasExamIdentity ? 'official_archive_transcription' : 'none',
      grade: hasExamIdentity ? 'secondary' : 'none',
      reference: null,
      locator: null,
    },
    metadataStatus: 'needs_check',
    keyEvidence: bank,
    lifecycleStatus: 'quarantined',
    reviewStatus: 'not_reviewed',
    // حقوق و کیفیت جدا هستند: رکورد قرنطینه همچنان blocked است، اما اگر بانک
    // برای آن تأیید مالک دارد، برچسب حقوقی درست را نگه می‌دارد.
    rightsStatus: bankRights.get(quarantined.id) ?? 'pending_review',
    ambiguityReason: null,
    blockReason: `quarantined:${quarantined.disposition}`,
  };
}

export function computeCounts(records: readonly CanonicalQuestionRecord[]): CanonicalRegistryCounts {
  const byStatus: Record<CanonicalRecordStatus, number> = {
    verified: 0,
    partial: 0,
    authored: 0,
    blocked: 0,
    unknown: 0,
  };
  const byLevel = { master: 0, doctorate: 0, unknown: 0 };
  for (const record of records) {
    byStatus[record.status] += 1;
    if (record.examLevel === 'master') byLevel.master += 1;
    else if (record.examLevel === 'doctorate') byLevel.doctorate += 1;
    else byLevel.unknown += 1;
  }
  return { total: records.length, byStatus, byLevel };
}

/** هستهٔ مقایسهٔ تازگی: بدون generatedAt، چون در هر اجرا متفاوت است. */
export function registryEssence(file: CanonicalRegistryFile): string {
  return JSON.stringify({
    schema: file.schema,
    policy: file.policy,
    counts: file.counts,
    records: file.records,
  });
}

/** سریال‌سازی قطعی: هر رکورد در یک خط تا diff و بازبینی عملی باشد. */
export function serializeCanonicalRegistry(file: CanonicalRegistryFile): string {
  const recordLines = file.records.map((record) => `    ${JSON.stringify(record)}`);
  return [
    '{',
    `  "schema": ${JSON.stringify(file.schema)},`,
    `  "generatedAt": ${JSON.stringify(file.generatedAt)},`,
    `  "policy": ${JSON.stringify(file.policy)},`,
    `  "counts": ${JSON.stringify(file.counts)},`,
    '  "records": [',
    recordLines.join(',\n'),
    '  ]',
    '}',
    '',
  ].join('\n');
}
