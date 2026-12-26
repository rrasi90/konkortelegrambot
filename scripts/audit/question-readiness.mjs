#!/usr/bin/env node
/**
 * AEL — ممیزی امادگی سؤال (question readiness audit).
 *
 * یک ردیف برای هر شناسهٔ سؤالی که در بانک، رجیستری canonical یا رجیستری کلید سرور
 * ظاهر می‌شود. همهٔ اعداد از فایل‌های مخزن محاسبه می‌شوند؛ هیچ عددی دستی تایپ نشده
 * و هیچ فایلی جز خروجی‌های همین ابزار نوشته نمی‌شود.
 *
 *   node --import tsx scripts/audit/question-readiness.mjs            # write + summary
 *   node --import tsx scripts/audit/question-readiness.mjs --print   # print summary only
 *   node --import tsx scripts/audit/question-readiness.mjs --check   # fail on drift/defect
 *
 * خروجی‌ها:
 *   content/audit/question-readiness.json          ردیف کامل هر سؤال
 *   content/audit/question-readiness-summary.json  شمارش‌ها و gateها
 *   content/audit/question-readiness-exceptions.jsonl  یک ردیف برای هر استثنا
 *
 * قواعد معنایی:
 *   - چهار مفهوم پاسخ هرگز یکی نمی‌شوند: official / derived / unverified / unknown.
 *     «داشتن correctOption در بانک» یا «وجود رکورد کلید» کلید تأییدشده نیست.
 *   - rightsStatus و reviewStatus از رکورد canonical خوانده می‌شوند و هرگز حدس زده
 *     نمی‌شوند؛ حقوق نامعلوم یعنی blocked_pending_legal_review، نه «مجاز».
 *   - غیبت شاهد، null است؛ رکورد ناقص overwrite نمی‌شود.
 *   - خروجی deterministic است: بدون زمان اجرا، ردیف‌ها بر اساس questionId مرتب
 *     و کلیدهای object مرتب می‌شوند. generatedAt از رجیستری گرفته می‌شود.
 */
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..');
const mode = process.argv.includes('--print')
  ? 'print'
  : process.argv.includes('--check')
    ? 'check'
    : 'write';

const OUT_DIR = 'content/audit';
const OUT_FULL = `${OUT_DIR}/question-readiness.json`;
const OUT_SUMMARY = `${OUT_DIR}/question-readiness-summary.json`;
const OUT_EXCEPTIONS = `${OUT_DIR}/question-readiness-exceptions.jsonl`;
const OUT_MISSION_FULL = `${OUT_DIR}/unanswered-and-explanation-audit.json`;
const OUT_MISSION_SUMMARY = `${OUT_DIR}/unanswered-and-explanation-summary.json`;
const OUT_MISSION_EXCEPTIONS = `${OUT_DIR}/unanswered-and-explanation-exceptions.jsonl`;

/* ------------------------------------------------------------------ engine */
// موتور صلاحیت همان کد تولیدی است، نه بازنویسی موازی. برای import فایل TS
// اسکریپت باید با `--import tsx` اجرا شود (npm run audit:readiness).
let evaluateQuestionEligibility;
let buildProfileVersion;
let validateCanonicalRegistry;
let QUESTION_RIGHTS_STATUSES;
try {
  ({ evaluateQuestionEligibility, buildProfileVersion } = await import(
    '../../packages/learning-engine/src/eligibility.ts'
  ));
  ({ validateCanonicalRegistry } = await import('../../packages/contracts/src/canonical-question-registry.ts'));
  ({ QUESTION_RIGHTS_STATUSES } = await import('../../packages/contracts/src/question-model.ts'));
} catch (error) {
  console.error(
    'FAIL eligibility engine import: run this script with `node --import tsx` (or `npm run audit:readiness`).',
  );
  console.error(String(error?.message ?? error));
  process.exit(2);
}

// طبقه‌بندی پاسخ/توضیح: یک منطق خالص و مشترک با تست‌ها (بدون منطق موازی).
const {
  scoreExplanation,
  classifyQuestion,
  normalizeOptionForDuplicate,
  RUBRIC_VERSION,
  PRIMARY_STATUSES,
  PROBLEM_STATUSES,
  UNMEASURABLE_STATUS,
  PRACTICE_AUTHORED_STATUS,
} = await import('./lib/answer-explanation.mjs');

/* ------------------------------------------------------------------- utils */
async function readJson(rel, fallback = null) {
  try {
    return JSON.parse(await readFile(join(root, rel), 'utf8'));
  } catch {
    return fallback;
  }
}

function countBy(rows, pick) {
  const out = {};
  for (const row of rows) {
    const key = String(pick(row));
    out[key] = (out[key] ?? 0) + 1;
  }
  return out;
}

function duplicateValues(values) {
  const seen = new Map();
  for (const value of values) seen.set(value, (seen.get(value) ?? 0) + 1);
  return [...seen.entries()].filter(([, n]) => n > 1).map(([value]) => value);
}

function deepSort(value) {
  if (Array.isArray(value)) return value.map(deepSort);
  if (value && typeof value === 'object') {
    const out = {};
    for (const key of Object.keys(value).sort()) out[key] = deepSort(value[key]);
    return out;
  }
  return value;
}

function stableJson(value, spacing = 2) {
  return `${JSON.stringify(deepSort(value), null, spacing)}\n`;
}

/** مقدار کلید در فایل‌های مختلف می‌تواند عدد یا object باشد. */
function extractOption(value) {
  if (typeof value === 'number' && Number.isInteger(value)) return value;
  if (typeof value === 'string' && /^\d+$/.test(value)) return Number(value);
  if (value && typeof value === 'object') {
    for (const key of ['correctOption', 'answer', 'option', 'value', 'key']) {
      const candidate = value[key];
      if (typeof candidate === 'number' && Number.isInteger(candidate)) return candidate;
      if (typeof candidate === 'string' && /^\d+$/.test(candidate)) return Number(candidate);
    }
  }
  return null;
}

const normalizeOptionText = normalizeOptionForDuplicate;

/* ------------------------------------------------------------------ registry */
const registryFile = await readJson('apps/worker/src/data/canonical-question-registry.json', {
  records: [],
});
const registry = registryFile.records ?? [];
const registryIds = new Set(registry.map((record) => record.questionId));
const registryById = new Map(registry.map((record) => [record.questionId, record]));

/* --------------------------------------------------------------- bank files */
const bankDir = join(root, 'content', 'questions');
const bankFileNames = existsSync(bankDir)
  ? (await readdir(bankDir)).filter((name) => name.endsWith('.json')).sort()
  : [];
const bankQuestions = [];
const bankFiles = [];
for (const name of bankFileNames) {
  const json = await readJson(`content/questions/${name}`, null);
  if (!json) continue;
  const rows = Array.isArray(json) ? json : (json.questions ?? json.records ?? json.bank ?? []);
  bankFiles.push({ file: name, count: rows.length });
  for (const row of rows) bankQuestions.push({ ...row, __file: name });
}
const bankById = new Map();
const duplicateBankIds = [];
for (const question of bankQuestions) {
  if (!question.id) continue;
  if (bankById.has(question.id)) duplicateBankIds.push(question.id);
  else bankById.set(question.id, question);
}

/* ------------------------------------------------------- server key sources */
const dataDir = join(root, 'apps', 'worker', 'src', 'data');
const keyFileNames = (await readdir(dataDir)).filter((name) => /^exam-.*\.json$/.test(name)).sort();
const DERIVED_KEY_FILE = 'exam-derived-keys.json';
const officialKeyById = new Map(); // id -> [{file, option}]
const derivedKeyById = new Map();
const retiredKeyIds = new Set();
const keyFileSummary = [];
for (const name of keyFileNames) {
  const json = await readJson(`apps/worker/src/data/${name}`, {});
  const idOnly = json.ids && !(json.keys ?? json.answers);
  if (idOnly) {
    for (const id of Object.keys(json.ids)) retiredKeyIds.add(id);
    keyFileSummary.push({ file: name, kind: 'retired', count: Object.keys(json.ids).length });
    continue;
  }
  const keys = json.keys ?? json.answers ?? {};
  const ids = Object.keys(keys);
  const isDerived = name === DERIVED_KEY_FILE;
  keyFileSummary.push({ file: name, kind: isDerived ? 'derived' : 'official', count: ids.length });
  for (const id of ids) {
    const option = extractOption(keys[id]);
    const target = isDerived ? derivedKeyById : officialKeyById;
    if (!target.has(id)) target.set(id, []);
    target.get(id).push({ file: name, option });
  }
}

