#!/usr/bin/env node
// Builds the ADDITIVE all-courses staging outputs (stages 1, 2, 3) of the AEL
// 4-stage content pipeline for every exam section in the official-traced banks.
//
// - Includes only genuine exam occurrences: integer bookletQuestionNumber and
//   non-null courseSectionId (6319 rows). Excluded rows are documented in
//   stage1/excluded-questions.json.
// - Uses the deterministic taxonomy v2 in ./data/all-courses-taxonomy.mjs
//   (20 sections, 131 topics). The v1 rollback module stays next to it as
//   all-courses-taxonomy-v1.mjs.
// - Writes assignment_confidence per question-topic row and an additive
//   low-confidence review queue (confidence < 0.7).
// - Stage 2 is honest about keys: official only for official_key_cited_in_reference
//   + valid draft whose parts.validity is official + bank key + draft agreement.
//   Everything else is provisional/derived/unresolved per the documented policy.
// - Stage 3 emits DRAFT story candidates per topic using real staged ids.
// - Stage 4 (audio) stays deferred_by_owner.
//
// Locked AEL Pack members, engine/data/API/auth/storage are never touched.
// Usage: node --import tsx scripts/content/build-all-courses-pipeline-staging.mjs [--root <dir>]

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  COURSE_META,
  TOPICS_BY_COURSE,
  TAXONOMY_VERSION,
  FLASHCARD_NODE_TOPIC,
  classifyQuestion,
  LOW_CONFIDENCE_THRESHOLD,
  ASSIGNMENT_CONFIDENCE_POLICY,
  PEDAGOGICAL_EXCEPTIONS,
} from './data/all-courses-taxonomy.mjs';
import { FLASHCARDS } from '../../src/data/flashcards.ts';
import { TOPIC_FLASHCARDS } from './data/all-courses-topic-flashcards.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
export const STAGING_REL = 'content/exam-import-staging/all-courses-20261224';
export const GENERATED_BY = 'scripts/content/build-all-courses-pipeline-staging.mjs';
const STAGING_VERSION = 'all-courses-staging-20261224';

const EXPECTED_INCLUDED = 6319;
const EXPECTED_EXCLUDED = 305;
const EXPECTED_OFFICIAL = 709;
const EXPECTED_UNRESOLVED = 17;
const ASSIGNMENT_METHOD = 'deterministic_all_courses_taxonomy';
const DUPLICATE_POLICY = 'preserve_exact_word_options_no_auto_edit';

// Rows in the owner's fastfix batch that are not applied until the owner decides.
const OWNER_ESCALATED_IDS = [
  'q.phd2169.1400.332A.2',
  'q.phd2169.1401.132F.39',
  'q.phd2169.1401.132F.73',
];
const OWNER_ESCALATION_DIR = 'exp-2026-12-19-fastfix-reuse-01a';
// Four rows whose escalation is closed by audit_complete (not restored to drafts).
const CLOSED_ESCALATED_IDS = ['q.k1391.244', 'q.k1392.258', 'q.k1393.120', 'q.k1394.76'];
// Expected no-draft, no-bank-key rows (missing explanation).
const MISSING_EXPLANATION_IDS = [
  'q.k1400.288',
  'q.phd2162.1404.950A.5',
  'q.phd2162.1404.950A.6',
  'q.phd2162.1404.950A.10',
  'q.phd2162.1404.950A.17',
  'q.phd2162.1404.950A.20',
];

const NEGATIVE_STATUSES = new Set(['no_correct_option', 'unresolved_after_research', 'multi_answer']);
const DERIVED_STATUSES = new Set(['derived_verified', 'derived_needs_review']);
const CORRUPT_RE = /\?{4,}/;

// Expected open explanation source gaps after Action 5 Part A converted the
// 20 bank-prose rows whose prose agreed with the bank key and question shape.
const EXPECTED_SOURCE_GAPS = 694;
const EXPECTED_SOURCE_GAP_KEY_ONLY = 652;
const EXPECTED_SOURCE_GAP_CORRUPT = 27;
const EXPECTED_SOURCE_GAP_CONFLICT = 15;

// The 15 bank-prose template rows whose prose conflicts with the question or
// key, uses a missing figure, or is unrelated; each stays open for human review.
const BANK_PROSE_ESCALATIONS = new Map([
  ['q.k1391.60', {
    detail_code: 'key_conflict_and_garbled_tableau',
    detail: 'کلید بانک گزینهٔ ۲ را ثبت کرده اما متن توضیح گزینهٔ ۳ را پاسخ می‌داند و جدول سیمپلکس صورت سؤال مخدوش است؛ بازنویسی بدون داوری انسانی ممکن نیست.',
  }],
  ['q.k1392.76', {
    detail_code: 'key_conflict_non_degenerate_basis',
    detail: 'کلید بانک گزینهٔ ۲ یعنی مقدار n منهای یک را ثبت کرده، اما متن توضیح حالت غیرتبهگن را برابر n می‌داند؛ اختلاف مبنای حل باید با داوری انسانی روشن شود.',
  }],
  ['q.k1392.225', {
    detail_code: 'question_parameter_mismatch_vc',
    detail: 'در صورت سؤال مقدار سرمایهٔ متغیر سه آمده اما متن توضیح با عدد شش محاسبه کرده و کلید بانک گزینهٔ اصفهان است؛ تطبیق پارامترها نیازمند داوری است.',
  }],
  ['q.k1395.46', {
    detail_code: 'question_data_missing_value_and_median_mismatch',
    detail: 'داده‌های صورت سؤال مقدار هفت مورد استفادهٔ متن توضیح را ندارد و میانهٔ حاصل نیز با آن نمی‌خواند؛ بازسازی داده‌ها بدون منبع رسمی ممکن نیست.',
  }],
  ['q.k1396.65', {
    detail_code: 'question_matrix_mismatch',
    detail: 'ماتریس صورت سؤال با ماتریسی که متن توضیح از آن اثر و دترمینان گرفته یکی نیست؛ محاسبهٔ مجدد نیازمند داوری انسانی است.',
  }],
  ['q.k1396.99', {
    detail_code: 'prose_answer_not_in_options',
    detail: 'پاسخ محاسبه‌شده در متن توضیح منفی یک‌سوم است که در گزینه‌ها نیامده و کلید بانک منفی ده‌سوم است؛ اصلاح توضیح یا صورت سؤال نیازمند تصمیم مالک است.',
  }],
  ['q.k1396.176', {
    detail_code: 'ambiguous_two_optimal_options',
    detail: 'صورت سؤال دو توالی بهینهٔ متفاوت دارد که در گزینه‌های یک و سه آمده‌اند و پروندهٔ ارجاع باز موجود نیز همین ابهام را ثبت کرده است؛ انتخاب یک گزینه بدون داوری ممکن نیست.',
  }],
  ['q.k1397.111', {
    detail_code: 'question_parameter_mismatch_tax_consumption',
    detail: 'متن توضیح با مالیات نرخ ده‌صدم درآمد و مصرف صد و ده محاسبه کرده، در حالی که صورت سؤال نرخ هفده‌صدم و مصرف صد و بیست دارد؛ هم‌راستاسازی نیازمند داوری است.',
  }],
  ['q.k1397.180', {
    detail_code: 'missing_figure',
    detail: 'متن توضیح به «شکل زیر» ارجاع می‌دهد اما شکلی برای این سؤال در دسترس نیست؛ توضیح بدون شکل مرجع قابل بازنویسی نیست.',
  }],
  ['q.k1398.83', {
    detail_code: 'key_conflict_option',
    detail: 'کلید بانک گزینهٔ ۲ یعنی کارکنان را پاسخ می‌داند اما متن توضیح گزینهٔ ۳ یعنی ذی‌نفعان اصلی را برمی‌گزیند؛ رفع اختلاف نیازمند داوری انسانی است.',
  }],
  ['q.k1398.162', {
    detail_code: 'question_parameter_mismatch_leverage',
    detail: 'اعداد درجهٔ اهرم عملیاتی و مالی در متن توضیح با اعداد صورت سؤال یکی نیست؛ محاسبهٔ درست باید با داده‌های رسمی بازانجام شود.',
  }],
  ['q.k1400.96', {
    detail_code: 'question_parameter_mismatch_price',
    detail: 'صورت سؤال قیمت شش را داده اما متن توضیح با قیمت نه حل کرده و گزینهٔ منفی یک را ثبت کرده در حالی که پاسخ محاسبه منفی یک‌دوم است؛ اصلاح نیازمند داوری است.',
  }],
  ['q.k1400.180', {
    detail_code: 'option_order_mismatch',
    detail: 'در متن توضیح ترتیب گزینهٔ یک برخلاف صورت سؤال میانگین قدر مطلق خطا و میانگین مربع خطا را جابه‌جا کرده است؛ انطباق گزینه‌ها باید با صورت سؤال رسمی بررسی شود.',
  }],
  ['q.k1403.186', {
    detail_code: 'unrelated_prose_nps',
    detail: 'متن توضیح دربارهٔ شاخص خالص ترویج‌کنندگان است و با پرسش صورت سؤال ارتباطی ندارد؛ توضیح از منبع نامرتبط آمده و بازنویسی نیازمند داوری است.',
  }],
  ['q.k1405.87', {
    detail_code: 'key_conflict_option',
    detail: 'کلید بانک گزینهٔ ۱ یعنی بزرگ‌تر از یک را پاسخ می‌داند در حالی که متن توضیح گزینهٔ ۳ یعنی مساوی یک را برمی‌گزیند؛ رفع اختلاف نیازمند داوری انسانی است.',
  }],
]);

// ------------------------------------------------------------------------------- helpers

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
export function toFaDigits(value) {
  return String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

function sha256Hex(input) {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

// TTS derivative of the canonical reference text: only digits (Latin -> Persian)
// and dash pauses are normalized; wording and negation stay unchanged.
function deriveTtsText(referenceText) {
  return String(referenceText)
    .replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)])
    .replace(/\s*[—–]\s*/g, '، ')
    .replace(/[ \t]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

function normalizeArabic(text) {
  return String(text ?? '')
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fingerprintQuestion(q) {
  const options = Array.isArray(q.options) ? q.options : [];
  const payload = [normalizeArabic(q.questionText), ...options.map((o) => normalizeArabic(o))].join('\n');
  return sha256Hex(payload);
}

function writeJsonl(filePath, rows) {
  mkdirSync(dirname(filePath), { recursive: true });
  const body = rows.map((row) => JSON.stringify(row)).join('\n') + (rows.length ? '\n' : '');
  writeFileSync(filePath, body, 'utf8');
}

function writeJson(filePath, value) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

function stripBom(text) {
  return String(text).replace(/^\uFEFF/, '');
}

function readJsonlLines(filePath) {
  const raw = stripBom(readFileSync(filePath, 'utf8'));
  const rows = [];
  const lines = raw.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line) continue;
    try {
      rows.push(JSON.parse(line));
    } catch (error) {
      throw new Error(`Invalid JSON at ${filePath}:${i + 1}: ${error.message}`);
    }
  }
  return rows;
}

// ------------------------------------------------------------------------------- ids & codes

function parseQuestionKey(id) {
  const segments = String(id).split('.');
  if (segments[0] !== 'q' || segments.length < 3) {
    throw new Error(`Unexpected canonical question id: ${id}`);
  }
  const rest = segments.slice(1);
  const restOriginal = rest.join('.');
  const restLower = restOriginal.toLowerCase();
  return {
    rest,
    restOriginal,
    restLower,
    occurrence_id: `occ.${restLower}`,
    source_id: `src.${restOriginal}`,
    explanation_id: `exp.${restLower}`,
    occurrence_id_pattern: `suppressed.${restOriginal}`,
  };
}

function examLevelOf(q) {
  if (q.examLevel === 'ارشد') return 'master';
  if (q.examLevel === 'دکتری') return 'doctorate';
  throw new Error(`Unknown examLevel for ${q.id}: ${q.examLevel}`);
}

function examYearOf(q) {
  const n = Number(q.examYear);
  if (Number.isInteger(n) && n >= 1300 && n <= 1500) return n;
  return 'MISSING_DATA';
}

function bookletCodeOf(q) {
  if (q.bookletCode != null && String(q.bookletCode).trim() !== '') return String(q.bookletCode).trim();
  const segments = String(q.id).split('.');
  const candidate = segments.length >= 4 ? segments[3] : null;
  if (candidate && /^[A-Za-z0-9]{2,6}$/.test(candidate) && /[A-Za-z]/.test(candidate)) return candidate;
  return 'MISSING_DATA';
}

// Real field/set code of the exam booklet a question belongs to.
// Sources: exam-code-register-1396-1405.json (mscManagement1142, phdManagementFamily)
// and the canonical id prefix for doctorate rows. Unknown identity stays MISSING_DATA.
export const FIELD_CODE_META = {
  1142: { exam_level: 'master', title: 'مجموعه مدیریت (ارشد)' },
  2162: { exam_level: 'doctorate', title: 'مدیریت بازرگانی و راهبردی' },
  2169: { exam_level: 'doctorate', title: 'کارآفرینی، آینده‌پژوهی و مدیریت تکنولوژی' },
  MISSING_DATA: {
    exam_level: 'doctorate',
    title: 'کد رشتهٔ نامشخص (دفترچهٔ زبان 720A و ردیف‌های بدون کد دفترچه)',
  },
};

