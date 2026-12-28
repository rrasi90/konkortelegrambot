/**
 * ابزار اجرای پلن راستی‌آزمایی ۵٬۱۱۸ پاسخ موقت (`provisional`).
 *
 * مرجع پلن: docs/pipeline/PLAN_VERIFY_5118_PROVISIONAL_KEYS_FA.md
 *
 * چرا لازم است: استخراج بستهٔ ۲۰سؤالی، اعتبارسنجی گام ۶ و گزارش پیشرفت
 * باید در ۲۵۶ بسته بدون تکرار خطا انجام شود. این فایل همان منطق را در
 * یک جای قابل‌تست نگه می‌دارد و خروجی بسته‌ها را فقط در مسیر رسمی
 * `content/exam-key-evidence/provisional-dual-source/` می‌نویسد/می‌خواند.
 *
 * اجرا:
 *   node scripts/content/provisional-dual-source.mjs extract <section> <batch>
 *   node scripts/content/provisional-dual-source.mjs validate <file-or-section> [batch]
 *   node scripts/content/provisional-dual-source.mjs progress
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAGING = 'content/exam-import-staging/all-courses-20261224';
const OUTPUT_BASE = 'content/exam-key-evidence/provisional-dual-source';
const WORK_BASE = '.ael-work/provisional-dual-source';
const BATCH_SIZE = 20;
const LOCKED_IDS = new Set([
  'q.phd2170.1397.134E.7',
  'q.phd2170.1400.333A.21',
  'q.phd2170.1400.333A.24',
  'q.phd2170.1405.623A.23',
]);
const VALID_STATUSES = new Set([
  'derived_verified',
  'derived_needs_review',
  'unresolved_after_research',
  'no_correct_option',
  'multi_answer',
]);

const abs = (rel) => join(root, rel);
const readJson = (rel) => JSON.parse(readFileSync(abs(rel), 'utf8'));
const readJsonl = (rel) =>
  readFileSync(abs(rel), 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));

/** نقشهٔ question_id -> course_id از occurrences.jsonl */
function loadQuestionCourseMap() {
  const map = new Map();
  for (const o of readJsonl(`${STAGING}/stage1/occurrences.jsonl`)) {
    const qid = o.canonical_question_id || o.question_id;
    if (qid && o.course_id) map.set(qid, o.course_id);
  }
  return map;
}

/** نقشهٔ question_id -> { questionText, options } از بانک سؤالات */
function loadQuestionBank() {
  const map = new Map();
  for (const f of ['bank-official_traced_arshad.json', 'bank-official_traced_phd.json']) {
    const d = readJson(`content/questions/${f}`);
    const arr = Array.isArray(d) ? d : d.questions || d.items || [];
    for (const q of arr) {
      if (q.id) map.set(q.id, { questionText: q.questionText, options: q.options || [] });
    }
  }
  return map;
}

/** هم‌پوشانی با دسته‌های استنتاج قبلی (blind-derivation) */
function loadPriorDerivations() {
  const prior = new Map();
  const base = abs('content/exam-key-evidence/blind-derivation');
  if (!existsSync(base)) return prior;
  for (const dir of readdirSync(base)) {
    const f = join(base, dir, 'derived-keys.json');
    if (!existsSync(f)) continue;
    const d = JSON.parse(readFileSync(f, 'utf8'));
    for (const k of d.keys || []) {
      prior.set(k.question_id, {
        batch: dir,
        status: k.adjudication_status,
        answer: k.answer,
      });
    }
  }
  return prior;
}

/** همهٔ ردیف‌های provisional به ترتیب فایل، همراه با بخش و متن سؤال */
function loadProvisionalRows() {
  const qToCourse = loadQuestionCourseMap();
  const qBank = loadQuestionBank();
  const prior = loadPriorDerivations();
  const rows = [];
  for (const r of readJsonl(`${STAGING}/stage2/explanations.jsonl`)) {
    if (r.adjudication_status !== 'provisional') continue;
    const courseId = qToCourse.get(r.question_id) || '';
    const section = courseId.replace(/^course\./, '');
    const b = qBank.get(r.question_id);
    rows.push({
      question_id: r.question_id,
      course_id: courseId,
      section_id: section,
      candidate_option_1based: r.final_answer?.option_id ?? null,
      questionText: b?.questionText || '',
      options: b?.options || [],
      short_rationale: r.short_rationale || '',
      has_text: Boolean(b?.questionText),
      already_in_prior_derivation: prior.get(r.question_id) || null,
    });
  }
  return rows;
}

