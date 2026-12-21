/**
 * AER-04 — audit رجیستری canonical بانک سؤال کلاینت.
 *
 * این اسکریپت فقط به گزارش اکتفا نمی‌کند: تازگی فایل، پوشش کامل دنیای شناسه‌ها،
 * انطباق با قرنطینه، سازگاری شناسه/سال/مقطع، و ratchet بدهی را بررسی می‌کند و
 * با هر نقض ساختاری خارج می‌شود. بدهی شناخته‌شده (partial/blocked) فقط وقتی
 * مجاز است که در baseline ثبت شده باشد؛ رکورد جدیدِ بدون هویت، audit را قرمز می‌کند.
 *
 * اجرا:
 *   node --import tsx scripts/exams/audit-canonical-registry.mts
 *   node --import tsx scripts/exams/audit-canonical-registry.mts --write-baseline
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import {
  validateCanonicalRegistry,
  type CanonicalQuestionRecord,
  type CanonicalRegistryFile,
} from '@ael/contracts';
import {
  YEARLY_KONKOR_QUESTIONS,
} from '../../src/data/yearlyKonkorExams';
import {
  EXAM_QUESTION_QUARANTINE,
  EXAM_QUESTION_QUARANTINE_IDS,
} from '../../src/data/examQuestionQuarantine';
import {
  EXAM_ARCHIVE_DOCX_QUESTIONS,
} from '../../src/data/examArchiveDocx';
import { PHD_EXAM_ARCHIVE_DOCX_QUESTIONS } from '../../src/data/phdExamArchiveDocx';
import { PHD_TOURISM_2170_DOCX_QUESTIONS } from '../../src/data/phdTourism2170Docx';
import { PHD_2107_DOCX_QUESTIONS } from '../../src/data/phd2107Docx';
import { PHD_ENGLISH_DOCX_QUESTIONS } from '../../src/data/phdEnglishDocx';
import { CLIENT_BANK_ANSWER_KEYS } from '../../apps/worker/src/data/client-bank-keys.server';
import {
  REGISTRY_DEBT_BASELINE_PATH,
  REGISTRY_OUTPUT_PATH,
  buildCanonicalRegistry,
  registryEssence,
} from './lib/canonical-registry.mts';

const ROOT = resolve(import.meta.dirname, '../..');
const REGISTRY_PATH = resolve(ROOT, REGISTRY_OUTPUT_PATH);
const BASELINE_PATH = resolve(ROOT, REGISTRY_DEBT_BASELINE_PATH);
const writeBaseline = process.argv.includes('--write-baseline');
const BASELINE_SCHEMA = 'canonical-question-registry-debt-baseline-v1';

const violations: string[] = [];
const warnings: string[] = [];

function violation(message: string): void {
  violations.push(message);
}

if (!existsSync(REGISTRY_PATH)) {
  console.error(`AER-04 audit: فایل رجیستری موجود نیست: ${REGISTRY_OUTPUT_PATH}`);
  process.exit(1);
}

let registry: CanonicalRegistryFile;
try {
  registry = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8')) as CanonicalRegistryFile;
} catch (error) {
  console.error(`AER-04 audit: فایل رجیستری قابل خواندن نیست: ${String(error)}`);
  process.exit(1);
}

const contractErrors = validateCanonicalRegistry(registry);
for (const error of contractErrors) violation(`contract:${error}`);

const recordsById = new Map<string, CanonicalQuestionRecord>();
for (const record of registry.records) recordsById.set(record.questionId, record);

// ۱) تازگی: فایل متعهدشده باید با دادهٔ منابع یکی باشد.
const fresh = buildCanonicalRegistry(registry.generatedAt);
if (registryEssence(fresh.file) !== registryEssence(registry)) {
  violation('freshness:registry_out_of_date');
}

// ۲) پوشش دنیای شناسه‌ها: هر شناسهٔ غیرِ canary باید رکورد داشته باشد و برعکس.
const keyRows = CLIENT_BANK_ANSWER_KEYS.filter((key) => !key.id.startsWith('sec.'));
const keyIds = new Set(keyRows.map((key) => key.id));
// آرشیو دکتری بدون کلید هم عضو جهان شناسه‌های canonical است؛
 // اما نبود key row به‌هیچ‌وجه به معنی وجود یا تأیید پاسخ نیست.
const phdArchiveIds = new Set(
  [
    ...PHD_EXAM_ARCHIVE_DOCX_QUESTIONS,
    ...PHD_TOURISM_2170_DOCX_QUESTIONS,
    ...PHD_2107_DOCX_QUESTIONS,
    ...PHD_ENGLISH_DOCX_QUESTIONS,
  ].map((question) => String(question.id)),
);
const registryUniverseIds = new Set([...keyIds, ...phdArchiveIds]);
for (const id of registryUniverseIds) {
  if (!recordsById.has(id)) violation(`coverage:missing_record:${id}`);
}
for (const id of recordsById.keys()) {
  if (!registryUniverseIds.has(id)) violation(`coverage:orphan_record:${id}`);
}

// ۳) سؤال‌های سالانه باید exam_scoped و هم‌مقطع/هم‌سال با منبع باشند.
const docxIds = new Set(
  [
    ...EXAM_ARCHIVE_DOCX_QUESTIONS,
    ...PHD_EXAM_ARCHIVE_DOCX_QUESTIONS,
    ...PHD_TOURISM_2170_DOCX_QUESTIONS,
    ...PHD_2107_DOCX_QUESTIONS,
    ...PHD_ENGLISH_DOCX_QUESTIONS,
  ].map((q) => String(q.id)),
);
const unkeyedDocxIds = new Set(
  [...PHD_TOURISM_2170_DOCX_QUESTIONS, ...PHD_2107_DOCX_QUESTIONS, ...PHD_ENGLISH_DOCX_QUESTIONS].map(
    (q) => String(q.id),
  ),
);
for (const question of YEARLY_KONKOR_QUESTIONS) {
  const id = String(question.id);
  const record = recordsById.get(id);
  if (!record) {
    violation(`yearly:no_record:${id}`);
    continue;
  }
  if (record.usagePolicy !== 'exam_scoped') violation(`yearly:usage_not_exam_scoped:${id}`);
  if (record.status !== 'verified' && record.status !== 'partial') {
    violation(`yearly:status_not_exam:${id}:${record.status}`);
  }
  const expectedLevel = question.examLevel === 'دکتری' ? 'doctorate' : 'master';
  if (record.examLevel !== expectedLevel) violation(`yearly:level_mismatch:${id}`);
  if (record.examYear !== question.examYear) violation(`yearly:year_mismatch:${id}`);
  if (
    docxIds.has(id) &&
    record.status !== 'verified' &&
    !(
      unkeyedDocxIds.has(id) &&
      record.status === 'partial' &&
      record.ambiguityReason === 'missing_answer_key'
    )
  ) {
    violation(`yearly:docx_row_not_verified:${id}`);
  }
}

// ۴) قرنطینه: هر شناسهٔ کلیددار در قرنطینه باید blocked باشد و برعکس.
const quarantineById = new Map<string, (typeof EXAM_QUESTION_QUARANTINE)[number]>(
  EXAM_QUESTION_QUARANTINE.map((entry) => [entry.id, entry]),
);
const quarantineIds = new Set<string>([...EXAM_QUESTION_QUARANTINE_IDS]);
for (const id of quarantineIds) {
  if (!registryUniverseIds.has(id)) continue;
  const record = recordsById.get(id);
  if (!record) {
    violation(`quarantine:keyed_without_record:${id}`);
    continue;
  }
  if (record.status !== 'blocked') violation(`quarantine:not_blocked:${id}`);
  if (record.lifecycleStatus !== 'quarantined') violation(`quarantine:lifecycle:${id}`);
  const expectedReason = `quarantined:${quarantineById.get(id)!.disposition}`;
  if (record.blockReason !== expectedReason) violation(`quarantine:reason:${id}`);
}
for (const record of registry.records) {
  if (record.status === 'blocked' && !quarantineIds.has(record.questionId)) {
    violation(`quarantine:blocked_outside_quarantine:${record.questionId}`);
  }
}

// ۵) سؤال‌های تألیفی: فقط از بانک‌های تألیفی، بی‌مقطع و بی‌سال.
const AUTHORED_BANKS = new Set(['konkorData', 'referenceBooksRepo']);
for (const record of registry.records) {
  if (record.status !== 'authored' && record.usagePolicy !== 'practice_only') continue;
  if (record.status !== 'authored') violation(`authored:practice_only_without_authored:${record.questionId}`);
  if (record.examLevel !== null || record.examYear !== null) {
    violation(`authored:has_exam_identity:${record.questionId}`);
  }
  if (!record.keyEvidence || !AUTHORED_BANKS.has(record.keyEvidence)) {
    violation(`authored:foreign_bank:${record.questionId}`);
  }
}

// ۶) سازگاری شناسه و سال (مستقل از مولد).
for (const record of registry.records) {
  if (record.examYear === null) continue;
  const master = /^q\.k(\d{4})\.(\d+)$/.exec(record.questionId);
  if (master && Number(master[1]) !== record.examYear) {
    violation(`identity:id_year_mismatch:${record.questionId}`);
  }
  const phdDate = /^q\.phd\d+\.(\d{4})\./.exec(record.questionId);
  if (phdDate && Number(phdDate[1]) !== record.examYear) {
    violation(`identity:id_year_mismatch:${record.questionId}`);
  }
  const phdEnglishDate = /^q\.phdeng\.(\d{4})\./.exec(record.questionId);
  if (phdEnglishDate && Number(phdEnglishDate[1]) !== record.examYear) {
    violation(`identity:id_year_mismatch:${record.questionId}`);
  }
  if (record.examYear < registry.policy.yearMin || record.examYear > registry.policy.yearMax) {
    violation(`identity:year_out_of_policy:${record.questionId}`);
  }
}

// ۷) ratchet بدهی: رشد بدهی ممنوع؛ کاهش باید baseline را به‌روز کند.
const currentDebt = registry.records
  .filter((record) => record.status !== 'verified' && record.status !== 'authored')
  .map((record) => ({
    questionId: record.questionId,
    status: record.status,
    reason: record.ambiguityReason ?? record.blockReason ?? 'missing_reason',
  }));

interface DebtBaseline {
  schema: string;
  generatedAt: string;
  counts: Record<string, number>;
  debt: { questionId: string; status: string; reason: string }[];
}

let baseline: DebtBaseline | null = null;
if (existsSync(BASELINE_PATH)) {
  baseline = JSON.parse(readFileSync(BASELINE_PATH, 'utf8')) as DebtBaseline;
  if (baseline.schema !== BASELINE_SCHEMA) violation('ratchet:baseline_schema_mismatch');
} else {
  violation('ratchet:baseline_missing');
}

const baselineIds = new Set((baseline?.debt ?? []).map((entry) => entry.questionId));
const currentIds = new Set(currentDebt.map((entry) => entry.questionId));
const newDebt = currentDebt.filter((entry) => !baselineIds.has(entry.questionId));
const resolvedDebt = [...baselineIds].filter((id) => !currentIds.has(id));
for (const entry of newDebt) {
  violation(`ratchet:new_debt:${entry.questionId}:${entry.status}:${entry.reason}`);
}
if (resolvedDebt.length > 0) {
  warnings.push(
    `ratchet:resolved_debt ${resolvedDebt.length} (baseline update required): ${resolvedDebt.slice(0, 10).join(', ')}`,
  );
}

// گزارش پوشش.
function coverageFor(level: 'master' | 'doctorate'): {
  examScoped: number;
  verified: number;
  partial: number;
  blocked: number;
  byYear: Map<number, { total: number; verified: number; partial: number; blocked: number }>;
} {
  const summary = {
    examScoped: 0,
    verified: 0,
    partial: 0,
    blocked: 0,
    byYear: new Map<number, { total: number; verified: number; partial: number; blocked: number }>(),
  };
  for (const record of registry.records) {
    if (record.status === 'blocked') {
      if (record.examLevel === level) summary.blocked += 1;
      continue;
    }
    if (record.examLevel !== level) continue;
    if (record.status === 'verified' || record.status === 'partial') {
      summary.examScoped += 1;
      if (record.status === 'verified') summary.verified += 1;
      else summary.partial += 1;
      if (record.examYear !== null) {
        const yearEntry = summary.byYear.get(record.examYear) ?? {
          total: 0,
          verified: 0,
          partial: 0,
          blocked: 0,
        };
        yearEntry.total += 1;
        if (record.status === 'verified') yearEntry.verified += 1;
        else yearEntry.partial += 1;
        summary.byYear.set(record.examYear, yearEntry);
      }
    }
  }
  return summary;
}

console.log('AER-04 canonical registry audit');
console.log(`schema ${registry.schema}`);
console.log(`records ${registry.counts.total}`);
console.log(
  `status ${Object.entries(registry.counts.byStatus)
    .map(([status, count]) => `${status}=${count}`)
    .join(' ')}`,
);
console.log(`level ${JSON.stringify(registry.counts.byLevel)}`);

for (const level of ['master', 'doctorate'] as const) {
  const coverage = coverageFor(level);
  console.log(
    `coverage ${level}: exam_scoped=${coverage.examScoped} verified=${coverage.verified} partial=${coverage.partial} blocked=${coverage.blocked}`,
  );
  const years = [...coverage.byYear.entries()].sort((a, b) => a[0] - b[0]);
  for (const [year, entry] of years) {
    console.log(
      `  ${level} ${year}: total=${entry.total} verified=${entry.verified} partial=${entry.partial}`,
    );
  }
}
console.log(`debt current=${currentDebt.length} baseline=${baselineIds.size} new=${newDebt.length} resolved=${resolvedDebt.length}`);

if (writeBaseline) {
  const structuralCount = violations.filter((item) => !item.startsWith('ratchet:')).length;
  if (structuralCount > 0) {
    console.error(`AER-04 audit: baseline نوشته نشد؛ ${structuralCount} نقض ساختاری باقی است.`);
    for (const item of violations.slice(0, 40)) console.error(`  - ${item}`);
    process.exit(1);
  }
  const payload: DebtBaseline = {
    schema: BASELINE_SCHEMA,
    generatedAt: new Date().toISOString(),
    counts: {
      partial: currentDebt.filter((entry) => entry.status === 'partial').length,
      blocked: currentDebt.filter((entry) => entry.status === 'blocked').length,
      unknown: currentDebt.filter((entry) => entry.status === 'unknown').length,
    },
    debt: currentDebt,
  };
  mkdirSync(dirname(BASELINE_PATH), { recursive: true });
  writeFileSync(BASELINE_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(`AER-04 audit: baseline wrote ${REGISTRY_DEBT_BASELINE_PATH} (${currentDebt.length} entries).`);
  for (const warning of warnings) console.warn(`AER-04 audit warning: ${warning}`);
  console.log('CANONICAL_REGISTRY_AUDIT_PASS');
  process.exit(0);
}

for (const warning of warnings) console.warn(`AER-04 audit warning: ${warning}`);
if (violations.length > 0) {
  console.error(`AER-04 audit: ${violations.length} violation(s):`);
  for (const item of violations.slice(0, 60)) console.error(`  - ${item}`);
  if (violations.length > 60) console.error(`  ... and ${violations.length - 60} more`);
  process.exit(1);
}
console.log('CANONICAL_REGISTRY_AUDIT_PASS');