/* --------------------------------------------------- served client key file */
const clientRegistrySource = await readFile(
  join(root, 'apps/worker/src/data/client-bank-keys.server.ts'),
  'utf8',
).catch(() => '');
const clientEntries = [...clientRegistrySource.matchAll(
  /\{ id: "([^"]+)", bank: "([^"]+)", correctOption: (\d+)/g,
)].map((match) => ({ id: match[1], bank: match[2], correctOption: Number(match[3]) }));
const clientKeyById = new Map(clientEntries.map((entry) => [entry.id, entry]));

/* ------------------------------------------------------- chapter map / debt */
const mapFile = await readJson('docs/content-coverage/QUESTION-CHAPTER-MAP.json', { records: [] });
const mapRows = mapFile.records ?? [];
const mapById = new Map(mapRows.map((row) => [row.questionId, row]));

const keyStatus = await readJson('apps/worker/src/data/question-key-status.json', {});
const keyDebt = await readJson('content/exam-key-evidence/key-debt-baseline.json', {
  missingServerKeys: {},
});
const disputedIds = new Set(Array.isArray(keyStatus.disputed) ? keyStatus.disputed : []);
// تصمیم‌های بازداوری‌شده یک ورودی درجه‌یک ممیزی‌اند: کلیدی که با استدلال بازداوری
// شده است نباید دوباره «تعارض حل‌نشده» شمرده شود، و کلید جدول Word که با آن
// اختلاف دارد نباید با ترتیب فایل برنده شود.
// دفترهای داوری به ترتیب زمان خوانده می‌شوند؛ دفتر تازه‌تر بر همان شناسه می‌چربد.
const ADJUDICATION_FILES = [
  'adjudicated-docx-conflicts-2026-12-01.json',
  'adjudicated-keys-2026-12-07.json',
  'adjudication-ledger-20261212.json',
];
const adjudicationById = new Map();
for (const ADJUDICATION_FILE of ADJUDICATION_FILES) {
  const adjudicationLedger = await readJson(`content/exam-key-evidence/${ADJUDICATION_FILE}`, { items: [] });
  for (const item of adjudicationLedger.items ?? []) {
    if (!item?.id) continue;
    adjudicationById.set(item.id, {
      status: item.disposition ?? 'unknown',
      kind: 'independent',
      option: typeof item.reviewedCorrectOption === 'number' ? item.reviewedCorrectOption - 1 : null,
      rationale: item.rationale ?? null,
      confidence: item.confidence ?? null,
      file: ADJUDICATION_FILE,
    });
  }
}
// Owner-approved research (2026-12-24) is the newest layer: its accepted target
// overrides older dispositions and acts as an owner_decision adjudication.
const OWNER_DECISION_FILE = 'owner-approved-research-decisions-20261224.json';
const ownerDecisionLedger = await readJson(`content/exam-key-evidence/${OWNER_DECISION_FILE}`, { items: [] });
for (const item of ownerDecisionLedger.items ?? []) {
  const id = item?.id ?? item?.question_id;
  if (!id) continue;
  adjudicationById.set(id, {
    status: 'adjudicated',
    kind: 'owner_decision',
    option:
      typeof item.target_correct_option === 'number' && Number.isInteger(item.target_correct_option)
        ? item.target_correct_option
        : typeof item.reviewedCorrectOption === 'number'
          ? item.reviewedCorrectOption - 1
          : null,
    rationale: item.rationale ?? null,
    confidence: item.confidence ?? 'owner_decision',
    file: OWNER_DECISION_FILE,
  });
}
// تصمیم مالک دربارهٔ اختلاف جدول Word با شاهد بازیابی‌شدهٔ قبلی: برای verdictهای
// docx_key و bank_correct، کلید جدول Word مبناست و اختلاف حل‌شده است. verdict
// needs_booklet_review حل‌نشده می‌ماند. شمارهٔ گزینه در این گزارش یک‌مبناست.
const KNOWN_CONFLICTS_FILE = 'known-key-conflicts.json';
const knownKeyConflicts = await readJson(`content/exam-key-evidence/${KNOWN_CONFLICTS_FILE}`, { conflicts: [] });
for (const item of knownKeyConflicts.conflicts ?? []) {
  if (!item?.id || adjudicationById.has(item.id)) continue;
  const resolvedByOwner = item.verdict === 'docx_key' || item.verdict === 'bank_correct';
  if (!resolvedByOwner || !Number.isInteger(item.bankKey)) continue;
  // این گزارش کلید تازه نمی‌سازد: فقط می‌گوید اختلاف شاهدها قبلاً داوری شده است.
  // مقدار bankKey در آن با بانک هم‌خوان نیست، پس هیچ گزینه‌ای از آن بازنویسی نمی‌شود.
  adjudicationById.set(item.id, {
    status: 'dispute_resolved',
    kind: 'owner_decision',
    option: null,
    rationale: item.reason ?? null,
    confidence: 'owner_decision',
    file: KNOWN_CONFLICTS_FILE,
  });
}
// گزینه‌های تکراریِ تأییدشده از DOCX را فقط وقتی غیرمسدودکننده می‌کنیم که
// متن گزینه‌های اشاره‌شده هنوز با بانک یکسان باشد و جایگاه کلید در دفتر داوری
// پشتیبانی شود. تکرارهای بدون شاهد اولیه همچنان defect می‌مانند.
const duplicateOptionReviewFile = await readJson(
  'content/exam-key-evidence/duplicate-option-source-review-2026-12-01.json',
  { items: [] },
);
const duplicateOptionReviewById = new Map(
  (duplicateOptionReviewFile.items ?? []).map((item) => [item.id, item]),
);
const sourceDefectIds = new Set(
  Array.isArray(keyStatus.sourceConfirmedOptionDefects) ? keyStatus.sourceConfirmedOptionDefects : [],
);
const debtIds = Object.values(keyDebt.missingServerKeys ?? {}).flat();
// بازبینی متخصص برای پاسخ استنتاجی: فقط ردیفی که reviewer و reviewed_at دارد و
// تصمیم آن confirmed است، برای مطالعه و تمرین با برچسب صریح قابل انتشار است.
// خالی بودن دفتر یعنی هیچ پاسخ استنتاجی هنوز تأیید انسانی نشده است.
const expertReviewLedger = await readJson('content/exam-key-evidence/expert-review-ledger.json', { items: [] });
const expertConfirmedIds = new Set(
  (expertReviewLedger.items ?? [])
    .filter(
      (item) =>
        item?.question_id &&
        item.decision === 'confirmed' &&
        typeof item.reviewer === 'string' &&
        item.reviewer.trim().length > 0 &&
        typeof item.reviewed_at === 'string' &&
        item.reviewed_at.trim().length > 0,
    )
    .map((item) => item.question_id),
);

/* ------------------------------------------------------------------ helpers */
// دانه (grain) سؤال فقط رکورد canonical و سؤال بانک است. کلیدی که هیچ سؤالی ندارد
// «orphan» است، نه سؤال؛ در فهرست orphan ثبت می‌شود و هرگز ردیف سؤال نمی‌سازد.
const CANARY_PREFIX = 'sec.canary.';
const ALL_IDS = new Set([...registryIds, ...bankById.keys()]);
const sortedIds = [...ALL_IDS].sort();

function canonicalFacts(record, questionId) {
  return {
    questionId,
    examLevel: record?.examLevel ?? null,
    examYear: record?.examYear ?? null,
    courseId: null,
    nodeId: record?.nodeId ?? null,
    contentOrigin: record?.contentOrigin ?? null,
    reviewStatus: record?.reviewStatus ?? null,
    lifecycleStatus: record?.lifecycleStatus ?? null,
    rightsStatus: record?.rightsStatus ?? null,
    keyStatus: null, // «وجود شاهد کلید» تأیید کلید نیست (هم‌راستا با canonicalFactsFor)
    questionVersion: record?.recordVersion ?? null,
    isDisputed: disputedIds.has(questionId),
    isQuarantined: record ? record.status === 'blocked' || record.lifecycleStatus === 'quarantined' : false,
    accessType: 'practice',
  };
}

function auditRow(questionId) {
  const record = registryById.get(questionId) ?? null;
  const bank = bankById.get(questionId) ?? null;
  const clientKey = clientKeyById.get(questionId) ?? null;
  const map = mapById.get(questionId) ?? null;

  const officialEvidence = officialKeyById.get(questionId) ?? [];
  const derivedEvidence = derivedKeyById.get(questionId) ?? [];
  const sourceGrade = record?.source?.grade ?? 'none';

  const options = Array.isArray(bank?.options) ? bank.options : null;
  const bankOption =
    typeof bank?.correctOption === 'number' && Number.isInteger(bank.correctOption) ? bank.correctOption : null;
  const officialOptions = officialEvidence.map((entry) => entry.option).filter((v) => v !== null);
  const derivedOptions = derivedEvidence.map((entry) => entry.option).filter((v) => v !== null);
  const distinctOfficial = [...new Set(officialOptions)];
  const distinctDerived = [...new Set(derivedOptions)];
  const adjudication = adjudicationById.get(questionId) ?? null;
  const adjudicatedResolved =
    adjudication?.status === 'adjudicated' && Number.isInteger(adjudication.option);
  // اختلافی که سند داوری مالک آن را حل کرده، ولی کلید تازه‌ای نساخته است.
  const disputeResolved = adjudication?.status === 'dispute_resolved';

  // ترتیب حقیقت: تصمیم بازداوری‌شده > شاهد رسمی یکتا > شاهد مشتق یکتا > بانک > کلید کلاینت.
  // اگر شاهدهای هم‌تراز بیش از یک مقدار بدهند، هیچ‌کدام «برنده» نیست و correctOption
  // null می‌ماند تا تعارض با داوری صریح حل شود، نه با ترتیب فایل.
  let correctOption = null;
  const questionDefective = adjudication?.status === 'question_defective';
  if (questionDefective) correctOption = null;
  else if (adjudicatedResolved) correctOption = adjudication.option;
  else if (distinctOfficial.length === 1) correctOption = distinctOfficial[0];
  else if (distinctOfficial.length > 1) correctOption = null;
  else if (distinctDerived.length === 1) correctOption = distinctDerived[0];
  else if (distinctDerived.length > 1) correctOption = null;
  else if (bankOption !== null) correctOption = bankOption;
  else if (clientKey) correctOption = clientKey.correctOption;

  const issues = [];
  let answerConcept = 'unknown';
  let answerReason = 'no_key_evidence';
  if (questionDefective) {
    answerConcept = 'invalid';
    answerReason = 'adjudicated_question_defective';
  } else if (adjudicatedResolved) {
    // تصمیم مستقل، کلید جدید می‌سازد و «مشتق» است؛ تصمیم مالک فقط اختلاف جدول
    // Word با شاهد قدیمی را حل می‌کند و برچسب رسمی را پایین نمی‌آورد.
    answerConcept = adjudication.kind === 'independent' ? 'derived' : officialOptions.length > 0 ? 'official' : 'derived';
    answerReason = `adjudication_ledger:${adjudication.file}`;
  } else if (officialOptions.length > 0) {
    answerConcept = 'official';
    answerReason = 'server_official_key_file';
  } else if (derivedOptions.length > 0) {
    answerConcept = 'derived';
    answerReason = 'derived_key_file';
  } else if (bankOption !== null || clientKey) {
    answerConcept = 'unverified';
    answerReason = clientKey ? 'served_without_key_evidence' : 'bank_option_without_key_evidence';
  }
  // پاسخ استنتاجی فقط با تأیید متخصص انسانی در دفتر بازبینی «تأییدشده» است.
  const derivedConfirmed = answerConcept === 'derived' && expertConfirmedIds.has(questionId);

  const bankVsOfficial =
    officialOptions.length > 0 && bankOption !== null && !officialOptions.includes(bankOption);
  const clientVsResolved =
    clientKey && correctOption !== null && clientKey.correctOption !== correctOption;

  if (adjudicatedResolved) {
    // اختلاف‌هایی که با تصمیم مستند حل شده‌اند به‌عنوان شاهد ثبت می‌شوند، نه blocker.
    if (distinctOfficial.length > 1 || bankVsOfficial || clientVsResolved) {
      issues.push('adjudicated_supersedes_conflicting_evidence');
    }
  } else {
    if (distinctOfficial.length > 1) issues.push('official_key_conflict');
    if (bankVsOfficial) issues.push('official_vs_bank_conflict');
    if (distinctDerived.length > 1 && officialOptions.length === 0) issues.push('derived_key_conflict');
    if (derivedOptions.length > 0 && officialOptions.length > 0 && !derivedOptions.includes(officialOptions[0])) {
      issues.push('derived_overridden_by_official');
    }
    if (answerConcept === 'derived' && !derivedConfirmed) {
      issues.push('derived_key_pending_expert_review');
    }
    if (clientVsResolved) issues.push('client_key_differs_from_evidence');
  }
  if (adjudication?.status === 'question_defective') issues.push('adjudicated_question_defective');
  if (adjudication?.status === 'needs_manual_source') issues.push('adjudicated_needs_manual_source');

  // اعتبار اندیس کلید نسبت به گزینه‌های همان سؤال.
  let keyIndexStatus = 'not_applicable';
  if (correctOption !== null) {
    if (!options) {
      // سؤال در content/questions نیست (بانک کاتالوگ کلاینت)؛ اندیس کلید در این
      // ممیزی قابل اندازه‌گیری نیست. این «نقص» نیست و نباید blocker ساخته شود؛
      // فقط اندازه‌گیری‌نشده می‌ماند.
      keyIndexStatus = 'options_not_in_bank';
      issues.push('options_not_auditable_in_bank');
    } else if (!Number.isInteger(correctOption) || correctOption < 0 || correctOption >= options.length) {
      keyIndexStatus = 'out_of_range';
      issues.push('key_out_of_range');
    } else keyIndexStatus = 'valid';
  } else {
    keyIndexStatus = 'missing';
  }
  if (options && options.length !== 4) issues.push(`option_count_${options.length}`);
  if (options) {
    const normalized = options.map(normalizeOptionText);
    if (new Set(normalized).size !== normalized.length) {
      const duplicateReview = duplicateOptionReviewById.get(questionId);
      const positions = Array.isArray(duplicateReview?.duplicateOptions)
        ? duplicateReview.duplicateOptions.map((position) => Number(position) - 1)
        : [];
      const sourceDuplicatesMatch =
        duplicateReview?.status === 'source_docx_duplicate_confirmed' &&
        positions.length >= 2 &&
        positions.every((position) => Number.isInteger(position) && position >= 0 && position < normalized.length) &&
        positions.every((position) => normalized[position] === normalized[positions[0]]) &&
        normalizeOptionText(duplicateReview.duplicateText ?? '') === normalized[positions[0]];
      const keyedOptionNumber = Number.isInteger(correctOption) ? correctOption + 1 : null;
      const keySupportedByReview =
        keyedOptionNumber !== null &&
        duplicateReview?.keyEvidence?.officialAnswerOption === keyedOptionNumber &&
        Array.isArray(duplicateReview.acceptedEquivalentOptionNumbers) &&
        duplicateReview.acceptedEquivalentOptionNumbers.includes(keyedOptionNumber) &&
        typeof duplicateReview.scoringPolicy === 'string' &&
        duplicateReview.scoringPolicy.trim().length > 0;
      if (sourceDuplicatesMatch && keySupportedByReview) {
        issues.push('documented_duplicate_option_source');
      } else {
        issues.push('duplicate_options');
      }
    }
    if (normalized.some((text) => text.length === 0)) issues.push('empty_option_text');
  }
  if (sourceDefectIds.has(questionId)) issues.push('source_confirmed_option_defect');
  if (disputedIds.has(questionId) && !adjudicatedResolved && !disputeResolved) {
    issues.push('key_disputed');
  }
  // کلید از فایل رسمی آمده اما خود رکورد منبع اولیه ندارد؛ «official» ادعای پاسخ
  // است و باید با شاهد اولیه پشتیبانی شود، وگرنه فقط pending است.
  if (officialEvidence.length > 0 && sourceGrade !== 'primary') {
    issues.push('official_answer_non_primary_source');
  }

  // کیفیت توضیح آموزشی: فقط از متن بانک محتوایی خوانده می‌شود. سؤالی که متنش در
  // بانک نیست، دربارهٔ توضیح قابل داوری نیست و به‌جای حدس، not_measurable می‌گیرد.
  const explanation = bank
    ? scoreExplanation({ text: bank.explanation, correctOption, options })
    : {
        score: null,
        kind: 'not_in_bank',
        defects: ['explanation_not_measurable'],
        chars: 0,
        hasReasoning: false,
        hasCalculation: false,
        claimedOption: null,
      };
  const classification = classifyQuestion({
    answerConcept,
    correctOption,
    keyIndexStatus,
    answerIssues: issues,
    answerDisposition: questionDefective ? 'no_correct_option' : bank?.verificationStatus ?? null,
    contentOrigin: record?.contentOrigin ?? null,
    explanation,
  });

  // نگاشت درس/فصل.
  const nodeId = record?.nodeId ?? null;
  const mapStatus = map?.mappingStatus ?? (nodeId ? 'missing_record' : 'unmapped');
  const mappingIssues = [];
  if (!nodeId) mappingIssues.push('node_missing');
  if (!map) mappingIssues.push('chapter_map_record_missing');
  if (mapStatus === 'ambiguous') mappingIssues.push('chapter_ambiguous');
  if (mapStatus === 'unmapped') mappingIssues.push('chapter_unmapped');
  if (mapStatus === 'missing_record') mappingIssues.push('chapter_record_absent');

  // حقوق: فقط از رکورد. هیچ استنتاجی از منبع یا بانک مجاز نیست.
  // واژگان از قرارداد می‌آید؛ مقادیر قدیمی/جاری رجیستری هم صریح نگاشت می‌شوند.
  const rightsStatus = record?.rightsStatus ?? null;
  const RIGHTS_CLEARED = new Set([
    'licensed',
    'original_ael',
    'public_domain',
    'owner_attested_permission',
  ]);
  let rightsDecision;
  if (rightsStatus === 'denied') rightsDecision = 'blocked';
  else if (RIGHTS_CLEARED.has(rightsStatus)) rightsDecision = 'cleared';
  else if (rightsStatus === 'restricted') rightsDecision = 'restricted';
  else if (rightsStatus === null || rightsStatus === 'unknown') rightsDecision = 'unknown';
  else if (rightsStatus === 'pending_review') rightsDecision = 'blocked_pending_legal_review';
  // مقدار ناشناخته با شکست بسته رفتار می‌کند، نه با فرض مجاز بودن.
  else rightsDecision = 'unrecognized';

  // صلاحیت با موتور واقعی، روی واقعیت‌های همان رکورد.
  const facts = canonicalFacts(record, questionId);
  // وضعیت صریح کلید مشتق فقط وقتی به موتور داده می‌شود که بازبینی متخصص ثبت شده باشد.
  if (derivedConfirmed) facts.keyStatus = 'derived_verified';
  const level = record?.examLevel ?? null;
  const profileVersion = buildProfileVersion({ examLevel: level, examYear: record?.examYear ?? null });
  const practice = evaluateQuestionEligibility(
    facts,
    { examLevel: level, profileVersion },
    { activity: 'practice', surface: 'server_session', now: () => '1970-01-01T00:00:00.000Z' },
  );
  const officialExam = evaluateQuestionEligibility(
    facts,
    { examLevel: level, profileVersion },
    { activity: 'official_exam', surface: 'server_session', now: () => '1970-01-01T00:00:00.000Z' },
  );
  const clientBundle = evaluateQuestionEligibility(
    facts,
    { examLevel: level, profileVersion },
    { activity: 'practice', surface: 'client_bundle', now: () => '1970-01-01T00:00:00.000Z' },
  );

  // تصمیم انتشار: همهٔ شرط‌ها باید با شاهد برآورده شوند.
  const blockers = [];
  if (!record) blockers.push('registry_missing');
  else {
    if (record.status === 'blocked' || record.status === 'unknown') blockers.push(`registry_${record.status}`);
    if (record.usagePolicy === 'none') blockers.push('usage_policy_none');
    if (record.lifecycleStatus === 'quarantined') blockers.push('content_quarantined');
    if (record.lifecycleStatus === 'revoked' || record.lifecycleStatus === 'superseded') {
      blockers.push('content_revoked');
    }
  }
  if (answerConcept === 'unknown') blockers.push('answer_key_unknown');
  if (answerConcept === 'unverified') blockers.push('answer_key_unverified');
  if (answerConcept === 'derived' && !derivedConfirmed) blockers.push('derived_key_pending_expert_review');
  if (keyIndexStatus === 'out_of_range') blockers.push('answer_key_out_of_range');
  if (issues.includes('source_confirmed_option_defect')) blockers.push('source_confirmed_option_defect');
  if (issues.includes('key_disputed')) blockers.push('key_disputed');
  if (issues.includes('official_answer_non_primary_source')) blockers.push('official_answer_non_primary_source');
  if (rightsDecision === 'blocked') blockers.push('rights_denied');
  if (rightsDecision === 'unknown') blockers.push('rights_unknown');
  if (rightsDecision === 'restricted') blockers.push('rights_restricted');
  if (rightsDecision === 'unrecognized') blockers.push('rights_status_unrecognized');
  if (rightsDecision === 'blocked_pending_legal_review') blockers.push('blocked_pending_legal_review');
  if (practice.decision !== 'allowed') {
    blockers.push(...practice.reasonCodes.map((code) => `practice_${code}`));
  }
  if (mappingIssues.includes('node_missing')) blockers.push('knowledge_node_missing');
  // ابهام یا نبود نگاشت فصل باید ready را ببندد؛ قبلاً برچسب حقوق این نقص را
  // می‌پوشاند و سؤال با نگاشت مبهم در فهرست آماده شمرده می‌شد.
  for (const issue of mappingIssues) {
    if (issue.startsWith('chapter_')) blockers.push(issue);
  }
  if (officialExam.decision !== 'allowed') {
    blockers.push(...officialExam.reasonCodes.map((code) => `official_exam_${code}`));
  }
  if (!record?.source?.reference) blockers.push('source_reference_missing');
  if (!record?.source?.locator) blockers.push('source_locator_missing');

  let releaseStatus;
  const hasHard = blockers.some(
    (code) =>
      !code.startsWith('practice_') &&
      !code.startsWith('official_exam_') &&
      code !== 'source_reference_missing' &&
      code !== 'source_locator_missing' &&
      code !== 'knowledge_node_missing' &&
      code !== 'answer_key_unverified' &&
      code !== 'derived_key_pending_expert_review' &&
      code !== 'rights_restricted' &&
      code !== 'rights_status_unrecognized' &&
      code !== 'official_answer_non_primary_source' &&
      !code.startsWith('chapter_') &&
      code !== 'blocked_pending_legal_review',
  );
  if (hasHard) releaseStatus = 'blocked';
  else if (practice.decision === 'unknown' || officialExam.decision === 'unknown') releaseStatus = 'unknown';
  else if (
    blockers.includes('blocked_pending_legal_review') ||
    blockers.includes('rights_restricted') ||
    blockers.includes('rights_status_unrecognized') ||
    blockers.includes('official_answer_non_primary_source') ||
    blockers.includes('answer_key_unverified') ||
    blockers.includes('source_reference_missing') ||
    blockers.includes('source_locator_missing') ||
    blockers.includes('knowledge_node_missing') ||
    (answerConcept !== 'official' && !derivedConfirmed) ||
    blockers.some((code) => code.startsWith('chapter_'))
  ) {
    releaseStatus = 'pending_review';
  } else releaseStatus = 'ready';

  const exception =
    releaseStatus !== 'ready' ||
    practice.decision !== 'allowed' ||
    mappingIssues.length > 0 ||
    keyIndexStatus !== 'valid' ||
    issues.length > 0;

  const row = {
    questionId,
    subject: bank?.courseSectionId ?? bank?.courseId ?? record?.courseId ?? null,
    sourceQuestionRef: record?.source?.locator ?? record?.source?.reference ?? null,
    bankQuestionRef: bank ? bank.__file : null,
    foundIn: {
      registry: Boolean(record),
      bank: bank ? bank.__file : null,
      clientKey: Boolean(clientKey),
      chapterMap: Boolean(map),
    },
    identity: record
      ? {
          status: record.status,
          usagePolicy: record.usagePolicy,
          contentOrigin: record.contentOrigin,
          examLevel: record.examLevel,
          examYear: record.examYear,
          bookletCode: record.bookletCode,
          bookletQuestionNumber: record.bookletQuestionNumber,
          recordVersion: record.recordVersion,
          metadataStatus: record.metadataStatus,
          lifecycleStatus: record.lifecycleStatus,
          reviewStatus: record.reviewStatus,
          blockReason: record.blockReason,
          ambiguityReason: record.ambiguityReason,
        }
      : null,
    source: record
      ? {
          kind: record.source?.kind ?? 'none',
          grade: record.source?.grade ?? 'none',
          hasReference: Boolean(record.source?.reference),
          hasLocator: Boolean(record.source?.locator),
        }
      : null,
    answer: {
      concept: answerConcept,
      reason: answerReason,
      expertConfirmed: derivedConfirmed,
      correctOption,
      optionCount: options ? options.length : null,
      keyIndexStatus,
      evidence: [
        ...(adjudicatedResolved || disputeResolved ? [`adjudication:${adjudication.file}#${questionId}`] : []),
        ...[...officialEvidence, ...derivedEvidence].map((entry) => entry.file),
      ],
      servedToClient: Boolean(clientKey),
      issues,
    },
    explanation: {
      score: explanation.score,
      kind: explanation.kind,
      chars: explanation.chars,
      defects: explanation.defects,
    },
    primaryStatus: classification.primaryStatus,
    statusIssues: classification.statusIssues,
    recommendedAction: classification.recommendedAction,
    mapping: {
      nodeId,
      chapterMapStatus: mapStatus,
      primaryChapterId: map?.primaryChapterId ?? null,
      bookId: map?.bookId ?? null,
      issues: mappingIssues,
    },
    rights: {
      rightsStatus,
      decision: rightsDecision,
    },
    eligibility: {
      practice: { decision: practice.decision, reasonCodes: practice.reasonCodes, warnings: practice.warnings },
      officialExam: {
        decision: officialExam.decision,
        reasonCodes: officialExam.reasonCodes,
        warnings: officialExam.warnings,
      },
      clientBundle: {
        decision: clientBundle.decision,
        reasonCodes: clientBundle.reasonCodes,
        warnings: clientBundle.warnings,
      },
    },
    releaseStatus,
    blockers: [...new Set(blockers)].sort(),
    exception,
  };
  return row;
}

const rows = sortedIds.map(auditRow);

/** ردیف صادراتی فشرده: همان واقعیت‌ها بدون تکرار کلیدهای ثابت. */
function exportRow(row) {
  return {
    questionId: row.questionId,
    present: [
      row.foundIn.registry ? 'registry' : null,
      row.foundIn.bank ? 'bank' : null,
      row.foundIn.clientKey ? 'clientKey' : null,
    ].filter(Boolean),
    record: row.identity
      ? {
          status: row.identity.status,
          usagePolicy: row.identity.usagePolicy,
          contentOrigin: row.identity.contentOrigin,
          examLevel: row.identity.examLevel,
          examYear: row.identity.examYear,
          lifecycleStatus: row.identity.lifecycleStatus,
          metadataStatus: row.identity.metadataStatus,
          reviewStatus: row.identity.reviewStatus,
          recordVersion: row.identity.recordVersion,
          blockReason: row.identity.blockReason,
        }
      : null,
    source: row.source,
    answer: {
      concept: row.answer.concept,
      reason: row.answer.reason,
      expertConfirmed: row.answer.expertConfirmed,
      correctOption: row.answer.correctOption,
      optionCount: row.answer.optionCount,
      keyIndex: row.answer.keyIndexStatus,
      served: row.answer.servedToClient,
      evidence: row.answer.evidence,
      issues: row.answer.issues,
    },
    mapping: {
      nodeId: row.mapping.nodeId,
      chapterMapStatus: row.mapping.chapterMapStatus,
      primaryChapterId: row.mapping.primaryChapterId,
      issues: row.mapping.issues,
    },
    subject: row.subject,
    explanation: {
      score: row.explanation.score,
      kind: row.explanation.kind,
      defects: row.explanation.defects,
    },
    primaryStatus: row.primaryStatus,
    recommendedAction: row.recommendedAction,
    rights: row.rights,
    eligibility: {
      practice: row.eligibility.practice.decision,
      practiceReasons: row.eligibility.practice.reasonCodes,
      officialExam: row.eligibility.officialExam.decision,
      officialExamReasons: row.eligibility.officialExam.reasonCodes,
      clientBundle: row.eligibility.clientBundle.decision,
    },
    releaseStatus: row.releaseStatus,
    blockers: row.blockers,
  };
}

const exportRows = rows.map(exportRow);

/* ------------------------------------------------------------------ summary */
const registryValidationErrors = validateCanonicalRegistry(registryFile);
// فایل استثناها عمداً تشخیص‌محور است، نه کپی ردیف کامل: هر خط فقط چیزی را
// می‌گوید که باید بررسی شود.
const exceptions = rows
  .filter((row) => row.exception)
  .map((row) => ({
    questionId: row.questionId,
    releaseStatus: row.releaseStatus,
    answerConcept: row.answer.concept,
    keyIndex: row.answer.keyIndexStatus,
    chapterMapStatus: row.mapping.chapterMapStatus,
    practice: row.eligibility.practice.decision,
    officialExam: row.eligibility.officialExam.decision,
    blockers: row.blockers,
  }));

// هر شناسه‌ای که کلید/مدخل دارد ولی سؤال/رکورد ندارد، orphan است. کلید آن با
// پیشوند `orphan:<file>:<id>` ثبت می‌شود و هرگز در رجیستری نوشته نمی‌شود.
const orphanByKey = new Map();
function addOrphan(id, source, kind) {
  if (ALL_IDS.has(id) || id.startsWith(CANARY_PREFIX)) return;
  const key = `orphan:${source}:${id}`;
  if (!orphanByKey.has(key)) orphanByKey.set(key, { key, id, source, kind });
}
for (const [id, evidence] of officialKeyById) {
  for (const entry of evidence) addOrphan(id, entry.file, 'official_key');
}
for (const [id, evidence] of derivedKeyById) {
  for (const entry of evidence) addOrphan(id, entry.file, 'derived_key');
}
for (const entry of clientEntries) {
  addOrphan(entry.id, 'apps/worker/src/data/client-bank-keys.server.ts', 'client_key');
}
const keyOrphans = [...orphanByKey.values()].sort((a, b) => a.key.localeCompare(b.key));
const canaryIds = clientEntries
  .filter((entry) => entry.id.startsWith(CANARY_PREFIX))
  .map((entry) => entry.id)
  .sort();

/* ----------------------------------------------------------- route contract */
// بُعد مسیر واقعی: وجود مسیرها و ترتیب کنترل‌های امنیتی در Worker، نه فقط شکل داده.
const workerSource = await readFile(join(root, 'apps/worker/src/index.ts'), 'utf8');
const answerRouteStart = workerSource.indexOf("app.post('/api/practice/answer'");
const answerRouteEnd = workerSource.indexOf("app.get('/api/practice/result'", answerRouteStart);
const answerRoute =
  answerRouteStart >= 0 && answerRouteEnd > answerRouteStart
    ? workerSource.slice(answerRouteStart, answerRouteEnd)
    : '';
const routeChecks = [
  {
    id: 'practice_attempts_route',
    ok: workerSource.includes("app.post('/api/practice/attempts'"),
  },
  {
    id: 'practice_attempts_eligibility',
    ok: workerSource.includes('evaluateQuestionSet(') && workerSource.includes('isCanonicalQuestionIssuable('),
  },
  {
    id: 'practice_answer_route',
    ok: workerSource.includes("app.post('/api/practice/answer'"),
  },
  {
    id: 'practice_answer_ticket_before_key',
    // دو مسیر افشا وجود دارد: replay پاسخ ثبت‌شده (بعد از findAnswerByAttempt) و
    // پاسخ تازه (بعد از مصرف بلیت). هر دو باید پیش از افشا کنترل شوند.
    ok: (() => {
      const replayCheck = answerRoute.indexOf('findAnswerByAttempt(');
      const firstDisclosure = answerRoute.indexOf('correctOption: key.correctOption');
      const ticketCheck = answerRoute.indexOf('getAttemptTicket(');
      const lastDisclosure = answerRoute.lastIndexOf('correctOption: key.correctOption');
      return (
        replayCheck >= 0 &&
        firstDisclosure > replayCheck &&
        ticketCheck >= 0 &&
        answerRoute.includes('consumedAt') &&
        lastDisclosure > ticketCheck
      );
    })(),
  },
  {
    id: 'practice_answer_atomic',
    ok: workerSource.includes('submitPracticeAnswerAtomic('),
  },
  {
    id: 'practice_result_ownership',
    ok:
      workerSource.includes("app.get('/api/practice/result'") &&
      workerSource.includes('findAnswerByAttempt('),
  },
  {
    id: 'exam_simulation_routes',
    ok: ['start', 'answer', 'submit'].every((step) =>
      workerSource.includes(`app.post('/api/exam-simulation/${step}'`),
    ),
  },
];
const failedRouteChecks = routeChecks.filter((check) => !check.ok);
const registryOnly = rows.filter((row) => row.foundIn.registry && !row.foundIn.bank).map((row) => row.questionId);
const bankOnly = rows.filter((row) => row.foundIn.bank && !row.foundIn.registry).map((row) => row.questionId);

const gateDefs = [
  {
    id: 'G1_registry_integrity',
    label: 'ساختار و یگانگی رجیستری canonical',
    measured: registryValidationErrors.length + duplicateValues(registry.map((r) => r.questionId)).length,
    threshold: 0,
    unit: 'خطا',
    status: registryValidationErrors.length === 0 && duplicateValues(registry.map((r) => r.questionId)).length === 0
      ? 'pass'
      : 'fail',
    query: 'validateCanonicalRegistry(registry) + duplicate questionId check',
  },
  {
    id: 'G2_registry_coverage',
    label: 'هر سؤال بانک دارای رکورد canonical',
    measured: bankOnly.length,
    threshold: 0,
    unit: 'سؤال بدون رکورد',
    status: bankOnly.length === 0 ? 'pass' : 'fail',
    query: 'content/questions/*.json ids − canonical registry ids',
  },
  {
    id: 'G3_answer_key_integrity',
    label: 'کلید با شاهد و اندیس معتبر',
    measured: rows.filter(
      (row) =>
        row.answer.keyIndexStatus !== 'valid' ||
        row.answer.concept === 'unknown' ||
        row.answer.issues.includes('official_key_conflict') ||
        row.answer.issues.includes('official_vs_bank_conflict') ||
        row.answer.issues.includes('source_confirmed_option_defect') ||
        row.answer.issues.includes('key_disputed'),
    ).length,
    threshold: 0,
    unit: 'سؤال',
    status: rows.some(
      (row) =>
        row.answer.keyIndexStatus !== 'valid' ||
        row.answer.issues.includes('official_key_conflict') ||
        row.answer.issues.includes('official_vs_bank_conflict') ||
        row.answer.issues.includes('source_confirmed_option_defect') ||
        row.answer.issues.includes('key_disputed'),
    )
      ? 'fail'
      : 'pass',
    query: 'keyIndexStatus + answer.issues over all rows',
  },
  {
    id: 'G4_rights',
    label: 'حقوق انتشار تأییدشده',
    measured: rows.filter((row) => row.rights.decision !== 'cleared').length,
    threshold: 0,
    unit: 'سؤال بدون حقوق روشن',
    status: rows.some((row) => row.rights.decision === 'blocked') ? 'fail' : 'blocked_pending_legal_review',
    query: 'rightsStatus from canonical records',
  },
  {
    id: 'G5_mapping',
    label: 'نگاشت درس/فصل تأییدشده',
    measured: rows.filter((row) => row.mapping.issues.length > 0).length,
    threshold: 0,
    unit: 'سؤال بدون نگاشت کامل',
    status: rows.some((row) => row.mapping.issues.length > 0) ? 'fail' : 'pass',
    query: 'nodeId + QUESTION-CHAPTER-MAP.mappingStatus',
  },
  {
    id: 'G6_practice_serving',
    label: 'صلاحیت واقعی برای سرو تمرین',
    measured: rows.filter((row) => row.eligibility.practice.decision !== 'allowed').length,
    threshold: 0,
    unit: 'سؤال غیرقابل‌سرو',
    status: rows.some((row) => row.eligibility.practice.decision !== 'allowed') ? 'fail' : 'pass',
    query: 'evaluateQuestionEligibility(activity=practice, surface=server_session)',
  },
  {
    id: 'G7_exam_serving',
    label: 'صلاحیت واقعی برای آزمون رسمی',
    measured: rows.filter((row) => row.eligibility.officialExam.decision !== 'allowed').length,
    threshold: 0,
    unit: 'سؤال غیرقابل‌سرو',
    status: rows.some((row) => row.eligibility.officialExam.decision !== 'allowed') ? 'fail' : 'pass',
    query: 'evaluateQuestionEligibility(activity=official_exam, surface=server_session)',
  },
  {
    id: 'G9_route_contract',
    label: 'قرارداد مسیر واقعی تمرین و شبیه‌سازی',
    measured: failedRouteChecks.length,
    threshold: 0,
    unit: 'کنترل ناموفق',
    status: failedRouteChecks.length === 0 ? 'pass' : 'fail',
    query: 'static route and security-order checks over apps/worker/src/index.ts',
  },
  {
    id: 'G8_client_bundle',
    label: 'عدم افشای سؤال دارای حقوق نامعلوم در باندل کلاینت',
    measured: rows.filter((row) => row.eligibility.clientBundle.decision !== 'allowed' && row.answer.servedToClient)
      .length,
    threshold: 0,
    unit: 'سؤال',
    status: rows.some(
      (row) => row.eligibility.clientBundle.decision !== 'allowed' && row.answer.servedToClient,
    )
      ? 'fail'
      : 'pass',
    query: 'clientKey presence × evaluateQuestionEligibility(surface=client_bundle)',
  },
];

gateDefs.sort((a, b) => a.id.localeCompare(b.id));

const releaseDecision = gateDefs.some((gate) => gate.status === 'fail')
  ? 'blocked'
  : gateDefs.some((gate) => gate.status !== 'pass')
    ? 'blocked_pending_review'
    : 'releasable';

/* ------------------------------- answer & explanation classification views */
// شمارش وضعیت اصلی: یک سؤال با چند issue فقط یک بار در این شمارش می‌آید.
const statusCounts = Object.fromEntries(PRIMARY_STATUSES.map((status) => [status, 0]));
statusCounts[UNMEASURABLE_STATUS] = 0;
statusCounts[PRACTICE_AUTHORED_STATUS] = 0;
for (const row of rows) statusCounts[row.primaryStatus] = (statusCounts[row.primaryStatus] ?? 0) + 1;

const levelStatusCounts = {};
for (const level of ['master', 'doctorate', 'unknown']) {
  levelStatusCounts[level] = Object.fromEntries(PRIMARY_STATUSES.map((status) => [status, 0]));
  levelStatusCounts[level][UNMEASURABLE_STATUS] = 0;
  levelStatusCounts[level][PRACTICE_AUTHORED_STATUS] = 0;
}
for (const row of rows) {
  const level = row.identity?.examLevel ?? 'unknown';
  const bucket = levelStatusCounts[level] ?? levelStatusCounts.unknown;
  bucket[row.primaryStatus] = (bucket[row.primaryStatus] ?? 0) + 1;
}

const yearStatusCounts = {};
for (const row of rows) {
  const year = String(row.identity?.examYear ?? 'unknown');
  yearStatusCounts[year] ??= { total: 0 };
  yearStatusCounts[year].total += 1;
  yearStatusCounts[year][row.primaryStatus] = (yearStatusCounts[year][row.primaryStatus] ?? 0) + 1;
}

const rubricCounts = { 0: 0, 1: 0, 2: 0, 3: 0, unscored: 0 };
for (const row of rows) {
  const score = row.explanation.score;
  if (score === null) rubricCounts.unscored += 1;
  else rubricCounts[score] = (rubricCounts[score] ?? 0) + 1;
}

const explanationKindCounts = countBy(rows, (row) => row.explanation.kind);
const explanationDefectCounts = (() => {
  const counts = {};
  for (const row of rows) {
    for (const defect of row.explanation.defects) counts[defect] = (counts[defect] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]));
})();
const statusIssueCounts = (() => {
  const counts = {};
  for (const row of rows) {
    for (const issue of row.statusIssues) counts[issue] = (counts[issue] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]));
})();