function batchFileName(section, batch) {
  return `${section}/batch-${String(batch).padStart(2, '0')}.json`;
}

function extract(section, batch) {
  const rows = loadProvisionalRows();
  const inSection = rows.filter((r) => r.section_id === section);
  if (!inSection.length) {
    console.error(`FAIL: section "${section}" در میان پاسخ‌های موقت پیدا نشد.`);
    process.exit(1);
  }
  const batches = Math.ceil(inSection.length / BATCH_SIZE);
  if (!Number.isInteger(batch) || batch < 1 || batch > batches) {
    console.error(`FAIL: batch باید بین 1 و ${batches} باشد.`);
    process.exit(1);
  }
  const slice = inSection.slice((batch - 1) * BATCH_SIZE, batch * BATCH_SIZE);
  const outDir = abs(WORK_BASE);
  mkdirSync(outDir, { recursive: true });
  const out = join(outDir, `${section}-batch-${String(batch).padStart(2, '0')}.json`);
  const payload = {
    section,
    batch,
    total_in_section: inSection.length,
    total_batches_in_section: batches,
    missing_text: inSection.filter((r) => !r.has_text).length,
    prior_overlaps_in_batch: slice.filter((r) => r.already_in_prior_derivation).length,
    count: slice.length,
    items: slice,
  };
  writeFileSync(out, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `OK ${out} count=${slice.length} of ${inSection.length} batches=${batches} missing_text=${payload.missing_text} prior_overlaps=${payload.prior_overlaps_in_batch}`,
  );
}

