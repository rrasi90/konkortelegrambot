/**
 * Builds the client runtime JSON for exam 2170 (PhD tourism management) from
 * the additive staging outputs. Nothing here is an official answer key; all
 * answer data carries a derived/non-official status.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = resolve(SCRIPT_DIR, '..', '..');
export const STAGING_REL = 'content/exam-import-staging/phd-tourism-2170-20261220';

const STATUS_MAP = new Map([
  ['independently_verified', 'independently_verified'],
  ['derived_verified', 'derived_verified'],
  ['derived_needs_review', 'derived_needs_review'],
  ['unresolved_after_research', 'unresolved_after_research'],
]);

const COURSE_BY_SLUG = {
  c1: { courseId: 'tourism_research_methods', courseTitle: 'روش‌های تحقیق در گردشگری' },
  c2: { courseId: 'tourism_policy', courseTitle: 'اصول و مبانی خط‌مشی‌گذاری در گردشگری' },
  c3: { courseId: 'tourism_planning_management', courseTitle: 'برنامه‌ریزی توسعه و مدیریت گردشگری' },
};

const COURSE_BY_ID = new Map();
for (const [slug, course] of Object.entries(COURSE_BY_SLUG)) {
  COURSE_BY_ID.set(`course.phd2170.${course.courseId}`, { slug, ...course });
}

function readJsonl(file) {
  return readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line) => JSON.parse(line));
}

export function buildRuntime(root = DEFAULT_REPO_ROOT) {
  const staging = join(root, STAGING_REL);
  const explanations = readJsonl(join(staging, 'stage2/explanations.jsonl'));
  const cards = readJsonl(join(staging, 'stage1/flashcards.jsonl'));
  const taxonomy = JSON.parse(readFileSync(join(staging, 'stage1/taxonomy.json'), 'utf8'));

  const topicById = new Map();
  for (const course of taxonomy.courses ?? []) {
    for (const topic of course.topics ?? []) {
      topicById.set(topic.topic_id, {
        courseSlug: course.course_slug,
        topicTitle: topic.title,
      });
    }
  }

  const runtimeExplanations = explanations.map((row) => {
    const status = STATUS_MAP.get(row.adjudication_status);
    if (!status) throw new Error(`unknown adjudication status for ${row.question_id}`);
    const answer = row.final_answer?.option_id ?? null;
    if (status !== 'unresolved_after_research' && !Number.isInteger(answer)) {
      throw new Error(`missing answer for ${row.question_id}`);
    }
    return {
      id: row.question_id,
      s: status,
      a: status === 'unresolved_after_research' ? null : answer,
      r: row.short_rationale ?? '',
      qi: row.question_interpretation ?? '',
      ce: row.concept_explanation ?? '',
      steps: (row.reasoning_steps ?? [])
        .map((step) => step.claim)
        .filter((claim) => typeof claim === 'string' && claim.trim().length > 0),
      opts: (row.option_rationales ?? [])
        .filter((opt) => opt.classification === 'supported' || opt.classification === 'unresolved')
        .map((opt) => ({
          n: opt.option_id,
          c: opt.classification,
          r: opt.rationale ?? '',
        })),
      takeaway: row.exam_takeaway ?? '',
      limits: row.limitations ?? [],
    };
  });

  const runtimeCards = cards.map((card) => {
    const course = COURSE_BY_ID.get(card.course_id);
    if (!course) throw new Error(`unknown card course for ${card.card_id}`);
    const topic = topicById.get(card.topic_id);
    if (!topic) throw new Error(`unknown card topic for ${card.card_id}`);
    if (!['L1', 'L2', 'L3'].includes(card.layer)) {
      throw new Error(`invalid layer for ${card.card_id}`);
    }
    return {
      id: card.card_id,
      courseId: course.courseId,
      courseTitle: course.courseTitle,
      topicId: card.topic_id,
      topicTitle: topic.topicTitle,
      layer: card.layer,
      front: card.front,
      back: card.back,
      tags: card.tags ?? [],
    };
  });

  const explanationsPath = join(root, 'src/data/phdTourism2170Explanations.json');
  const cardsPath = join(root, 'src/data/phdTourism2170Flashcards.json');
  writeFileSync(explanationsPath, JSON.stringify(runtimeExplanations), 'utf8');
  writeFileSync(cardsPath, JSON.stringify(runtimeCards), 'utf8');

  const counts = { total: runtimeExplanations.length, byStatus: {}, cards: runtimeCards.length };
  for (const row of runtimeExplanations) {
    counts.byStatus[row.s] = (counts.byStatus[row.s] ?? 0) + 1;
  }
  return { counts, explanationsPath, cardsPath };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = buildRuntime(DEFAULT_REPO_ROOT);
  console.log('OK build-phd-tourism-2170-runtime:', JSON.stringify(result.counts));
}