export const OUTSIDE_MASTER_16_SECTIONS = ['publishing', 'governmental_accounting'];

export function fieldCodeOf(q) {
  const level = examLevelOf(q);
  if (level === 'master') return '1142';
  const segments = String(q.id).split('.');
  if (segments[0] === 'q' && segments[1] === 'phd2162') return '2162';
  if (segments[0] === 'q' && segments[1] === 'phd2169') return '2169';
  return 'MISSING_DATA';
}

function levelScopeOf(levels) {
  const hasMaster = levels.includes('master');
  const hasDoctorate = levels.includes('doctorate');
  if (hasMaster && hasDoctorate) return 'shared_cross_level';
  if (hasDoctorate) return 'doctorate_only';
  return 'master_only';
}

function safeIdPart(value) {
  return String(value).toLowerCase().replace(/[^a-z0-9._:-]/g, '-').replace(/^-+|-+$/g, '') || 'x';
}

function sourceTitleFor(q) {
  const year = examYearOf(q);
  const level = q.examLevel === 'دکتری' ? 'دکتری مدیریت' : 'ارشد مدیریت';
  const code = bookletCodeOf(q);
  const codePart = code === 'MISSING_DATA' ? 'کد کنترل نامشخص' : `کد کنترل ${toFaDigits(code)}`;
  const yearPart = year === 'MISSING_DATA' ? 'سال نامشخص' : `سال ${toFaDigits(year)}`;
  return `دفترچهٔ آزمون ${level} ${yearPart} (${codePart})`;
}

function locatorFor(q, sectionTitle) {
  return `سؤال ${toFaDigits(q.bookletQuestionNumber)}، بخش «${sectionTitle}»`;
}

// ------------------------------------------------------------------------------- source loading

function loadBank(repoRoot) {
  const files = ['bank-official_traced_arshad.json', 'bank-official_traced_phd.json'];
  const all = [];
  for (const file of files) {
    const abs = join(repoRoot, 'content/questions', file);
    const parsed = JSON.parse(stripBom(readFileSync(abs, 'utf8')));
    const list = Array.isArray(parsed) ? parsed : parsed.questions;
    if (!Array.isArray(list)) throw new Error(`${file} has no questions array`);
    for (const q of list) all.push({ ...q, _bank_file: `content/questions/${file}` });
  }
  const included = [];
  const excluded = [];
  const seen = new Set();
  for (const q of all) {
    if (seen.has(q.id)) throw new Error(`Duplicate bank question id ${q.id}`);
    seen.add(q.id);
    if (Number.isInteger(q.bookletQuestionNumber) && q.courseSectionId != null) {
      included.push(q);
    } else {
      excluded.push(q);
    }
  }
  return { all, included, excluded };
}