const measuredQuestionCount = rows.length - statusCounts[UNMEASURABLE_STATUS];
const examQuestionCount = measuredQuestionCount - statusCounts[PRACTICE_AUTHORED_STATUS];
const listOf = (status) => rows.filter((row) => row.primaryStatus === status).map((row) => row.questionId);
const statusLists = Object.fromEntries(PRIMARY_STATUSES.map((status) => [status, listOf(status)]));
statusLists[UNMEASURABLE_STATUS] = listOf(UNMEASURABLE_STATUS);
statusLists[PRACTICE_AUTHORED_STATUS] = listOf(PRACTICE_AUTHORED_STATUS);

const answerAndExplanation = {
  rubricVersion: RUBRIC_VERSION,
  rubricNote:
    'صفحهٔ ساختاری ۰–۳؛ امتیاز ۴ عمداً خودکار داده نمی‌شود و ۳ یعنی ساختار کافی با بازبینی معنایی باز.',
  auditedQuestions: rows.length,
  measuredQuestions: measuredQuestionCount,
  examQuestions: examQuestionCount,
  healthyQuestions: statusCounts.complete,
  problemQuestions: rows.length - statusCounts.complete - statusCounts[PRACTICE_AUTHORED_STATUS],
  unmeasurableQuestions: statusCounts[UNMEASURABLE_STATUS],
  practiceAuthoredQuestions: statusCounts[PRACTICE_AUTHORED_STATUS],
  statusCounts,
  rubricCounts,
  explanationKindCounts,
  explanationDefectCounts,
  statusIssueCounts,
  byLevel: levelStatusCounts,
  byYear: yearStatusCounts,
};

