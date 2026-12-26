#!/usr/bin/env node
// Systematic 10% sample audit for one lesson in the all-courses staging output.
// Usage: node scripts/audit/lesson-sample-10pct.mjs [--course marketing] [--share 0.1] [--out path]

import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';

const { values } = parseArgs({
  options: {
    course: { type: 'string', default: 'marketing' },
    share: { type: 'string', default: '0.1' },
    staging: { type: 'string', default: 'content/exam-import-staging/all-courses-20261224' },
    out: { type: 'string', default: 'content/audit/marketing-10pct-sample.json' },
    help: { type: 'boolean', default: false },
  },
});
if (values.help) {
  console.log('Usage: node scripts/audit/lesson-sample-10pct.mjs [--course marketing] [--share 0.1] [--out path]');
  process.exit(0);
}

const stageDir = values.staging;
const jsonl = (file) => fs.readFileSync(path.join(stageDir, file), 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(stageDir, file), 'utf8'));
const countBy = (arr, fn) => arr.reduce((acc, item) => {
  const key = String(fn(item));
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});

const taxonomy = readJson('stage1/taxonomy.json');
const courseSlug = values.course;
const course = taxonomy.courses.find((c) => c.section_id === courseSlug || c.course_slug === courseSlug);
if (!course) {
  console.error(`Course not found in taxonomy: ${courseSlug}`);
  process.exit(1);
}
const courseId = course.course_id;
const qTopics = jsonl('stage1/question-topics.jsonl').filter((r) => r.course_id === courseId);
const occurrences = jsonl('stage1/occurrences.jsonl').filter((r) => r.course_id === courseId);
const flashcards = jsonl('stage1/flashcards.jsonl').filter((r) => r.course_id === courseId);
const explanations = jsonl('stage2/explanations.jsonl');
const stories = jsonl('stage3/stories.jsonl').filter((r) => r.course_id === courseId);
const lowConf = jsonl('stage1/low-confidence-review-queue.jsonl').filter((r) => r.course_id === courseId);
const sourceGaps = JSON.parse(fs.readFileSync(path.join(stageDir, 'stage2/explanation-source-gaps.json'), 'utf8')).items;

// Bank uses 0-based correctOption; explanation final_answer.option_id is 1-based.
const bankFiles = [
  ['arshad', 'content/questions/bank-official_traced_arshad.json'],
  ['phd', 'content/questions/bank-official_traced_phd.json'],
];
const bankById = new Map();
const bankSourceById = new Map();
for (const [kind, file] of bankFiles) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const q of data.questions) {
    if (q.courseSectionId !== courseSlug) continue;
    bankById.set(q.id, q);
    bankSourceById.set(q.id, kind);
  }
}

const exByQ = new Map(explanations.map((r) => [r.question_id, r]));
const occById = new Map(occurrences.map((r) => [r.canonical_question_id, r]));
const gapIds = new Set(sourceGaps.map((g) => g.question_id));
const share = Number(values.share);
if (!Number.isFinite(share) || share <= 0 || share > 1) {
  console.error('share must be between 0 and 1');
  process.exit(1);
}
const step = Math.max(1, Math.round(1 / share));

const sortedQ = [...qTopics].sort((a, b) => {
  const oa = occById.get(a.question_id);
  const ob = occById.get(b.question_id);
  return (oa?.exam_year ?? 0) - (ob?.exam_year ?? 0)
    || String(oa?.booklet_code ?? '').localeCompare(String(ob?.booklet_code ?? ''))
    || (oa?.printed_question_number ?? 0) - (ob?.printed_question_number ?? 0)
    || a.question_id.localeCompare(b.question_id);
});
const sampleQ = sortedQ.filter((_, i) => i % step === 0);
const sampleCards = [...flashcards].sort((a, b) => a.card_id.localeCompare(b.card_id)).filter((_, i) => i % step === 0);
const sampleTopics = [...course.topics].sort((a, b) => a.topic_id.localeCompare(b.topic_id)).filter((_, i) => i % step === 0);
const sampleStories = [...stories].sort((a, b) => a.story_id.localeCompare(b.story_id)).filter((_, i) => i % step === 0);

const narrativeOf = (e) => JSON.stringify({
  steps: e?.reasoning_steps,
  rationales: e?.option_rationales,
  takeaway: e?.exam_takeaway,
  short: e?.short_rationale,
});
const TEMPLATE_MARKER = 'متن استدلال هفت‌بخشی کامل برای این سؤال در دسترس نیست';
const translationOrAmbiguity = /در ترجمه|ترجمه باید|ترجمهٔ گزینه|مبهم|ابهام|چندپهلو|دو تفسیر/;
const keyCaveat = /کلید رسمی مستقلی|بازبینی انسانی لازم|تأیید نشده/;

