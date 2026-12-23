#!/usr/bin/env node
// Builds the ADDITIVE staging outputs (stages 1, 2, 3) of the AEL 4-stage content
// pipeline for the PhD tourism exam (code 2170, 760 questions, 10 booklets, 1396-1405).
//
// - Reads canonical questions from src/data/phdTourism2170Docx.ts.
// - Uses the deterministic taxonomy in ./data/phd-tourism-2170-taxonomy.mjs.
// - Carries the hand-authored pilot explanations verbatim (stage2/pilot-explanations.jsonl)
//   and marks the remaining questions `unresolved_after_research` (never a guessed key).
// - Reads the authored story bodies (authored/stories.json), computes reference_text_sha256
//   and emits stage3/stories.jsonl.
// - Stage 4 (audio) is intentionally deferred by owner request; nothing is generated for it.
//
// Locked AEL Pack members, the runtime bundle, DB migrations and user data are never touched.
// Usage: node scripts/content/build-phd-tourism-2170-pipeline-staging.mjs [--root <dir>]

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  COURSE_META,
  TOPICS_BY_COURSE,
  TAXONOMY_VERSION,
  ASSIGNMENT_METHOD,
  classifyAll,
} from './data/phd-tourism-2170-taxonomy.mjs';
import { FLASHCARDS, FLASHCARD_VERSION } from './data/phd-tourism-2170-flashcards.mjs';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
export const STAGING_REL = 'content/exam-import-staging/phd-tourism-2170-20261220';
export const GENERATED_BY = 'scripts/content/build-phd-tourism-2170-pipeline-staging.mjs';

const EXAM_SET_CODE = '2170';
const EXAM_LEVEL = 'doctorate';
const EXPECTED_QUESTIONS = 760;
const YEARS = [1396, 1397, 1398, 1399, 1400, 1401, 1402, 1403, 1404, 1405];
const DUPLICATE_OPTION_IDS = [
  'q.phd2170.1397.134E.7',
  'q.phd2170.1400.333A.21',
  'q.phd2170.1400.333A.24',
];
const DEFECTIVE_QUESTION_ID = 'q.phd2170.1405.623A.23';
const DUPLICATE_POLICY = 'preserve_exact_word_options_no_auto_edit';