const summary = {
  schema: 'question-readiness-audit-v1',
  source: 'scripts/audit/question-readiness.mjs',
  generatedAt: registryFile.generatedAt ?? null,
  inputs: {
    registry: {
      path: 'apps/worker/src/data/canonical-question-registry.json',
      total: registry.length,
      schema: registryFile.schema ?? null,
    },
    bank: { files: bankFiles, total: bankQuestions.length, uniqueIds: bankById.size },
    clientKeyRegistry: {
      path: 'apps/worker/src/data/client-bank-keys.server.ts',
      entries: clientEntries.length,
      uniqueIds: clientKeyById.size,
    },
    keyFiles: keyFileSummary,
    chapterMap: {
      path: 'docs/content-coverage/QUESTION-CHAPTER-MAP.json',
      total: mapRows.length,
      byStatus: countBy(mapRows, (row) => row.mappingStatus),
    },
  },
  totals: {
    auditedQuestions: rows.length,
    registry: registry.length,
    bank: bankById.size,
    clientKeys: clientKeyById.size,
    registryOnly: registryOnly.length,
    bankOnly: bankOnly.length,
    keyOrphans: keyOrphans.length,
    canaries: canaryIds.length,
    exceptions: exceptions.length,
  },
  answerConcepts: countBy(rows, (row) => row.answer.concept),
  derivedKeyReview: {
    confirmed: rows.filter((row) => row.answer.concept === 'derived' && row.answer.expertConfirmed).length,
    pending: rows.filter((row) => row.answer.concept === 'derived' && !row.answer.expertConfirmed).length,
  },
  releaseStatus: countBy(rows, (row) => row.releaseStatus),
  keyIndexStatus: countBy(rows, (row) => row.answer.keyIndexStatus),
  rights: countBy(rows, (row) => row.rights.decision),
  rightsStatus: countBy(rows, (row) => row.rights.rightsStatus),
  eligibility: {
    practice: countBy(rows, (row) => row.eligibility.practice.decision),
    officialExam: countBy(rows, (row) => row.eligibility.officialExam.decision),
    clientBundle: countBy(rows, (row) => row.eligibility.clientBundle.decision),
  },
  practiceExclusionReasons: (() => {
    const counts = {};
    for (const row of rows) {
      for (const code of row.eligibility.practice.reasonCodes) counts[code] = (counts[code] ?? 0) + 1;
    }
    return counts;
  })(),
  examExclusionReasons: (() => {
    const counts = {};
    for (const row of rows) {
      for (const code of row.eligibility.officialExam.reasonCodes) counts[code] = (counts[code] ?? 0) + 1;
    }
    return counts;
  })(),
  blockers: (() => {
    const counts = {};
    for (const row of rows) for (const code of row.blockers) counts[code] = (counts[code] ?? 0) + 1;
    return Object.fromEntries(Object.entries(counts).sort((a, b) => b[1] - a[1]));
  })(),
  keyDebt: {
    baselineTotal: debtIds.length,
    open: debtIds.filter((id) => !officialKeyById.has(id) && !derivedKeyById.has(id)).length,
    openWithoutQuestion: debtIds.filter(
      (id) => !officialKeyById.has(id) && !derivedKeyById.has(id) && !ALL_IDS.has(id),
    ).length,
    openWithoutRegistry: debtIds.filter(
      (id) => !officialKeyById.has(id) && !derivedKeyById.has(id) && !registryIds.has(id),
    ).length,
    orphansOutsideQuestionGrain: keyOrphans.length,
  },
  rightsVocabulary: {
    contract: QUESTION_RIGHTS_STATUSES,
    observed: [...new Set(registry.map((record) => record.rightsStatus))].sort(),
    unrecognized: [...new Set(registry.map((record) => record.rightsStatus))].filter(
      (value) =>
        value !== null &&
        !QUESTION_RIGHTS_STATUSES.includes(value) &&
        !['pending_review', 'denied', 'public_domain'].includes(value),
    ),
  },
  routes: {
    checks: routeChecks,
    failed: failedRouteChecks.map((check) => check.id),
  },
  orphans: {
    total: keyOrphans.length,
    bySource: countBy(keyOrphans, (entry) => entry.source),
    entries: keyOrphans,
    canaryIds,
  },
  answerAndExplanation,
  releaseGate: {
    decision: releaseDecision,
    gates: gateDefs,
  },
  samples: {
    bankOnly: bankOnly.slice(0, 20),
    registryOnly: registryOnly.slice(0, 20),
    keyOrphans: keyOrphans.slice(0, 20).map((entry) => entry.key),
    blocked: rows.filter((row) => row.releaseStatus === 'blocked').slice(0, 20).map((row) => row.questionId),
  },
};