const sampleQuestions = sampleQ.map((row) => {
  const occ = occById.get(row.question_id);
  const ex = exByQ.get(row.question_id);
  const q = bankById.get(row.question_id);
  const bankAnswer1 = q && q.correctOption != null ? Number(q.correctOption) + 1 : null;
  const finalAnswer = ex?.final_answer?.option_id ?? null;
  const text = q?.questionText ?? '';
  const narrative = narrativeOf(ex);
  const flags = [];
  if (!q) flags.push('missing_in_bank');
  if (!ex) flags.push('missing_explanation');
  if (typeof text !== 'string' || text.trim().length < 10) flags.push('short_or_missing_question_text');
  if (q && (!Array.isArray(q.options) || q.options.length !== 4)) flags.push('options_not_four');
  if (q && Array.isArray(q.options) && q.options.some((o) => !String(o).trim())) flags.push('empty_option');
  if (q && Array.isArray(q.options) && new Set(q.options.map((o) => String(o).trim())).size < q.options.length) flags.push('duplicate_option_text');
  if (q && q.correctOption == null) flags.push('bank_missing_answer');
  if (bankAnswer1 != null && finalAnswer != null && Number(bankAnswer1) !== Number(finalAnswer)) flags.push('bank_explanation_answer_mismatch');
  if (q && finalAnswer != null && (finalAnswer < 1 || finalAnswer > (q.options?.length ?? 4))) flags.push('answer_out_of_range');
  if (row.assignment_confidence < 0.7) flags.push('low_topic_confidence');
  if (ex?.adjudication_status === 'provisional') flags.push('provisional_explanation');
  if (ex?.final_answer?.official_key_status === 'unverified') flags.push('unverified_official_key');
  if (ex?.adjudication_status === 'official' && ex?.final_answer?.official_key_status !== 'matched') flags.push('official_label_without_match');
  if (ex && !Array.isArray(ex.option_rationales)) flags.push('missing_option_rationales');
  if (ex?.option_rationales?.length !== 4) flags.push('option_rationale_count_not_four');
  if (ex?.option_rationales && ex.option_rationales.filter((r) => r.classification === 'supported').length !== 1) flags.push('supported_option_count_not_one');
  if (gapIds.has(row.question_id) || narrative.includes(TEMPLATE_MARKER)) flags.push('template_explanation');
  if (translationOrAmbiguity.test(narrative)) flags.push('translation_or_ambiguity_caveat');
  if (keyCaveat.test(narrative)) flags.push('key_caveat_in_narrative');
  return {
    question_id: row.question_id,
    bank_source: bankSourceById.get(row.question_id) ?? null,
    year: occ?.exam_year ?? null,
    booklet: occ?.booklet_code ?? null,
    question_number: occ?.printed_question_number ?? null,
    field_code: occ?.field_code ?? null,
    topic_id: row.topic_id,
    assignment_method: row.assignment_method,
    assignment_confidence: row.assignment_confidence,
    bank_answer_0based: q?.correctOption ?? null,
    explanation_answer_1based: finalAnswer,
    adjudication_status: ex?.adjudication_status ?? null,
    answer_basis: ex?.final_answer?.basis ?? null,
    official_key_status: ex?.final_answer?.official_key_status ?? null,
    flags: [...new Set(flags)],
  };
});

const sampleCardsDetailed = sampleCards.map((c) => ({
  card_id: c.card_id,
  topic_id: c.topic_id,
  layer: c.layer,
  origin: c.origin,
  front: c.front,
  flags: [
    ...(c.origin === 'topic_metadata_auto_generated' ? ['auto_generated_from_topic_metadata'] : []),
    ...(c.verified === false ? ['not_verified'] : []),
    ...(!('difficulty' in c) ? ['missing_difficulty'] : []),
    ...(!('lesson_level' in c) ? ['missing_lesson_level'] : []),
    ...(c.rights_status === 'pending_review' ? ['rights_pending_review'] : []),
    ...(c.review_required ? ['human_review_required'] : []),
  ],
}));

const sampleStoriesDetailed = sampleStories.map((s) => ({
  story_id: s.story_id,
  topic_id: s.topic_id,
  title: s.title,
  review_status: s.review_status,
  rights_status: s.rights_status,
  suitability_gate: s.suitability_gate,
  story_bible_ref: s.story_bible_ref,
  scenes: s.scenes?.length ?? 0,
  claims: s.claim_ledger?.length ?? 0,
  objectives: s.learning_objectives?.length ?? 0,
  flags: [
    ...(s.review_status === 'DRAFT' ? ['draft_not_reviewed'] : []),
    ...(s.rights_status === 'pending_review' ? ['rights_pending_review'] : []),
    ...(s.story_bible_ref == null ? ['missing_story_bible_ref'] : []),
    ...(s.scenes?.every((sc) => !sc.characters || sc.characters.length === 0) ? ['all_scenes_have_no_characters'] : []),
    ...(new Set(s.scenes?.map((sc) => sc.purpose)).size <= 2 ? ['generic_scene_purpose'] : []),
  ],
}));