// ------------------------------------------------------------------------------- helpers

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
export function toFaDigits(value) {
  return String(value).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

function sha256Hex(input) {
  return createHash('sha256').update(input, 'utf8').digest('hex');
}

function normalizeArabic(text) {
  return String(text ?? '')
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function fingerprintQuestion(question) {
  const payload = [
    normalizeArabic(question.text),
    ...question.options.map((o) => normalizeArabic(o)),
  ].join('\n');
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

function readJsonlIfExists(filePath) {
  if (!existsSync(filePath)) return [];
  const raw = readFileSync(filePath, 'utf8');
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

// ------------------------------------------------------------------------------- question source

export function extractQuestionArrayText(tsSource) {
  const marker = 'PHD_TOURISM_2170_DOCX_QUESTIONS: YearlyKonkorQuestion[] = ';
  const start = tsSource.indexOf(marker);
  if (start === -1) throw new Error('Marker PHD_TOURISM_2170_DOCX_QUESTIONS not found in TS source');
  const bodyStart = start + marker.length;
  const end = tsSource.indexOf('\nexport const PHD_TOURISM_2170_BOOKLETS', bodyStart);
  if (end === -1) throw new Error('Marker PHD_TOURISM_2170_BOOKLETS not found in TS source');
  let raw = tsSource.slice(bodyStart, end).trim();
  raw = raw.replace(/;\s*$/, '').trim();
  raw = raw.replace(/\s+as\s+unknown\s+as\s+YearlyKonkorQuestion\[\]\s*$/, '').trim();
  raw = raw.replace(/;\s*$/, '').trim();
  return raw;
}

export function loadCanonicalQuestions(repoRoot = DEFAULT_REPO_ROOT) {
  const tsPath = join(repoRoot, 'src/data/phdTourism2170Docx.ts');
  const ts = readFileSync(tsPath, 'utf8');
  const raw = extractQuestionArrayText(ts);
  const questions = JSON.parse(raw);
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error('Canonical question array is empty');
  }
  return questions;
}

export function parseQuestionId(id) {
  const match = /^q\.phd2170\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/.exec(String(id));
  if (!match) throw new Error(`Unexpected canonical question id: ${id}`);
  return { year: Number(match[1]), control: match[2], number: Number(match[3]) };
}

export function occurrenceIdFor(id) {
  const { year, control, number } = parseQuestionId(id);
  return `occ.phd2170.${year}.${control.toLowerCase()}.${number}`;
}

export function sourceIdFor(id) {
  const { year, control, number } = parseQuestionId(id);
  return `src.phd2170.${year}.${control}.${number}`;
}

export function explanationIdFor(id) {
  const { year, control, number } = parseQuestionId(id);
  return `exp_phd2170_${year}_${control.toLowerCase()}_${number}_v1`;
}

// ------------------------------------------------------------------------------- stage 1

function buildOccurrences(questions) {
  return questions.map((q) => {
    const { year, control, number } = parseQuestionId(q.id);
    if (Number(q.examYear) !== year) {
      throw new Error(`examYear mismatch for ${q.id}: ${q.examYear} vs ${year}`);
    }
    if (Number(q.bookletQuestionNumber) !== number) {
      throw new Error(`printed number mismatch for ${q.id}: ${q.bookletQuestionNumber} vs ${number}`);
    }
    const sourceId = sourceIdFor(q.id);
    return {
      schema_version: 1,
      occurrence_id: occurrenceIdFor(q.id),
      canonical_question_id: q.id,
      canonical_question_version: 1,
      source_id: sourceId,
      exam_level: EXAM_LEVEL,
      field_code: EXAM_SET_CODE,
      course_id: COURSE_META[q.courseSectionId]?.course_id ?? q.courseSectionId,
      exam_year: year,
      booklet_code: control,
      printed_question_number: number,
      locator: `سؤال ${toFaDigits(number)}، بخش «${q.courseSectionTitle}»`,
      match_disposition: 'canonical_first_seen',
      content_fingerprint: fingerprintQuestion(q),
      similarity_score: null,
      verification_status: 'unverified',
      answer_key_status: 'missing',
      rights_status: 'pending_review',
      review_required: true,
    };
  });
}

function buildTopicIndex() {
  const index = new Map(); // topic_id -> { sectionId, topic, courseMeta }
  const byCourse = {};
  for (const [sectionId, meta] of Object.entries(COURSE_META)) {
    const topics = TOPICS_BY_COURSE[sectionId];
    if (!Array.isArray(topics) || topics.length === 0) {
      throw new Error(`Taxonomy module has no topics for ${sectionId}`);
    }
    byCourse[sectionId] = { meta, topics };
    for (const topic of topics) {
      if (index.has(topic.topic_id)) throw new Error(`Duplicate topic_id ${topic.topic_id}`);
      index.set(topic.topic_id, { sectionId, topic, meta });
    }
  }
  return { index, byCourse };
}

function buildClassification(questions) {
  const { index, byCourse } = buildTopicIndex();
  const classified = classifyAll(questions);
  if (!Array.isArray(classified) || classified.length !== questions.length) {
    throw new Error(`classifyAll must return ${questions.length} rows, got ${classified?.length}`);
  }
  const byQuestion = new Map();
  for (const row of classified) {
    const qid = row.question_id ?? row.questionId ?? row.id;
    if (!qid) throw new Error('classifyAll row without question_id');
    if (byQuestion.has(qid)) throw new Error(`classifyAll returned duplicate row for ${qid}`);
    byQuestion.set(qid, row);
  }
  const result = new Map();
  for (const q of questions) {
    const row = byQuestion.get(q.id);
    if (!row) throw new Error(`classifyAll is missing ${q.id}`);
    const topicId = row.topic_id ?? row.topicId;
    const entry = index.get(topicId);
    if (!entry) throw new Error(`classifyAll returned unknown topic ${topicId} for ${q.id}`);
    if (entry.sectionId !== q.courseSectionId) {
      throw new Error(`Topic ${topicId} belongs to ${entry.sectionId}, but ${q.id} is ${q.courseSectionId}`);
    }
    const courseId = COURSE_META[q.courseSectionId].course_id;
    if (row.course_id && row.course_id !== courseId) {
      throw new Error(`course_id mismatch for ${q.id}: ${row.course_id} vs ${courseId}`);
    }
    result.set(q.id, { topic_id: topicId, method: row.method || ASSIGNMENT_METHOD });
  }
  return { byQuestion: result, index, byCourse };
}

function buildTaxonomyAndTopicFiles(questions, classification) {
  const { byQuestion, byCourse } = classification;
  const questionById = new Map(questions.map((q) => [q.id, q]));

  // per-topic counts
  const stats = new Map(); // topic_id -> { total, by_year, question_ids }
  for (const topicId of byCourseTopics(byCourse)) {
    stats.set(topicId, {
      total: 0,
      by_year: Object.fromEntries(YEARS.map((y) => [String(y), 0])),
      question_ids: [],
    });
  }
  const questionTopicRows = [];
  for (const q of questions) {
    const c = byQuestion.get(q.id);
    const stat = stats.get(c.topic_id);
    if (!stat) throw new Error(`No stats bucket for topic ${c.topic_id}`);
    const year = parseQuestionId(q.id).year;
    stat.total += 1;
    stat.by_year[String(year)] += 1;
    stat.question_ids.push(q.id);
    questionTopicRows.push({
      schema_version: 1,
      question_id: q.id,
      occurrence_id: occurrenceIdFor(q.id),
      course_id: COURSE_META[q.courseSectionId].course_id,
      topic_id: c.topic_id,
      assignment_method: c.method,
      review_required: true,
    });
  }

  // taxonomy.json
  const byYearTotals = Object.fromEntries(YEARS.map((y) => [String(y), 0]));
  for (const q of questions) byYearTotals[String(parseQuestionId(q.id).year)] += 1;

  const courses = [];
  for (const [sectionId, { meta, topics }] of Object.entries(byCourse)) {
    const courseQuestions = questions.filter((q) => q.courseSectionId === sectionId);
    courses.push({
      course_id: meta.course_id,
      course_slug: meta.course_slug,
      section_id: sectionId,
      title: meta.title,
      question_count: courseQuestions.length,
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
  }

  const taxonomy = {
    schema_version: 1,
    taxonomy_version: TAXONOMY_VERSION,
    assignment_method: ASSIGNMENT_METHOD,
    generated_by: GENERATED_BY,
    exam_set_code: EXAM_SET_CODE,
    exam_level: EXAM_LEVEL,
    courses,
    totals: {
      courses: courses.length,
      topics: courses.reduce((sum, c) => sum + c.topics.length, 0),
      questions: questions.length,
      by_year: byYearTotals,
    },
  };

  // topic-recurrence.json
  const topicsRecurrence = [];
  const firstYearByTopic = new Map();
  for (const course of courses) {
    for (const topic of course.topics) {
      const stat = stats.get(topic.topic_id);
      const activeYears = YEARS.filter((y) => stat.by_year[String(y)] > 0);
      topicsRecurrence.push({
        topic_id: topic.topic_id,
        course_id: course.course_id,
        slug: topic.slug,
        title: topic.title,
        total: stat.total,
        by_year: stat.by_year,
        years_present: activeYears.length,
        first_year: activeYears[0] ?? null,
        last_year: activeYears[activeYears.length - 1] ?? null,
      });
      if (activeYears.length) firstYearByTopic.set(topic.topic_id, activeYears[0]);
    }
  }
  const ranked = [...topicsRecurrence].sort((a, b) =>
    b.total - a.total || a.topic_id.localeCompare(b.topic_id),
  );
  ranked.forEach((entry, index) => {
    entry.priority_rank = index + 1;
  });

  const topicRecurrence = {
    schema_version: 1,
    taxonomy_version: TAXONOMY_VERSION,
    generated_by: GENERATED_BY,
    totals: { topics: topicsRecurrence.length, questions: questions.length, by_year: byYearTotals },
    topics: topicsRecurrence,
  };

  // dossiers.jsonl (exactly one per topic)
  const dossiers = [];
  for (const course of courses) {
    for (const topic of course.topics) {
      const stat = stats.get(topic.topic_id);
      const misconceptions = topic.misconceptions.length
        ? topic.misconceptions
        : ['این مبحث هنوز اشتباه رایج ثبت‌شده ندارد و باید در بازبینی متخصص تکمیل شود.'];
      const claims = [
        {
          claim_id: `cl.${topic.topic_id}.1`,
          text: topic.summary,
          uncertainty: 'خلاصهٔ مبحث از مرور صورت سؤالات staging به دست آمده و نیازمند بازبینی متخصص است.',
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
        dossier_id: `dos.phd2170.${topic.topic_id}`,
        course_id: course.course_id,
        topic_id: topic.topic_id,
        title: `${topic.title} (${course.title})`,
        summary: `${topic.summary} مجموع سؤالات این مبحث در ده دفترچه ${toFaDigits(stat.total)} سؤال است.`,
        claims,
        question_ids: stat.question_ids,
        rights_status: 'pending_review',
        review_status: 'DRAFT',
        review_required: true,
      });
    }
  }

  // flashcards.jsonl
  const flashcards = FLASHCARDS.map((card) => {
    const meta = COURSE_META[Object.keys(COURSE_META).find((k) => COURSE_META[k].course_slug === card.course_slug)];
    if (!meta) throw new Error(`Unknown course_slug on card ${card.card_id}`);
    const courseTopics = byCourse[Object.keys(COURSE_META).find((k) => COURSE_META[k].course_slug === card.course_slug)].topics;
    if (!courseTopics.some((t) => t.topic_id === card.topic_id)) {
      throw new Error(`Card ${card.card_id} points to unknown topic ${card.topic_id}`);
    }
    return {
      schema_version: 1,
      card_id: card.card_id,
      course_id: meta.course_id,
      topic_id: card.topic_id,
      layer: card.layer,
      front: card.front,
      back: card.back,
      tags: card.tags ?? [],
      source: 'authored_staging_candidate',
      origin: 'authored',
      verified: false,
      rights_status: 'pending_review',
      review_required: true,
    };
  });
  const seenCardIds = new Set();
  for (const card of flashcards) {
    if (seenCardIds.has(card.card_id)) throw new Error(`Duplicate flashcard id ${card.card_id}`);
    seenCardIds.add(card.card_id);
  }

  return { taxonomy, questionTopicRows, topicRecurrence, dossiers, flashcards, stats };
}

function byCourseTopics(byCourse) {
  const ids = [];
  for (const { topics } of Object.values(byCourse)) {
    for (const t of topics) ids.push(t.topic_id);
  }
  return ids;
}

// ------------------------------------------------------------------------------- stage 2

function buildUnresolvedExplanation(question, topic) {
  const { year, control, number } = parseQuestionId(question.id);
  const sourceId = sourceIdFor(question.id);
  const explanationId = explanationIdFor(question.id);
  const courseTitle = COURSE_META[question.courseSectionId].title;
  const controlFa = toFaDigits(control);
  const sourceTitle = `دفترچهٔ آزمون دکتری مدیریت گردشگری سال ${toFaDigits(year)} (کد ۲۱۷۰، کد کنترل ${controlFa})`;
  const locator = `سؤال ${toFaDigits(number)}، بخش «${question.courseSectionTitle}»`;
  const keyConcepts = (topic.key_concepts || []).slice(0, 3).join('، ');

  return {
    schema_version: 1,
    explanation_id: explanationId,
    question_id: question.id,
    question_version: 1,
    status: 'candidate',
    adjudication_status: 'unresolved_after_research',
    depth_profile: 'standard',
    language: 'fa',
    final_answer: {
      option_id: null,
      basis: 'unresolved',
      official_key_status: 'missing',
    },
    short_rationale:
      'پاسخ این سؤال هنوز داوری علمی مستقل ندارد و کلید رسمی آن نیز در دسترس نیست؛ داوری آن در موج‌های بعدی انجام می‌شود.',
    question_interpretation: `این سؤال از مبحث «${topic.title}» در درس «${courseTitle}» پرسیده شده است و پاسخ قطعی آن تا زمان داوری مستقل نامشخص است.`,
    concept_explanation: `${topic.summary} مفاهیم کلیدی این مبحث عبارت‌اند از: ${keyConcepts || 'مفاهیم اصلی درس'}. برای تعیین پاسخ درست باید استدلال یا محاسبهٔ متناظر با هر گزینه با همین مفاهیم سنجیده شود.`,
    reasoning_steps: [
      {
        step: 1,
        claim: `صورت سؤال و چهار گزینهٔ آن از دفترچهٔ رسمی سال ${toFaDigits(year)} با کد کنترل ${controlFa} استخراج شده است.`,
        evidence_refs: [sourceId],
      },
      {
        step: 2,
        claim: `این سؤال در مبحث «${topic.title}» قرار می‌گیرد و مفاهیم مرتبط با آن ${keyConcepts || 'مفاهیم اصلی درس'} است.`,
        evidence_refs: [sourceId],
      },
      {
        step: 3,
        claim:
          'چون کلید رسمی در دسترس نیست و داوری علمی مستقل هنوز انجام نشده است، هیچ گزینه‌ای به عنوان پاسخ قطعی ثبت نمی‌شود.',
        evidence_refs: [sourceId],
      },
    ],
    option_rationales: [1, 2, 3, 4].map((optionId) => ({
      option_id: optionId,
      classification: 'unresolved',
      rationale: `گزینهٔ ${toFaDigits(optionId)} در انتظار داوری علمی مستقل است؛ برای تأیید یا رد آن باید استدلال یا محاسبهٔ متناظر با این گزینه بررسی شود.`,
      misconception: null,
      evidence_refs: [sourceId],
    })),
    exam_takeaway:
      'تا زمانی که داوری مستقل این سؤال انجام نشود، برای مرور نهایی یا پیش‌بینی پاسخ از آن استفاده نشود.',
    assumptions: ['گزینه‌های سؤال مطابق دفترچهٔ رسمی و بدون ویرایش حفظ شده‌اند.'],
    limitations: [
      'کلید رسمی پاسخ برای این سؤال در دسترس نیست.',
      'داوری علمی مستقل برای این سؤال هنوز انجام نشده است و رکورد در وضعیت نامشخص باقی می‌ماند.',
    ],
    sources: [
      {
        source_id: sourceId,
        title: sourceTitle,
        locator,
        url: null,
        evidence_tier: 'S4',
      },
    ],
    rights_status: 'pending_review',
    review: { status: 'pending', reviewer_role: null },
    version: 1,
  };
}

function readDerivedKeys(stagingRoot) {
  const keysPath = join(stagingRoot, 'stage2/derived-keys.json');
  if (!existsSync(keysPath)) return [];
  const parsed = JSON.parse(readFileSync(keysPath, 'utf8'));
  const list = Array.isArray(parsed) ? parsed : parsed.keys;
  if (!Array.isArray(list)) {
    throw new Error('stage2/derived-keys.json must be an array or an object with a keys array');
  }
  const allowed = new Set(['derived_verified', 'derived_needs_review']);
  const seen = new Set();
  for (const key of list) {
    if (!key || typeof key.question_id !== 'string') {
      throw new Error('derived-keys.json contains an entry without question_id');
    }
    if (seen.has(key.question_id)) {
      throw new Error(`derived-keys.json has duplicate question_id ${key.question_id}`);
    }
    seen.add(key.question_id);
    if (!Number.isInteger(key.answer) || key.answer < 1 || key.answer > 4) {
      throw new Error(`derived key for ${key.question_id} must have an integer answer 1..4`);
    }
    if (!allowed.has(key.adjudication_status)) {
      throw new Error(`derived key for ${key.question_id} has invalid adjudication_status`);
    }
    if (typeof key.rationale !== 'string' || key.rationale.trim().length === 0) {
      throw new Error(`derived key for ${key.question_id} is missing a rationale`);
    }
    if (DUPLICATE_OPTION_IDS.includes(key.question_id) || key.question_id === DEFECTIVE_QUESTION_ID) {
      throw new Error(`derived key must not be assigned to escalated question ${key.question_id}`);
    }
  }
  return list;
}

const DERIVED_STATUS_LIMITATION = {
  derived_verified:
    'این پاسخ حاصل استنتاج دوپاس مستقل است که هر دو پاس به یک گزینه رسیده‌اند و بازبینی متخصص انسانی هنوز انجام نشده است.',
  derived_needs_review:
    'استدلال‌های استنتاجی دربارهٔ این سؤال هم‌رأی نبوده‌اند و پاسخ ثبت‌شده نیازمند بازبینی متخصص انسانی است.',
};

function buildDerivedExplanation(question, topic, key) {
  const { year, control, number } = parseQuestionId(question.id);
  const sourceId = sourceIdFor(question.id);
  const explanationId = explanationIdFor(question.id);
  const courseTitle = COURSE_META[question.courseSectionId].title;
  const controlFa = toFaDigits(control);
  const sourceTitle = `دفترچهٔ آزمون دکتری مدیریت گردشگری سال ${toFaDigits(year)} (کد ۲۱۷۰، کد کنترل ${controlFa})`;
  const locator = `سؤال ${toFaDigits(number)}، بخش «${question.courseSectionTitle}»`;
  const keyConcepts = (topic.key_concepts || []).slice(0, 3).join('، ');
  const answer = key.answer;
  const answerFa = toFaDigits(answer);
  const rationale = toFaDigits(key.rationale.trim());

  return {
    schema_version: 1,
    explanation_id: explanationId,
    question_id: question.id,
    question_version: 1,
    status: 'candidate',
    adjudication_status: key.adjudication_status,
    depth_profile: 'standard',
    language: 'fa',
    final_answer: {
      option_id: answer,
      basis: 'provisional_analysis',
      official_key_status: 'missing',
    },
    short_rationale: rationale,
    question_interpretation: `این سؤال از مبحث «${topic.title}» در درس «${courseTitle}» پرسیده شده است و پاسخ استنتاجی آن گزینهٔ ${answerFa} است.`,
    concept_explanation: `${topic.summary} مفاهیم کلیدی این مبحث عبارت‌اند از: ${keyConcepts || 'مفاهیم اصلی درس'}. پاسخ این سؤال از تحلیل گزینه‌ها با همین مفاهیم به دست آمده است.`,
    reasoning_steps: [
      {
        step: 1,
        claim: `صورت سؤال و چهار گزینهٔ آن از دفترچهٔ رسمی سال ${toFaDigits(year)} با کد کنترل ${controlFa} استخراج شده است.`,
        evidence_refs: [sourceId],
      },
      {
        step: 2,
        claim: rationale,
        evidence_refs: [sourceId],
      },
      {
        step: 3,
        claim: `بر پایهٔ این استدلال، گزینهٔ ${answerFa} به‌عنوان پاسخ استنتاجی ثبت می‌شود؛ این پاسخ کلید رسمی نیست و وضعیت آن «${key.adjudication_status === 'derived_verified' ? 'استنتاجی دوپاس‌تأییدشده' : 'استنتاجی نیازمند بازبینی'}» است.`,
        evidence_refs: [sourceId],
      },
    ],
    option_rationales: [1, 2, 3, 4].map((optionId) =>
      optionId === answer
        ? {
            option_id: optionId,
            classification: 'supported',
            rationale,
            misconception: null,
            evidence_refs: [sourceId],
          }
        : {
            option_id: optionId,
            classification: 'contradicted',
            rationale: `گزینهٔ ${toFaDigits(optionId)} با استدلال بالا سازگار نیست و به‌عنوان پاسخ صحیح این سؤال پذیرفته نمی‌شود.`,
            misconception: null,
            evidence_refs: [sourceId],
          },
    ),
    exam_takeaway: `در این مبحث، تحلیل درست گزینه‌ها به گزینهٔ ${answerFa} می‌رسد؛ چون کلید رسمی در دسترس نیست، این نتیجه استنتاجی است و باید با احتیاط به کار رود.`,
    assumptions: ['گزینه‌های سؤال مطابق دفترچهٔ رسمی و بدون ویرایش حفظ شده‌اند.'],
    limitations: [
      'کلید رسمی پاسخ برای این سؤال در دسترس نیست و پاسخ فعلی استنتاجی و غیررسمی است.',
      DERIVED_STATUS_LIMITATION[key.adjudication_status],
    ],
    sources: [
      {
        source_id: sourceId,
        title: sourceTitle,
        locator,
        url: null,
        evidence_tier: 'S4',
      },
    ],
    rights_status: 'pending_review',
    review: { status: 'pending', reviewer_role: null },
    version: 1,
  };
}

function buildExplanations(questions, classification, pilotRows, derivedKeys) {
  const topicIndex = classification.index;
  const byQuestion = new Map();
  for (const row of pilotRows) {
    if (!row || typeof row.question_id !== 'string') {
      throw new Error('pilot-explanations.jsonl contains a row without question_id');
    }
    if (byQuestion.has(row.question_id)) {
      throw new Error(`pilot-explanations.jsonl has duplicate question_id ${row.question_id}`);
    }
    byQuestion.set(row.question_id, row);
  }
  const knownIds = new Set(questions.map((q) => q.id));
  for (const qid of byQuestion.keys()) {
    if (!knownIds.has(qid)) throw new Error(`pilot explanation refers to unknown question ${qid}`);
  }
  const derivedByQuestion = new Map();
  for (const key of derivedKeys) {
    if (!knownIds.has(key.question_id)) {
      throw new Error(`derived key refers to unknown question ${key.question_id}`);
    }
    if (byQuestion.has(key.question_id)) {
      throw new Error(`derived key must not overwrite pilot explanation ${key.question_id}`);
    }
    derivedByQuestion.set(key.question_id, key);
  }

  const rows = [];
  let verified = 0;
  let derivedVerified = 0;
  let derivedNeedsReview = 0;
  let unresolved = 0;
  for (const q of questions) {
    const pilot = byQuestion.get(q.id);
    if (pilot) {
      rows.push(pilot);
      if (pilot.adjudication_status === 'independently_verified') verified += 1;
      continue;
    }
    const entry = topicIndex.get(classification.byQuestion.get(q.id).topic_id);
    const key = derivedByQuestion.get(q.id);
    if (key) {
      rows.push(buildDerivedExplanation(q, entry.topic, key));
      if (key.adjudication_status === 'derived_verified') derivedVerified += 1;
      else derivedNeedsReview += 1;
    } else {
      rows.push(buildUnresolvedExplanation(q, entry.topic));
      unresolved += 1;
    }
  }
  return { rows, verified, derivedVerified, derivedNeedsReview, unresolved };
}

function buildEscalations(repoRoot, questions) {
  const duplicateReviewPath = join(
    repoRoot,
    'content/exam-key-evidence/phd-tourism-2170-duplicate-options-review.json',
  );
  const duplicateReview = existsSync(duplicateReviewPath)
    ? JSON.parse(readFileSync(duplicateReviewPath, 'utf8'))
    : { items: [] };
  const evidenceById = new Map((duplicateReview.items || []).map((item) => [item.id, item]));
  const questionById = new Map(questions.map((q) => [q.id, q]));

  const items = [];
  for (const qid of DUPLICATE_OPTION_IDS) {
    const evidence = evidenceById.get(qid);
    const group = evidence?.duplicateGroups?.[0];
    const indexes = Array.isArray(group?.indexes) ? group.indexes.map((i) => Number(i) + 1) : [];
    const optionLabel = indexes.length
      ? `گزینه‌های ${indexes.map((n) => toFaDigits(n)).join(' و ')} این سؤال در دفترچهٔ رسمی عیناً هم‌متن هستند`
      : 'دو گزینهٔ این سؤال در دفترچهٔ رسمی عیناً هم‌متن هستند';
    items.push({
      escalation_id: `esc.phd2170.dup.${parseQuestionId(qid).year}.${parseQuestionId(qid).control}.${parseQuestionId(qid).number}`,
      question_id: qid,
      kind: 'duplicate_options',
      policy: DUPLICATE_POLICY,
      status: 'open',
      source_ref: 'content/exam-key-evidence/phd-tourism-2170-duplicate-options-review.json',
      summary: `${optionLabel} و طبق سیاست حفظ عین گزینه‌های دفترچه ویرایش نمی‌شوند؛ برای تعیین پاسخ این سؤال داوری دستی لازم است.`,
    });
  }

  if (questionById.has(DEFECTIVE_QUESTION_ID)) {
    items.push({
      escalation_id: 'esc.phd2170.defective.1405.623A.23',
      question_id: DEFECTIVE_QUESTION_ID,
      kind: 'question_defective',
      policy: 'unresolved_after_research',
      status: 'open',
      source_ref: 'src/data/phdTourism2170Docx.ts',
      summary:
        'با فرمول استاندارد واریانس تفاضل دو متغیر تصادفی، مقدار کوواریانس برابر ۳ به دست می‌آید که در هیچ‌یک از گزینه‌ها نیست؛ بنابراین این سؤال ناقص است و به داوری انسانی ارجاع می‌شود.',
    });
  }

  return {
    schema_version: 1,
    generated_by: GENERATED_BY,
    answer_key_policy: 'no_guessed_keys_no_official_label',
    note: 'موارد باز مرحلهٔ داوری که پاسخ قطعی ندارند یا گزینه‌هایشان با سیاست حفظ عین دفترچه دست‌نخورده مانده است.',
    items,
  };
}

// ------------------------------------------------------------------------------- stage 3

function buildStories(repoRoot) {
  const authoredPath = join(repoRoot, STAGING_REL, 'authored/stories.json');
  if (!existsSync(authoredPath)) {
    throw new Error(`Missing authored story file: ${authoredPath}`);
  }
  const authored = JSON.parse(readFileSync(authoredPath, 'utf8'));
  const list = Array.isArray(authored) ? authored : authored.stories;
  if (!Array.isArray(list) || list.length === 0) {
    throw new Error('authored/stories.json must contain a non-empty array of stories');
  }
  const seenStory = new Set();
  const seenEpisode = new Set();
  return list.map((story) => {
    if (!story.story_id || seenStory.has(story.story_id)) {
      throw new Error(`Missing or duplicate story_id: ${story.story_id}`);
    }
    if (!story.episode_id || seenEpisode.has(story.episode_id)) {
      throw new Error(`Missing or duplicate episode_id: ${story.episode_id}`);
    }
    seenStory.add(story.story_id);
    seenEpisode.add(story.episode_id);
    if (typeof story.reference_text !== 'string' || story.reference_text.trim().length === 0) {
      throw new Error(`Story ${story.story_id} has no reference_text`);
    }
    const { reference_text_sha256: _ignored, ...rest } = story;
    return {
      ...rest,
      reference_text_sha256: sha256Hex(rest.reference_text),
      tts_text_sha256: rest.tts_text_sha256 ?? null,
      rights_status: 'pending_review',
      review_status: rest.review_status ?? 'DRAFT',
    };
  });
}

// ------------------------------------------------------------------------------- pipeline status

function buildPipelineStatus({ questions, taxonomy, occurrenceRows, explanations, escalations, stories, flashcards, dossiers }) {
  return {
    schema_version: 1,
    generated_by: GENERATED_BY,
    generated_at: new Date().toISOString(),
    exam_set_code: EXAM_SET_CODE,
    exam_level: EXAM_LEVEL,
    status: 'staged_pending_owner_review',
    pack_policy: 'additive_staging_only_locked_pack_untouched',
    official_answer_key: {
      status: 'missing',
      keyed: 0,
      keyless: questions.length,
      note: 'هیچ کلید رسمی برای سؤالات ۲۱۷۰ در منابع مخزن ثبت نشده است؛ هیچ کلیدی حدس زده نمی‌شود.',
    },
    rights_status: 'pending_review',
    stages: {
      stage1: {
        status: 'complete_candidate',
        outputs: [
          'stage1/occurrences.jsonl',
          'stage1/taxonomy.json',
          'stage1/question-topics.jsonl',
          'stage1/topic-recurrence.json',
          'stage1/flashcards.jsonl',
          'stage1/dossiers.jsonl',
        ],
        counts: {
          occurrences: occurrenceRows.length,
          courses: taxonomy.courses.length,
          topics: taxonomy.totals.topics,
          flashcards: flashcards.length,
          dossiers: dossiers.length,
        },
        taxonomy_version: TAXONOMY_VERSION,
      },
      stage2: {
        status: 'complete_candidate_with_derived_keys',
        outputs: [
          'stage2/pilot-explanations.jsonl',
          'stage2/derived-keys.json',
          'stage2/explanations.jsonl',
          'stage2/escalations.json',
        ],
        counts: {
          explanations: explanations.rows.length,
          independently_verified: explanations.verified,
          derived_verified: explanations.derivedVerified,
          derived_needs_review: explanations.derivedNeedsReview,
          unresolved_after_research: explanations.unresolved,
          escalations: escalations.items.length,
        },
        note: 'بیست توضیح پایلوت دست‌نویس با برچسب independently_verified می‌مانند. برای سؤالات بدون کلید رسمی، کلید استنتاجی غیررسمی از دو پاس مستقل ساخته شده و اختلاف‌ها داوری شده‌اند؛ رکوردهای حاصل با برچسب derived_verified یا derived_needs_review و basis برابر provisional_analysis ثبت می‌شوند. سؤالات دارای گزینه‌های هم‌متن، سؤال ناقص و سؤالات بدون پاسخ داوری‌شده همچنان unresolved_after_research هستند.',
      },
      stage3: {
        status: 'complete_candidate_draft',
        outputs: ['authored/stories.json', 'stage3/stories.jsonl'],
        counts: {
          stories: stories.length,
          episodes: stories.length,
        },
        note: 'سه اپیزود یک درس به ازای هر درس با وضعیت DRAFT و حقوق pending_review.',
      },
      stage4: {
        status: 'deferred_by_owner',
        outputs: [],
        counts: { audio_metadata: 0 },
        note: 'تولید صدا به درخواست مالک فعلاً کنار گذاشته شده است؛ خروجی مرحلهٔ ۴ ساخته نمی‌شود. مجوز وزن‌های پیش‌فرض مدل هم غیرتجاری است و پیش از هر انتشار عمومی باید روشن شود.',
      },
    },
    next_steps: [
      'بازبینی متخصص انسانی کلیدهای استنتاجی (derived_verified و derived_needs_review) و سؤالات unresolved_after_research پیش از هر استفادهٔ قطعی.',
      'تهیهٔ کلید رسمی آزمون ۲۱۷۰ در صورت دسترسی؛ هیچ‌یک از پاسخ‌های استنتاجی جای کلید رسمی نیست.',
      'بازبینی متخصص فلش‌کارت‌ها، پرونده‌ها و داستان‌ها و تأیید مالک پیش از ورود به AEL Pack.',
      'تصمیم مالک دربارهٔ از سرگیری مرحلهٔ ۴ و وضعیت مجوز مدل صدا.',
    ],
  };
}

// ------------------------------------------------------------------------------- main

export function buildPipelineStaging(repoRoot = DEFAULT_REPO_ROOT) {
  const questions = loadCanonicalQuestions(repoRoot);
  if (questions.length !== EXPECTED_QUESTIONS) {
    throw new Error(`Expected ${EXPECTED_QUESTIONS} canonical questions, got ${questions.length}`);
  }
  const stagingRoot = join(repoRoot, STAGING_REL);

  // Stage 1
  const occurrenceRows = buildOccurrences(questions);
  const classification = buildClassification(questions);
  const {
    taxonomy,
    questionTopicRows,
    topicRecurrence,
    dossiers,
    flashcards,
  } = buildTaxonomyAndTopicFiles(questions, classification);

  writeJsonl(join(stagingRoot, 'stage1/occurrences.jsonl'), occurrenceRows);
  writeJson(join(stagingRoot, 'stage1/taxonomy.json'), taxonomy);
  writeJsonl(join(stagingRoot, 'stage1/question-topics.jsonl'), questionTopicRows);
  writeJson(join(stagingRoot, 'stage1/topic-recurrence.json'), topicRecurrence);
  writeJsonl(join(stagingRoot, 'stage1/flashcards.jsonl'), flashcards);
  writeJsonl(join(stagingRoot, 'stage1/dossiers.jsonl'), dossiers);

  // Stage 2
  const pilotRows = readJsonlIfExists(join(stagingRoot, 'stage2/pilot-explanations.jsonl'));
  const derivedKeys = readDerivedKeys(stagingRoot);
  const explanations = buildExplanations(questions, classification, pilotRows, derivedKeys);
  const escalations = buildEscalations(repoRoot, questions);
  writeJsonl(join(stagingRoot, 'stage2/explanations.jsonl'), explanations.rows);
  writeJson(join(stagingRoot, 'stage2/escalations.json'), escalations);

  // Stage 3
  const stories = buildStories(repoRoot);
  writeJsonl(join(stagingRoot, 'stage3/stories.jsonl'), stories);

  // Status (stage 4 intentionally deferred)
  const pipelineStatus = buildPipelineStatus({
    questions,
    taxonomy,
    occurrenceRows,
    explanations,
    escalations,
    stories,
    flashcards,
    dossiers,
  });
  writeJson(join(stagingRoot, 'pipeline-status.json'), pipelineStatus);

  return {
    stagingRoot,
    counts: {
      occurrences: occurrenceRows.length,
      topics: taxonomy.totals.topics,
      flashcards: flashcards.length,
      dossiers: dossiers.length,
      explanations: explanations.rows.length,
      verified: explanations.verified,
      derived_verified: explanations.derivedVerified,
      derived_needs_review: explanations.derivedNeedsReview,
      unresolved: explanations.unresolved,
      escalations: escalations.items.length,
      stories: stories.length,
    },
    flashcards_version: FLASHCARD_VERSION,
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
    console.log('OK build-pipeline-staging:', JSON.stringify(result.counts));
    console.log('staging:', result.stagingRoot);
  } catch (error) {
    console.error('FAIL build-pipeline-staging:', error?.message || error);
    process.exitCode = 1;
  }
}