/* ------------------------------------------------------------ hard failures */
const hardFailures = [];
if (registryValidationErrors.length > 0) {
  hardFailures.push(`canonical registry validation errors: ${registryValidationErrors.length}`);
  for (const error of registryValidationErrors.slice(0, 10)) hardFailures.push(`  ${error}`);
}
const dupRegistryIds = duplicateValues(registry.map((record) => record.questionId));
if (dupRegistryIds.length > 0) hardFailures.push(`canonical registry duplicate ids: ${dupRegistryIds.length}`);
if (duplicateBankIds.length > 0) hardFailures.push(`bank duplicate ids: ${duplicateBankIds.length}`);
if (summary.rightsVocabulary.unrecognized.length > 0) {
  hardFailures.push(`unrecognized rightsStatus values: ${summary.rightsVocabulary.unrecognized.join(', ')}`);
}
for (const check of failedRouteChecks) hardFailures.push(`route contract check failed: ${check.id}`);
for (const row of rows) {
  if (row.answer.keyIndexStatus === 'out_of_range') {
    hardFailures.push(`answer key out of range: ${row.questionId}`);
  }
  if (row.answer.issues.includes('official_key_conflict')) {
    hardFailures.push(`conflicting official key evidence: ${row.questionId}`);
  }
  if (row.answer.issues.includes('source_confirmed_option_defect')) {
    hardFailures.push(`source-confirmed option defect: ${row.questionId}`);
  }
  if (row.answer.servedToClient && row.answer.concept === 'unknown') {
    hardFailures.push(`served key without any evidence: ${row.questionId}`);
  }
}