const courseEx = qTopics.map((r) => exByQ.get(r.question_id)).filter(Boolean);
const courseGaps = sourceGaps.filter((g) => qTopics.some((r) => r.question_id === g.question_id));
const courseTemplateCount = courseEx.filter((e) => narrativeOf(e).includes(TEMPLATE_MARKER)).length;
const topicRows = course.topics.map((t) => ({
  topic_id: t.topic_id,
  question_count: t.question_count,
  share_pct: +(t.question_count / qTopics.length * 100).toFixed(1),
  low_confidence: qTopics.filter((r) => r.topic_id === t.topic_id && r.assignment_confidence < 0.7).length,
}));

const report = {
  schema_version: 1,
  generated_by: 'scripts/audit/lesson-sample-10pct.mjs',
  staging: stageDir,
  method: `Systematic sampling: sorted by year/booklet/question number, every ${step}th row (${(share * 100).toFixed(1)}% target). Cards/topics/stories sampled the same way after sorting by id.`,
  limitations: [
    'این ابزار نشانه‌های ساختاری و شواهد را می‌سنجد و درستی معنایی همهٔ توضیح‌ها را به‌طور مستقل تأیید نمی‌کند.',
    'بانک ارشد و دکتری هر دو بارگذاری می‌شوند؛ شاخص گزینه در بانک صفرپایه و در توضیح یک‌پایه است و پیش از مقایسه یکسان‌سازی می‌شود.',
  ],
  course: {
    course_id: courseId,
    section_id: course.section_id,
    title: course.title,
    questions: qTopics.length,
    topics: course.topics.length,
    cards: flashcards.length,
    stories: stories.length,
    bank_rows: bankById.size,
    excluded_bank_rows: bankById.size - qTopics.length,
  },
  sample: {
    questions: sampleQ.length,
    question_share_pct: +(sampleQ.length / qTopics.length * 100).toFixed(2),
    cards: sampleCards.length,
    card_share_pct: +(sampleCards.length / flashcards.length * 100).toFixed(2),
    topics: sampleTopics.length,
    topic_share_pct: +(sampleTopics.length / course.topics.length * 100).toFixed(2),
    stories: sampleStories.length,
    story_share_pct: +(sampleStories.length / stories.length * 100).toFixed(2),
    question_ids: sampleQ.map((r) => r.question_id),
    card_ids: sampleCards.map((c) => c.card_id),
    topic_ids: sampleTopics.map((t) => t.topic_id),
    story_ids: sampleStories.map((s) => s.story_id),
  },
  course_metrics: {
    low_confidence: lowConf.length,
    low_confidence_share_pct: +(lowConf.length / qTopics.length * 100).toFixed(1),
    assignment_methods: countBy(qTopics, (r) => r.assignment_method),
    explanation_status: countBy(courseEx, (e) => e.adjudication_status),
    official_key_matched: courseEx.filter((e) => e.final_answer?.official_key_status === 'matched').length,
    template_explanations: courseTemplateCount,
    source_gap_reasons: countBy(courseGaps, (g) => g.reason_code),
    cards_by_origin: countBy(flashcards, (c) => c.origin),
    cards_by_layer: countBy(flashcards, (c) => c.layer),
    cards_verified: flashcards.filter((c) => c.verified === true).length,
    cards_with_difficulty: flashcards.filter((c) => 'difficulty' in c).length,
    cards_with_lesson_level: flashcards.filter((c) => 'lesson_level' in c).length,
    stories_status: countBy(stories, (s) => s.review_status),
    stories_rights: countBy(stories, (s) => s.rights_status),
    topics: topicRows,
  },
  sample_question_flags: countBy(sampleQuestions.flatMap((q) => (q.flags.length ? q.flags : ['no_flag'])), (x) => x),
  sample_questions: sampleQuestions,
  sample_cards: sampleCardsDetailed,
  sample_topics: sampleTopics.map((t) => ({
    topic_id: t.topic_id,
    title: t.title,
    question_count: t.question_count,
    low_confidence: qTopics.filter((r) => r.topic_id === t.topic_id && r.assignment_confidence < 0.7).length,
    cards: flashcards.filter((c) => c.topic_id === t.topic_id).length,
  })),
  sample_stories: sampleStoriesDetailed,
};

fs.mkdirSync(path.dirname(values.out), { recursive: true });
fs.writeFileSync(values.out, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({
  out: values.out,
  course: `${courseId} (${course.title})`,
  sample: report.sample,
  course_metrics: {
    low_confidence_share_pct: report.course_metrics.low_confidence_share_pct,
    explanation_status: report.course_metrics.explanation_status,
    template_explanations: report.course_metrics.template_explanations,
    cards_verified: report.course_metrics.cards_verified,
    stories_status: report.course_metrics.stories_status,
  },
  sample_question_flags: report.sample_question_flags,
}, null, 2));