/** اعتبارسنجی بستهٔ خروجی گام ۵/۶ (قالب و خط قرمزها) */
function validateFile(filePath) {
  const errs = [];
  const absPath = filePath.match(/^[a-zA-Z]:[\\/]|^\//) ? filePath : abs(filePath);
  if (!existsSync(absPath)) {
    return { errs: [`MISSING_FILE: ${filePath}`], stats: {}, count: 0 };
  }
  let d;
  try {
    d = JSON.parse(readFileSync(absPath, 'utf8'));
  } catch (e) {
    return { errs: [`BAD_JSON: ${e.message}`], stats: {}, count: 0 };
  }
  if (d.policy !== 'dual_source_derived_not_official') {
    errs.push(`BAD_POLICY: ${String(d.policy)}`);
  }
  if (!d.section_id) errs.push('MISSING_SECTION_ID');
  if (!Number.isInteger(d.batch)) errs.push('MISSING_BATCH');
  if (!Array.isArray(d.entries) || !d.entries.length) {
    return { errs: [...errs, 'EMPTY_ENTRIES'], stats: {}, count: 0 };
  }

  // انتظار: بسته دقیقاً همان سؤال‌های برش درس/شماره باشد
  let expected = null;
  if (d.section_id && Number.isInteger(d.batch)) {
    const rows = loadProvisionalRows().filter((r) => r.section_id === d.section_id);
    expected = new Set(rows.slice((d.batch - 1) * BATCH_SIZE, d.batch * BATCH_SIZE).map((r) => r.question_id));
  }

  const seen = new Set();
  for (const e of d.entries) {
    const id = e.question_id;
    if (!id || typeof id !== 'string') {
      errs.push('MISSING_QUESTION_ID');
      continue;
    }
    if (seen.has(id)) errs.push(`DUPLICATE_ID: ${id}`);
    seen.add(id);
    if (expected && !expected.has(id)) errs.push(`NOT_IN_BATCH: ${id}`);
    if (LOCKED_IDS.has(id)) errs.push(`LOCKED_ID: ${id}`);
    if (e.adjudication_status === 'official' || e.adjudication_status === 'official_key') {
      errs.push(`FORBIDDEN_OFFICIAL: ${id}`);
    }
    if (!VALID_STATUSES.has(e.adjudication_status)) {
      errs.push(`BAD_STATUS: ${id} ${String(e.adjudication_status)}`);
    }
    if (!e.rationale_fa || String(e.rationale_fa).trim().length < 15) {
      errs.push(`SHORT_RATIONALE: ${id}`);
    }
    if (e.adjudication_status === 'derived_verified') {
      const sources = Array.isArray(e.sources) ? e.sources : [];
      const domains = new Set(sources.map((s) => String(s.domain || '').toLowerCase()).filter(Boolean));
      const externalDomains = new Set([...domains].filter((x) => x !== 'local.repo'));
      if (domains.size < 2) errs.push(`NEEDS_2_INDEPENDENT_DOMAINS: ${id}`);
      if (externalDomains.size < 1) errs.push(`NEEDS_WEB_OR_PRIMARY_SOURCE: ${id}`);
      for (const s of sources) {
        if (!s.url || !/^https?:\/\//.test(String(s.url))) {
          errs.push(`BAD_URL: ${id} ${String(s.url)}`);
        }
      }
      if (![1, 2, 3, 4].includes(e.derived_option_1based)) {
        errs.push(`BAD_OPTION: ${id} ${String(e.derived_option_1based)}`);
      }
    }
  }
  if (expected) {
    if (seen.size !== expected.size) {
      errs.push(`INCOMPLETE_BATCH: got ${seen.size}, expected ${expected.size}`);
    }
    for (const id of expected) if (!seen.has(id)) errs.push(`MISSING_ENTRY: ${id}`);
  }

  const stats = {};
  for (const e of d.entries) stats[e.adjudication_status] = (stats[e.adjudication_status] || 0) + 1;
  return { errs, stats, count: d.entries.length };
}

function fmtStats(stats) {
  return Object.entries(stats)
    .map(([k, v]) => `${k}=${v}`)
    .join(' ');
}

function validateCommand(target, batchArg) {
  let files = [];
  if (/\.json$/i.test(target)) {
    files = [target];
  } else {
    const rows = loadProvisionalRows().filter((r) => r.section_id === target);
    if (!rows.length) {
      console.error(`FAIL: section "${target}" پیدا نشد.`);
      process.exit(1);
    }
    const batches = Math.ceil(rows.length / BATCH_SIZE);
    if (batchArg) files = [join(OUTPUT_BASE, batchFileName(target, Number(batchArg)))];
    else files = Array.from({ length: batches }, (_, i) => join(OUTPUT_BASE, batchFileName(target, i + 1)));
  }
  let failed = false;
  let totalEntries = 0;
  for (const f of files) {
    const res = validateFile(f);
    if (!existsSync(f.match(/^[a-zA-Z]:[\\/]|^\//) ? f : abs(f))) {
      console.log(`PENDING ${f}`);
      continue;
    }
    if (res.errs.length) {
      failed = true;
      console.error(`FAIL ${f} ${JSON.stringify(res.errs)}`);
    } else {
      totalEntries += res.count;
      console.log(`OK ${f} entries=${res.count} ${fmtStats(res.stats)}`);
    }
  }
  if (failed) process.exit(1);
  if (files.length === 1 && totalEntries === 0) process.exit(1);
}

function progress() {
  const rows = loadProvisionalRows();
  const inSection = new Map();
  for (const r of rows) {
    inSection.set(r.section_id, (inSection.get(r.section_id) || 0) + 1);
  }
  const sections = [...inSection.entries()].sort((a, b) => b[1] - a[1]);
  let doneTotal = 0;
  let expectedTotal = 0;
  console.log('section,total,batches_done,batches_total,entries_done,remaining');
  for (const [section, total] of sections) {
    const batches = Math.ceil(total / BATCH_SIZE);
    let batchesDone = 0;
    let entriesDone = 0;
    for (let b = 1; b <= batches; b += 1) {
      const rel = join(OUTPUT_BASE, batchFileName(section, b));
      if (!existsSync(abs(rel))) continue;
      const res = validateFile(rel);
      if (res.errs.length) continue;
      batchesDone += 1;
      entriesDone += res.count;
    }
    expectedTotal += total;
    doneTotal += entriesDone;
    console.log(`${section},${total},${batchesDone},${batches},${entriesDone},${total - entriesDone}`);
  }
  console.log(`TOTAL,${expectedTotal},,,${doneTotal},${expectedTotal - doneTotal}`);
}

const [command, a1, a2] = process.argv.slice(2);
if (command === 'extract') {
  if (!a1) {
    console.error('استفاده: extract <section> <batch>');
    process.exit(1);
  }
  extract(a1, Number(a2 || 1));
} else if (command === 'validate') {
  if (!a1) {
    console.error('استفاده: validate <file-or-section> [batch]');
    process.exit(1);
  }
  validateCommand(a1, a2);
} else if (command === 'progress') {
  progress();
} else {
  console.error('دستور نامعتبر. یکی از extract | validate | progress را بدهید.');
  process.exit(1);
}
