#!/usr/bin/env node
/**
 * اتصال کلیدهای استنتاجی یک استیجینگ به شاهد مشترک مخزن.
 *
 * کلیدهای استنتاجی (derived_verified / derived_needs_review) هرگز با برچسب رسمی
 * ثبت نمی‌شوند. این اسکریپت فقط رکوردهای مشتق موجود در
 * `<staging>/stage2/derived-keys.json` را به دو دفتر مشترک اضافه می‌کند:
 *
 *   - `apps/worker/src/data/exam-derived-keys.json` (دفتر سروری که ممیزی آمادگی می‌خواند)
 *   - `content/exam-key-evidence/derived-keys.json` (شاهد مشترک استنتاج)
 *
 * هیچ کلید رسمی خوانده یا ساخته نمی‌شود و رکورد موجود بازنویسی نمی‌شود.
 *
 *   node --import tsx scripts/content/import-derived-keys.mts \
 *     --staging content/exam-import-staging/phd-tourism-2170-20261220
 *   node --import tsx scripts/content/import-derived-keys.mts --check
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const { values } = parseArgs({
  options: {
    staging: { type: 'string', default: 'content/exam-import-staging/phd-tourism-2170-20261220' },
    check: { type: 'boolean', default: false },
  },
});

const abs = (rel: string) => join(root, ...rel.split('/'));
const readJson = (rel: string) => JSON.parse(readFileSync(abs(rel), 'utf8'));
const readJsonl = (rel: string) => {
  const file = abs(rel);
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
};

const SERVER_LEDGER = 'apps/worker/src/data/exam-derived-keys.json';
const EVIDENCE_LEDGER = 'content/exam-key-evidence/derived-keys.json';
const staging = values.staging.replace(/^\.?\//, '').replace(/\/$/, '');

const staged = readJson(`${staging}/stage2/derived-keys.json`);
const stagedKeys: Array<{
  question_id: string;
  answer: number;
  adjudication_status: string;
  rationale?: string;
}> = Array.isArray(staged) ? staged : staged.keys ?? [];
if (!Array.isArray(stagedKeys)) throw new Error('derived-keys.json must be an array or { keys: [...] }');

const qTopics = readJsonl(`${staging}/stage1/question-topics.jsonl`);
const courseByQuestion = new Map(qTopics.map((row) => [row.question_id, row.course_id]));

const ID_RE = /^q\.phd2170\.(\d{4})\.([0-9A-Za-z]+)\.(\d+)$/;

const serverLedger = readJson(SERVER_LEDGER);
const evidenceLedger = readJson(EVIDENCE_LEDGER);
const serverKeys: Record<string, unknown> = serverLedger.keys ?? {};
const evidenceKeys: Record<string, unknown> = evidenceLedger.keys ?? {};

let serverAdded = 0;
let evidenceAdded = 0;
const skipped: string[] = [];
const invalid: string[] = [];

for (const entry of stagedKeys) {
  const id = entry?.question_id;
  const answer = Number(entry?.answer);
  if (!id || !Number.isInteger(answer) || answer < 1 || answer > 4) {
    invalid.push(String(id ?? '(no id)'));
    continue;
  }
  const match = ID_RE.exec(id);
  if (!match) {
    invalid.push(id);
    continue;
  }
  const status = entry.adjudication_status;
  if (status !== 'derived_verified' && status !== 'derived_needs_review') {
    skipped.push(`${id}:${status}`);
    continue;
  }
  const [, yearText, booklet, numberText] = match;
  const year = Number(yearText);
  const number = Number(numberText);
  const rationale = String(entry.rationale ?? '').trim();

  if (!serverKeys[id]) {
    serverKeys[id] = {
      correctOption: answer - 1,
      examYear: year,
      bookletQuestionNumber: number,
      source: `derived:phd2170:${year}:${booklet}:${number}`,
      bank: 'examArchiveDerived',
      explanation: `کلید استنباطی (غیررسمی، دوپاس): ${rationale || 'استدلال در دفتر استنتاج ثبت نشده است.'}`,
      adjudicationStatus: status,
      expertReviewed: false,
    };
    serverAdded += 1;
  }

  if (!evidenceKeys[id]) {
    evidenceKeys[id] = {
      id,
      year,
      number,
      sectionId: courseByQuestion.get(id) ?? 'phd2170',
      bookletCode: booklet,
      answerOption: answer,
      layer: 'D1',
      derivation: rationale,
      citation: '',
      method: 'two_pass_blind',
      corroboration: status === 'derived_verified' ? 'second_pass_agree' : 'second_pass_needs_review',
      secondPassDerivation: '',
      optionsRejected: [],
      textSource: 'raw',
      officialAgreement: 'no-official-key',
      adjudicationStatus: status,
      expertReviewed: false,
    };
    evidenceAdded += 1;
  }
}

// ۲۰ پاسخ پایلوت تأییدشدهٔ مستقل گردشگری در stage2/explanations.jsonl هستند و
// در دفتر derived-keys نیستند. آن‌ها هم با همان قاعده به شاهد مشترک وصل می‌شوند:
// نه کلید رسمی، بلکه پاسخ تأییدشدهٔ مستقل غیررسمی.
const stagedExplanations = (() => {
  const file = abs(`${staging}/stage2/explanations.jsonl`);
  if (!existsSync(file)) return [] as any[];
  return readFileSync(file, 'utf8')
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
})();
let independentAdded = 0;
for (const row of stagedExplanations) {
  if (row?.adjudication_status !== 'independently_verified') continue;
  const option = Number(row?.final_answer?.option_id);
  const id = String(row?.question_id ?? '');
  if (!id || !Number.isInteger(option) || option < 1 || option > 4) continue;
  if (serverKeys[id]) continue;
  const match = ID_RE.exec(id);
  if (!match) continue;
  const [, yearText, booklet, numberText] = match;
  const year = Number(yearText);
  const number = Number(numberText);
  const rationale = String(
    row.short_rationale || row.reasoning_steps?.[row.reasoning_steps.length - 1]?.claim || '',
  ).trim();
  serverKeys[id] = {
    correctOption: option - 1,
    examYear: year,
    bookletQuestionNumber: number,
    source: `independent:phd2170:${year}:${booklet}:${number}`,
    bank: 'examArchiveDerived',
    explanation: `پاسخ تأییدشدهٔ مستقل (غیررسمی): ${rationale || 'استدلال در توضیح پایلوت ثبت شده است.'}`,
    adjudicationStatus: 'independently_verified',
    expertReviewed: false,
  };
  evidenceKeys[id] = {
    id,
    year,
    number,
    sectionId: courseByQuestion.get(id) ?? 'phd2170',
    bookletCode: booklet,
    answerOption: option,
    layer: 'D1',
    derivation: rationale,
    citation: '',
    method: 'independent_verified_pilot',
    corroboration: 'independent_answer_not_official',
    secondPassDerivation: '',
    optionsRejected: [],
    textSource: 'raw',
    officialAgreement: 'no-official-key',
    adjudicationStatus: 'independently_verified',
    expertReviewed: false,
  };
  independentAdded += 1;
}

const sortObject = (obj: Record<string, unknown>) =>
  Object.fromEntries(Object.keys(obj).sort().map((key) => [key, obj[key]]));

if (!values.check) {
  const nextServer = { ...serverLedger, note: serverLedger.note ?? 'کلید استنباطی؛ فقط سمت سرور (R-036).', keys: sortObject(serverKeys) };
  const nextEvidence = { ...evidenceLedger, keys: sortObject(evidenceKeys) };
  writeFileSync(abs(SERVER_LEDGER), `${JSON.stringify(nextServer, null, 2)}\n`);
  writeFileSync(abs(EVIDENCE_LEDGER), `${JSON.stringify(nextEvidence, null, 2)}\n`);
}

const summary = {
  staging,
  staged_keys: stagedKeys.length,
  server_added: serverAdded,
  server_total: Object.keys(serverKeys).length,
  evidence_added: evidenceAdded,
  evidence_total: Object.keys(evidenceKeys).length,
  independent_added: independentAdded,
  skipped: skipped.length,
  invalid: invalid.length,
  mode: values.check ? 'check' : 'write',
};
console.log(JSON.stringify(summary, null, 2));
if (invalid.length > 0) {
  console.error(`Invalid staged derived key rows: ${invalid.slice(0, 10).join(', ')}`);
  process.exit(1);
}