/* ------------------------- unanswered & explanation audit (mission scope) */
// این خروجی فقط سؤال‌های مسئله‌دار را نگه می‌دارد؛ فهرست سؤال‌های سالم تولید نمی‌شود و
// تعدادشان فقط به‌صورت یک عدد تجمیعی (`healthyQuestions`) گزارش می‌شود.
const missionRow = (row) => ({
  questionId: row.questionId,
  degreeLevel: row.identity?.examLevel ?? null,
  examYear: row.identity?.examYear ?? null,
  examCode: row.identity?.bookletCode ?? null,
  bookletId: row.identity?.bookletCode ?? null,
  questionNumber: row.identity?.bookletQuestionNumber ?? null,
  subject: row.subject,
  primaryStatus: row.primaryStatus,
  issues: row.statusIssues,
  storedAnswer: row.answer.correctOption,
  answerConcept: row.answer.concept,
  answerSources: row.answer.evidence,
  keyIndexStatus: row.answer.keyIndexStatus,
  explanationScore: row.explanation.score,
  explanationKind: row.explanation.kind,
  explanationDefects: row.explanation.defects,
  sourceQuestionRef: row.sourceQuestionRef,
  bankQuestionRef: row.bankQuestionRef,
  recommendedAction: row.recommendedAction,
});

