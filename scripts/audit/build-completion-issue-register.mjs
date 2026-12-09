/**
 * ساخت دفتر مسائل تکمیل بانک سؤال از خروجی ممیزی.
 *
 * چرا: ممیزی `scripts/audit/question-readiness.mjs` وضعیت هر سؤال را می‌دهد، اما
 * برای پیگیری اجرایی باید هر ردیف تصمیم‌پذیر باشد: چه چیزی بررسی شده، چه شاهد
 * باقی است، چه کسی باید اقدام کند و گام بعدی چیست. این اسکریپت هیچ وضعیتی را
 * تغییر نمی‌دهد و فقط از خروجی تازه گزارش ماشین‌خوان می‌سازد.
 *
 * اجرا:
 *   node scripts/audit/build-completion-issue-register.mjs
 *   node scripts/audit/build-completion-issue-register.mjs --check
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const AUDIT = join(root, 'content/audit/unanswered-and-explanation-audit.json');
const OUT_JSONL = join(root, 'content/audit/completion-issue-register.jsonl');
const OUT_CSV = join(root, 'content/audit/completion-issue-register.csv');
const SCHEMA = 'completion-issue-register-v1';

const BANKS = [
  'content/questions/bank-official_traced_arshad.json',
  'content/questions/bank-official_traced_phd.json',
];

const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));
const bankById = new Map();
for (const rel of BANKS) {
  for (const question of readJson(rel).questions ?? []) bankById.set(question.id, question);
}

const audit = readJson('content/audit/unanswered-and-explanation-audit.json');
const generatedAt = audit.generatedAt ?? null;

const STATUS_PLAYBOOK = {
  answer_conflict: {
    issueType: 'key_conflict',
    evidenceChecked: 'bank key, server key files, dispute index, adjudication ledgers',
    missingEvidence: 'official key image (S0) or an adjudication ledger decision for this id',
    reasonNotResolved: 'evidence sources disagree and no dated adjudication resolved the difference',
    nextAction: 'adjudicate_conflicting_keys',
    ownerRequired: 'owner_or_S0_source',
  },
  answer_incorrect_or_invalid: {
    issueType: 'answer_or_option_defect',
    evidenceChecked: 'bank options, source-confirmed duplicates, derivation ledgers',
    missingEvidence: 'original booklet PDF/scan for option text and key position',
    reasonNotResolved: 'question data is defective or answer not present in printed options',
    nextAction: 'repair_options_or_key',
    ownerRequired: 'primary_booklet_source',
  },
  answer_unverified: {
    issueType: 'key_evidence_grade',
    evidenceChecked: 'key files, registry source grade, adjudication ledgers',
    missingEvidence: 'primary (S0) key source or independent S1/S2 support plus blind solve',
    reasonNotResolved: 'key exists but is carried, derived or non-primary',
    nextAction: 'attach_key_evidence_or_verify',
    ownerRequired: 'researcher',
  },
  explanation_missing: {
    issueType: 'explanation_absent',
    evidenceChecked: 'bank answer, key evidence',
    missingEvidence: 'S1/S2 concept source for explanation authoring',
    reasonNotResolved: 'no explanation text exists in the bank',
    nextAction: 'write_explanation',
    ownerRequired: 'explanation_author',
  },
  explanation_insufficient: {
    issueType: 'explanation_insufficient',
    evidenceChecked: 'bank answer, explanation structure screen',
    missingEvidence: 'S1/S2 concept source and per-option reasoning',
    reasonNotResolved: 'explanation is key provenance, shallow or has no option analysis',
    nextAction: 'expand_explanation',
    ownerRequired: 'explanation_author',
  },
  practice_authored: {
    issueType: 'practice_content_gap',
    evidenceChecked: 'practice bank, registry text',
    missingEvidence: 'authored question text and answer for practice records',
    reasonNotResolved: 'practice content is out of official exam scope and still incomplete',
    nextAction: 'review_practice_content_separately',
    ownerRequired: 'content_owner',
  },
};

const ISSUE_ACTION = {
  key_disputed: 'adjudicate_conflicting_keys',
  adjudicated_needs_manual_source: 'obtain_primary_source_or_manual_review',
  adjudicated_question_defective: 'repair_source_question',
  source_confirmed_option_defect: 'repair_options_from_primary_booklet',
  documented_duplicate_option_source: 'await_original_pdf_visual_check',
  'answer_disposition:no_correct_option': 'repair_source_question',
  'answer_disposition:multi_answer': 'repair_source_question',
  'answer_disposition:unresolved_after_research': 'obtain_primary_source_or_manual_review',
  official_answer_non_primary_source: 'attach_primary_key_evidence',
  key_out_of_range: 'repair_key_index',
  options_not_auditable_in_bank: 'import_question_text_into_bank',
};

const clean = (value) => {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed === '' ? null : trimmed;
  }
  return value ?? null;
};

const MASTER_ID = /^q\\.k(\\d{4})\\.(\\d+)$/;
const PHD_ID = /^q\\.phd(\\d+)\\.(\\d{4})\\.([A-Za-z0-9]+)\\.(\\d+)$/;

const idParts = (questionId) => {
  const phd = PHD_ID.exec(questionId);
  if (phd) {
    const year = Number(phd[2]);
    return {
      level: 'doctorate',
      year: Number.isFinite(year) ? year : null,
      bookletCode: phd[3],
    };
  }
  const master = MASTER_ID.exec(questionId);
  if (master) {
    const year = Number(master[1]);
    return {
      level: 'master',
      year: Number.isFinite(year) ? year : null,
      bookletCode: null,
    };
  }
  return { level: null, year: null, bookletCode: null };
};

const rows = (audit.rows ?? [])
  .filter((row) => row.primaryStatus !== 'complete')
  .map((row) => {
    const question = bankById.get(row.questionId) ?? null;
    const derived = idParts(row.questionId);
    const playbook = STATUS_PLAYBOOK[row.primaryStatus] ?? {
      issueType: row.primaryStatus,
      evidenceChecked: 'audit row',
      missingEvidence: 'unspecified',
      reasonNotResolved: 'unspecified',
      nextAction: row.recommendedAction ?? 'review',
      ownerRequired: 'content_owner',
    };
    const openIssues = (row.issues ?? []).filter((issue) => ISSUE_ACTION[issue]);
    return {
      schema: SCHEMA,
      questionId: row.questionId,
      examLevel: clean(row.degreeLevel) ?? clean(question?.examLevel) ?? derived.level,
      examYear: clean(row.examYear) ?? clean(question?.examYear) ?? derived.year,
      bookletCode: clean(question?.bookletCode) ?? clean(question?.bookletControlCode) ?? derived.bookletCode,
      bookletQuestionNumber: clean(question?.bookletQuestionNumber) ?? clean(row.questionNumber),
      courseId: clean(question?.courseSectionId) ?? clean(row.subject),
      issueType: playbook.issueType,
      issues: row.issues ?? [],
      currentStatus: row.primaryStatus,
      storedAnswerOption: typeof row.storedAnswer === 'number' ? row.storedAnswer + 1 : null,
      evidenceChecked: playbook.evidenceChecked,
      missingEvidence: playbook.missingEvidence,
      reasonNotResolved: playbook.reasonNotResolved,
      nextActions: [...new Set(openIssues.map((issue) => ISSUE_ACTION[issue]))],
      nextAction: openIssues.length > 0 ? ISSUE_ACTION[openIssues[0]] : playbook.nextAction,
      ownerRequired: playbook.ownerRequired,
      lastUpdatedAt: generatedAt,
    };
  })
  .sort((a, b) => (a.questionId < b.questionId ? -1 : a.questionId > b.questionId ? 1 : 0));

const CSV_COLUMNS = [
  'questionId',
  'examLevel',
  'examYear',
  'bookletCode',
  'courseId',
  'issueType',
  'currentStatus',
  'missingEvidence',
  'nextAction',
  'ownerRequired',
];
const escapeCsv = (value) => {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};
const jsonl = `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`;
const csv = `${[CSV_COLUMNS.join(',')]
  .concat(rows.map((row) => CSV_COLUMNS.map((column) => escapeCsv(row[column])).join(',')))
  .join('\n')}\n`;

if (process.argv.includes('--check')) {
  let drift = 0;
  for (const [path, expected] of [
    [OUT_JSONL, jsonl],
    [OUT_CSV, csv],
  ]) {
    let actual = '';
    try {
      actual = readFileSync(path, 'utf8');
    } catch {
      actual = '';
    }
    if (actual !== expected) {
      console.error(`drift: ${path}`);
      drift += 1;
    }
  }
  if (drift > 0) process.exit(1);
  console.log(`OK: ${rows.length} ردیف دفتر مسائل با ممیزی می‌خواند.`);
  process.exit(0);
}

writeFileSync(OUT_JSONL, jsonl);
writeFileSync(OUT_CSV, csv);
const byStatus = {};
for (const row of rows) byStatus[row.currentStatus] = (byStatus[row.currentStatus] ?? 0) + 1;
console.log(`ثبت شد: ${rows.length} ردیف`);
console.log(JSON.stringify(byStatus, null, 1));