function loadDrafts(repoRoot) {
  const expDir = join(repoRoot, 'content/explanations');
  const drafts = new Map(); // id -> { draft, dir }
  let files = 0;
  for (const entry of readdirSync(expDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(expDir, entry.name, 'draft.jsonl');
    if (!existsSync(file)) continue;
    files += 1;
    for (const row of readJsonlLines(file)) {
      const qid = row?.id || row?.question_id;
      if (typeof qid !== 'string' || !qid) continue;
      if (drafts.has(qid)) continue; // first occurrence wins
      drafts.set(qid, { draft: row, dir: entry.name });
    }
  }
  return { drafts, files };
}

function cleanDraftAnswer(text) {
  return String(text ?? '')
    .replace(/^\s*پاسخ(?:\s+تحلیلی)?\s*[:：]\s*/, '')
    .trim();
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateDraft(draft) {
  if (!draft || typeof draft !== 'object') return false;
  const parts = draft.parts;
  if (!parts || typeof parts !== 'object') return false;
  if (CORRUPT_RE.test(JSON.stringify(parts))) return false;
  if (!Number.isInteger(draft.answerOption) || draft.answerOption < 1 || draft.answerOption > 4) return false;
  if (!Array.isArray(parts.optionAnalysis) || parts.optionAnalysis.length !== 4) return false;
  if (!parts.optionAnalysis.every((line) => isNonEmptyString(line))) return false;
  for (const key of ['answer', 'concept', 'reasoning', 'trap', 'source']) {
    if (!isNonEmptyString(parts[key])) return false;
  }
  if (CORRUPT_RE.test(parts.answer)) return false;
  return true;
}

// ------------------------------------------------------------------------------- bank 7-part parser

const RE_ANSWER = /(?:^|\n)پاسخ:\s*([\s\S]*?)(?=\n\s*\n|\nمفهوم:|$)/;
const RE_CONCEPT = /(?:^|\n)مفهوم:\s*([\s\S]*?)(?=\n\s*\n|\nاستدلال:|$)/;
const RE_REASON = /(?:^|\n)استدلال:\s*([\s\S]*?)(?=\n\s*\n|\nتحلیل گزینه‌ها:|$)/;
const RE_OPTIONS = /(?:^|\n)تحلیل گزینه‌ها:\s*([\s\S]*?)(?=\n\s*\n|\nنکتهٔ دام:|$)/;
const RE_TRAP = /(?:^|\n)نکتهٔ دام:\s*([\s\S]*?)(?=\n\s*\n|\nمنبع:|$)/;

function parseFaDigitChar(ch) {
  const idx = FA_DIGITS.indexOf(ch);
  return idx === -1 ? ch : String(idx);
}

export function parseBankSevenPart(explanation) {
  const text = String(explanation ?? '');
  if (!text.trim() || CORRUPT_RE.test(text)) return null;
  const answer = RE_ANSWER.exec(text);
  const concept = RE_CONCEPT.exec(text);
  const reasoning = RE_REASON.exec(text);
  const optionsBlock = RE_OPTIONS.exec(text);
  const trap = RE_TRAP.exec(text);
  if (!answer || !concept || !reasoning || !optionsBlock || !trap) return null;
  const optionLines = {};
  for (const m of optionsBlock[1].matchAll(/گزینهٔ?\s*([1-4۱-۴])\s*[:：]\s*([^\n]+)/g)) {
    const num = Number(String(m[1]).replace(/[۰-۹]/g, (ch) => parseFaDigitChar(ch)).replace(/[۱-۴]/g, (ch) => String('۱۲۳۴'.indexOf(ch) + 1)));
    if (num >= 1 && num <= 4) optionLines[num] = m[2].trim();
  }
  if (![1, 2, 3, 4].every((n) => isNonEmptyString(optionLines[n]))) return null;
  const parts = {
    answer: answer[1].trim(),
    concept: concept[1].trim(),
    reasoning: reasoning[1].trim(),
    trap: trap[1].trim(),
    options: [optionLines[1], optionLines[2], optionLines[3], optionLines[4]],
  };
  const allText = [parts.answer, parts.concept, parts.reasoning, parts.trap, ...parts.options];
  if (allText.some((value) => !isNonEmptyString(value) || CORRUPT_RE.test(value))) return null;
  return parts;
}

function extractDerivedProse(explanation) {
  const text = String(explanation ?? '');
  if (!text.trim() || CORRUPT_RE.test(text)) return { answer: null, reasoning: null, concept: null };
  const ans = /پاسخ(?:\s+تحلیلی)?\s*:\s*([\s\S]*?)(?=\s*استدلال\s*:|$)/.exec(text);
  const rea = /استدلال\s*:\s*([\s\S]*?)(?=\s*(?:بررسی گزینه‌ها|تحلیل گزینه‌ها|نکتهٔ دام|منبع|وضعیت اعتبار)\s*:|$)/.exec(text);
  const con = /مفهوم\s*:\s*([\s\S]*?)(?=\s*استدلال\s*:|$)/.exec(text);
  const clean = (m, fallback = null) => {
    if (!m) return fallback;
    const value = m[1].trim();
    if (!value || CORRUPT_RE.test(value)) return fallback;
    return value;
  };
  return { answer: clean(ans), reasoning: clean(rea), concept: clean(con) };
}

// ------------------------------------------------------------------------------- stage 1

function buildQuestionTopicRows(included) {
  const rows = [];
  const byQuestion = new Map();
  for (const q of included) {
    const meta = COURSE_META[q.courseSectionId];
    if (!meta) throw new Error(`No COURSE_META for section ${q.courseSectionId}`);
    const classification = classifyQuestion(q);
    const ids = parseQuestionKey(q.id);
    const row = {
      schema_version: 1,
      question_id: q.id,
      occurrence_id: ids.occurrence_id,
      course_id: meta.course_id,
      topic_id: classification.topic_id,
      assignment_method: classification.method,
      assignment_confidence: classification.assignment_confidence,
      review_required: true,
    };
    rows.push(row);
    byQuestion.set(q.id, {
      topic_id: classification.topic_id,
      method: classification.method,
      assignment_confidence: classification.assignment_confidence,
      meta,
    });
  }
  return { rows, byQuestion };
}

function reviewReasonFor(row) {
  if (row.assignment_method === 'course_default_fallback') return 'course_default_fallback';
  if (row.assignment_method === 'keyword_rule_classification') {
    if (row.assignment_confidence === 0.45) return 'keyword_tie';
    if (row.assignment_confidence === 0.65) return 'keyword_weak_match';
  }
  if (row.assignment_method === 'english_structural_classification' && row.assignment_confidence === 0.65) {
    return 'english_structural_low_confidence';
  }
  return 'low_assignment_confidence';
}

function buildLowConfidenceReviewQueue(questionTopicRows) {
  return questionTopicRows
    .filter((row) => row.assignment_confidence < LOW_CONFIDENCE_THRESHOLD)
    .map((row) => ({
      schema_version: 1,
      question_id: row.question_id,
      occurrence_id: row.occurrence_id,
      course_id: row.course_id,
      topic_id: row.topic_id,
      assignment_method: row.assignment_method,
      assignment_confidence: row.assignment_confidence,
      review_reason: reviewReasonFor(row),
      review_required: true,
    }));
}

function buildOccurrences(included, explanationsByQuestion, byQuestion) {
  return included.map((q) => {
    const meta = COURSE_META[q.courseSectionId];
    const ids = parseQuestionKey(q.id);
    const sectionTitle = meta.title;
    const explanation = explanationsByQuestion.get(q.id);
    const hasAnswer = explanation && explanation.final_answer && explanation.final_answer.option_id != null;
    return {
      schema_version: 1,
      occurrence_id: ids.occurrence_id,
      canonical_question_id: q.id,
      canonical_question_version: 1,
      source_id: ids.source_id,
      exam_level: examLevelOf(q),
      field_code: fieldCodeOf(q),
      course_id: meta.course_id,
      exam_year: examYearOf(q),
      booklet_code: bookletCodeOf(q),
      printed_question_number: q.bookletQuestionNumber,
      locator: locatorFor(q, sectionTitle),
      match_disposition: 'canonical_first_seen',
      content_fingerprint: fingerprintQuestion(q),
      similarity_score: null,
      verification_status: 'unverified',
      answer_key_status: hasAnswer ? 'unverified' : 'missing',
      rights_status: 'pending_review',
      review_required: true,
    };
  });
}

function buildExcludedReport(excluded) {
  const rows = excluded.map((q) => {
    const reasons = [];
    if (!Number.isInteger(q.bookletQuestionNumber)) reasons.push('non_integer_booklet_question_number');
    if (q.courseSectionId == null) reasons.push('null_course_section_id');
    return {
      question_id: q.id,
      exam_level: q.examLevel ?? null,
      exam_year: q.examYear ?? null,
      booklet_code: q.bookletCode ?? null,
      booklet_question_number: q.bookletQuestionNumber ?? null,
      course_section_id: q.courseSectionId ?? null,
      source_node_id: q.sourceNodeId ?? null,
      verification_status: q.verificationStatus ?? null,
      bank_file: q._bank_file,
      reasons,
      reason: 'این ردیف در بانک، سؤال واقعی یک دفترچهٔ آزمون با شمارهٔ چاپی و بخش درس معتبر نیست (شمارهٔ سؤال صحیح یا بخش درس ندارد) و از staging خارج شد.',
    };
  });
  const byReason = {};
  const byPrefix = {};
  for (const row of rows) {
    const key = row.reasons.join('+');
    byReason[key] = (byReason[key] || 0) + 1;
    const segments = String(row.question_id).split('.');
    const prefix = segments.slice(0, 2).join('.');
    byPrefix[prefix] = (byPrefix[prefix] || 0) + 1;
  }
  return {
    schema_version: 1,
    generated_by: GENERATED_BY,
    note: 'ردیف‌هایی از بانک که سؤال واقعی یک آزمون (شمارهٔ چاپی صحیح و بخش درس معتبر) نیستند و در هیچ خروجی staging نیامده‌اند.',
    totals: { excluded: rows.length, by_reason: byReason, by_id_prefix: byPrefix },
    rows,
  };
}

// ------------------------------------------------------------------------------- stage 1 taxonomy files

function buildTaxonomyFiles(included, questionTopicRows, byQuestion) {
  const yearsSet = new Set();
  for (const q of included) {
    const y = examYearOf(q);
    if (typeof y === 'number') yearsSet.add(y);
  }
  const years = [...yearsSet].sort((a, b) => a - b);

  const stats = new Map(); // topic_id -> { total, by_year, question_ids }
  for (const topicRows of Object.values(TOPICS_BY_COURSE)) {
    for (const topic of topicRows) {
      stats.set(topic.topic_id, {
        total: 0,
        by_year: Object.fromEntries(years.map((y) => [String(y), 0])),
        question_ids: [],
      });
    }
  }
  for (const q of included) {
    const info = byQuestion.get(q.id);
    const stat = stats.get(info.topic_id);
    if (!stat) throw new Error(`No stats bucket for topic ${info.topic_id}`);
    stat.total += 1;
    const year = examYearOf(q);
    if (typeof year === 'number') stat.by_year[String(year)] += 1;
    stat.question_ids.push(q.id);
  }

  const byYearTotals = Object.fromEntries(years.map((y) => [String(y), 0]));
  const byYearBySection = {};
  for (const q of included) {
    const year = examYearOf(q);
    if (typeof year !== 'number') continue;
    byYearTotals[String(year)] += 1;
    byYearBySection[q.courseSectionId] ??= {};
    byYearBySection[q.courseSectionId][String(year)] =
      (byYearBySection[q.courseSectionId][String(year)] || 0) + 1;
  }

  const fieldStats = new Map();
  for (const code of Object.keys(FIELD_CODE_META)) {
    fieldStats.set(code, {
      field_code: code,
      exam_level: FIELD_CODE_META[code].exam_level,
      title: FIELD_CODE_META[code].title,
      occurrence_count: 0,
      by_year: Object.fromEntries(years.map((y) => [String(y), 0])),
      course_sections: new Set(),
    });
  }
  for (const q of included) {
    const code = fieldCodeOf(q);
    const stat = fieldStats.get(code);
    if (!stat) throw new Error(`No FIELD_CODE_META for ${code}`);
    stat.occurrence_count += 1;
    stat.course_sections.add(q.courseSectionId);
    const year = examYearOf(q);
    if (typeof year === 'number') stat.by_year[String(year)] += 1;
  }

  const levelScopeTotals = { master_only: 0, doctorate_only: 0, shared_cross_level: 0 };
  const programScopeTotals = {
    master_16_course_model: 0,
    doctorate_only_section: 0,
    outside_master_16_course_model_track: 0,
  };

  const courses = [];
  const topicRecurrenceRows = [];
  for (const [sectionId, meta] of Object.entries(COURSE_META)) {
    const topics = TOPICS_BY_COURSE[sectionId];
    if (!Array.isArray(topics) || topics.length === 0) throw new Error(`No topics for ${sectionId}`);
    const courseQuestions = included.filter((q) => q.courseSectionId === sectionId);
    const levels = [...new Set(courseQuestions.map((q) => examLevelOf(q)))].sort();
    const levelScope = levelScopeOf(levels);
    const fieldCodes = [...new Set(courseQuestions.map((q) => fieldCodeOf(q)))].sort();
    const byFieldCode = {};
    for (const q of courseQuestions) {
      const code = fieldCodeOf(q);
      byFieldCode[code] = (byFieldCode[code] || 0) + 1;
    }
    const programScope =
      levels.length === 1 && levels[0] === 'doctorate'
        ? 'doctorate_only_section'
        : OUTSIDE_MASTER_16_SECTIONS.includes(sectionId)
          ? 'outside_master_16_course_model_track'
          : 'master_16_course_model';
    levelScopeTotals[levelScope] += 1;
    programScopeTotals[programScope] += 1;
    courses.push({
      course_id: meta.course_id,
      course_slug: meta.course_slug,
      section_id: sectionId,
      title: meta.title,
      question_count: courseQuestions.length,
      levels,
      level_scope: levelScope,
      field_codes: fieldCodes,
      by_field_code: byFieldCode,
      program_scope: programScope,
      by_year: byYearBySection[sectionId] ?? {},
      topics: topics.map((t) => {
        const stat = stats.get(t.topic_id);
        return {
          topic_id: t.topic_id,
          slug: t.slug,
          title: t.title,
          summary: t.summary,
          key_concepts: Array.isArray(t.key_concepts) ? t.key_concepts : [],
          misconceptions: Array.isArray(t.misconceptions) ? t.misconceptions : [],
          question_count: stat.total,
          by_year: stat.by_year,
        };
      }),
    });
    for (const t of topics) {
      const stat = stats.get(t.topic_id);
      const activeYears = years.filter((y) => stat.by_year[String(y)] > 0);
      topicRecurrenceRows.push({
        topic_id: t.topic_id,
        course_id: meta.course_id,
        slug: t.slug,
        title: t.title,
        total: stat.total,
        by_year: stat.by_year,
        years_present: activeYears.length,
        first_year: activeYears[0] ?? null,
        last_year: activeYears[activeYears.length - 1] ?? null,
      });
    }
  }

  const fieldCodes = [...fieldStats.values()].map((stat) => ({
    field_code: stat.field_code,
    exam_level: stat.exam_level,
    title: stat.title,
    occurrence_count: stat.occurrence_count,
    by_year: stat.by_year,
    course_sections: [...stat.course_sections].sort(),
    basis: 'canonical_question_id_prefix_and_exam_level_registry',
  }));

  const taxonomy = {
    schema_version: 1,
    taxonomy_version: TAXONOMY_VERSION,
    assignment_method: ASSIGNMENT_METHOD,
    low_confidence_threshold: LOW_CONFIDENCE_THRESHOLD,
    assignment_confidence_policy: ASSIGNMENT_CONFIDENCE_POLICY,
    pedagogical_exceptions: PEDAGOGICAL_EXCEPTIONS,
    generated_by: GENERATED_BY,
    exam_set_code: 'all-management-courses',
    exam_levels: ['master', 'doctorate'],
    field_code_policy: 'real_exam_set_code_or_MISSING_DATA_no_flat_management_label',
    field_codes: fieldCodes,
    level_scope_totals: levelScopeTotals,
    program_scope_totals: programScopeTotals,
    courses,
    totals: {
      courses: courses.length,
      topics: courses.reduce((sum, c) => sum + c.topics.length, 0),
      questions: included.length,
      by_year: byYearTotals,
    },
  };

  const ranked = [...topicRecurrenceRows].sort(
    (a, b) => b.total - a.total || a.topic_id.localeCompare(b.topic_id),
  );
  ranked.forEach((entry, index) => {
    entry.priority_rank = index + 1;
  });
  const topicRecurrence = {
    schema_version: 1,
    taxonomy_version: TAXONOMY_VERSION,
    generated_by: GENERATED_BY,
    totals: { topics: topicRecurrenceRows.length, questions: included.length, by_year: byYearTotals },
    topics: topicRecurrenceRows,
  };

  return { taxonomy, topicRecurrence, stats, years, byYearTotals };
}

function buildDossiers(included, byQuestion) {
  const byTopic = new Map();
  for (const q of included) {
    const info = byQuestion.get(q.id);
    if (!byTopic.has(info.topic_id)) byTopic.set(info.topic_id, []);
    byTopic.get(info.topic_id).push(q.id);
  }
  const dossiers = [];
  for (const [sectionId, meta] of Object.entries(COURSE_META)) {
    for (const topic of TOPICS_BY_COURSE[sectionId]) {
      const questionIds = byTopic.get(topic.topic_id) ?? [];
      const misconceptions =
        topic.misconceptions && topic.misconceptions.length
          ? topic.misconceptions
          : ['این مبحث هنوز اشتباه رایج ثبت‌شده ندارد و باید در بازبینی متخصص تکمیل شود.'];
      const claims = [
        {
          claim_id: `cl.${topic.topic_id}.1`,
          text: topic.summary,
          uncertainty: 'خلاصهٔ مبحث از تاکسونومی staging است و نیازمند بازبینی متخصص است.',
        },
        {
          claim_id: `cl.${topic.topic_id}.2`,
          text: `مفاهیم کلیدی این مبحث: ${topic.key_concepts.join('، ')}.`,
          uncertainty: 'فهرست مفاهیم از طبقه‌بندی خودکار سؤالات استخراج شده است.',
        },
        {
          claim_id: `cl.${topic.topic_id}.3`,
          text: `اشتباه رایج در این مبحث: ${misconceptions[0]}`,
          uncertainty: 'این دام آزمونی نیازمند تأیید با منبع درسی است.',
        },
      ];
      dossiers.push({
        schema_version: 1,
        dossier_id: `dos.${topic.topic_id}`,
        course_id: meta.course_id,
        topic_id: topic.topic_id,
        title: `${topic.title} (${meta.title})`,
        summary: `${topic.summary} مجموع سؤالات این مبحث در staging ${toFaDigits(questionIds.length)} سؤال است.`,
        claims,
        question_ids: questionIds,
        rights_status: 'pending_review',
        review_status: 'DRAFT',
        review_required: true,
      });
    }
  }
  return dossiers;
}

function buildFlashcards() {
  const layerForType = (type) => (type === 'term' || type === 'formula' ? 'L1' : 'L2');
  const counters = new Map();
  const cards = [];
  const skipped = [];
  const topicIds = new Set();
  for (const topics of Object.values(TOPICS_BY_COURSE)) {
    for (const topic of topics) topicIds.add(topic.topic_id);
  }
  for (const card of FLASHCARDS) {
    const topicId = FLASHCARD_NODE_TOPIC[card.nodeId];
    if (!topicId || !topicIds.has(topicId)) {
      skipped.push({ id: card.id, nodeId: card.nodeId, type: card.type, reason: 'unmapped_node_or_topic' });
      continue;
    }
    const sectionId = topicId.split('.')[0];
    const slug = topicId.split('.').slice(1).join('.');
    const meta = COURSE_META[sectionId];
    if (!meta) throw new Error(`No COURSE_META for flashcard topic ${topicId}`);
    const next = (counters.get(topicId) || 0) + 1;
    counters.set(topicId, next);
    cards.push({
      schema_version: 1,
      card_id: `fc.${sectionId}.${slug}.${String(next).padStart(2, '0')}`,
      course_id: meta.course_id,
      topic_id: topicId,
      layer: layerForType(card.type),
      front: card.front,
      back: card.back,
      tags: Array.isArray(card.tags) ? card.tags : [],
      source: 'existing_authored_catalog_candidate',
      origin: 'existing_authored_catalog',
      verified: false,
      rights_status: 'pending_review',
      review_required: true,
    });
  }
  for (const item of TOPIC_FLASHCARDS) {
    const topicId = item.topic_id;
    if (!topicIds.has(topicId)) throw new Error(`Unknown topic flashcard topic ${topicId}`);
    const sectionId = topicId.split('.')[0];
    const slug = topicId.split('.').slice(1).join('.');
    const meta = COURSE_META[sectionId];
    if (!meta) throw new Error(`No COURSE_META for topic flashcard ${topicId}`);
    const next = (counters.get(topicId) || 0) + 1;
    counters.set(topicId, next);
    cards.push({
      schema_version: 1,
      card_id: `fc.${sectionId}.${slug}.${String(next).padStart(2, '0')}`,
      course_id: meta.course_id,
      topic_id: topicId,
      layer: item.layer,
      front: item.front,
      back: item.back,
      tags: Array.isArray(item.tags) ? item.tags : [],
      source: 'topic_metadata_flashcard_candidate',
      origin: 'topic_metadata_auto_generated',
      verified: false,
      rights_status: 'pending_review',
      review_required: true,
    });
  }
  const seen = new Set();
  for (const card of cards) {
    if (seen.has(card.card_id)) throw new Error(`Duplicate flashcard id ${card.card_id}`);
    seen.add(card.card_id);
  }
  if (cards.length !== 278) {
    throw new Error(`Expected 278 flashcards (59 existing + 219 topic metadata), got ${cards.length}`);
  }
  return { cards, skipped, sourceTotal: FLASHCARDS.length + TOPIC_FLASHCARDS.length };
}

// ------------------------------------------------------------------------------- stage 2

function buildSourceEntry(q, sectionTitle) {
  const ids = parseQuestionKey(q.id);
  return {
    source_id: ids.source_id,
    title: sourceTitleFor(q),
    locator: locatorFor(q, sectionTitle),
    url: null,
    evidence_tier: 'S4',
  };
}

function unresolvedOptionRationales(q) {
  const ids = parseQuestionKey(q.id);
  return [1, 2, 3, 4].map((optionId) => ({
    option_id: optionId,
    classification: 'unresolved',
    rationale: `گزینهٔ ${toFaDigits(optionId)} در انتظار داوری علمی مستقل است؛ برای تأیید یا رد آن باید استدلال یا محاسبهٔ متناظر با این گزینه بررسی شود.`,
    misconception: null,
    evidence_refs: [ids.source_id],
  }));
}

function baseRecord(q, topic, explanationId) {
  const meta = COURSE_META[q.courseSectionId];
  return {
    schema_version: 1,
    explanation_id: explanationId,
    question_id: q.id,
    question_version: 1,
    status: 'candidate',
    depth_profile: 'standard',
    language: 'fa',
    // filled by builders
    adjudication_status: null,
    final_answer: null,
    short_rationale: '',
    question_interpretation: '',
    concept_explanation: '',
    reasoning_steps: [],
    option_rationales: [],
    exam_takeaway: '',
    sources: [buildSourceEntry(q, meta.title)],
    rights_status: 'pending_review',
    review: { status: 'pending', reviewer_role: null },
    version: 1,
  };
}

function buildUnresolvedExplanation(q, topic, opts) {
  const meta = COURSE_META[q.courseSectionId];
  const ids = parseQuestionKey(q.id);
  const year = examYearOf(q);
  const yearFa = year === 'MISSING_DATA' ? 'نامشخص' : toFaDigits(year);
  const keyConcepts = (topic.key_concepts || []).slice(0, 3).join('، ');
  const adjudication = opts.adjudication_status;
  const record = baseRecord(q, topic, ids.explanation_id);
  record.adjudication_status = adjudication;
  record.final_answer = { option_id: null, basis: 'unresolved', official_key_status: 'missing' };
  record.short_rationale = opts.short_rationale;
  record.question_interpretation = `این سؤال از مبحث «${topic.title}» در درس «${meta.title}» پرسیده شده است و پاسخ قطعی آن تا زمان داوری مستقل نامشخص است.`;
  record.concept_explanation = `${topic.summary} مفاهیم کلیدی این مبحث عبارت‌اند از: ${keyConcepts || 'مفاهیم اصلی درس'}.`;
  record.reasoning_steps = [
    {
      step: 1,
      claim: `صورت سؤال و چهار گزینهٔ آن از دفترچهٔ آزمون سال ${yearFa} استخراج شده است.`,
      evidence_refs: [ids.source_id],
    },
    {
      step: 2,
      claim: `این سؤال در مبحث «${topic.title}» قرار می‌گیرد و مفاهیم مرتبط با آن ${keyConcepts || 'مفاهیم اصلی درس'} است.`,
      evidence_refs: [ids.source_id],
    },
    {
      step: 3,
      claim: opts.reason_claim,
      evidence_refs: [ids.source_id],
    },
  ];
  record.option_rationales = unresolvedOptionRationales(q);
  record.exam_takeaway =
    'تا زمانی که داوری مستقل این سؤال انجام نشود، برای مرور نهایی یا پیش‌بینی پاسخ از آن استفاده نشود.';
  record.assumptions = ['گزینه‌های سؤال مطابق دفترچهٔ رسمی و بدون ویرایش حفظ شده‌اند.'];
  record.limitations = opts.limitations;
  return record;
}

function buildDraftBasedExplanation(q, topic, draftEntry, branch) {
  const meta = COURSE_META[q.courseSectionId];
  const ids = parseQuestionKey(q.id);
  const draft = draftEntry.draft;
  const parts = draft.parts;
  const option = branch.option;
  const optionFa = toFaDigits(option);
  const shortRationale = cleanDraftAnswer(parts.answer) || `پاسخ این سؤال گزینهٔ ${optionFa} است.`;
  const record = baseRecord(q, topic, ids.explanation_id);
  record.adjudication_status = branch.adjudication_status;
  record.final_answer = {
    option_id: option,
    basis: branch.basis,
    official_key_status: branch.official_key_status,
  };
  record.short_rationale = shortRationale;
  record.question_interpretation = `این سؤال از مبحث «${topic.title}» در درس «${meta.title}» پرسیده شده است.`;
  record.concept_explanation = parts.concept.trim();
  record.reasoning_steps = [
    {
      step: 1,
      claim: `صورت سؤال و چهار گزینهٔ آن از ${sourceTitleFor(q)} استخراج شده است.`,
      evidence_refs: [ids.source_id],
    },
    { step: 2, claim: parts.reasoning.trim(), evidence_refs: [ids.source_id] },
    { step: 3, claim: branch.conclusion, evidence_refs: [ids.source_id] },
  ];
  record.option_rationales = [1, 2, 3, 4].map((optionId) => ({
    option_id: optionId,
    classification: optionId === option ? 'supported' : 'contradicted',
    rationale: parts.optionAnalysis[optionId - 1].trim(),
    misconception: null,
    evidence_refs: [ids.source_id],
  }));
  record.exam_takeaway = parts.trap.trim();
  record.assumptions = ['گزینه‌های سؤال مطابق دفترچهٔ رسمی و بدون ویرایش حفظ شده‌اند.'];
  record.limitations = branch.limitations;
  return record;
}

function buildDerivedFromDraft(q, topic, draftEntry, bankOption, adjudicationStatus) {
  const optionFa = toFaDigits(bankOption);
  const conclusion =
    adjudicationStatus === 'derived_verified'
      ? `بر پایهٔ این استدلال، گزینهٔ ${optionFa} به‌عنوان پاسخ مشتق‌شده ثبت می‌شود؛ این پاسخ کلید رسمی نیست و بازبینی انسانی لازم است.`
      : `بر پایهٔ این استدلال، گزینهٔ ${optionFa} به‌عنوان پاسخ مشتق‌شده ثبت می‌شود؛ این پاسخ کلید رسمی نیست و بازبینی انسانی لازم است.`;
  return buildDraftBasedExplanation(q, topic, draftEntry, {
    adjudication_status: adjudicationStatus,
    option: bankOption,
    basis: 'provisional_analysis',
    official_key_status: 'missing',
    conclusion,
    limitations: [
      'کلید رسمی پاسخ برای این سؤال در دسترس نیست و پاسخ فعلی مشتق‌شده و غیررسمی است.',
      'این پاسخ مشتق‌شده است و بازبینی متخصص انسانی هنوز انجام نشده است.',
    ],
  });
}

function buildDerivedFromBankProse(q, topic, adjudicationStatus) {
  const meta = COURSE_META[q.courseSectionId];
  const ids = parseQuestionKey(q.id);
  const option = q.correctOption + 1;
  const optionFa = toFaDigits(option);
  const prose = extractDerivedProse(q.explanation);
  const usedBankProse = Boolean(prose.answer || prose.reasoning);
  const answerText = prose.answer || `پاسخ ثبت‌شده در بانک برای این سؤال گزینهٔ ${optionFa} است.`;
  const reasoningText =
    prose.reasoning ||
    'متن استدلال کامل این پاسخ مشتق‌شده در دسترس نیست و نیازمند بازبینی متخصص انسانی است.';
  const keyConcepts = (topic.key_concepts || []).slice(0, 3).join('، ');
  const misconceptions = topic.misconceptions || [];
  const record = baseRecord(q, topic, ids.explanation_id);
  record.adjudication_status = adjudicationStatus;
  record.final_answer = {
    option_id: option,
    basis: 'provisional_analysis',
    official_key_status: 'missing',
  };
  record.short_rationale = answerText;
  record.question_interpretation = `این سؤال از مبحث «${topic.title}» در درس «${meta.title}» پرسیده شده است.`;
  record.concept_explanation =
    prose.concept ||
    `${topic.summary} مفاهیم کلیدی این مبحث عبارت‌اند از: ${keyConcepts || 'مفاهیم اصلی درس'}.`;
  record.reasoning_steps = [
    {
      step: 1,
      claim: `صورت سؤال و چهار گزینهٔ آن از ${sourceTitleFor(q)} استخراج شده است.`,
      evidence_refs: [ids.source_id],
    },
    { step: 2, claim: reasoningText, evidence_refs: [ids.source_id] },
    {
      step: 3,
      claim: `بر پایهٔ این استدلال، گزینهٔ ${optionFa} به‌عنوان پاسخ مشتق‌شده ثبت می‌شود؛ این پاسخ کلید رسمی نیست و بازبینی انسانی لازم است.`,
      evidence_refs: [ids.source_id],
    },
  ];
  record.option_rationales = [1, 2, 3, 4].map((optionId) =>
    optionId === option
      ? {
          option_id: optionId,
          classification: 'supported',
          rationale: answerText,
          misconception: null,
          evidence_refs: [ids.source_id],
        }
      : {
          option_id: optionId,
          classification: 'contradicted',
          rationale: `گزینهٔ ${toFaDigits(optionId)} با استدلال بالا سازگار نیست و به‌عنوان پاسخ صحیح این سؤال پذیرفته نمی‌شود.`,
          misconception: null,
          evidence_refs: [ids.source_id],
        },
  );
  record.exam_takeaway = misconceptions.length
    ? `اشتباه رایج این مبحث: ${misconceptions[0]} این پاسخ مشتق‌شده است و جای کلید رسمی را نمی‌گیرد.`
    : 'این پاسخ مشتق‌شده است و جای کلید رسمی را نمی‌گیرد؛ برای مرور نهایی نیازمند بازبینی انسانی است.';
  record.assumptions = ['گزینه‌های سؤال مطابق دفترچهٔ رسمی و بدون ویرایش حفظ شده‌اند.'];
  record.limitations = [
    'کلید رسمی پاسخ برای این سؤال در دسترس نیست و پاسخ فعلی مشتق‌شده و غیررسمی است.',
    adjudicationStatus === 'derived_verified'
      ? 'این پاسخ در بانک با برچسب استنتاجی دوپاس‌تأییدشده ثبت شده است؛ بازبینی متخصص انسانی هنوز انجام نشده است.'
      : 'این پاسخ در بانک نیازمند بازبینی ثبت شده است و بازبینی متخصص انسانی هنوز انجام نشده است.',
    ...(usedBankProse ? [] : ['متن استدلال کامل این پاسخ مشتق‌شده در دسترس نیست.']),
  ];
  return { record, usedBankProse };
}

function buildBankKeyTemplateExplanation(q, topic, branch) {
  const meta = COURSE_META[q.courseSectionId];
  const ids = parseQuestionKey(q.id);
  const option = branch.option;
  const optionFa = toFaDigits(option);
  const keyConcepts = (topic.key_concepts || []).slice(0, 3).join('، ');
  const misconceptions = topic.misconceptions || [];
  const record = baseRecord(q, topic, ids.explanation_id);
  record.adjudication_status = 'provisional';
  record.final_answer = {
    option_id: option,
    basis: branch.basis,
    official_key_status: 'unverified',
  };
  record.short_rationale = `پاسخ ثبت‌شده برای این سؤال گزینهٔ ${optionFa} است، اما توضیح هفت‌بخشی کامل برای آن در دسترس نیست و پاسخ نیازمند بازبینی انسانی است.`;
  record.question_interpretation = `این سؤال از مبحث «${topic.title}» در درس «${meta.title}» پرسیده شده است.`;
  record.concept_explanation = `${topic.summary} مفاهیم کلیدی این مبحث عبارت‌اند از: ${keyConcepts || 'مفاهیم اصلی درس'}.`;
  record.reasoning_steps = [
    {
      step: 1,
      claim: `صورت سؤال و چهار گزینهٔ آن از ${sourceTitleFor(q)} استخراج شده است.`,
      evidence_refs: [ids.source_id],
    },
    {
      step: 2,
      claim: `پاسخ ثبت‌شده برای این سؤال گزینهٔ ${optionFa} است، اما متن استدلال هفت‌بخشی کامل برای این سؤال در دسترس نیست.`,
      evidence_refs: [ids.source_id],
    },
    {
      step: 3,
      claim: `بر این پایه، گزینهٔ ${optionFa} به‌عنوان پاسخ موقت ثبت می‌شود؛ این پاسخ کلید رسمی تأییدشده نیست و بازبینی انسانی لازم است.`,
      evidence_refs: [ids.source_id],
    },
  ];
  record.option_rationales = [1, 2, 3, 4].map((optionId) =>
    optionId === option
      ? {
          option_id: optionId,
          classification: 'supported',
          rationale: `گزینهٔ ${optionFa} پاسخ ثبت‌شدهٔ بانک برای این سؤال است؛ استدلال تفصیلی در staging بررسی نشده و نیازمند بازبینی انسانی است.`,
          misconception: null,
          evidence_refs: [ids.source_id],
        }
      : {
          option_id: optionId,
          classification: 'contradicted',
          rationale: `گزینهٔ ${toFaDigits(optionId)} با پاسخ ثبت‌شدهٔ بانک سازگار نیست؛ این نتیجه موقت است و نیازمند بازبینی انسانی است.`,
          misconception: null,
          evidence_refs: [ids.source_id],
        },
  );
  record.exam_takeaway = misconceptions.length
    ? `اشتباه رایج این مبحث: ${misconceptions[0]} پاسخ فعلی موقت است و باید با بازبینی انسانی تأیید شود.`
    : 'پاسخ فعلی موقت است و باید با بازبینی انسانی تأیید شود.';
  record.assumptions = ['گزینه‌های سؤال مطابق دفترچهٔ رسمی و بدون ویرایش حفظ شده‌اند.'];
  record.limitations = [
    'توضیح هفت‌بخشی کامل برای این سؤال در دسترس نیست (متن بانک ناقص یا مخدوش است)؛ محتوای این رکورد قالبی و موقت است.',
    branch.basis === 'official_key'
      ? 'کلید در سند مرجع ذکر شده اما کلید رسمی مستقلی تأیید نشده و بازبینی متخصص انسانی لازم است.'
      : 'پاسخ فعلی تحلیل موقت است و کلید رسمی تأییدشده ندارد؛ بازبینی متخصص انسانی لازم است.',
  ];
  return record;
}

function buildBankSevenPartExplanation(q, topic, parts, branch) {
  const meta = COURSE_META[q.courseSectionId];
  const ids = parseQuestionKey(q.id);
  const option = branch.option;
  const optionFa = toFaDigits(option);
  const record = baseRecord(q, topic, ids.explanation_id);
  record.adjudication_status = 'provisional';
  record.final_answer = {
    option_id: option,
    basis: branch.basis,
    official_key_status: 'unverified',
  };
  record.short_rationale = parts.answer;
  record.question_interpretation = `این سؤال از مبحث «${topic.title}» در درس «${meta.title}» پرسیده شده است.`;
  record.concept_explanation = parts.concept;
  record.reasoning_steps = [
    {
      step: 1,
      claim: `صورت سؤال و چهار گزینهٔ آن از ${sourceTitleFor(q)} استخراج شده است.`,
      evidence_refs: [ids.source_id],
    },
    { step: 2, claim: parts.reasoning, evidence_refs: [ids.source_id] },
    {
      step: 3,
      claim: `بر پایهٔ این استدلال، گزینهٔ ${optionFa} به‌عنوان پاسخ این سؤال ثبت می‌شود؛ این پاسخ موقت است و هنوز بازبینی متخصص انسانی نشده است.`,
      evidence_refs: [ids.source_id],
    },
  ];
  record.option_rationales = [1, 2, 3, 4].map((optionId) => ({
    option_id: optionId,
    classification: optionId === option ? 'supported' : 'contradicted',
    rationale: parts.options[optionId - 1],
    misconception: null,
    evidence_refs: [ids.source_id],
  }));
  record.exam_takeaway = parts.trap;
  record.assumptions = ['گزینه‌های سؤال مطابق دفترچهٔ رسمی و بدون ویرایش حفظ شده‌اند.'];
  record.limitations = [
    branch.basis === 'official_key'
      ? 'کلید در سند مرجع ذکر شده اما کلید رسمی مستقلی تأیید نشده است؛ بازبینی متخصص انسانی هنوز انجام نشده است.'
      : 'پاسخ فعلی تحلیل موقت و غیررسمی است؛ بازبینی متخصص انسانی لازم است.',
    'این رکورد از توضیح هفت‌بخشی بانک ساخته شده است و هنوز بازبینی متخصص انسانی نشده است.',
  ];
  return record;
}

function classifyTemplateSourceGap(q) {
  const bankExplanation = String(q.explanation ?? '');
  if (CORRUPT_RE.test(bankExplanation)) {
    return {
      reason_code: 'corrupt_bank_text',
      detail_code: 'corrupt_question_mark_prose',
      detail: 'متن توضیح بانک با رشتهٔ علامت سؤال مخدوش شده و متن قابل خواندن نیست؛ بازنویسی بدون منبع اصلی ممکن نیست.',
    };
  }
  if (bankExplanation.includes('کلید رسمی بازیابی‌شده')) {
    return {
      reason_code: 'bank_key_only_prose_missing',
      detail_code: 'key_only_recovered_key_prose',
      detail: 'متن توضیح بانک فقط کلید رسمی بازیابی‌شده را ثبت کرده و استدلال هفت‌بخشی ندارد؛ بازنویسی بدون منبع یا محاسبهٔ مستقل ممکن نیست.',
    };
  }
  if (bankExplanation.includes('کلید بازداوری')) {
    return {
      reason_code: 'bank_key_only_prose_missing',
      detail_code: 'key_only_adjudicated_key_prose',
      detail: 'متن توضیح بانک فقط کلید بازداوری را ذکر کرده و استدلال هفت‌بخشی ندارد؛ بازنویسی بدون منبع یا محاسبهٔ مستقل ممکن نیست.',
    };
  }
  const mapped = BANK_PROSE_ESCALATIONS.get(q.id);
  if (!mapped) {
    throw new Error(`Unclassified template bank prose conflict row: ${q.id}`);
  }
  return {
    reason_code: 'bank_prose_conflict_or_missing_shape',
    detail_code: mapped.detail_code,
    detail: mapped.detail,
  };
}

function buildExplanations(included, byQuestion, drafts) {
  const multiple = [];
  const rows = [];
  const metaByQuestion = new Map();
  const sourceGapItems = [];
  const escalationsExtra = { missing: [], owner: [], closed: [] };
  const counters = {
    official: 0,
    provisional: 0,
    provisional_valid_draft: 0,
    provisional_bank7: 0,
    provisional_template: 0,
    derived_verified: 0,
    derived_needs_review: 0,
    derived_with_valid_draft: 0,
    derived_prose_extracted: 0,
    derived_prose_fallback: 0,
    no_correct_option: 0,
    multi_answer: 0,
    unresolved_after_research: 0,
    unresolved_existing: 0,
    unresolved_missing: 0,
    unresolved_owner: 0,
    valid_drafts: 0,
    corrupt_drafts: 0,
    missing_drafts: 0,
  };
  const includedIds = new Set(included.map((q) => q.id));

  for (const q of included) {
    const info = byQuestion.get(q.id);
    const topic = {
      ...TOPICS_BY_COURSE[q.courseSectionId].find((t) => t.topic_id === info.topic_id),
    };
    const meta = COURSE_META[q.courseSectionId];
    const ids = parseQuestionKey(q.id);
    const hasBankKey =
      Number.isInteger(q.correctOption) &&
      q.correctOption >= 0 &&
      q.correctOption <= 3;
    const bankOption = hasBankKey ? q.correctOption + 1 : null;
    const draftEntry = drafts.get(q.id);
    const draftIsValid = draftEntry ? validateDraft(draftEntry.draft) : false;
    if (draftEntry) {
      if (draftIsValid) counters.valid_drafts += 1;
      else counters.corrupt_drafts += 1;
    } else {
      counters.missing_drafts += 1;
    }

    // 1. Owner-escalated rows remain unresolved until the owner decides.
    if (OWNER_ESCALATED_IDS.includes(q.id)) {
      const record = buildUnresolvedExplanation(q, topic, {
        adjudication_status: 'unresolved_after_research',
        short_rationale:
          'این سؤال در پروندهٔ تصمیم مالک قرار دارد و پیش‌نویس آن تا زمان تصمیم مالک اعمال نمی‌شود؛ پاسخ فعلی نامشخص است.',
        reason_claim:
          'این سؤال در گروه تصمیم مالک قرار دارد و تا اعلام نظر مالک، هیچ گزینه‌ای به‌عنوان پاسخ قطعی ثبت نمی‌شود.',
        limitations: [
          'تصمیم مالک دربارهٔ کلید یا اصلاح صورت سؤال هنوز اعلام نشده است.',
          'پیش‌نویس بازاستفاده تا تأیید مالک اعمال نمی‌شود و بانک دست‌نخورده مانده است.',
        ],
      });
      rows.push(record);
      metaByQuestion.set(q.id, { branch: 'unresolved_owner' });
      counters.unresolved_after_research += 1;
      counters.unresolved_owner += 1;
      escalationsExtra.owner.push(q.id);
      continue;
    }

    // 2. Negative bank statuses never get an option.
    if (NEGATIVE_STATUSES.has(q.verificationStatus)) {
      const record = buildUnresolvedExplanation(q, topic, {
        adjudication_status: q.verificationStatus,
        short_rationale:
          'این سؤال در بانک با وضعیت منفی/نامشخص ثبت شده است و پاسخ یکتایی برای آن تعیین نمی‌شود؛ داوری انسانی لازم است.',
        reason_claim:
          'وضعیت ثبت‌شدهٔ این سؤال در بانک منفی یا نامشخص است و هیچ گزینه‌ای به‌عنوان پاسخ قطعی ثبت نمی‌شود.',
        limitations: [
          'وضعیت داوری بانک برای این سؤال منفی یا نامشخص است و پاسخ یکتایی برای آن تعیین نشده است.',
          'داوری علمی مستقل و بازبینی متخصص انسانی برای این سؤال هنوز انجام نشده است.',
        ],
      });
      rows.push(record);
      metaByQuestion.set(q.id, { branch: `negative_${q.verificationStatus}` });
      counters[q.verificationStatus] += 1;
      if (q.verificationStatus === 'unresolved_after_research') counters.unresolved_existing += 1;
      continue;
    }

    // 3. Derived rows: keep derived status; option = bank key; 3 valid drafts use draft mapping.
    if (DERIVED_STATUSES.has(q.verificationStatus) && hasBankKey) {
      counters[q.verificationStatus] += 1;
      if (draftIsValid) {
        if (draftEntry.draft.answerOption !== bankOption) {
          throw new Error(`Derived draft disagrees with bank key for ${q.id}`);
        }
        rows.push(buildDerivedFromDraft(q, topic, draftEntry, bankOption, q.verificationStatus));
        counters.derived_with_valid_draft += 1;
        metaByQuestion.set(q.id, { branch: `derived_draft_${q.verificationStatus}` });
      } else {
        const built = buildDerivedFromBankProse(q, topic, q.verificationStatus);
        rows.push(built.record);
        if (built.usedBankProse) counters.derived_prose_extracted += 1;
        else counters.derived_prose_fallback += 1;
        metaByQuestion.set(q.id, { branch: `derived_prose_${q.verificationStatus}` });
      }
      continue;
    }

    // 4. Valid draft branches.
    if (draftIsValid) {
      const answerOption = draftEntry.draft.answerOption;
      if (hasBankKey && answerOption !== bankOption) {
        throw new Error(`Valid draft disagrees with bank key for ${q.id}`);
      }
      const parts = draftEntry.draft.parts;
      const isOfficial =
        q.verificationStatus === 'official_key_cited_in_reference' &&
        parts.validity === 'official' &&
        hasBankKey &&
        answerOption === bankOption;
      if (isOfficial) {
        const record = buildDraftBasedExplanation(q, topic, draftEntry, {
          adjudication_status: 'official',
          option: answerOption,
          basis: 'official_key',
          official_key_status: 'matched',
          conclusion: `بر پایهٔ این استدلال، گزینهٔ ${toFaDigits(answerOption)} به‌عنوان پاسخ درست ثبت می‌شود و این پاسخ با کلید رسمی ذکرشده در منبع مرجع هم‌راستا است.`,
          limitations: [
            'این رکورد بر پایهٔ پیش‌نویس توضیح هم‌راستا با کلید رسمی ساخته شده است؛ بازبینی متخصص انسانی هنوز انجام نشده است.',
          ],
        });
        rows.push(record);
        counters.official += 1;
        metaByQuestion.set(q.id, { branch: 'official' });
      } else {
        const basis =
          q.verificationStatus === 'official_key_cited_in_reference' && hasBankKey
            ? 'official_key'
            : 'provisional_analysis';
        const officialKeyStatus = hasBankKey ? 'unverified' : 'missing';
        const record = buildDraftBasedExplanation(q, topic, draftEntry, {
          adjudication_status: 'provisional',
          option: answerOption,
          basis,
          official_key_status: officialKeyStatus,
          conclusion:
            basis === 'official_key'
              ? `بر پایهٔ این استدلال، گزینهٔ ${toFaDigits(answerOption)} به‌عنوان پاسخ این سؤال ثبت می‌شود؛ این پاسخ با کلید ذکرشده در منبع مرجع هم‌راستاست اما کلید رسمی مستقلی تأیید نشده و بازبینی انسانی لازم است.`
              : `بر پایهٔ این استدلال، گزینهٔ ${toFaDigits(answerOption)} به‌عنوان پاسخ این سؤال ثبت می‌شود؛ این پاسخ موقت است و بازبینی متخصص انسانی لازم دارد.`,
          limitations: [
            basis === 'official_key'
              ? 'کلید در سند مرجع ذکر شده اما کلید رسمی مستقلی تأیید نشده است؛ بازبینی متخصص انسانی هنوز انجام نشده است.'
              : 'پاسخ فعلی تحلیل موقت و غیررسمی است و کلید رسمی تأییدشده ندارد؛ بازبینی متخصص انسانی لازم است.',
          ],
        });
        rows.push(record);
        counters.provisional += 1;
        counters.provisional_valid_draft += 1;
        metaByQuestion.set(q.id, { branch: 'provisional_valid_draft' });
      }
      continue;
    }

    // 5. No valid draft + bank key.
    if (hasBankKey) {
      const basis =
        q.verificationStatus === 'official_key_cited_in_reference' ? 'official_key' : 'provisional_analysis';
      const parsed = parseBankSevenPart(q.explanation);
      if (parsed) {
        rows.push(
          buildBankSevenPartExplanation(q, topic, parsed, { option: bankOption, basis }),
        );
        counters.provisional_bank7 += 1;
        metaByQuestion.set(q.id, { branch: 'provisional_bank7' });
      } else {
        rows.push(buildBankKeyTemplateExplanation(q, topic, { option: bankOption, basis }));
        counters.provisional_template += 1;
        metaByQuestion.set(q.id, { branch: 'provisional_template' });
        const gap = classifyTemplateSourceGap(q);
        sourceGapItems.push({
          question_id: q.id,
          course_id: meta.course_id,
          topic_id: info.topic_id,
          reason_code: gap.reason_code,
          status: 'open',
          detail_code: gap.detail_code,
          detail: gap.detail,
        });
      }
      counters.provisional += 1;
      continue;
    }

    // 6. No valid draft + no bank key => unresolved + missing_explanation escalation.
    const record = buildUnresolvedExplanation(q, topic, {
      adjudication_status: 'unresolved_after_research',
      short_rationale:
        'برای این سؤال نه پیش‌نویس توضیح معتبر و نه کلید بانکی در دسترس است؛ داوری آن به موج‌های بعدی موکول می‌شود.',
      reason_claim:
        'چون نه پیش‌نویس معتبر و نه کلید بانکی برای این سؤال موجود نیست، هیچ گزینه‌ای به‌عنوان پاسخ قطعی ثبت نمی‌شود.',
      limitations: [
        'کلید پاسخ برای این سؤال در بانک و اسناد مرجع موجود نیست.',
        'پیش‌نویس توضیح معتبری برای این سؤال وجود ندارد؛ داوری علمی مستقل هنوز انجام نشده است.',
      ],
    });
    rows.push(record);
    counters.unresolved_after_research += 1;
    counters.unresolved_missing += 1;
    metaByQuestion.set(q.id, { branch: 'unresolved_missing' });
    escalationsExtra.missing.push(q.id);
  }

  // Validate escalations membership and expected policies.
  for (const qid of OWNER_ESCALATED_IDS) {
    if (!includedIds.has(qid)) throw new Error(`Owner row not included: ${qid}`);
  }
  for (const qid of CLOSED_ESCALATED_IDS) {
    if (!includedIds.has(qid)) throw new Error(`Closed row not included: ${qid}`);
  }
  const missingSet = escalationsExtra.missing.slice().sort();
  const expectedMissing = MISSING_EXPLANATION_IDS.slice().sort();
  if (JSON.stringify(missingSet) !== JSON.stringify(expectedMissing)) {
    throw new Error(
      `Missing-explanation rows mismatch: got ${missingSet.join(',')} expected ${expectedMissing.join(',')}`,
    );
  }
  for (const qid of CLOSED_ESCALATED_IDS) {
    const branch = metaByQuestion.get(qid)?.branch;
    if (branch !== 'provisional_bank7') {
      throw new Error(`Closed escalation row ${qid} expected provisional_bank7, got ${branch}`);
    }
  }
  if (counters.official !== EXPECTED_OFFICIAL) {
    throw new Error(`Expected ${EXPECTED_OFFICIAL} official rows, got ${counters.official}`);
  }
  if (counters.unresolved_after_research !== EXPECTED_UNRESOLVED) {
    throw new Error(
      `Expected ${EXPECTED_UNRESOLVED} unresolved_after_research rows, got ${counters.unresolved_after_research}`,
    );
  }

  const gapCounts = {
    total: sourceGapItems.length,
    bank_key_only_prose_missing: sourceGapItems.filter((it) => it.reason_code === 'bank_key_only_prose_missing').length,
    corrupt_bank_text: sourceGapItems.filter((it) => it.reason_code === 'corrupt_bank_text').length,
    bank_prose_conflict_or_missing_shape: sourceGapItems.filter(
      (it) => it.reason_code === 'bank_prose_conflict_or_missing_shape',
    ).length,
  };
  if (gapCounts.total !== EXPECTED_SOURCE_GAPS) {
    throw new Error(`Expected ${EXPECTED_SOURCE_GAPS} open explanation source gaps, got ${gapCounts.total}`);
  }
  if (gapCounts.bank_key_only_prose_missing !== EXPECTED_SOURCE_GAP_KEY_ONLY) {
    throw new Error(
      `Expected ${EXPECTED_SOURCE_GAP_KEY_ONLY} key-only source gaps, got ${gapCounts.bank_key_only_prose_missing}`,
    );
  }
  if (gapCounts.corrupt_bank_text !== EXPECTED_SOURCE_GAP_CORRUPT) {
    throw new Error(`Expected ${EXPECTED_SOURCE_GAP_CORRUPT} corrupt source gaps, got ${gapCounts.corrupt_bank_text}`);
  }
  if (gapCounts.bank_prose_conflict_or_missing_shape !== EXPECTED_SOURCE_GAP_CONFLICT) {
    throw new Error(
      `Expected ${EXPECTED_SOURCE_GAP_CONFLICT} conflict source gaps, got ${gapCounts.bank_prose_conflict_or_missing_shape}`,
    );
  }
  const conflictIds = sourceGapItems
    .filter((it) => it.reason_code === 'bank_prose_conflict_or_missing_shape')
    .map((it) => it.question_id)
    .sort();
  const expectedConflictIds = [...BANK_PROSE_ESCALATIONS.keys()].sort();
  if (JSON.stringify(conflictIds) !== JSON.stringify(expectedConflictIds)) {
    throw new Error(`Conflict source gap ids mismatch: got ${conflictIds.join(',')}`);
  }

  const sourceGaps = {
    schema_version: 1,
    generated_by: GENERATED_BY,
    policy: 'no_guessed_explanations_and_no_forced_drafts',
    note: 'این فایل شکاف‌های باز توضیح را مستند می‌کند: ردیف‌هایی که در staging با متن قالبی ثبت شده‌اند چون متن استدلال هفت‌بخشی بانک یا در دسترس نیست یا فقط کلید را دارد یا با صورت سؤال یا گزینه‌ها ناسازگار است. هیچ توضیحی حدس زده نشده و داوری انسانی باز می‌ماند.',
    totals: gapCounts,
    items: sourceGapItems,
  };

  return { rows, metaByQuestion, counters, escalationsExtra, sourceGaps };
}

// ------------------------------------------------------------------------------- stage 2 escalations

function normalizeLegacyEscalations(repoRoot, includedIds) {
  const expDir = join(repoRoot, 'content/explanations');
  const items = [];
  const seenEscIds = new Set();
  let files = 0;
  for (const entry of readdirSync(expDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = join(expDir, entry.name, 'escalations.json');
    if (!existsSync(file)) continue;
    files += 1;
    let parsed;
    try {
      parsed = JSON.parse(stripBom(readFileSync(file, 'utf8')));
    } catch (error) {
      throw new Error(`Invalid escalation JSON in ${entry.name}: ${error.message}`);
    }
    const list = Array.isArray(parsed) ? parsed : parsed.escalations || parsed.items || [];
    if (!Array.isArray(list)) throw new Error(`Escalations file ${entry.name} has no item list`);
    list.forEach((item, idx) => {
      const qid = item?.id ?? item?.question_id;
      if (typeof qid !== 'string' || !qid) {
        throw new Error(`Escalation item without question id in ${entry.name}#${idx + 1}`);
      }
      if (!includedIds.has(qid)) {
        throw new Error(`Legacy escalation references excluded/unknown question ${qid} in ${entry.name}`);
      }
      let escalationId = `esc.${safeIdPart(entry.name)}.${idx + 1}`;
      if (seenEscIds.has(escalationId)) {
        let suffix = 2;
        while (seenEscIds.has(`${escalationId}-${suffix}`)) suffix += 1;
        escalationId = `${escalationId}-${suffix}`;
      }
      seenEscIds.add(escalationId);
      const pickText = (...values) => {
        for (const value of values) {
          if (typeof value !== 'string') continue;
          const trimmed = value.trim();
          if (!trimmed || CORRUPT_RE.test(trimmed)) continue;
          return trimmed;
        }
        return '';
      };
      const kind =
        pickText(item.kind, item.category, item.action) || 'legacy_escalation';
      const summary =
        pickText(item.reason, item.note, item.detail, item.reasonFa) ||
        `مورد ارجاع‌شده در دستهٔ ${entry.name} برای بازبینی انسانی.`;
      items.push({
        escalation_id: escalationId,
        question_id: qid,
        kind,
        status: item.status === 'closed' ? 'closed' : 'open',
        source_ref: `content/explanations/${entry.name}/escalations.json`,
        summary,
        raw: item,
      });
    });
  }
  return { files, items };
}

function buildEscalations(repoRoot, included, includedIds, escalationsExtra, bankById) {
  const legacy = normalizeLegacyEscalations(repoRoot, includedIds);

  const closuresPath = join(repoRoot, 'content/audit/explanation-escalation-closures.json');
  const closures = JSON.parse(stripBom(readFileSync(closuresPath, 'utf8')));
  const closureEntries = closures.entries || [];
  const ownerPath = join(repoRoot, 'content/explanations', OWNER_ESCALATION_DIR, 'escalations.json');
  const ownerParsed = JSON.parse(stripBom(readFileSync(ownerPath, 'utf8')));
  const ownerItems = Array.isArray(ownerParsed) ? ownerParsed : ownerParsed.escalations || ownerParsed.items || [];
  const ownerById = new Map(ownerItems.filter((it) => it?.id).map((it) => [it.id, it]));

  const items = [...legacy.items];
  const seenIds = new Set(items.map((it) => it.escalation_id));
  const pushUnique = (item) => {
    let id = item.escalation_id;
    if (seenIds.has(id)) {
      let suffix = 2;
      while (seenIds.has(`${id}-${suffix}`)) suffix += 1;
      id = `${id}-${suffix}`;
    }
    seenIds.add(id);
    items.push({ ...item, escalation_id: id });
  };

  // Owner decision pending rows.
  for (const qid of OWNER_ESCALATED_IDS) {
    const raw = ownerById.get(qid);
    pushUnique({
      escalation_id: `esc.owner_decision.${safeIdPart(qid.replace(/^q\./, ''))}`,
      question_id: qid,
      kind: 'open_owner_decision',
      status: 'open',
      source_ref: `content/explanations/${OWNER_ESCALATION_DIR}/escalations.json`,
      summary:
        'این سؤال در پروندهٔ تصمیم مالک قرار دارد؛ تا اعلام تصمیم مالک، هیچ پیش‌نویس یا کلیدی اعمال نمی‌شود و رکورد در وضعیت unresolved_after_research می‌ماند.',
      raw: raw ?? null,
    });
  }

  // Closed escalation rows (closed by audit_complete, not restored).
  for (const qid of CLOSED_ESCALATED_IDS) {
    const entry = closureEntries.find((x) => (x.id || x.question_id) === qid);
    if (!entry) throw new Error(`No closure entry for ${qid}`);
    if (entry.closedBy !== 'audit_complete') {
      throw new Error(`Closure entry ${qid} closedBy is ${entry.closedBy}, expected audit_complete`);
    }
    pushUnique({
      escalation_id: `esc.closed_escalation.${safeIdPart(qid.replace(/^q\./, ''))}`,
      question_id: qid,
      kind: 'closed_escalation',
      status: 'closed',
      closedBy: 'audit_complete',
      source_ref: 'content/audit/explanation-escalation-closures.json',
      summary: entry.reason || 'این ارجاع با تکمیل حسابرسی بسته شد و ردیف توضیحی بازیابی نشد.',
      raw: entry,
    });
  }

  // Missing explanation rows (no valid draft, no bank key).
  for (const qid of escalationsExtra.missing) {
    const q = bankById.get(qid);
    if (!q) throw new Error(`Missing-explanation question not found in bank: ${qid}`);
    pushUnique({
      escalation_id: `esc.missing_explanation.${safeIdPart(qid.replace(/^q\./, ''))}`,
      question_id: qid,
      kind: 'missing_explanation',
      status: 'open',
      source_ref: q._bank_file,
      summary:
        'برای این سؤال نه پیش‌نویس توضیح معتبر و نه کلید بانکی موجود است؛ هیچ کلیدی حدس زده نمی‌شود و داوری انسانی لازم است.',
      raw: null,
    });
  }

  const totals = {
    legacy_items: legacy.items.length,
    added_owner: OWNER_ESCALATED_IDS.length,
    closed: CLOSED_ESCALATED_IDS.length,
    missing_explanation: escalationsExtra.missing.length,
  };
  totals.total = items.length;

  return {
    schema_version: 1,
    generated_by: GENERATED_BY,
    answer_key_policy: 'no_guessed_keys_no_official_label',
    note: 'موارد باز و بستهٔ مرحلهٔ داوری. ارجاع‌های قدیمی از فایل‌های escalations.json حفظ شده‌اند؛ تصمیم‌های مالک، ارجاع‌های بسته‌شده و سؤالات بدون توضیح و کلید نیز به‌صورت افزودنی ثبت شده‌اند.',
    totals,
    items,
  };
}

// ------------------------------------------------------------------------------- stage 3

function buildStories(included, byQuestion, flashcards) {
  const questionsByTopic = new Map();
  for (const q of included) {
    const info = byQuestion.get(q.id);
    if (!questionsByTopic.has(info.topic_id)) questionsByTopic.set(info.topic_id, []);
    questionsByTopic.get(info.topic_id).push(q);
  }
  const cardsByTopic = new Map();
  for (const card of flashcards) {
    if (!cardsByTopic.has(card.topic_id)) cardsByTopic.set(card.topic_id, []);
    cardsByTopic.get(card.topic_id).push(card);
  }
  const stories = [];
  for (const [sectionId, meta] of Object.entries(COURSE_META)) {
    for (const topic of TOPICS_BY_COURSE[sectionId]) {
      const topicQuestions = questionsByTopic.get(topic.topic_id) ?? [];
      if (topicQuestions.length === 0) throw new Error(`Topic has no staged questions: ${topic.topic_id}`);
      const topicCards = cardsByTopic.get(topic.topic_id) ?? [];
      const sampleQuestions = topicQuestions.slice(0, 5);
      const sampleQids = sampleQuestions.map((q) => q.id);
      const sourceRefs = sampleQuestions.map((q) => parseQuestionKey(q.id).source_id);
      const misconceptions = topic.misconceptions?.length
        ? topic.misconceptions
        : ['اشتباه رایج ثبت‌شده‌ای برای این مبحث وجود ندارد و باید در بازبینی متخصص تکمیل شود.'];
      const claimDefs = [
        { n: 1, text: topic.summary },
        {
          n: 2,
          text: `مفاهیم کلیدی این مبحث: ${topic.key_concepts.join('، ')}. در staging، ${toFaDigits(topicQuestions.length)} سؤال از ${toFaDigits(topicQuestions.length)} صورت سؤال برای این مبحث ثبت شده است.`,
        },
        { n: 3, text: `اشتباه رایج در این مبحث: ${misconceptions[0]}` },
      ];
      const claimLedger = claimDefs.map((c) => ({
        claim_id: `cl.${sectionId}.${topic.slug}.${c.n}`,
        text: c.text,
        classification: 'attributed_interpretation',
        source_refs: sourceRefs.slice(0, 1),
        rights_status: 'pending_review',
      }));
      const title = `${topic.title} — ${meta.title}`;
      const synopsis = `یک اپیزود پیش‌نویس دربارهٔ ${topic.title} از درس ${meta.title} با تکیه بر سؤالات staged همین مبحث.`;
      const learningObjectives = [
        {
          objective_id: `obj.${sectionId}.${topic.slug}.1`,
          action_verb: 'explain',
          source_version: STAGING_VERSION,
          related_question_ids: sampleQids.slice(0, 3),
        },
        {
          objective_id: `obj.${sectionId}.${topic.slug}.2`,
          action_verb: 'distinguish',
          source_version: STAGING_VERSION,
          related_question_ids: sampleQids.slice(0, 3),
          ...(topicCards.length
            ? { related_flashcard_ids: topicCards.slice(0, 3).map((c) => c.card_id) }
            : {}),
        },
      ];
      const scenes = [
        {
          scene_id: `sc.${sectionId}.${topic.slug}.1`,
          order: 1,
          purpose: 'معرفی مبحث و مفاهیم کلیدی با تکیه بر سؤال‌های staged',
          characters: [],
          claim_ids: [`cl.${sectionId}.${topic.slug}.1`, `cl.${sectionId}.${topic.slug}.2`],
          explicit_teaching_summary: `مفاهیم اصلی ${topic.title} مرور می‌شود.`,
          retrieval_prompt: 'مفاهیم کلیدی این مبحث را نام ببرید.',
        },
        {
          scene_id: `sc.${sectionId}.${topic.slug}.2`,
          order: 2,
          purpose: 'مرور اشتباه رایج و جمع‌بندی',
          characters: [],
          claim_ids: [`cl.${sectionId}.${topic.slug}.3`],
          explicit_teaching_summary: `دام رایج ${topic.title} مرور می‌شود.`,
          retrieval_prompt: 'یک اشتباه رایج این مبحث را توضیح دهید.',
        },
      ];
      const referenceText = [
        title,
        synopsis,
        ...claimLedger.map((c) => `${toFaDigits(claimLedger.indexOf(c) + 1)}. ${c.text}`),
      ].join('\n');
      const ttsText = deriveTtsText(referenceText);
      stories.push({
        schema_version: 1,
        story_id: `story.${sectionId}.${topic.slug}.ep01`,
        episode_id: `ep.${sectionId}.${topic.slug}.ep01`,
        version: 1,
        course_id: meta.course_id,
        title,
        synopsis,
        language: 'fa',
        story_bible_ref: null,
        suitability_gate: 'HYBRID',
        learning_objectives: learningObjectives,
        scenes,
        claim_ledger: claimLedger,
        reference_text: referenceText,
        reference_text_sha256: sha256Hex(referenceText),
        tts_text: ttsText,
        tts_text_sha256: sha256Hex(ttsText),
        rights_status: 'pending_review',
        review_status: 'DRAFT',
      });
    }
  }
  return stories;
}

// ------------------------------------------------------------------------------- pipeline status

function buildCatalogIndex(repoRoot, { taxonomy, occurrences }) {
  const sets = taxonomy.field_codes.map((entry) => {
    const rows = occurrences.filter((occ) => occ.field_code === entry.field_code);
    const years = Object.keys(entry.by_year)
      .map(Number)
      .filter((y) => entry.by_year[String(y)] > 0)
      .sort((a, b) => a - b);
    return {
      field_code: entry.field_code,
      exam_level: entry.exam_level,
      title: entry.title,
      occurrence_count: rows.length,
      years,
      year_range: years.length ? [years[0], years[years.length - 1]] : [],
      by_year: entry.by_year,
      course_sections: entry.course_sections,
      staging_dir: STAGING_REL,
      source: 'all-courses-20261224',
      status: 'staged_pending_owner_review',
      rights_status: 'pending_review',
    };
  });

  const tourismDir = 'content/exam-import-staging/phd-tourism-2170-20261220';
  const tourismStatusPath = join(repoRoot, tourismDir, 'pipeline-status.json');
  if (existsSync(tourismStatusPath)) {
    let status = null;
    try {
      status = JSON.parse(stripBom(readFileSync(tourismStatusPath, 'utf8')));
    } catch {
      status = null;
    }
    const occurrencesCount = status?.stages?.stage1?.counts?.occurrences;
    if (!Number.isInteger(occurrencesCount)) {
      throw new Error('phd-tourism-2170 pipeline-status is missing stage1 occurrences count');
    }
    sets.push({
      field_code: '2170',
      exam_level: 'doctorate',
      title: 'گردشگری',
      occurrence_count: occurrencesCount,
      years: [],
      year_range: [],
      by_year: null,
      course_sections: [],
      staging_dir: tourismDir,
      source: 'separate_staging_untouched',
      status: status.status ?? 'staged_pending_owner_review',
      rights_status: status.rights_status ?? 'pending_review',
      taxonomy_version: status?.stages?.stage1?.taxonomy_version ?? null,
    });
  }

  const missingFieldRows = occurrences.filter((occ) => occ.field_code === 'MISSING_DATA');
  const missingByKind = {
    booklet_720A_english: missingFieldRows.filter((occ) => occ.booklet_code === '720A').length,
    single_rows_without_booklet_code: missingFieldRows.filter((occ) => occ.booklet_code === 'MISSING_DATA').length,
  };

  return {
    schema_version: 1,
    generated_by: GENERATED_BY,
    generated_at: new Date().toISOString(),
    note: 'نمایهٔ یکپارچهٔ مجموعه‌های امتحانی مدیریت برای مشاهدهٔ سال‌به‌سال و کدبه‌کد. مجموعهٔ ۲۱۷۰ در پوشهٔ مستقل خود دست‌نخورده می‌ماند و فقط خوانده می‌شود.',
    rights_status: 'pending_review',
    stage4_status: 'deferred_by_owner',
    sets,
    level_scope_totals: taxonomy.level_scope_totals,
    program_scope_totals: taxonomy.program_scope_totals,
    identity_notes: {
      field_code_policy: 'real_exam_set_code_or_MISSING_DATA_no_flat_management_label',
      missing_field_code_rows: missingFieldRows.length,
      missing_field_code_breakdown: missingByKind,
      missing_field_rows: missingFieldRows.map((occ) => ({
        occurrence_id: occ.occurrence_id,
        canonical_question_id: occ.canonical_question_id,
        exam_year: occ.exam_year,
        booklet_code: occ.booklet_code,
        printed_question_number: occ.printed_question_number,
        field_code: occ.field_code,
      })),
      tourism_2170_policy: 'kept_in_separate_staging_not_merged_or_edited',
      english_doctorate_cap_note:
        'در بانک برای دکتری ۱۴۰۳ تا ۱۴۰۵ سالانه ۴۰ سؤال انگلیسی هست؛ اختلاف با سقف رسمی اعلام‌شده (۳۰) بدون حذف داده ثبت شده و نیازمند بازبینی منبع رسمی است.',
      outside_master_16_course_sections: OUTSIDE_MASTER_16_SECTIONS,
    },
    courses: taxonomy.courses.map((course) => ({
      course_id: course.course_id,
      section_id: course.section_id,
      title: course.title,
      question_count: course.question_count,
      levels: course.levels,
      level_scope: course.level_scope,
      field_codes: course.field_codes,
      program_scope: course.program_scope,
    })),
  };
}

function buildPipelineStatus({
  included,
  excluded,
  taxonomy,
  occurrences,
  questionTopicRows,
  dossiers,
  flashcards,
  skippedFlashcards,
  flashcardSourceTotal,
  explanations,
  escalations,
  stories,
  lowConfidenceQueue,
  draftsInfo,
}) {
  const counters = explanations.counters;
  return {
    schema_version: 1,
    generated_by: GENERATED_BY,
    generated_at: new Date().toISOString(),
    staging_version: STAGING_VERSION,
    scope: 'all_management_courses',
    status: 'staged_pending_owner_review',
    pack_policy: 'additive_staging_only_locked_pack_untouched',
    rights_status: 'pending_review',
    field_code_policy: {
      policy: 'real_exam_set_code_or_MISSING_DATA_no_flat_management_label',
      field_codes: taxonomy.field_codes.map((f) => ({
        field_code: f.field_code,
        exam_level: f.exam_level,
        occurrence_count: f.occurrence_count,
      })),
      level_scope_totals: taxonomy.level_scope_totals,
      program_scope_totals: taxonomy.program_scope_totals,
      catalog_index: 'content/exam-import-staging/catalog-index.json',
      note: 'کد رشته از پیشوند شناسهٔ سؤال و رجیستری مجموعه‌های امتحانی گرفته شده است؛ ردیف‌های بدون کد قابل اثبات با MISSING_DATA ثبت شده‌اند و مجموعهٔ ۲۱۷۰ در staging مستقل خود دست‌نخورده مانده است.',
    },
    answer_key_policy: {
      policy: 'no_guessed_keys_no_official_label',
      official_criteria: 'official_key_cited_in_reference + valid draft + parts.validity=official + bank key + draft matches bank key',
      official_rows: counters.official,
      note: 'برچسب official فقط وقتی به کار رفته که همهٔ شرط‌های سیاست برقرار بوده است. هیچ کلیدی حدس زده نشده و کلیدهای مشتق‌شده هرگز official نامیده نمی‌شوند.',
    },
    stages: {
      stage1: {
        status: 'complete_candidate',
        outputs: [
          'stage1/occurrences.jsonl',
          'stage1/taxonomy.json',
          'stage1/question-topics.jsonl',
          'stage1/low-confidence-review-queue.jsonl',
          'stage1/topic-recurrence.json',
          'stage1/dossiers.jsonl',
          'stage1/flashcards.jsonl',
          'stage1/excluded-questions.json',
        ],
        counts: {
          occurrences: occurrences.length,
          courses: taxonomy.courses.length,
          topics: taxonomy.totals.topics,
          dossiers: dossiers.length,
          flashcards: flashcards.length,
          flashcards_skipped: skippedFlashcards.length,
          flashcards_source_total: flashcardSourceTotal,
          excluded: excluded.length,
          low_confidence_assignments: lowConfidenceQueue.length,
        },
        taxonomy_version: TAXONOMY_VERSION,
        low_confidence_threshold: LOW_CONFIDENCE_THRESHOLD,
        note: 'فقط سؤال‌های واقعی آزمون (شمارهٔ چاپی صحیح و بخش درس معتبر) در staging آمده‌اند؛ ردیف‌های کنارگذاشته‌شده در excluded-questions.json مستند شده‌اند. نگاشت موضوعی با روش و نمرهٔ اطمینان ثبت شده و ردیف‌های کم‌اعتماد در صف بازبینی جدا آمده‌اند.',
      },
      stage2: {
        status: 'complete_candidate_with_policy_split',
        outputs: [
          'stage2/explanations.jsonl',
          'stage2/derived-keys.json',
          'stage2/escalations.json',
          'stage2/explanation-source-gaps.json',
        ],
        counts: {
          explanations: explanations.rows.length,
          official: counters.official,
          provisional: counters.provisional,
          provisional_valid_draft: counters.provisional_valid_draft,
          provisional_bank7: counters.provisional_bank7,
          provisional_template: counters.provisional_template,
          derived_verified: counters.derived_verified,
          derived_needs_review: counters.derived_needs_review,
          derived_with_valid_draft: counters.derived_with_valid_draft,
          derived_prose_extracted: counters.derived_prose_extracted,
          derived_prose_fallback: counters.derived_prose_fallback,
          no_correct_option: counters.no_correct_option,
          multi_answer: counters.multi_answer,
          unresolved_after_research: counters.unresolved_after_research,
          unresolved_existing: counters.unresolved_existing,
          unresolved_missing: counters.unresolved_missing,
          unresolved_owner: counters.unresolved_owner,
          escalations: escalations.items.length,
          explanation_source_gaps: explanations.sourceGaps.totals.total,
          explanation_source_gap_bank_key_only: explanations.sourceGaps.totals.bank_key_only_prose_missing,
          explanation_source_gap_corrupt: explanations.sourceGaps.totals.corrupt_bank_text,
          explanation_source_gap_conflict_or_missing_shape:
            explanations.sourceGaps.totals.bank_prose_conflict_or_missing_shape,
          valid_drafts: counters.valid_drafts,
          corrupt_drafts: counters.corrupt_drafts,
          missing_drafts: counters.missing_drafts,
        },
        note: 'official فقط با معیار سیاست (کلید ذکرشده در مرجع + پیش‌نویس معتبر با validity=official + توافق با کلید بانک) ثبت شد. پیش‌نویس معتبر خارج از این معیار provisional است. پاسخ‌های derived با وضعیت خود و basis=provisional_analysis و official_key_status=missing ثبت شدند. وضعیت‌های منفی و سؤالات بدون پیش‌نویس/کلید با گزینهٔ null و چهار دلیل unresolved ثبت شدند.',
      },
      stage3: {
        status: 'complete_candidate_draft',
        outputs: ['stage3/stories.jsonl'],
        counts: { stories: stories.length, episodes: stories.length },
        note: 'برای هر مبحث یک اپیزود پیش‌نویس (DRAFT) با ارجاع به شناسه‌های واقعی staging ساخته شده است؛ حقوق pending_review و بازبینی انسانی الزامی است.',
      },
      stage4: {
        status: 'deferred_by_owner',
        outputs: [],
        counts: { audio_metadata: 0 },
        note: 'تولید صدا به درخواست مالک به تعویق افتاده است؛ خروجی مرحلهٔ ۴ ساخته نمی‌شود و مجوز وزن‌های مدل صدا (CC-BY-NC) پیش از هر انتشار عمومی باید روشن شود.',
      },
    },
    limitations: [
      'بازبینی متخصص انسانی برای همهٔ رکوردهای official، provisional، derived، منفی و نامشخص هنوز انجام نشده است.',
      'ردیف‌هایی که در بانک شمارهٔ سؤال یا بخش درس معتبر ندارند از staging خارج شده‌اند و در stage1/excluded-questions.json آمده‌اند.',
      `در برخی سؤالات، متن توضیح هفت‌بخشی بانک ناقص یا مخدوش است؛ این ردیف‌ها با متن قالبی و محدودیت صریح ثبت شده‌اند و شکاف باز آن‌ها در stage2/explanation-source-gaps.json مستند شده است (${toFaDigits(explanations.sourceGaps.totals.total)} ردیف).`,
      'فلش‌کارت‌ها فقط از کاتالوگ دست‌نویس موجود بازاستفاده شده‌اند؛ کارت‌های بدون نگاشت مبحث و آیتم‌های Anki خارج از staging مانده‌اند.',
      'داستان‌ها پیش‌نویس تحلیلی (DRAFT) هستند و متن علمی آن‌ها نیازمند بازبینی متخصص است.',
      'مرحلهٔ ۴ (صدا) به درخواست مالک و به دلیل وضعیت مجوز مدل صدا به تعویق افتاده است.',
      'ردیف‌های دکتری با کد رشتهٔ نامشخص (۴۰ سؤال زبان با دفترچهٔ 720A و ۹ ردیف تک‌سؤالی سال‌های ۱۳۹۴ تا ۱۴۰۲) با field_code برابر MISSING_DATA ثبت شده‌اند و هویت رشتهٔ آن‌ها نیازمند منبع رسمی است.',
      'در بانک برای دکتری ۱۴۰۳ تا ۱۴۰۵ در هر سال ۴۰ سؤال انگلیسی ثبت شده است؛ اختلاف با سقف رسمی اعلام‌شده (۳۰ سؤال) بدون حذف داده ثبت شده و نیازمند بازبینی منبع رسمی است.',
      'مجموعهٔ گردشگری ۲۱۷۰ در پوشهٔ staging مستقل خود نگهداری می‌شود و در فهرست یکپارچهٔ catalog-index.json فقط خوانده و نمایه شده است.',
      `نگاشت موضوعی با قواعد قطعی و نمرهٔ اطمینان انجام شده است؛ ${toFaDigits(lowConfidenceQueue.length)} ردیف با اطمینان کمتر از هفتاد صدم در stage1/low-confidence-review-queue.jsonl برای بازبینی انسانی قرار دارد و نمونه‌گیری انسانی پنج‌درصدی هر موج هنوز ثبت نشده است.`,
    ],
    next_steps: [
      'بازبینی متخصص انسانی رکوردهای official و provisional و پاسخ‌های derived پیش از هر استفادهٔ قطعی.',
      'تصمیم مالک دربارهٔ سه ردیف پروندهٔ مالک و شش سؤال بدون توضیح و کلید.',
      'تکمیل توضیح هفت‌بخشی برای ردیف‌هایی که متن بانک آن‌ها ناقص یا مخدوش است.',
      'تأیید مالک برای ورود خروجی‌های staging به AEL Pack و تصمیم دربارهٔ ازسرگیری مرحلهٔ ۴.',
    ],
  };
}

// ------------------------------------------------------------------------------- main

export function buildPipelineStaging(repoRoot = DEFAULT_REPO_ROOT) {
  const stagingRoot = join(repoRoot, STAGING_REL);
  const bank = loadBank(repoRoot);
  if (bank.included.length !== EXPECTED_INCLUDED) {
    throw new Error(`Expected ${EXPECTED_INCLUDED} included questions, got ${bank.included.length}`);
  }
  if (bank.excluded.length !== EXPECTED_EXCLUDED) {
    throw new Error(`Expected ${EXPECTED_EXCLUDED} excluded rows, got ${bank.excluded.length}`);
  }
  const included = bank.included;
  const bankById = new Map(included.map((q) => [q.id, q]));
  const includedIds = new Set(included.map((q) => q.id));

  const draftsInfo = loadDrafts(repoRoot);
  const topicResult = buildQuestionTopicRows(included);
  const byQuestion = topicResult.byQuestion;
  const lowConfidenceQueue = buildLowConfidenceReviewQueue(topicResult.rows);

  const explanations = buildExplanations(included, byQuestion, draftsInfo.drafts);
  const explanationsByQuestion = new Map(explanations.rows.map((row) => [row.question_id, row]));

  const occurrences = buildOccurrences(included, explanationsByQuestion, byQuestion);
  const excludedReport = buildExcludedReport(bank.excluded);
  const taxonomyFiles = buildTaxonomyFiles(included, topicResult.rows, byQuestion);
  const dossiers = buildDossiers(included, byQuestion);
  const flashcardResult = buildFlashcards();

  const escalations = buildEscalations(
    repoRoot,
    included,
    includedIds,
    explanations.escalationsExtra,
    bankById,
  );
  const stories = buildStories(included, byQuestion, flashcardResult.cards);
  const expectedStoryCount = taxonomyFiles.taxonomy.totals.topics;
  if (stories.length !== expectedStoryCount) {
    throw new Error(`Expected ${expectedStoryCount} stories, got ${stories.length}`);
  }

  const derivedKeys = {
    schema_version: 1,
    generated_by: GENERATED_BY,
    answer_key_policy: 'no_guessed_keys_no_official_label',
    note: 'هیچ کلید مشتق‌شدهٔ جدیدی در این موج ساخته نشد. پاسخ‌های derived_verified و derived_needs_review از بانک موجود با وضعیت خود و غیررسمی ثبت شده‌اند و جای کلید رسمی نیستند.',
    totals: { keys: 0 },
    keys: [],
  };

  writeJsonl(join(stagingRoot, 'stage1/occurrences.jsonl'), occurrences);
  writeJson(join(stagingRoot, 'stage1/taxonomy.json'), taxonomyFiles.taxonomy);
  writeJsonl(join(stagingRoot, 'stage1/question-topics.jsonl'), topicResult.rows);
  writeJsonl(join(stagingRoot, 'stage1/low-confidence-review-queue.jsonl'), lowConfidenceQueue);
  writeJson(join(stagingRoot, 'stage1/topic-recurrence.json'), taxonomyFiles.topicRecurrence);
  writeJsonl(join(stagingRoot, 'stage1/dossiers.jsonl'), dossiers);
  writeJsonl(join(stagingRoot, 'stage1/flashcards.jsonl'), flashcardResult.cards);
  writeJson(join(stagingRoot, 'stage1/excluded-questions.json'), excludedReport);

  writeJsonl(join(stagingRoot, 'stage2/explanations.jsonl'), explanations.rows);
  writeJson(join(stagingRoot, 'stage2/derived-keys.json'), derivedKeys);
  writeJson(join(stagingRoot, 'stage2/escalations.json'), escalations);
  writeJson(join(stagingRoot, 'stage2/explanation-source-gaps.json'), explanations.sourceGaps);

  writeJsonl(join(stagingRoot, 'stage3/stories.jsonl'), stories);

  const catalogIndex = buildCatalogIndex(repoRoot, {
    taxonomy: taxonomyFiles.taxonomy,
    occurrences,
  });
  writeJson(join(repoRoot, 'content/exam-import-staging/catalog-index.json'), catalogIndex);

  const pipelineStatus = buildPipelineStatus({
    included,
    excluded: bank.excluded,
    taxonomy: taxonomyFiles.taxonomy,
    occurrences,
    questionTopicRows: topicResult.rows,
    dossiers,
    flashcards: flashcardResult.cards,
    skippedFlashcards: flashcardResult.skipped,
    flashcardSourceTotal: flashcardResult.sourceTotal,
    explanations,
    escalations,
    stories,
    lowConfidenceQueue,
    draftsInfo,
  });
  writeJson(join(stagingRoot, 'pipeline-status.json'), pipelineStatus);

  return {
    stagingRoot,
    counts: {
      included: included.length,
      excluded: bank.excluded.length,
      occurrences: occurrences.length,
      courses: taxonomyFiles.taxonomy.courses.length,
      topics: taxonomyFiles.taxonomy.totals.topics,
      low_confidence_assignments: lowConfidenceQueue.length,
      dossiers: dossiers.length,
      flashcards: flashcardResult.cards.length,
      flashcards_skipped: flashcardResult.skipped.length,
      explanations: explanations.rows.length,
      official: explanations.counters.official,
      provisional: explanations.counters.provisional,
      provisional_valid_draft: explanations.counters.provisional_valid_draft,
      provisional_bank7: explanations.counters.provisional_bank7,
      provisional_template: explanations.counters.provisional_template,
      derived_verified: explanations.counters.derived_verified,
      derived_needs_review: explanations.counters.derived_needs_review,
      no_correct_option: explanations.counters.no_correct_option,
      multi_answer: explanations.counters.multi_answer,
      unresolved_after_research: explanations.counters.unresolved_after_research,
      escalations: escalations.items.length,
      explanation_source_gaps: explanations.sourceGaps.totals.total,
      stories: stories.length,
      valid_drafts: explanations.counters.valid_drafts,
      corrupt_drafts: explanations.counters.corrupt_drafts,
      missing_drafts: explanations.counters.missing_drafts,
    },
  };
}

const isDirectRun =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectRun) {
  try {
    const args = process.argv.slice(2);
    let repoRoot = DEFAULT_REPO_ROOT;
    const rootFlag = args.indexOf('--root');
    if (rootFlag !== -1 && args[rootFlag + 1]) repoRoot = resolve(args[rootFlag + 1]);
    const result = buildPipelineStaging(repoRoot);
    console.log('OK build-all-courses-pipeline-staging:', JSON.stringify(result.counts));
    console.log('staging:', result.stagingRoot);
  } catch (error) {
    console.error('FAIL build-all-courses-pipeline-staging:', error?.message || error);
    process.exitCode = 1;
  }
}