const missionRows = rows
  .filter((row) => row.primaryStatus !== 'complete' && row.primaryStatus !== PRACTICE_AUTHORED_STATUS)
  .map(missionRow)
  .sort((a, b) => a.primaryStatus.localeCompare(b.primaryStatus) || a.questionId.localeCompare(b.questionId));

const missionDoc = {
  schema: 'unanswered-and-explanation-audit-v1',
  rubricVersion: RUBRIC_VERSION,
  source: 'scripts/audit/question-readiness.mjs',
  generatedAt: summary.generatedAt,
  policy:
    'هر سؤال یک وضعیت اصلی دارد؛ issueها جدا ثبت شده‌اند. وضعیت حقوق انتشار با وضعیت صحت علمی مخلوط نشده است.',
  scope: {
    auditedQuestions: rows.length,
    measuredQuestions: measuredQuestionCount,
    examQuestions: examQuestionCount,
    practiceAuthoredQuestions: statusCounts[PRACTICE_AUTHORED_STATUS],
    unmeasurableQuestions: statusCounts[UNMEASURABLE_STATUS],
    healthyQuestions: statusCounts.complete,
    problemQuestions: missionRows.length,
  },
  statusCounts,
  rubricCounts,
  explanationKindCounts,
  explanationDefectCounts,
  statusIssueCounts,
  byLevel: levelStatusCounts,
  byYear: yearStatusCounts,
  lists: statusLists,
  rows: missionRows,
};

const missionSummary = {
  schema: 'unanswered-and-explanation-summary-v1',
  rubricVersion: RUBRIC_VERSION,
  source: 'scripts/audit/question-readiness.mjs',
  generatedAt: summary.generatedAt,
  scope: missionDoc.scope,
  statusCounts,
  rubricCounts,
  explanationKindCounts,
  explanationDefectCounts,
  statusIssueCounts,
  byLevel: levelStatusCounts,
  listFiles: {
    rows: 'content/audit/unanswered-and-explanation-audit.json',
    exceptions: 'content/audit/unanswered-and-explanation-exceptions.jsonl',
  },
};

/* -------------------------------------------------------------------- write */
const fullDoc = {
  schema: 'question-readiness-rows-v1',
  generatedAt: summary.generatedAt,
  rows: exportRows,
  orphanKeys: keyOrphans,
};

if (mode === 'print') {
  console.log(stableJson(summary));
} else {
  const outDir = join(root, OUT_DIR);
  await mkdir(outDir, { recursive: true });
  const exceptionsJsonl =
    exceptions.map((row) => JSON.stringify(deepSort(row))).join('\n') + (exceptions.length ? '\n' : '');
  const missionExceptionsJsonl =
    missionRows.map((row) => JSON.stringify(deepSort(row))).join('\n') +
    (missionRows.length ? '\n' : '');
  const outputs = [
    [OUT_FULL, stableJson(fullDoc)],
    [OUT_SUMMARY, stableJson(summary)],
    [OUT_EXCEPTIONS, exceptionsJsonl],
    [OUT_MISSION_FULL, stableJson(missionDoc)],
    [OUT_MISSION_SUMMARY, stableJson(missionSummary)],
    [OUT_MISSION_EXCEPTIONS, missionExceptionsJsonl],
  ];
  if (mode === 'check') {
    for (const [rel, expected] of outputs) {
      const actual = await readFile(join(root, rel), 'utf8').catch(() => null);
      if (actual === null) hardFailures.push(`missing generated file: ${rel} (run --write)`);
      else if (actual !== expected) hardFailures.push(`drift: ${rel} differs from a fresh run`);
    }
  } else {
    for (const [rel, content] of outputs) await writeFile(join(root, rel), content, 'utf8');
    console.log(
      `wrote ${OUT_FULL}, ${OUT_SUMMARY}, ${OUT_EXCEPTIONS}, ${OUT_MISSION_FULL}, ${OUT_MISSION_SUMMARY}, ${OUT_MISSION_EXCEPTIONS}`,
    );
  }
  console.log(
    'summary',
    JSON.stringify(
      {
        auditedQuestions: summary.totals.auditedQuestions,
        answerConcepts: summary.answerConcepts,
        releaseStatus: summary.releaseStatus,
        registryOnly: summary.totals.registryOnly,
        bankOnly: summary.totals.bankOnly,
        keyDebtOpen: summary.keyDebt.open,
        releaseDecision: summary.releaseGate.decision,
      },
      null,
      2,
    ),
  );
}

for (const gate of gateDefs) {
  if (gate.status !== 'pass') console.error(`GATE ${gate.id}: ${gate.status} — ${gate.measured} ${gate.unit}`);
}
for (const failure of hardFailures) console.error(`FAIL ${failure}`);
if (hardFailures.length > 0) process.exitCode = 1;
