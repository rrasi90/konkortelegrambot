#!/usr/bin/env node
// Independent validator for the additive all-courses staging outputs of the AEL
// 4-stage content pipeline (content/exam-import-staging/all-courses-20261224).
//
// It reuses the dependency-free JSON Schema subset validator exported by
// validate-pipeline-staging.mjs, then checks cross-file invariants:
// canonical question set equality, topic/course ownership, taxonomy and
// recurrence totals, dossier/flashcard/story structure, answer-key policy,
// escalation lifecycle, derived-key honesty, and pipeline-status consistency.
//
// Usage:
//   node scripts/content/validate-course-pipeline-staging.mjs [--root <dir>]
//
// Exit code 0 on OK, 1 on FAIL.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateAgainstSchema, SCHEMA_PATHS } from './validate-pipeline-staging.mjs';

const SCRIPT_REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DEFAULT_STAGING_RELATIVE = 'content/exam-import-staging/all-courses-20261224';
export const STAGING_VERSION = 'all-courses-staging-20261224';

export const EXPECTED = {
  occurrences: 6319,
  excluded: 305,
  bankRows: 6624,
  courses: 20,
  taxonomyVersion: 'all-courses-taxonomy-v2',
  topics: 131,
  dossiers: 131,
  flashcards: 452,
  lowConfidenceAssignments: 2460,
  explanations: 6319,
  official: 709,
  provisional: 5118,
  derivedVerified: 303,
  derivedNeedsReview: 171,
  noCorrectOption: 9,
  multiAnswer: 1,
  unresolved: 8,
  escalations: 2679,
  explanationSourceGaps: 694,
  sourceGapKeyOnly: 652,
  sourceGapCorrupt: 27,
  sourceGapConflict: 15,
  legacyEscalations: 2675,
  addedOwner: 0,
  closedEscalations: 4,
  missingExplanation: 0,
  stories: 131,
};

export const OWNER_ESCALATED_IDS = [];

export const CLOSED_ESCALATED_IDS = ['q.k1391.244', 'q.k1392.258', 'q.k1393.120', 'q.k1394.76'];

export const MISSING_EXPLANATION_IDS = [];

const FIELD_CODES = ['1142', '2162', '2169', 'MISSING_DATA'];
const LEVEL_SCOPES = new Set(['master_only', 'doctorate_only', 'shared_cross_level']);
const PROGRAM_SCOPES = new Set([
  'master_16_course_model',
  'doctorate_only_section',
  'outside_master_16_course_model_track',
]);

function expectedFieldCodeFor(occ) {
  if (occ.exam_level === 'master') return '1142';
  if (occ.exam_level === 'doctorate') {
    const id = String(occ.canonical_question_id || '');
    if (id.startsWith('q.phd2162.')) return '2162';
    if (id.startsWith('q.phd2169.')) return '2169';
    return 'MISSING_DATA';
  }
  return null;
}

const NEGATIVE_STATUSES = new Set(['no_correct_option', 'unresolved_after_research', 'multi_answer', 'question_defective']);
const DERIVED_STATUSES = new Set(['derived_verified', 'derived_needs_review']);
const ASSIGNMENT_METHODS = new Set([
  'keyword_rule_classification',
  'english_structural_classification',
  'course_default_fallback',
  'exam_block_subject_layout',
  'exam_section_layout',
]);
const METHOD_CONFIDENCE = {
  keyword_rule_classification: new Set([0.45, 0.65, 0.9]),
  english_structural_classification: new Set([0.65, 0.9]),
  course_default_fallback: new Set([0.35]),
  exam_block_subject_layout: new Set([0.9]),
  exam_section_layout: new Set([0.9]),
};
const LOW_CONFIDENCE_THRESHOLD = 0.7;
const TOPIC_SHARE_EXCEPTIONS = new Set(['english.reading', 'phd_aptitude.verbal']);
const REVIEW_REASONS = new Set([
  'course_default_fallback',
  'keyword_tie',
  'keyword_weak_match',
  'english_structural_low_confidence',
  'low_assignment_confidence',
]);
const CORRUPT_RE = /\?{4,}/;
const FLASHCARD_ID_RE = /^fc\.[a-z0-9][a-z0-9._-]*$/;
const STORY_ID_RE = /^story\.[a-z0-9][a-z0-9._-]*\.ep[0-9]{2}$/;
const EPISODE_ID_RE = /^ep\.[a-z0-9][a-z0-9._-]*\.ep[0-9]{2}$/;
const FLASHCARD_SOURCE_ORIGIN = new Map([
  ['existing_authored_catalog_candidate', 'existing_authored_catalog'],
  ['topic_metadata_flashcard_candidate', 'topic_metadata_auto_generated'],
]);
const SOURCE_GAP_REASONS = new Set([
  'bank_key_only_prose_missing',
  'corrupt_bank_text',
  'bank_prose_conflict_or_missing_shape',
]);
const EXPLANATION_TEMPLATE_MARKER = 'متن استدلال هفت‌بخشی کامل برای این سؤال در دسترس نیست';

// ---------------------------------------------------------------------------
// File helpers
// ---------------------------------------------------------------------------

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function toAbs(root, relPath) {
  return join(root, ...relPath.split('/'));
}

function readJsonlFile(repoRoot, relPath, errors) {
  const abs = toAbs(repoRoot, relPath);
  if (!existsSync(abs)) {
    errors.push(`${relPath}: file is missing`);
    return null;
  }
  let text;
  try {
    text = readFileSync(abs, 'utf8');
  } catch (err) {
    errors.push(`${relPath}: cannot read file: ${err.message}`);
    return null;
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  const lines = text.split(/\r?\n/);
  const records = [];
  for (let i = 0; i < lines.length; i += 1) {
    const raw = lines[i].trim();
    if (!raw) continue;
    const line = i + 1;
    try {
      records.push({ line, value: JSON.parse(raw) });
    } catch (err) {
      errors.push(`${relPath}:${line}: invalid JSON: ${err.message}`);
    }
  }
  return records;
}

function readJsonFile(repoRoot, relPath, errors) {
  const abs = toAbs(repoRoot, relPath);
  if (!existsSync(abs)) {
    errors.push(`${relPath}: file is missing`);
    return null;
  }
  let text;
  try {
    text = readFileSync(abs, 'utf8');
  } catch (err) {
    errors.push(`${relPath}: cannot read file: ${err.message}`);
    return null;
  }
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  try {
    return { value: JSON.parse(text) };
  } catch (err) {
    errors.push(`${relPath}: invalid JSON: ${err.message}`);
    return null;
  }
}

function reportSchemaErrors(schema, value, label, line, errors) {
  if (!schema) return;
  const found = validateAgainstSchema(schema, value);
  const prefix = line != null ? `${label}:${line}` : label;
  for (const item of found) {
    errors.push(`${prefix}: ${item.path || '(root)'}: ${item.message}`);
  }
}

function sha256Hex(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function sortedKeys(obj) {
  return Object.keys(obj || {}).sort();
}

function sameJson(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

function sameStringSet(a, b) {
  if (a.size !== b.size) return false;
  for (const item of a) if (!b.has(item)) return false;
  return true;
}

function sumsTo(value, expected) {
  return Object.values(value || {}).reduce((sum, n) => sum + (typeof n === 'number' ? n : 0), 0) === expected;
}

function expectedReviewReason(row) {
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

function findForbiddenOfficialLabels(value, path, hits) {
  if (Array.isArray(value)) {
    value.forEach((item, i) => findForbiddenOfficialLabels(item, `${path}[${i}]`, hits));
    return;
  }
  if (!isPlainObject(value)) return;
  for (const [key, child] of Object.entries(value)) {
    const childPath = `${path}.${key}`;
    if (
      typeof child === 'string' &&
      ['adjudication_status', 'status', 'label', 'basis', 'key_status', 'official_key_status'].includes(key) &&
      ['official', 'official_key', 'matched'].includes(child)
    ) {
      hits.push(`${childPath}=${JSON.stringify(child)}`);
    }
    if (isPlainObject(child) || Array.isArray(child)) {
      findForbiddenOfficialLabels(child, childPath, hits);
    }
  }
}

// ---------------------------------------------------------------------------
// Main validator
// ---------------------------------------------------------------------------

export function validateCoursePipelineStaging(repoRoot = SCRIPT_REPO_ROOT, options = {}) {
  const errors = [];
  const summary = {
    occurrences: 0,
    courses: 0,
    topics: 0,
    dossiers: 0,
    flashcards: 0,
    explanations: 0,
    official: 0,
    provisional: 0,
    derivedVerified: 0,
    derivedNeedsReview: 0,
    noCorrectOption: 0,
    multiAnswer: 0,
    unresolved: 0,
    escalations: 0,
    explanationSourceGaps: 0,
    sourceGapKeyOnly: 0,
    sourceGapCorrupt: 0,
    sourceGapConflict: 0,
    stories: 0,
    lowConfidenceAssignments: 0,
    audioMetadata: 0,
    stage4: 'absent',
  };
  // `options.stagingRelative` is intentionally not supported: this validator is
  // bound to the dated all-courses snapshot so counts stay auditable.
  const stagingBase = DEFAULT_STAGING_RELATIVE;
  const p = (sub) => `${stagingBase}/${sub}`;
  const stagingAbs = toAbs(repoRoot, stagingBase);

  if (!existsSync(stagingAbs)) {
    errors.push(`${stagingBase}: staging directory is missing`);
  }

  // ---- Schemas -----------------------------------------------------------
  const schemas = { occurrence: null, explanation: null, story: null };
  for (const key of ['occurrence', 'explanation', 'story']) {
    const loaded = readJsonFile(repoRoot, SCHEMA_PATHS[key], errors);
    if (loaded && !isPlainObject(loaded.value)) {
      errors.push(`${SCHEMA_PATHS[key]}: schema root must be a JSON object`);
    } else if (loaded) {
      schemas[key] = loaded.value;
    }
  }

  // ---- Load files --------------------------------------------------------
  const occRows = readJsonlFile(repoRoot, p('stage1/occurrences.jsonl'), errors);
  const qtRows = readJsonlFile(repoRoot, p('stage1/question-topics.jsonl'), errors);
  const dossierRows = readJsonlFile(repoRoot, p('stage1/dossiers.jsonl'), errors);
  const flashcardRows = readJsonlFile(repoRoot, p('stage1/flashcards.jsonl'), errors);
  const expRows = readJsonlFile(repoRoot, p('stage2/explanations.jsonl'), errors);
  const storyRows = readJsonlFile(repoRoot, p('stage3/stories.jsonl'), errors);
  const lowConfQueueRows = readJsonlFile(repoRoot, p('stage1/low-confidence-review-queue.jsonl'), errors);
  const taxonomyLoaded = readJsonFile(repoRoot, p('stage1/taxonomy.json'), errors);
  const recurrenceLoaded = readJsonFile(repoRoot, p('stage1/topic-recurrence.json'), errors);
  const excludedLoaded = readJsonFile(repoRoot, p('stage1/excluded-questions.json'), errors);
  const derivedKeysLoaded = readJsonFile(repoRoot, p('stage2/derived-keys.json'), errors);
  const escalationsLoaded = readJsonFile(repoRoot, p('stage2/escalations.json'), errors);
  const explanationSourceGapsLoaded = readJsonFile(repoRoot, p('stage2/explanation-source-gaps.json'), errors);
  const statusLoaded = readJsonFile(repoRoot, p('pipeline-status.json'), errors);
  const catalogLoaded = readJsonFile(repoRoot, 'content/exam-import-staging/catalog-index.json', errors);

  const occurrences = (occRows || []).map((r) => r.value);
  const questionTopics = (qtRows || []).map((r) => r.value);
  const dossiers = (dossierRows || []).map((r) => r.value);
  const flashcards = (flashcardRows || []).map((r) => r.value);
  const explanations = (expRows || []).map((r) => r.value);
  const stories = (storyRows || []).map((r) => r.value);
  const lowConfidenceQueue = (lowConfQueueRows || []).map((r) => r.value);

  // ---- Stage 1: occurrences ---------------------------------------------
  const occFieldCounts = new Map();
  const occFieldYears = new Map();
  const courseOccSeen = new Map(); // course_id -> { levels:Set, fields:Set, fieldCounts:{} }
  if (occRows) {
    const occurrenceIds = new Set();
    const canonicalIds = new Set();
    const occurrenceByQ = new Map();
    occRows.forEach(({ line, value: rec }) => {
      const rel = p('stage1/occurrences.jsonl');
      const at = (field) => `${rel}:${line}: ${field}`;
      reportSchemaErrors(schemas.occurrence, rec, rel, line, errors);
      if (!isPlainObject(rec)) return;
      const expectedField = expectedFieldCodeFor(rec);
      if (expectedField && rec.field_code !== expectedField) {
        errors.push(`${at('field_code')}: expected "${expectedField}" for ${rec.canonical_question_id}, got ${JSON.stringify(rec.field_code)}`);
      }
      if (typeof rec.field_code === 'string') {
        occFieldCounts.set(rec.field_code, (occFieldCounts.get(rec.field_code) || 0) + 1);
        if (!occFieldYears.has(rec.field_code)) occFieldYears.set(rec.field_code, {});
        const byYear = occFieldYears.get(rec.field_code);
        if (typeof rec.exam_year === 'number') {
          byYear[String(rec.exam_year)] = (byYear[String(rec.exam_year)] || 0) + 1;
        }
      }
      if (typeof rec.course_id === 'string') {
        if (!courseOccSeen.has(rec.course_id)) {
          courseOccSeen.set(rec.course_id, { levels: new Set(), fields: new Set(), fieldCounts: {} });
        }
        const seen = courseOccSeen.get(rec.course_id);
        if (typeof rec.exam_level === 'string') seen.levels.add(rec.exam_level);
        if (typeof rec.field_code === 'string') {
          seen.fields.add(rec.field_code);
          seen.fieldCounts[rec.field_code] = (seen.fieldCounts[rec.field_code] || 0) + 1;
        }
      }
      if (typeof rec.occurrence_id === 'string') {
        if (occurrenceIds.has(rec.occurrence_id)) errors.push(`${at('occurrence_id')}: duplicate "${rec.occurrence_id}"`);
        occurrenceIds.add(rec.occurrence_id);
      }
      if (typeof rec.canonical_question_id === 'string') {
        if (canonicalIds.has(rec.canonical_question_id)) {
          errors.push(`${at('canonical_question_id')}: duplicate occurrence for "${rec.canonical_question_id}"`);
        }
        canonicalIds.add(rec.canonical_question_id);
        occurrenceByQ.set(rec.canonical_question_id, rec);
      }
      if (rec.rights_status !== 'pending_review') {
        errors.push(`${at('rights_status')}: must be "pending_review", got ${JSON.stringify(rec.rights_status)}`);
      }
      if (rec.match_disposition !== 'canonical_first_seen') {
        errors.push(`${at('match_disposition')}: must be "canonical_first_seen", got ${JSON.stringify(rec.match_disposition)}`);
      }
    });
    summary.occurrences = occurrences.length;
    if (occurrences.length !== EXPECTED.occurrences) {
      errors.push(`${p('stage1/occurrences.jsonl')}: expected ${EXPECTED.occurrences} occurrences, got ${occurrences.length}`);
    }
    summary._canonicalIds = canonicalIds;
    summary._occurrenceByQ = occurrenceByQ;
    summary._occurrenceIds = occurrenceIds;
    summary.field_codes = Object.fromEntries([...occFieldCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])));
  }
  const canonicalIds = summary._canonicalIds || new Set();
  const occurrenceByQ = summary._occurrenceByQ || new Map();
  const occurrenceIds = summary._occurrenceIds || new Set();
  const canonicalKnown = Boolean(occRows);

  // ---- Stage 1: taxonomy ------------------------------------------------
  let taxonomy = null;
  const topicMap = new Map(); // topic_id -> { course_id, section_id, slug, question_count, by_year, title, summary }
  const courseMap = new Map();
  if (taxonomyLoaded) {
    const rel = p('stage1/taxonomy.json');
    const tax = taxonomyLoaded.value;
    if (!isPlainObject(tax)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      taxonomy = tax;
      if (tax.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (typeof tax.taxonomy_version !== 'string' || !tax.taxonomy_version.trim()) {
        errors.push(`${rel}: taxonomy_version: must be a non-empty string`);
      }
      if (typeof tax.assignment_method !== 'string' || !tax.assignment_method.trim()) {
        errors.push(`${rel}: assignment_method: must be a non-empty string`);
      }
      if (tax.taxonomy_version !== EXPECTED.taxonomyVersion) {
        errors.push(`${rel}: taxonomy_version: expected "${EXPECTED.taxonomyVersion}", got ${JSON.stringify(tax.taxonomy_version)}`);
      }
      if (tax.low_confidence_threshold !== LOW_CONFIDENCE_THRESHOLD) {
        errors.push(`${rel}: low_confidence_threshold: expected ${LOW_CONFIDENCE_THRESHOLD}, got ${JSON.stringify(tax.low_confidence_threshold)}`);
      }
      if (!isPlainObject(tax.assignment_confidence_policy)) {
        errors.push(`${rel}: assignment_confidence_policy: must be an object`);
      }
      if (!isPlainObject(tax.pedagogical_exceptions)) {
        errors.push(`${rel}: pedagogical_exceptions: must be an object`);
      }
      if (!Array.isArray(tax.courses) || tax.courses.length === 0) {
        errors.push(`${rel}: courses: must be a non-empty array`);
      } else {
        if (tax.courses.length !== EXPECTED.courses) {
          errors.push(`${rel}: expected ${EXPECTED.courses} courses, got ${tax.courses.length}`);
        }
        const courseIds = new Set();
        const sectionIds = new Set();
        for (let ci = 0; ci < tax.courses.length; ci += 1) {
          const course = tax.courses[ci];
          const cat = (field) => `${rel}: courses[${ci}].${field}`;
          if (!isPlainObject(course)) {
            errors.push(`${rel}: courses[${ci}]: must be an object`);
            continue;
          }
          if (typeof course.course_id !== 'string' || !course.course_id.trim()) {
            errors.push(`${cat('course_id')}: must be a non-empty string`);
          } else if (courseIds.has(course.course_id)) {
            errors.push(`${cat('course_id')}: duplicate "${course.course_id}"`);
          } else {
            courseIds.add(course.course_id);
            courseMap.set(course.course_id, course);
          }
          if (typeof course.section_id !== 'string' || !course.section_id.trim()) {
            errors.push(`${cat('section_id')}: must be a non-empty string`);
          } else if (sectionIds.has(course.section_id)) {
            errors.push(`${cat('section_id')}: duplicate "${course.section_id}"`);
          } else {
            sectionIds.add(course.section_id);
          }
          if (typeof course.title !== 'string' || !course.title.trim()) {
            errors.push(`${cat('title')}: must be a non-empty string`);
          }
          if (!LEVEL_SCOPES.has(course.level_scope)) {
            errors.push(`${cat('level_scope')}: invalid value ${JSON.stringify(course.level_scope)}`);
          }
          if (!PROGRAM_SCOPES.has(course.program_scope)) {
            errors.push(`${cat('program_scope')}: invalid value ${JSON.stringify(course.program_scope)}`);
          }
          if (!Array.isArray(course.field_codes) || course.field_codes.some((f) => typeof f !== 'string')) {
            errors.push(`${cat('field_codes')}: must be an array of strings`);
          }
          if (!isPlainObject(course.by_field_code)) {
            errors.push(`${cat('by_field_code')}: must be an object`);
          }
          if (occRows && canonicalKnown) {
            const seen = courseOccSeen.get(course.course_id) || { levels: new Set(), fields: new Set(), fieldCounts: {} };
            const expectedLevels = [...seen.levels].sort();
            if (!sameJson(course.levels, expectedLevels)) {
              errors.push(`${cat('levels')}: expected ${JSON.stringify(expectedLevels)}, got ${JSON.stringify(course.levels)}`);
            }
            const expectedScope =
              expectedLevels.length === 2
                ? 'shared_cross_level'
                : expectedLevels[0] === 'doctorate'
                  ? 'doctorate_only'
                  : 'master_only';
            if (course.level_scope !== expectedScope) {
              errors.push(`${cat('level_scope')}: expected "${expectedScope}", got ${JSON.stringify(course.level_scope)}`);
            }
            const expectedFields = [...seen.fields].sort();
            if (!sameJson(course.field_codes, expectedFields)) {
              errors.push(`${cat('field_codes')}: expected ${JSON.stringify(expectedFields)}, got ${JSON.stringify(course.field_codes)}`);
            }
            const expectedCounts = Object.fromEntries(
              Object.entries(seen.fieldCounts).sort((a, b) => a[0].localeCompare(b[0])),
            );
            if (!sameJson(course.by_field_code, expectedCounts)) {
              errors.push(`${cat('by_field_code')}: must match occurrence field_code counts ${JSON.stringify(expectedCounts)}`);
            }
            if (!sumsTo(course.by_field_code, course.question_count)) {
              errors.push(`${cat('by_field_code')}: counts must sum to question_count (${course.question_count})`);
            }
          }
          if (!Array.isArray(course.topics) || course.topics.length === 0) {
            errors.push(`${cat('topics')}: must be a non-empty array`);
            continue;
          }
          for (let ti = 0; ti < course.topics.length; ti += 1) {
            const topic = course.topics[ti];
            const tat = (field) => `${cat(`topics[${ti}].${field}`)}`;
            if (!isPlainObject(topic)) {
              errors.push(`${rel}: courses[${ci}].topics[${ti}]: must be an object`);
              continue;
            }
            if (typeof topic.topic_id !== 'string' || !topic.topic_id.trim()) {
              errors.push(`${tat('topic_id')}: must be a non-empty string`);
            } else if (topicMap.has(topic.topic_id)) {
              errors.push(`${tat('topic_id')}: duplicate "${topic.topic_id}"`);
            } else {
              const expectedTopicId = `${course.section_id}.${topic.slug}`;
              if (topic.slug && topic.topic_id !== expectedTopicId) {
                errors.push(`${tat('topic_id')}: expected "${expectedTopicId}" from section_id+slug, got "${topic.topic_id}"`);
              }
              topicMap.set(topic.topic_id, { ...topic, course_id: course.course_id, section_id: course.section_id });
            }
            if (typeof topic.title !== 'string' || !topic.title.trim()) {
              errors.push(`${tat('title')}: must be a non-empty string`);
            }
            if (typeof topic.summary !== 'string' || !topic.summary.trim()) {
              errors.push(`${tat('summary')}: must be a non-empty string`);
            }
            if (!Array.isArray(topic.key_concepts)) errors.push(`${tat('key_concepts')}: must be an array`);
            if (!Array.isArray(topic.misconceptions)) errors.push(`${tat('misconceptions')}: must be an array`);
            if (!Number.isInteger(topic.question_count) || topic.question_count < 2) {
              errors.push(`${tat('question_count')}: must be an integer of at least 2 (zero/one-question topics are forbidden)`);
            }
            if (!isPlainObject(topic.by_year) || !sumsTo(topic.by_year, topic.question_count)) {
              errors.push(`${tat('by_year')}: yearly counts must sum to question_count (${topic.question_count})`);
            }
          }
          if (!Number.isInteger(course.question_count) || course.question_count < 0) {
            errors.push(`${cat('question_count')}: must be a non-negative integer`);
          }
          if (!isPlainObject(course.by_year) || !sumsTo(course.by_year, course.question_count)) {
            errors.push(`${cat('by_year')}: yearly counts must sum to question_count (${course.question_count})`);
          }
        }
        if (tax.courses.length !== EXPECTED.courses) {
          // already reported above
        }
        const topicCount = tax.courses.reduce((n, c) => n + (Array.isArray(c?.topics) ? c.topics.length : 0), 0);
        if (topicCount !== EXPECTED.topics) {
          errors.push(`${rel}: expected ${EXPECTED.topics} topics, got ${topicCount}`);
        }
        if (isPlainObject(tax.pedagogical_exceptions)) {
          const exceptionKeys = Object.keys(tax.pedagogical_exceptions);
          if (!sameStringSet(new Set(exceptionKeys), TOPIC_SHARE_EXCEPTIONS)) {
            errors.push(
              `${rel}: pedagogical_exceptions: expected keys ${[...TOPIC_SHARE_EXCEPTIONS].join(', ')}, got ${exceptionKeys.join(', ') || 'none'}`,
            );
          }
        }
        for (const [topicId, topic] of topicMap) {
          const course = courseMap.get(topic.course_id);
          if (!course || !Number.isInteger(course.question_count) || course.question_count <= 0) continue;
          const share = topic.question_count / course.question_count;
          if (share > 0.4 && !TOPIC_SHARE_EXCEPTIONS.has(topicId)) {
            errors.push(
              `${rel}: topic "${topicId}" has ${(share * 100).toFixed(1)}% of its course; topics above 40% need a documented pedagogical exception`,
            );
          }
          const exception = isPlainObject(tax.pedagogical_exceptions) ? tax.pedagogical_exceptions[topicId] : undefined;
          if (TOPIC_SHARE_EXCEPTIONS.has(topicId)) {
            if (!isPlainObject(exception)) {
              errors.push(`${rel}: pedagogical_exceptions["${topicId}"]: must be a documented exception object`);
            } else {
              if (typeof exception.reason_code !== 'string' || !exception.reason_code.trim()) {
                errors.push(`${rel}: pedagogical_exceptions["${topicId}"].reason_code: must be a non-empty string`);
              }
              if (typeof exception.summary_fa !== 'string' || !exception.summary_fa.trim()) {
                errors.push(`${rel}: pedagogical_exceptions["${topicId}"].summary_fa: must be a non-empty string`);
              }
              if (
                typeof exception.observed_share_at_authoring !== 'number' ||
                Math.abs(exception.observed_share_at_authoring - share) > 0.005
              ) {
                errors.push(
                  `${rel}: pedagogical_exceptions["${topicId}"].observed_share_at_authoring: must match actual share ${share.toFixed(3)}`,
                );
              }
            }
          } else if (exception !== undefined) {
            errors.push(`${rel}: pedagogical_exceptions["${topicId}"]: is not an allowed share exception`);
          }
        }
        if (!Array.isArray(tax.field_codes)) {
          errors.push(`${rel}: field_codes: must be an array`);
        } else {
          const seenCodes = new Set();
          for (const entry of tax.field_codes) {
            if (!isPlainObject(entry) || typeof entry.field_code !== 'string' || !entry.field_code.trim()) {
              errors.push(`${rel}: field_codes: each entry needs a non-empty field_code`);
              continue;
            }
            if (seenCodes.has(entry.field_code)) errors.push(`${rel}: field_codes: duplicate "${entry.field_code}"`);
            seenCodes.add(entry.field_code);
            if (!['master', 'doctorate'].includes(entry.exam_level)) {
              errors.push(`${rel}: field_codes["${entry.field_code}"].exam_level: must be master or doctorate`);
            }
            if (!isPlainObject(entry.by_year) || !sumsTo(entry.by_year, entry.occurrence_count)) {
              errors.push(`${rel}: field_codes["${entry.field_code}"].by_year: must sum to occurrence_count`);
            }
            if (occRows && canonicalKnown) {
              const actual = occFieldCounts.get(entry.field_code) || 0;
              if (entry.occurrence_count !== actual) {
                errors.push(`${rel}: field_codes["${entry.field_code}"].occurrence_count: expected ${actual}, got ${entry.occurrence_count}`);
              }
              const actualByYear = occFieldYears.get(entry.field_code) || {};
              const yearKeys = new Set([...Object.keys(entry.by_year), ...Object.keys(actualByYear)]);
              for (const year of yearKeys) {
                if ((entry.by_year[year] || 0) !== (actualByYear[year] || 0)) {
                  errors.push(`${rel}: field_codes["${entry.field_code}"].by_year["${year}"]: must match occurrence year count`);
                  break;
                }
              }
            }
          }
          for (const code of FIELD_CODES) {
            if (!seenCodes.has(code)) errors.push(`${rel}: field_codes: missing required code "${code}"`);
          }
        }
        if (!isPlainObject(tax.level_scope_totals) || sumsTo(tax.level_scope_totals, tax.courses.length) === false) {
          errors.push(`${rel}: level_scope_totals: must sum to courses (${tax.courses.length})`);
        }
        if (!isPlainObject(tax.program_scope_totals) || sumsTo(tax.program_scope_totals, tax.courses.length) === false) {
          errors.push(`${rel}: program_scope_totals: must sum to courses (${tax.courses.length})`);
        }
        if (!isPlainObject(tax.totals)) {
          errors.push(`${rel}: totals: must be an object`);
        } else {
          if (tax.totals.courses !== tax.courses.length) {
            errors.push(`${rel}: totals.courses: expected ${tax.courses.length}, got ${tax.totals.courses}`);
          }
          if (tax.totals.topics !== topicCount) {
            errors.push(`${rel}: totals.topics: expected ${topicCount}, got ${tax.totals.topics}`);
          }
          const courseQuestionSum = tax.courses.reduce((n, c) => n + (c?.question_count || 0), 0);
          const topicQuestionSum = [...topicMap.values()].reduce((n, t) => n + (t.question_count || 0), 0);
          if (tax.totals.questions !== occurrences.length) {
            errors.push(`${rel}: totals.questions: expected ${occurrences.length} (occurrences), got ${tax.totals.questions}`);
          }
          if (courseQuestionSum !== occurrences.length) {
            errors.push(`${rel}: sum of course.question_count (${courseQuestionSum}) must equal occurrences (${occurrences.length})`);
          }
          if (topicQuestionSum !== occurrences.length) {
            errors.push(`${rel}: sum of topic.question_count (${topicQuestionSum}) must equal occurrences (${occurrences.length})`);
          }
          if (!isPlainObject(tax.totals.by_year) || !sumsTo(tax.totals.by_year, occurrences.length)) {
            errors.push(`${rel}: totals.by_year: yearly counts must sum to questions (${occurrences.length})`);
          }
        }
      }
    }
  }
  summary.courses = courseMap.size;
  summary.topics = topicMap.size;

  // ---- Unified catalog index --------------------------------------------
  if (catalogLoaded) {
    const rel = 'content/exam-import-staging/catalog-index.json';
    const catalog = catalogLoaded.value;
    if (!isPlainObject(catalog)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      if (catalog.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (!Array.isArray(catalog.sets) || catalog.sets.length === 0) {
        errors.push(`${rel}: sets: must be a non-empty array`);
      } else {
        const setCodes = new Map();
        for (const set of catalog.sets) {
          if (!isPlainObject(set) || typeof set.field_code !== 'string' || !set.field_code.trim()) {
            errors.push(`${rel}: sets: each entry needs a non-empty field_code`);
            continue;
          }
          if (setCodes.has(set.field_code)) errors.push(`${rel}: sets: duplicate "${set.field_code}"`);
          setCodes.set(set.field_code, set);
          if (!['master', 'doctorate'].includes(set.exam_level)) {
            errors.push(`${rel}: sets["${set.field_code}"].exam_level: must be master or doctorate`);
          }
          if (!Number.isInteger(set.occurrence_count) || set.occurrence_count < 0) {
            errors.push(`${rel}: sets["${set.field_code}"].occurrence_count: must be a non-negative integer`);
          }
          if (typeof set.staging_dir !== 'string' || !set.staging_dir.trim()) {
            errors.push(`${rel}: sets["${set.field_code}"].staging_dir: must be a non-empty string`);
          }
        }
        for (const code of FIELD_CODES) {
          const set = setCodes.get(code);
          if (!set) {
            errors.push(`${rel}: sets: missing code "${code}"`);
            continue;
          }
          if (occRows && canonicalKnown) {
            const actual = occFieldCounts.get(code) || 0;
            if (set.occurrence_count !== actual) {
              errors.push(`${rel}: sets["${code}"].occurrence_count: expected ${actual}, got ${set.occurrence_count}`);
            }
          }
        }
        const tourism = setCodes.get('2170');
        if (!tourism) {
          errors.push(`${rel}: sets: missing code "2170"`);
        } else {
          if (tourism.exam_level !== 'doctorate') errors.push(`${rel}: sets["2170"].exam_level: must be doctorate`);
          if (tourism.staging_dir !== 'content/exam-import-staging/phd-tourism-2170-20261220') {
            errors.push(`${rel}: sets["2170"].staging_dir: must point to the untouched 2170 staging directory`);
          }
          const tourismStatusPath = toAbs(repoRoot, 'content/exam-import-staging/phd-tourism-2170-20261220/pipeline-status.json');
          if (existsSync(tourismStatusPath)) {
            try {
              const st = JSON.parse(readFileSync(tourismStatusPath, 'utf8').replace(/^\uFEFF/, ''));
              const actual = st?.stages?.stage1?.counts?.occurrences;
              if (Number.isInteger(actual) && tourism.occurrence_count !== actual) {
                errors.push(`${rel}: sets["2170"].occurrence_count: expected ${actual} from 2170 staging status, got ${tourism.occurrence_count}`);
              }
            } catch (err) {
              errors.push(`${rel}: cannot verify 2170 count: ${err.message}`);
            }
          }
        }
      }
      if (!isPlainObject(catalog.identity_notes)) {
        errors.push(`${rel}: identity_notes: must be an object`);
      }
      if (!Array.isArray(catalog.courses)) {
        errors.push(`${rel}: courses: must be an array`);
      } else if (courseMap.size > 0) {
        if (catalog.courses.length !== courseMap.size) {
          errors.push(`${rel}: courses: expected ${courseMap.size}, got ${catalog.courses.length}`);
        }
        for (const entry of catalog.courses) {
          if (!isPlainObject(entry) || typeof entry.course_id !== 'string') {
            errors.push(`${rel}: courses: each entry needs course_id`);
            continue;
          }
          const course = courseMap.get(entry.course_id);
          if (!course) {
            errors.push(`${rel}: courses: "${entry.course_id}" is not in taxonomy`);
            continue;
          }
          if (entry.level_scope !== course.level_scope) {
            errors.push(`${rel}: courses["${entry.course_id}"].level_scope: must match taxonomy`);
          }
          if (entry.program_scope !== course.program_scope) {
            errors.push(`${rel}: courses["${entry.course_id}"].program_scope: must match taxonomy`);
          }
          if (!sameJson(entry.field_codes, course.field_codes)) {
            errors.push(`${rel}: courses["${entry.course_id}"].field_codes: must match taxonomy`);
          }
        }
      }
    }
  }

  // ---- Stage 1: question-topics ----------------------------------------
  const topicByQuestion = new Map();
  if (qtRows) {
    const rel = p('stage1/question-topics.jsonl');
    const seenQuestions = new Set();
    const topicCounts = new Map();
    const courseCounts = new Map();
    qtRows.forEach(({ line, value: rec }) => {
      const at = (field) => `${rel}:${line}: ${field}`;
      if (!isPlainObject(rec)) {
        errors.push(`${rel}:${line}: must be an object`);
        return;
      }
      if (rec.schema_version !== 1) errors.push(`${at('schema_version')}: must be 1`);
      if (typeof rec.question_id !== 'string' || !rec.question_id.trim()) {
        errors.push(`${at('question_id')}: must be a non-empty string`);
        return;
      }
      if (seenQuestions.has(rec.question_id)) {
        errors.push(`${at('question_id')}: duplicate "${rec.question_id}"`);
      }
      seenQuestions.add(rec.question_id);
      if (canonicalKnown && !canonicalIds.has(rec.question_id)) {
        errors.push(`${at('question_id')}: "${rec.question_id}" is not in occurrences`);
      }
      const occ = occurrenceByQ.get(rec.question_id);
      if (occ && rec.occurrence_id !== occ.occurrence_id) {
        errors.push(`${at('occurrence_id')}: "${rec.occurrence_id}" must match occurrence "${occ.occurrence_id}"`);
      }
      const topic = topicMap.get(rec.topic_id);
      if (!topic) {
        errors.push(`${at('topic_id')}: "${rec.topic_id}" is not in taxonomy`);
      } else {
        if (rec.course_id !== topic.course_id) {
          errors.push(`${at('course_id')}: "${rec.course_id}" must match topic course "${topic.course_id}"`);
        }
        if (occ && occ.course_id !== rec.course_id) {
          errors.push(`${at('course_id')}: occurrence course "${occ.course_id}" does not match "${rec.course_id}"`);
        }
      }
      if (!ASSIGNMENT_METHODS.has(rec.assignment_method)) {
        errors.push(`${at('assignment_method')}: unexpected value ${JSON.stringify(rec.assignment_method)}`);
      }
      if (
        typeof rec.assignment_confidence !== 'number' ||
        !Number.isFinite(rec.assignment_confidence) ||
        rec.assignment_confidence < 0 ||
        rec.assignment_confidence > 1
      ) {
        errors.push(`${at('assignment_confidence')}: must be a number between 0 and 1`);
      } else if (
        ASSIGNMENT_METHODS.has(rec.assignment_method) &&
        !METHOD_CONFIDENCE[rec.assignment_method].has(rec.assignment_confidence)
      ) {
        errors.push(
          `${at('assignment_confidence')}: ${rec.assignment_confidence} is not an allowed confidence for ${rec.assignment_method}`,
        );
      }
      if (rec.review_required !== true) {
        errors.push(`${at('review_required')}: must be true`);
      }
      topicByQuestion.set(rec.question_id, rec);
      topicCounts.set(rec.topic_id, (topicCounts.get(rec.topic_id) || 0) + 1);
      courseCounts.set(rec.course_id, (courseCounts.get(rec.course_id) || 0) + 1);
    });
    if (questionTopics.length !== EXPECTED.occurrences) {
      errors.push(`${rel}: expected ${EXPECTED.occurrences} rows, got ${questionTopics.length}`);
    }
    if (canonicalKnown && !sameStringSet(seenQuestions, canonicalIds)) {
      const missing = [...canonicalIds].filter((id) => !seenQuestions.has(id));
      const extra = [...seenQuestions].filter((id) => !canonicalIds.has(id));
      errors.push(
        `${rel}: question id set differs from occurrences (missing=${missing.slice(0, 5).join(',') || 'none'}, extra=${extra.slice(0, 5).join(',') || 'none'})`,
      );
    }
    for (const [topicId, topic] of topicMap) {
      if ((topicCounts.get(topicId) || 0) !== topic.question_count) {
        errors.push(`taxonomy topic "${topicId}" question_count ${topic.question_count} != question-topics rows ${topicCounts.get(topicId) || 0}`);
      }
    }
    for (const [courseId, course] of courseMap) {
      if ((courseCounts.get(courseId) || 0) !== course.question_count) {
        errors.push(`taxonomy course "${courseId}" question_count ${course.question_count} != question-topics rows ${courseCounts.get(courseId) || 0}`);
      }
    }
  }
  summary._topicByQuestion = topicByQuestion;

  // ---- Stage 1: low-confidence review queue -----------------------------
  if (lowConfQueueRows) {
    const rel = p('stage1/low-confidence-review-queue.jsonl');
    const expected = new Map();
    for (const row of questionTopics) {
      if (
        typeof row.assignment_confidence === 'number' &&
        row.assignment_confidence < LOW_CONFIDENCE_THRESHOLD
      ) {
        expected.set(row.question_id, row);
      }
    }
    const seen = new Set();
    lowConfQueueRows.forEach(({ line, value: rec }) => {
      const at = (field) => `${rel}:${line}: ${field}`;
      if (!isPlainObject(rec)) {
        errors.push(`${rel}:${line}: must be an object`);
        return;
      }
      if (rec.schema_version !== 1) errors.push(`${at('schema_version')}: must be 1`);
      if (typeof rec.question_id !== 'string' || !rec.question_id.trim()) {
        errors.push(`${at('question_id')}: must be a non-empty string`);
        return;
      }
      if (seen.has(rec.question_id)) errors.push(`${at('question_id')}: duplicate "${rec.question_id}"`);
      seen.add(rec.question_id);
      const source = expected.get(rec.question_id);
      if (!source) {
        errors.push(`${at('question_id')}: "${rec.question_id}" is not a low-confidence question-topic row`);
      } else {
        if (rec.occurrence_id !== source.occurrence_id) {
          errors.push(`${at('occurrence_id')}: must match question-topics "${source.occurrence_id}"`);
        }
        if (rec.course_id !== source.course_id) {
          errors.push(`${at('course_id')}: must match question-topics "${source.course_id}"`);
        }
        if (rec.topic_id !== source.topic_id) {
          errors.push(`${at('topic_id')}: must match question-topics "${source.topic_id}"`);
        }
        if (rec.assignment_method !== source.assignment_method) {
          errors.push(`${at('assignment_method')}: must match question-topics "${source.assignment_method}"`);
        }
        if (rec.assignment_confidence !== source.assignment_confidence) {
          errors.push(`${at('assignment_confidence')}: must match question-topics ${source.assignment_confidence}`);
        }
        if (rec.review_reason !== expectedReviewReason(source)) {
          errors.push(`${at('review_reason')}: expected "${expectedReviewReason(source)}", got ${JSON.stringify(rec.review_reason)}`);
        }
      }
      if (!REVIEW_REASONS.has(rec.review_reason)) {
        errors.push(`${at('review_reason')}: unexpected value ${JSON.stringify(rec.review_reason)}`);
      }
      if (rec.review_required !== true) {
        errors.push(`${at('review_required')}: must be true`);
      }
    });
    for (const id of expected.keys()) {
      if (!seen.has(id)) errors.push(`${rel}: missing low-confidence row for "${id}"`);
    }
    if (lowConfidenceQueue.length !== expected.size) {
      errors.push(`${rel}: expected ${expected.size} low-confidence rows, got ${lowConfidenceQueue.length}`);
    }
    if (lowConfidenceQueue.length !== EXPECTED.lowConfidenceAssignments) {
      errors.push(
        `${rel}: expected ${EXPECTED.lowConfidenceAssignments} low-confidence rows, got ${lowConfidenceQueue.length}`,
      );
    }
    summary.lowConfidenceAssignments = lowConfidenceQueue.length;
  }

  // ---- Stage 1: topic-recurrence ----------------------------------------
  if (recurrenceLoaded) {
    const rel = p('stage1/topic-recurrence.json');
    const rec = recurrenceLoaded.value;
    if (!isPlainObject(rec)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      if (rec.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (taxonomy && rec.taxonomy_version !== taxonomy.taxonomy_version) {
        errors.push(`${rel}: taxonomy_version: must match taxonomy.json`);
      }
      if (!Array.isArray(rec.topics)) {
        errors.push(`${rel}: topics: must be an array`);
      } else {
        if (rec.topics.length !== topicMap.size) {
          errors.push(`${rel}: expected ${topicMap.size} topics, got ${rec.topics.length}`);
        }
        if (!isPlainObject(rec.totals)) {
          errors.push(`${rel}: totals: must be an object`);
        } else {
          if (rec.totals.topics !== rec.topics.length) {
            errors.push(`${rel}: totals.topics: expected ${rec.topics.length}, got ${rec.totals.topics}`);
          }
          if (rec.totals.questions !== occurrences.length) {
            errors.push(`${rel}: totals.questions: expected ${occurrences.length}, got ${rec.totals.questions}`);
          }
          if (taxonomy && !sameJson(rec.totals.by_year, taxonomy.totals?.by_year)) {
            errors.push(`${rel}: totals.by_year: must match taxonomy totals.by_year`);
          }
        }
        const seenTopics = new Set();
        const ranks = new Set();
        for (let i = 0; i < rec.topics.length; i += 1) {
          const entry = rec.topics[i];
          const at = (field) => `${rel}: topics[${i}].${field}`;
          if (!isPlainObject(entry)) {
            errors.push(`${rel}: topics[${i}]: must be an object`);
            continue;
          }
          const topic = topicMap.get(entry.topic_id);
          if (!topic) {
            errors.push(`${at('topic_id')}: "${entry.topic_id}" is not in taxonomy`);
          } else {
            if (seenTopics.has(entry.topic_id)) errors.push(`${at('topic_id')}: duplicate "${entry.topic_id}"`);
            seenTopics.add(entry.topic_id);
            if (entry.course_id !== topic.course_id) errors.push(`${at('course_id')}: must match taxonomy topic course`);
            if (entry.slug !== topic.slug) errors.push(`${at('slug')}: must match taxonomy topic slug`);
            if (entry.total !== topic.question_count) errors.push(`${at('total')}: must equal taxonomy question_count ${topic.question_count}`);
            if (!sameJson(entry.by_year, topic.by_year)) errors.push(`${at('by_year')}: must match taxonomy topic by_year`);
            const active = Object.entries(entry.by_year || {})
              .filter(([, n]) => n > 0)
              .map(([y]) => Number(y))
              .sort((a, b) => a - b);
            if (entry.years_present !== active.length) errors.push(`${at('years_present')}: expected ${active.length}, got ${entry.years_present}`);
            if (entry.first_year !== (active[0] ?? null)) errors.push(`${at('first_year')}: expected ${active[0] ?? null}, got ${entry.first_year}`);
            if (entry.last_year !== (active[active.length - 1] ?? null)) {
              errors.push(`${at('last_year')}: expected ${active[active.length - 1] ?? null}, got ${entry.last_year}`);
            }
          }
          if (!Number.isInteger(entry.priority_rank) || entry.priority_rank < 1 || entry.priority_rank > rec.topics.length) {
            errors.push(`${at('priority_rank')}: must be an integer in 1..${rec.topics.length}`);
          } else if (ranks.has(entry.priority_rank)) {
            errors.push(`${at('priority_rank')}: duplicate rank ${entry.priority_rank}`);
          } else {
            ranks.add(entry.priority_rank);
          }
        }
        if (topicMap.size > 0 && seenTopics.size !== topicMap.size) {
          errors.push(`${rel}: topics must cover every taxonomy topic exactly once`);
        }
      }
    }
  }

  // ---- Stage 1: dossiers ------------------------------------------------
  if (dossierRows) {
    const rel = p('stage1/dossiers.jsonl');
    const dossierIds = new Set();
    const dossierTopics = new Set();
    const claimsByDossier = new Set();
    const qtByTopic = new Map();
    for (const row of questionTopics) {
      if (!qtByTopic.has(row.topic_id)) qtByTopic.set(row.topic_id, new Set());
      qtByTopic.get(row.topic_id).add(row.question_id);
    }
    dossierRows.forEach(({ line, value: rec }) => {
      const at = (field) => `${rel}:${line}: ${field}`;
      if (!isPlainObject(rec)) {
        errors.push(`${rel}:${line}: must be an object`);
        return;
      }
      if (rec.schema_version !== 1) errors.push(`${at('schema_version')}: must be 1`);
      if (typeof rec.dossier_id !== 'string' || !rec.dossier_id.trim()) {
        errors.push(`${at('dossier_id')}: must be a non-empty string`);
      } else if (dossierIds.has(rec.dossier_id)) {
        errors.push(`${at('dossier_id')}: duplicate "${rec.dossier_id}"`);
      } else {
        dossierIds.add(rec.dossier_id);
      }
      const topic = topicMap.get(rec.topic_id);
      if (!topic) {
        errors.push(`${at('topic_id')}: "${rec.topic_id}" is not in taxonomy`);
      } else {
        if (dossierTopics.has(rec.topic_id)) errors.push(`${at('topic_id')}: duplicate dossier for "${rec.topic_id}"`);
        dossierTopics.add(rec.topic_id);
        if (rec.dossier_id !== `dos.${rec.topic_id}`) {
          errors.push(`${at('dossier_id')}: expected "dos.${rec.topic_id}", got "${rec.dossier_id}"`);
        }
        if (rec.course_id !== topic.course_id) errors.push(`${at('course_id')}: must match topic course`);
      }
      if (typeof rec.title !== 'string' || !rec.title.trim()) errors.push(`${at('title')}: must be a non-empty string`);
      if (typeof rec.summary !== 'string' || !rec.summary.trim()) errors.push(`${at('summary')}: must be a non-empty string`);
      if (!Array.isArray(rec.claims) || rec.claims.length === 0) {
        errors.push(`${at('claims')}: must be a non-empty array`);
      } else {
        for (let i = 0; i < rec.claims.length; i += 1) {
          const claim = rec.claims[i];
          if (!isPlainObject(claim)) {
            errors.push(`${rel}:${line}: claims[${i}]: must be an object`);
            continue;
          }
          if (typeof claim.claim_id !== 'string' || !claim.claim_id.trim()) {
            errors.push(`${rel}:${line}: claims[${i}].claim_id: must be a non-empty string`);
          } else if (claimsByDossier.has(claim.claim_id)) {
            errors.push(`${rel}:${line}: claims[${i}].claim_id: duplicate "${claim.claim_id}"`);
          } else {
            claimsByDossier.add(claim.claim_id);
          }
          if (typeof claim.text !== 'string' || !claim.text.trim()) {
            errors.push(`${rel}:${line}: claims[${i}].text: must be a non-empty string`);
          }
        }
      }
      if (!Array.isArray(rec.question_ids)) {
        errors.push(`${at('question_ids')}: must be an array`);
      } else {
        const ids = new Set(rec.question_ids);
        if (ids.size !== rec.question_ids.length) errors.push(`${at('question_ids')}: duplicate ids`);
        for (const qid of rec.question_ids) {
          if (!topicByQuestion.has(qid)) {
            errors.push(`${at('question_ids')}: "${qid}" is not in question-topics`);
          } else if (topicByQuestion.get(qid).topic_id !== rec.topic_id) {
            errors.push(`${at('question_ids')}: "${qid}" belongs to another topic`);
          }
        }
        const expected = qtByTopic.get(rec.topic_id) || new Set();
        if (!sameStringSet(ids, expected)) {
          errors.push(`${at('question_ids')}: must equal the set of question-topics for this topic`);
        }
      }
      if (rec.rights_status !== 'pending_review') errors.push(`${at('rights_status')}: must be "pending_review"`);
      if (rec.review_status !== 'DRAFT') errors.push(`${at('review_status')}: must be "DRAFT"`);
      if (rec.review_required !== true) errors.push(`${at('review_required')}: must be true`);
    });
    if (dossiers.length !== EXPECTED.dossiers) {
      errors.push(`${rel}: expected ${EXPECTED.dossiers} dossiers, got ${dossiers.length}`);
    }
    if (topicMap.size > 0 && dossierTopics.size !== topicMap.size) {
      errors.push(`${rel}: must cover every taxonomy topic exactly once (${dossierTopics.size}/${topicMap.size})`);
    }
  }

  if (dossierRows) summary.dossiers = dossiers.length;

  // ---- Stage 1: flashcards ----------------------------------------------
  const flashcardIds = new Set();
  const flashcardById = new Map();
  if (flashcardRows) {
    const rel = p('stage1/flashcards.jsonl');
    const cardLayersByTopic = new Map();
    flashcardRows.forEach(({ line, value: rec }) => {
      const at = (field) => `${rel}:${line}: ${field}`;
      if (!isPlainObject(rec)) {
        errors.push(`${rel}:${line}: must be an object`);
        return;
      }
      if (rec.schema_version !== 1) errors.push(`${at('schema_version')}: must be 1`);
      if (typeof rec.card_id !== 'string' || !FLASHCARD_ID_RE.test(rec.card_id)) {
        errors.push(`${at('card_id')}: invalid card_id ${JSON.stringify(rec.card_id)}`);
      } else if (flashcardIds.has(rec.card_id)) {
        errors.push(`${at('card_id')}: duplicate "${rec.card_id}"`);
      } else {
        flashcardIds.add(rec.card_id);
        flashcardById.set(rec.card_id, rec);
      }
      const topic = topicMap.get(rec.topic_id);
      if (!topic) {
        errors.push(`${at('topic_id')}: "${rec.topic_id}" is not in taxonomy`);
      } else {
        if (rec.course_id !== topic.course_id) errors.push(`${at('course_id')}: must match topic course`);
        if (typeof rec.card_id === 'string' && !rec.card_id.startsWith(`fc.${rec.topic_id}.`)) {
          errors.push(`${at('card_id')}: must start with "fc.${rec.topic_id}."`);
        }
      }
      if (!['L1', 'L2', 'L3'].includes(rec.layer)) errors.push(`${at('layer')}: must be L1, L2 or L3`);
      if (rec.difficulty !== undefined && rec.difficulty !== null && !['basic', 'intermediate', 'advanced'].includes(rec.difficulty)) {
        errors.push(`${at('difficulty')}: invalid difficulty ${JSON.stringify(rec.difficulty)}`);
      }
      if (rec.lesson_level !== undefined && rec.lesson_level !== null && !['foundation', 'intermediate', 'advanced'].includes(rec.lesson_level)) {
        errors.push(`${at('lesson_level')}: invalid lesson_level ${JSON.stringify(rec.lesson_level)}`);
      }
      if (typeof rec.front !== 'string' || !rec.front.trim()) errors.push(`${at('front')}: must be a non-empty string`);
      if (typeof rec.back !== 'string' || !rec.back.trim()) errors.push(`${at('back')}: must be a non-empty string`);
      if (!Array.isArray(rec.tags) || rec.tags.some((t) => typeof t !== 'string')) {
        errors.push(`${at('tags')}: must be an array of strings`);
      }
      if (typeof rec.source !== 'string' || !FLASHCARD_SOURCE_ORIGIN.has(rec.source)) {
        errors.push(`${at('source')}: unsupported flashcard source ${JSON.stringify(rec.source)}`);
      } else if (rec.origin !== FLASHCARD_SOURCE_ORIGIN.get(rec.source)) {
        errors.push(`${at('origin')}: source "${rec.source}" requires origin "${FLASHCARD_SOURCE_ORIGIN.get(rec.source)}"`);
      }
      if (rec.verified !== false) errors.push(`${at('verified')}: must be false`);
      if (rec.rights_status !== 'pending_review') errors.push(`${at('rights_status')}: must be "pending_review"`);
      if (rec.review_required !== true) errors.push(`${at('review_required')}: must be true`);
      if (typeof rec.topic_id === 'string') {
        if (!cardLayersByTopic.has(rec.topic_id)) cardLayersByTopic.set(rec.topic_id, new Set());
        cardLayersByTopic.get(rec.topic_id).add(rec.layer);
      }
    });
    if (flashcards.length !== EXPECTED.flashcards) {
      errors.push(`${rel}: expected ${EXPECTED.flashcards} flashcards, got ${flashcards.length}`);
    }
    const topicMetadataCards = flashcards.filter((rec) => rec.source === 'topic_metadata_flashcard_candidate');
    if (topicMetadataCards.length !== 393) {
      errors.push(`${rel}: expected 393 topic-metadata flashcards, got ${topicMetadataCards.length}`);
    }
    // Zero cardless courses.
    for (const course of taxonomy?.courses || []) {
      const courseTopicIds = (course.topics || []).map((t) => t.topic_id);
      const hasCard = courseTopicIds.some((tid) => cardLayersByTopic.has(tid));
      if (!hasCard) errors.push(`${rel}: course "${course.course_id}" has no flashcards`);
    }
    // Every topic across all 20 courses must have at least one L1, L2 and L3 card.
    let coveredTopicCount = 0;
    for (const [topicId, topic] of topicMap.entries()) {
      coveredTopicCount += 1;
      const layers = cardLayersByTopic.get(topicId) || new Set();
      for (const layer of ['L1', 'L2', 'L3']) {
        if (!layers.has(layer)) {
          errors.push(`${rel}: topic "${topicId}" is missing a ${layer} flashcard`);
        }
      }
    }
    if (coveredTopicCount !== EXPECTED.topics) {
      errors.push(`${rel}: expected ${EXPECTED.topics} flashcard topics, got ${coveredTopicCount}`);
    }
    summary.flashcards = flashcards.length;
  }

  // ---- Stage 1: excluded-questions.json ----------------------------------
  if (excludedLoaded) {
    const rel = p('stage1/excluded-questions.json');
    const report = excludedLoaded.value;
    if (!isPlainObject(report)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      if (report.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (typeof report.generated_by !== 'string' || !report.generated_by.trim()) {
        errors.push(`${rel}: generated_by: must be a non-empty string`);
      }
      if (!Array.isArray(report.rows)) {
        errors.push(`${rel}: rows: must be an array`);
      } else {
        if (report.rows.length !== EXPECTED.excluded) {
          errors.push(`${rel}: expected ${EXPECTED.excluded} excluded rows, got ${report.rows.length}`);
        }
        if (!isPlainObject(report.totals) || report.totals.excluded !== report.rows.length) {
          errors.push(`${rel}: totals.excluded: must equal rows.length (${report.rows.length})`);
        }
        if (occurrences.length + report.rows.length !== EXPECTED.bankRows) {
          errors.push(`${rel}: included (${occurrences.length}) + excluded (${report.rows.length}) must equal ${EXPECTED.bankRows}`);
        }
        const excludedIds = new Set();
        for (let i = 0; i < report.rows.length; i += 1) {
          const row = report.rows[i];
          const at = (field) => `${rel}: rows[${i}].${field}`;
          if (!isPlainObject(row)) {
            errors.push(`${rel}: rows[${i}]: must be an object`);
            continue;
          }
          if (typeof row.question_id !== 'string' || !row.question_id.trim()) {
            errors.push(`${at('question_id')}: must be a non-empty string`);
          } else {
            if (excludedIds.has(row.question_id)) errors.push(`${at('question_id')}: duplicate "${row.question_id}"`);
            excludedIds.add(row.question_id);
            if (canonicalKnown && canonicalIds.has(row.question_id)) {
              errors.push(`${at('question_id')}: "${row.question_id}" is also included in occurrences`);
            }
          }
          if (!Array.isArray(row.reasons) || row.reasons.length === 0) {
            errors.push(`${at('reasons')}: must be a non-empty array`);
          }
          if (typeof row.reason !== 'string' || !row.reason.trim()) {
            errors.push(`${at('reason')}: must be a non-empty string`);
          }
          if (typeof row.bank_file !== 'string' || !row.bank_file.trim()) {
            errors.push(`${at('bank_file')}: must be a non-empty string`);
          }
        }
      }
    }
  }

  // ---- Stage 2: explanations --------------------------------------------
  if (expRows) {
    const rel = p('stage2/explanations.jsonl');
    const seenExpIds = new Set();
    const seenQuestions = new Set();
    const sourceIds = new Set();
    for (const occ of occurrences) if (occ.source_id) sourceIds.add(occ.source_id);
    const statusCounts = {};
    expRows.forEach(({ line, value: rec }) => {
      const at = (field) => `${rel}:${line}: ${field}`;
      reportSchemaErrors(schemas.explanation, rec, rel, line, errors);
      if (!isPlainObject(rec)) return;
      if (typeof rec.explanation_id === 'string') {
        if (seenExpIds.has(rec.explanation_id)) errors.push(`${at('explanation_id')}: duplicate "${rec.explanation_id}"`);
        seenExpIds.add(rec.explanation_id);
      }
      if (typeof rec.question_id === 'string') {
        if (seenQuestions.has(rec.question_id)) errors.push(`${at('question_id')}: duplicate explanation for "${rec.question_id}"`);
        seenQuestions.add(rec.question_id);
        if (canonicalKnown && !canonicalIds.has(rec.question_id)) {
          errors.push(`${at('question_id')}: "${rec.question_id}" is not a canonical question id`);
        }
      }
      if (rec.schema_version !== 1) errors.push(`${at('schema_version')}: must be 1`);
      if (rec.question_version !== 1) errors.push(`${at('question_version')}: must be 1`);
      if (rec.status !== 'candidate') errors.push(`${at('status')}: must be "candidate"`);
      if (rec.language !== 'fa') errors.push(`${at('language')}: must be "fa"`);
      if (rec.rights_status !== 'pending_review') errors.push(`${at('rights_status')}: must be "pending_review"`);
      if (!isPlainObject(rec.review) || rec.review.status !== 'pending') {
        errors.push(`${at('review.status')}: must be "pending"`);
      }
      if (CORRUPT_RE.test(JSON.stringify(rec))) {
        errors.push(`${at('(record)')}: contains a corrupt question-mark run (????)`);
      }
      statusCounts[rec.adjudication_status] = (statusCounts[rec.adjudication_status] || 0) + 1;

      // Sources and reasoning references.
      if (!Array.isArray(rec.sources) || rec.sources.length === 0) {
        errors.push(`${at('sources')}: must be a non-empty array`);
      } else {
        for (let i = 0; i < rec.sources.length; i += 1) {
          const src = rec.sources[i];
          if (!isPlainObject(src) || typeof src.source_id !== 'string' || !src.source_id.trim()) {
            errors.push(`${at(`sources[${i}].source_id`)}: must be a non-empty string`);
            continue;
          }
          if (sourceIds.size > 0 && !sourceIds.has(src.source_id)) {
            errors.push(`${at(`sources[${i}].source_id`)}: "${src.source_id}" is not an occurrence source_id`);
          }
          if (rec.question_id && topicByQuestion.has(rec.question_id)) {
            const occ = occurrenceByQ.get(rec.question_id);
            if (occ && src.source_id !== occ.source_id) {
              errors.push(`${at(`sources[${i}].source_id`)}: must equal occurrence source_id "${occ.source_id}"`);
            }
          }
        }
      }
      if (!Array.isArray(rec.reasoning_steps) || rec.reasoning_steps.length === 0) {
        errors.push(`${at('reasoning_steps')}: must be a non-empty array`);
      } else {
        const steps = new Set();
        for (let i = 0; i < rec.reasoning_steps.length; i += 1) {
          const step = rec.reasoning_steps[i];
          if (!isPlainObject(step)) {
            errors.push(`${rel}:${line}: reasoning_steps[${i}]: must be an object`);
            continue;
          }
          if (!Number.isInteger(step.step) || step.step < 1) errors.push(`${rel}:${line}: reasoning_steps[${i}].step: invalid`);
          else if (steps.has(step.step)) errors.push(`${rel}:${line}: reasoning_steps[${i}].step: duplicate ${step.step}`);
          else steps.add(step.step);
          if (typeof step.claim !== 'string' || !step.claim.trim()) {
            errors.push(`${rel}:${line}: reasoning_steps[${i}].claim: must be a non-empty string`);
          }
          if (!Array.isArray(step.evidence_refs) || step.evidence_refs.length === 0) {
            errors.push(`${rel}:${line}: reasoning_steps[${i}].evidence_refs: must be a non-empty array`);
          } else {
            for (const ref of step.evidence_refs) {
              if (typeof ref !== 'string' || !ref.trim()) {
                errors.push(`${rel}:${line}: reasoning_steps[${i}].evidence_refs: empty ref`);
              } else if (sourceIds.size > 0 && !sourceIds.has(ref)) {
                errors.push(`${rel}:${line}: reasoning_steps[${i}].evidence_refs: "${ref}" is not an occurrence source_id`);
              }
            }
          }
        }
      }

      // Option rationales.
      const optionRationales = Array.isArray(rec.option_rationales) ? rec.option_rationales : [];
      if (optionRationales.length !== 4) {
        errors.push(`${at('option_rationales')}: must have exactly 4 items, got ${optionRationales.length}`);
      }
      const optionSet = new Set();
      for (let i = 0; i < optionRationales.length; i += 1) {
        const or = optionRationales[i];
        if (!isPlainObject(or)) {
          errors.push(`${rel}:${line}: option_rationales[${i}]: must be an object`);
          continue;
        }
        const optNum = Number(or.option_id);
        if (![1, 2, 3, 4].includes(optNum)) {
          errors.push(`${rel}:${line}: option_rationales[${i}].option_id: must be 1..4`);
        } else if (optionSet.has(optNum)) {
          errors.push(`${rel}:${line}: option_rationales[${i}].option_id: duplicate ${optNum}`);
        } else {
          optionSet.add(optNum);
        }
        if (typeof or.rationale !== 'string' || !or.rationale.trim()) {
          errors.push(`${rel}:${line}: option_rationales[${i}].rationale: must be a non-empty string`);
        }
      }
      if (optionRationales.length === 4 && optionSet.size !== 4) {
        errors.push(`${at('option_rationales')}: option_id values must cover 1,2,3,4`);
      }
      const rationalesAllUnresolved =
        optionRationales.length === 4 && optionRationales.every((or) => or?.classification === 'unresolved');

      // Answer-key honesty policy.
      const fa = rec.final_answer;
      const status = rec.adjudication_status;
      if (!isPlainObject(fa)) {
        errors.push(`${at('final_answer')}: must be an object`);
        return;
      }
      const optionId = fa.option_id;
      const hasOption = optionId != null;
      if (hasOption && (!Number.isInteger(optionId) || optionId < 1 || optionId > 4)) {
        errors.push(`${at('final_answer.option_id')}: must be an integer 1..4 or null, got ${JSON.stringify(optionId)}`);
      }
      if (!hasOption) {
        if (fa.basis !== 'unresolved') errors.push(`${at('final_answer.basis')}: null option requires "unresolved"`);
        if (fa.official_key_status !== 'missing') {
          errors.push(`${at('final_answer.official_key_status')}: null option requires "missing"`);
        }
        if (!rationalesAllUnresolved) {
          errors.push(`${at('option_rationales')}: null option requires all four classifications to be "unresolved"`);
        }
      }
      if (status === 'official') {
        if (fa.basis !== 'official_key') errors.push(`${at('final_answer.basis')}: official requires "official_key"`);
        if (fa.official_key_status !== 'matched') errors.push(`${at('final_answer.official_key_status')}: official requires "matched"`);
        if (!hasOption) errors.push(`${at('final_answer.option_id')}: official requires option 1..4`);
      }
      if (status === 'provisional') {
        if (!hasOption) errors.push(`${at('final_answer.option_id')}: provisional requires option 1..4`);
        // سیاست بی‌کلید: ردیف موقت هرگز برچسب official_key نمی‌گیرد؛ حتی اگر
        // کلید در سند مرجع ذکر شده باشد، پایه تحلیل موقت است.
        if (fa.basis !== 'provisional_analysis') {
          errors.push(`${at('final_answer.basis')}: provisional basis must be provisional_analysis (no official_key label without a matched official key)`);
        }
        if (fa.official_key_status === 'matched') {
          errors.push(`${at('final_answer.official_key_status')}: provisional must not use "matched"`);
        }
        if (fa.basis === 'official_key' && fa.official_key_status !== 'unverified') {
          errors.push(`${at('final_answer.official_key_status')}: provisional official_key basis requires "unverified"`);
        }
      }
      if (DERIVED_STATUSES.has(status)) {
        if (!hasOption) errors.push(`${at('final_answer.option_id')}: derived status requires option 1..4`);
        if (fa.basis === 'official_key' || fa.basis === 'independent_verification') {
          errors.push(`${at('final_answer.basis')}: derived status must not be labeled official (got ${JSON.stringify(fa.basis)})`);
        }
        if (fa.basis !== 'provisional_analysis') {
          errors.push(`${at('final_answer.basis')}: derived status requires "provisional_analysis"`);
        }
        if (fa.official_key_status !== 'missing') {
          errors.push(`${at('final_answer.official_key_status')}: derived status requires "missing"`);
        }
      }
      if (NEGATIVE_STATUSES.has(status)) {
        if (hasOption) errors.push(`${at('final_answer.option_id')}: negative/unresolved status requires null option`);
        if (fa.basis !== 'unresolved') errors.push(`${at('final_answer.basis')}: negative/unresolved status requires "unresolved"`);
        if (fa.official_key_status !== 'missing') {
          errors.push(`${at('final_answer.official_key_status')}: negative/unresolved status requires "missing"`);
        }
        if (!rationalesAllUnresolved) {
          errors.push(`${at('option_rationales')}: negative/unresolved status requires four "unresolved" rationales`);
        }
      }
      if (!hasOption && !NEGATIVE_STATUSES.has(status)) {
        errors.push(`${at('final_answer.option_id')}: null option only allowed for negative/unresolved statuses`);
      }
    });
    if (explanations.length !== EXPECTED.explanations) {
      errors.push(`${rel}: expected ${EXPECTED.explanations} explanations, got ${explanations.length}`);
    }
    if (canonicalKnown && !sameStringSet(seenQuestions, canonicalIds)) {
      const missing = [...canonicalIds].filter((id) => !seenQuestions.has(id));
      const extra = [...seenQuestions].filter((id) => !canonicalIds.has(id));
      errors.push(
        `${rel}: question id set differs from occurrence canonical set (missing=${missing.slice(0, 5).join(',') || 'none'}, extra=${extra.slice(0, 5).join(',') || 'none'})`,
      );
    }
    summary._statusCounts = statusCounts;
    summary._explanationByQuestion = new Map(explanations.filter((r) => r?.question_id).map((r) => [r.question_id, r]));
  }
  const statusCounts = summary._statusCounts || {};
  const explanationByQuestion = summary._explanationByQuestion || new Map();
  const countStatus = (s) => statusCounts[s] || 0;
  summary.explanations = explanations.length;
  summary.official = countStatus('official');
  summary.provisional = countStatus('provisional');
  summary.derivedVerified = countStatus('derived_verified');
  summary.derivedNeedsReview = countStatus('derived_needs_review');
  summary.noCorrectOption = countStatus('no_correct_option');
  summary.multiAnswer = countStatus('multi_answer');
  summary.unresolved = countStatus('unresolved_after_research');

  const expectedStatusCounts = {
    official: EXPECTED.official,
    provisional: EXPECTED.provisional,
    derived_verified: EXPECTED.derivedVerified,
    derived_needs_review: EXPECTED.derivedNeedsReview,
    no_correct_option: EXPECTED.noCorrectOption,
    multi_answer: EXPECTED.multiAnswer,
    unresolved_after_research: EXPECTED.unresolved,
  };
  if (expRows) {
    for (const [status, expected] of Object.entries(expectedStatusCounts)) {
      if (countStatus(status) !== expected) {
        errors.push(`${p('stage2/explanations.jsonl')}: expected ${expected} "${status}" rows, got ${countStatus(status)}`);
      }
    }
    const knownStatuses = new Set(Object.keys(expectedStatusCounts));
    for (const status of Object.keys(statusCounts)) {
      if (!knownStatuses.has(status)) {
        errors.push(`${p('stage2/explanations.jsonl')}: unexpected adjudication_status "${status}" (${statusCounts[status]} rows)`);
      }
    }
  }

  // Key caveats are limitations, not explanation narrative: provisional and
  // derived rows must not carry a key caveat phrase inside the reasoning text.
  if (expRows) {
    const KEY_CAVEAT_RE = /کلید رسمی مستقلی|بازبینی انسانی لازم|تأیید نشده/;
    for (const rec of explanations) {
      if (!rec) continue;
      if (rec.adjudication_status !== 'provisional' && !DERIVED_STATUSES.has(rec.adjudication_status)) continue;
      const narrative = JSON.stringify({
        steps: rec.reasoning_steps,
        rationales: rec.option_rationales,
        takeaway: rec.exam_takeaway,
        short: rec.short_rationale,
      });
      if (KEY_CAVEAT_RE.test(narrative)) {
        errors.push(
          `${p('stage2/explanations.jsonl')}:${rec.question_id}: key caveat must be in limitations, not in the explanation narrative`,
        );
      }
    }
  }

  // Special rows must follow the documented policy.
  if (expRows) {
    for (const qid of OWNER_ESCALATED_IDS) {
      const rec = explanationByQuestion.get(qid);
      if (!rec) {
        errors.push(`${p('stage2/explanations.jsonl')}: missing owner-escalated row ${qid}`);
        continue;
      }
      if (rec.adjudication_status !== 'unresolved_after_research' || rec.final_answer?.option_id != null || rec.final_answer?.basis !== 'unresolved' || rec.final_answer?.official_key_status !== 'missing') {
        errors.push(`${p('stage2/explanations.jsonl')}: owner-escalated row ${qid} must stay unresolved_after_research with null option`);
      }
      if (!Array.isArray(rec.option_rationales) || rec.option_rationales.some((or) => or?.classification !== 'unresolved')) {
        errors.push(`${p('stage2/explanations.jsonl')}: owner-escalated row ${qid} must have four unresolved rationales`);
      }
    }
    for (const qid of MISSING_EXPLANATION_IDS) {
      const rec = explanationByQuestion.get(qid);
      if (!rec) {
        errors.push(`${p('stage2/explanations.jsonl')}: missing missing-explanation row ${qid}`);
        continue;
      }
      if (rec.adjudication_status !== 'unresolved_after_research' || rec.final_answer?.option_id != null || rec.final_answer?.basis !== 'unresolved' || rec.final_answer?.official_key_status !== 'missing') {
        errors.push(`${p('stage2/explanations.jsonl')}: missing-explanation row ${qid} must stay unresolved_after_research with null option`);
      }
    }
    for (const qid of CLOSED_ESCALATED_IDS) {
      const rec = explanationByQuestion.get(qid);
      if (!rec) {
        errors.push(`${p('stage2/explanations.jsonl')}: missing closed-escalation row ${qid}`);
        continue;
      }
      if (rec.adjudication_status !== 'provisional') {
        errors.push(`${p('stage2/explanations.jsonl')}: closed-escalation row ${qid} must be provisional`);
      }
      if (rec.final_answer?.basis !== 'provisional_analysis' || rec.final_answer?.official_key_status !== 'unverified' || rec.final_answer?.option_id == null) {
        errors.push(`${p('stage2/explanations.jsonl')}: closed-escalation row ${qid} must use provisional_analysis basis, unverified key status and an option`);
      }
    }
  }

  // ---- Stage 2: derived-keys.json ----------------------------------------
  if (derivedKeysLoaded) {
    const rel = p('stage2/derived-keys.json');
    const dk = derivedKeysLoaded.value;
    if (!isPlainObject(dk)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      if (dk.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (dk.answer_key_policy !== 'no_guessed_keys_no_official_label') {
        errors.push(`${rel}: answer_key_policy: must be "no_guessed_keys_no_official_label"`);
      }
      if (!Array.isArray(dk.keys)) {
        errors.push(`${rel}: keys: must be an array`);
      } else {
        if (!isPlainObject(dk.totals) || dk.totals.keys !== dk.keys.length) {
          errors.push(`${rel}: totals.keys: must equal keys.length (${dk.keys.length})`);
        }
        const hits = [];
        findForbiddenOfficialLabels(dk.keys, 'keys', hits);
        for (const hit of hits) {
          errors.push(`${rel}: derived key labeled official/official_key at ${hit}`);
        }
      }
    }
  }

  // ---- Stage 2: escalations.json -----------------------------------------
  if (escalationsLoaded) {
    const rel = p('stage2/escalations.json');
    const esc = escalationsLoaded.value;
    if (!isPlainObject(esc)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      if (esc.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (typeof esc.generated_by !== 'string' || !esc.generated_by.trim()) {
        errors.push(`${rel}: generated_by: must be a non-empty string`);
      }
      if (esc.answer_key_policy !== 'no_guessed_keys_no_official_label') {
        errors.push(`${rel}: answer_key_policy: must be "no_guessed_keys_no_official_label"`);
      }
      if (typeof esc.note !== 'string' || !esc.note.trim()) errors.push(`${rel}: note: must be a non-empty string`);
      if (!Array.isArray(esc.items) || esc.items.length === 0) {
        errors.push(`${rel}: items: must be a non-empty array`);
      } else {
        summary.escalations = esc.items.length;
        if (esc.items.length !== EXPECTED.escalations) {
          errors.push(`${rel}: expected ${EXPECTED.escalations} escalations, got ${esc.items.length}`);
        }
        if (!isPlainObject(esc.totals)) {
          errors.push(`${rel}: totals: must be an object`);
        } else {
          const expectedTotals = {
            legacy_items: EXPECTED.legacyEscalations,
            added_owner: EXPECTED.addedOwner,
            closed: EXPECTED.closedEscalations,
            missing_explanation: EXPECTED.missingExplanation,
            total: EXPECTED.escalations,
          };
          for (const [key, expected] of Object.entries(expectedTotals)) {
            if (esc.totals[key] !== expected) {
              errors.push(`${rel}: totals.${key}: expected ${expected}, got ${esc.totals[key]}`);
            }
          }
          if (esc.totals.total !== esc.items.length) {
            errors.push(`${rel}: totals.total: must equal items.length (${esc.items.length})`);
          }
        }
        const escIds = new Set();
        const byQuestion = new Map();
        let legacyCount = 0;
        esc.items.forEach((item, i) => {
          const at = (field) => `${rel}: items[${i}].${field}`;
          if (!isPlainObject(item)) {
            errors.push(`${rel}: items[${i}]: must be an object`);
            return;
          }
          if (typeof item.escalation_id !== 'string' || !item.escalation_id.trim()) {
            errors.push(`${at('escalation_id')}: must be a non-empty string`);
          } else if (escIds.has(item.escalation_id)) {
            errors.push(`${at('escalation_id')}: duplicate "${item.escalation_id}"`);
          } else {
            escIds.add(item.escalation_id);
          }
          if (typeof item.question_id !== 'string' || !item.question_id.trim()) {
            errors.push(`${at('question_id')}: must be a non-empty string`);
          } else {
            if (canonicalKnown && !canonicalIds.has(item.question_id)) {
              errors.push(`${at('question_id')}: "${item.question_id}" is not a canonical question id`);
            }
            if (!byQuestion.has(item.question_id)) byQuestion.set(item.question_id, []);
            byQuestion.get(item.question_id).push(item);
          }
          const idText = typeof item.escalation_id === 'string' ? item.escalation_id : '';
          const isExtra =
            idText.startsWith('esc.owner_decision.') ||
            idText.startsWith('esc.closed_escalation.') ||
            idText.startsWith('esc.missing_explanation.');
          if (!isExtra) legacyCount += 1;
          if (typeof item.kind !== 'string' || !item.kind.trim()) {
            errors.push(`${at('kind')}: must be a non-empty string`);
          } else if (CORRUPT_RE.test(item.kind)) {
            errors.push(`${at('kind')}: contains a corrupt question-mark run (????)`);
          }
          if (typeof item.summary !== 'string' || !item.summary.trim()) {
            errors.push(`${at('summary')}: must be a non-empty string`);
          } else if (CORRUPT_RE.test(item.summary)) {
            errors.push(`${at('summary')}: contains a corrupt question-mark run (????)`);
          }
          if (typeof item.source_ref !== 'string' || !item.source_ref.trim()) {
            errors.push(`${at('source_ref')}: must be a non-empty string`);
          }
          if (!Object.prototype.hasOwnProperty.call(item, 'raw')) {
            errors.push(`${at('raw')}: field is required (may be null)`);
          }
          if (item.kind === 'closed_escalation') {
            if (item.status !== 'closed') errors.push(`${at('status')}: closed_escalation must have status "closed"`);
            if (item.closedBy !== 'audit_complete') {
              errors.push(`${at('closedBy')}: closed_escalation must have closedBy "audit_complete"`);
            }
            if (item.source_ref !== 'content/audit/explanation-escalation-closures.json') {
              errors.push(`${at('source_ref')}: closed_escalation must point to explanation-escalation-closures.json`);
            }
          } else {
            if (item.status !== 'open') {
              errors.push(`${at('status')}: must be "open", got ${JSON.stringify(item.status)}`);
            }
            if (Object.prototype.hasOwnProperty.call(item, 'closedBy')) {
              errors.push(`${at('closedBy')}: only closed_escalation may have closedBy`);
            }
          }
        });
        if (legacyCount !== EXPECTED.legacyEscalations) {
          errors.push(`${rel}: expected ${EXPECTED.legacyEscalations} legacy escalation items, got ${legacyCount}`);
        }
        for (const qid of OWNER_ESCALATED_IDS) {
          const list = byQuestion.get(qid) || [];
          if (!list.some((it) => it.kind === 'open_owner_decision' && it.status === 'open')) {
            errors.push(`${rel}: missing open_owner_decision escalation for ${qid}`);
          }
        }
        for (const qid of CLOSED_ESCALATED_IDS) {
          const list = byQuestion.get(qid) || [];
          if (!list.some((it) => it.kind === 'closed_escalation' && it.status === 'closed' && it.closedBy === 'audit_complete')) {
            errors.push(`${rel}: missing closed_escalation (audit_complete) escalation for ${qid}`);
          }
        }
        for (const qid of MISSING_EXPLANATION_IDS) {
          const list = byQuestion.get(qid) || [];
          if (!list.some((it) => it.kind === 'missing_explanation' && it.status === 'open')) {
            errors.push(`${rel}: missing missing_explanation escalation for ${qid}`);
          }
        }
      }
    }
  }

  // ---- Stage 2: explanation-source-gaps.json -----------------------------
  if (explanationSourceGapsLoaded) {
    const rel = p('stage2/explanation-source-gaps.json');
    const gaps = explanationSourceGapsLoaded.value;
    if (!isPlainObject(gaps)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      if (gaps.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (typeof gaps.generated_by !== 'string' || !gaps.generated_by.trim()) {
        errors.push(`${rel}: generated_by: must be a non-empty string`);
      }
      if (gaps.policy !== 'no_guessed_explanations_and_no_forced_drafts') {
        errors.push(`${rel}: policy: must be "no_guessed_explanations_and_no_forced_drafts"`);
      }
      if (typeof gaps.note !== 'string' || !gaps.note.trim()) errors.push(`${rel}: note: must be a non-empty string`);
      if (!Array.isArray(gaps.items)) {
        errors.push(`${rel}: items: must be an array`);
      } else {
        const gapIds = new Set();
        const reasonCounts = {};
        gaps.items.forEach((item, i) => {
          const at = (field) => `${rel}: items[${i}].${field}`;
          if (!isPlainObject(item)) {
            errors.push(`${rel}: items[${i}]: must be an object`);
            return;
          }
          if (typeof item.question_id !== 'string' || !item.question_id.trim()) {
            errors.push(`${at('question_id')}: must be a non-empty string`);
          } else {
            if (gapIds.has(item.question_id)) errors.push(`${at('question_id')}: duplicate "${item.question_id}"`);
            gapIds.add(item.question_id);
            if (canonicalKnown && !canonicalIds.has(item.question_id)) {
              errors.push(`${at('question_id')}: "${item.question_id}" is not a canonical question id`);
            }
          }
          const topic = topicMap.get(item.topic_id);
          if (!topic) {
            errors.push(`${at('topic_id')}: "${item.topic_id}" is not in taxonomy`);
          } else if (item.course_id !== topic.course_id) {
            errors.push(`${at('course_id')}: must match topic course "${topic.course_id}"`);
          }
          if (!SOURCE_GAP_REASONS.has(item.reason_code)) {
            errors.push(`${at('reason_code')}: unsupported reason ${JSON.stringify(item.reason_code)}`);
          } else {
            reasonCounts[item.reason_code] = (reasonCounts[item.reason_code] || 0) + 1;
          }
          if (item.status !== 'open') errors.push(`${at('status')}: must be "open"`);
          if (typeof item.detail_code !== 'string' || !item.detail_code.trim()) {
            errors.push(`${at('detail_code')}: must be a non-empty string`);
          }
          if (typeof item.detail !== 'string' || !item.detail.trim()) {
            errors.push(`${at('detail')}: must be a non-empty string`);
          } else if (CORRUPT_RE.test(item.detail)) {
            errors.push(`${at('detail')}: contains a corrupt question-mark run`);
          }
        });
        if (gaps.items.length !== EXPECTED.explanationSourceGaps) {
          errors.push(`${rel}: expected ${EXPECTED.explanationSourceGaps} source gap items, got ${gaps.items.length}`);
        }
        const expectedReasonCounts = {
          bank_key_only_prose_missing: EXPECTED.sourceGapKeyOnly,
          corrupt_bank_text: EXPECTED.sourceGapCorrupt,
          bank_prose_conflict_or_missing_shape: EXPECTED.sourceGapConflict,
        };
        for (const [reason, expected] of Object.entries(expectedReasonCounts)) {
          if ((reasonCounts[reason] || 0) !== expected) {
            errors.push(`${rel}: expected ${expected} "${reason}" items, got ${reasonCounts[reason] || 0}`);
          }
        }
        if (!isPlainObject(gaps.totals)) {
          errors.push(`${rel}: totals: must be an object`);
        } else {
          if (gaps.totals.total !== gaps.items.length) {
            errors.push(`${rel}: totals.total: must equal items.length (${gaps.items.length})`);
          }
          for (const [reason, expected] of Object.entries(expectedReasonCounts)) {
            if (gaps.totals[reason] !== expected) {
              errors.push(`${rel}: totals.${reason}: expected ${expected}, got ${gaps.totals[reason]}`);
            }
          }
        }
        // The open gaps must match exactly the template explanation rows in stage 2.
        if (canonicalKnown && expRows) {
          const templateIds = new Set(
            explanations
              .filter(
                (rec) =>
                  isPlainObject(rec) &&
                  Array.isArray(rec.reasoning_steps) &&
                  rec.reasoning_steps.some(
                    (step) =>
                      typeof step?.claim === 'string' &&
                      step.claim.includes(EXPLANATION_TEMPLATE_MARKER),
                  ),
              )
              .map((rec) => rec.question_id),
          );
          if (!sameStringSet(gapIds, templateIds)) {
            const missing = [...templateIds].filter((id) => !gapIds.has(id));
            const extra = [...gapIds].filter((id) => !templateIds.has(id));
            errors.push(
              `${rel}: question id set differs from template explanation rows (missing=${missing.slice(0, 5).join(',') || 'none'}, extra=${extra.slice(0, 5).join(',') || 'none'})`,
            );
          }
        }
        summary.explanationSourceGaps = gaps.items.length;
        summary.sourceGapKeyOnly = reasonCounts.bank_key_only_prose_missing || 0;
        summary.sourceGapCorrupt = reasonCounts.corrupt_bank_text || 0;
        summary.sourceGapConflict = reasonCounts.bank_prose_conflict_or_missing_shape || 0;
      }
    }
  }

  // ---- Stage 3: stories ---------------------------------------------------
  if (storyRows) {
    const rel = p('stage3/stories.jsonl');
    const storyIds = new Set();
    const episodeIds = new Set();
    const storyTopics = new Set();
    const objectiveIds = new Set();
    const sourceIds = new Set();
    for (const occ of occurrences) if (occ.source_id) sourceIds.add(occ.source_id);
    storyRows.forEach(({ line, value: rec }) => {
      const at = (field) => `${rel}:${line}: ${field}`;
      reportSchemaErrors(schemas.story, rec, rel, line, errors);
      if (!isPlainObject(rec)) return;
      if (typeof rec.story_id !== 'string' || !STORY_ID_RE.test(rec.story_id)) {
        errors.push(`${at('story_id')}: invalid story_id ${JSON.stringify(rec.story_id)}`);
      } else if (storyIds.has(rec.story_id)) {
        errors.push(`${at('story_id')}: duplicate "${rec.story_id}"`);
      } else {
        storyIds.add(rec.story_id);
      }
      if (typeof rec.episode_id !== 'string' || !EPISODE_ID_RE.test(rec.episode_id)) {
        errors.push(`${at('episode_id')}: invalid episode_id ${JSON.stringify(rec.episode_id)}`);
      } else if (episodeIds.has(rec.episode_id)) {
        errors.push(`${at('episode_id')}: duplicate "${rec.episode_id}"`);
      } else {
        episodeIds.add(rec.episode_id);
      }
      let topic = null;
      const m = /^story\.(.+)\.ep([0-9]{2})$/.exec(rec.story_id || '');
      if (m) {
        const topicId = m[1];
        topic = topicMap.get(topicId) || null;
        if (!topic) {
          errors.push(`${at('story_id')}: topic "${topicId}" is not in taxonomy`);
        } else {
          if (storyTopics.has(topicId)) errors.push(`${at('story_id')}: duplicate story for topic "${topicId}"`);
          storyTopics.add(topicId);
          if (rec.episode_id !== `ep.${topicId}.ep${m[2]}`) {
            errors.push(`${at('episode_id')}: expected "ep.${topicId}.ep${m[2]}", got "${rec.episode_id}"`);
          }
          if (rec.course_id !== topic.course_id) errors.push(`${at('course_id')}: must match topic course "${topic.course_id}"`);
        }
      }
      if (rec.schema_version !== 1) errors.push(`${at('schema_version')}: must be 1`);
      if (typeof rec.title !== 'string' || !rec.title.trim()) errors.push(`${at('title')}: must be a non-empty string`);
      if (rec.language !== 'fa') errors.push(`${at('language')}: must be "fa"`);
      if (rec.review_status !== 'DRAFT') errors.push(`${at('review_status')}: must be "DRAFT"`);
      if (rec.rights_status !== 'pending_review') errors.push(`${at('rights_status')}: must be "pending_review"`);
      if (typeof rec.tts_text !== 'string' || !rec.tts_text.trim()) {
        errors.push(`${at('tts_text')}: must be a non-empty TTS derivative of reference_text`);
      } else if (typeof rec.tts_text_sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(rec.tts_text_sha256)) {
        errors.push(`${at('tts_text_sha256')}: must be a sha256 hex string derived from tts_text`);
      } else if (sha256Hex(rec.tts_text) !== rec.tts_text_sha256) {
        errors.push(`${at('tts_text_sha256')}: sha256 of tts_text does not match`);
      }
      if (typeof rec.reference_text !== 'string' || !rec.reference_text.trim()) {
        errors.push(`${at('reference_text')}: must be a non-empty string`);
      } else if (sha256Hex(rec.reference_text) !== rec.reference_text_sha256) {
        errors.push(`${at('reference_text_sha256')}: sha256 of reference_text does not match`);
      }
      if (!isPlainObject(rec)) return;

      const topicIdFromStory = m ? m[1] : null;
      const objectives = Array.isArray(rec.learning_objectives) ? rec.learning_objectives : [];
      if (objectives.length === 0) errors.push(`${at('learning_objectives')}: must be a non-empty array`);
      for (let i = 0; i < objectives.length; i += 1) {
        const obj = objectives[i];
        const oat = (field) => `${rel}:${line}: learning_objectives[${i}].${field}`;
        if (!isPlainObject(obj)) {
          errors.push(`${rel}:${line}: learning_objectives[${i}]: must be an object`);
          continue;
        }
        if (typeof obj.objective_id !== 'string' || !obj.objective_id.trim()) {
          errors.push(`${oat('objective_id')}: must be a non-empty string`);
        } else if (objectiveIds.has(obj.objective_id)) {
          errors.push(`${oat('objective_id')}: duplicate "${obj.objective_id}"`);
        } else {
          objectiveIds.add(obj.objective_id);
        }
        if (obj.source_version !== STAGING_VERSION) {
          errors.push(`${oat('source_version')}: must be "${STAGING_VERSION}", got ${JSON.stringify(obj.source_version)}`);
        }
        if (Array.isArray(obj.related_question_ids)) {
          for (const qid of obj.related_question_ids) {
            if (!canonicalKnown || !canonicalIds.has(qid)) {
              errors.push(`${oat('related_question_ids')}: "${qid}" is not a canonical question id`);
            } else if (topicByQuestion.has(qid) && topicIdFromStory && topicByQuestion.get(qid).topic_id !== topicIdFromStory) {
              errors.push(`${oat('related_question_ids')}: "${qid}" belongs to another topic`);
            }
          }
        }
        if (Array.isArray(obj.related_flashcard_ids)) {
          for (const fid of obj.related_flashcard_ids) {
            const card = flashcardById.get(fid);
            if (!card) errors.push(`${oat('related_flashcard_ids')}: "${fid}" is not a staged flashcard id`);
            else if (topicIdFromStory && card.topic_id !== topicIdFromStory) {
              errors.push(`${oat('related_flashcard_ids')}: "${fid}" belongs to another topic`);
            }
          }
        }
      }

      const claimLedger = Array.isArray(rec.claim_ledger) ? rec.claim_ledger : [];
      const claimIds = new Set();
      if (claimLedger.length === 0) errors.push(`${at('claim_ledger')}: must be a non-empty array`);
      for (let i = 0; i < claimLedger.length; i += 1) {
        const claim = claimLedger[i];
        const cat = (field) => `${rel}:${line}: claim_ledger[${i}].${field}`;
        if (!isPlainObject(claim)) {
          errors.push(`${rel}:${line}: claim_ledger[${i}]: must be an object`);
          continue;
        }
        if (typeof claim.claim_id !== 'string' || !claim.claim_id.trim()) {
          errors.push(`${cat('claim_id')}: must be a non-empty string`);
        } else if (claimIds.has(claim.claim_id)) {
          errors.push(`${cat('claim_id')}: duplicate "${claim.claim_id}"`);
        } else {
          claimIds.add(claim.claim_id);
        }
        if (typeof claim.text !== 'string' || !claim.text.trim()) errors.push(`${cat('text')}: must be a non-empty string`);
        if (claim.rights_status !== 'pending_review') errors.push(`${cat('rights_status')}: must be "pending_review"`);
        if (!Array.isArray(claim.source_refs) || claim.source_refs.length === 0) {
          errors.push(`${cat('source_refs')}: must be a non-empty array`);
        } else {
          for (const ref of claim.source_refs) {
            if (typeof ref !== 'string' || !ref.trim()) errors.push(`${cat('source_refs')}: empty ref`);
            else if (sourceIds.size > 0 && !sourceIds.has(ref)) errors.push(`${cat('source_refs')}: "${ref}" is not an occurrence source_id`);
          }
        }
      }

      const scenes = Array.isArray(rec.scenes) ? rec.scenes : [];
      if (scenes.length === 0) errors.push(`${at('scenes')}: must be a non-empty array`);
      const sceneIds = new Set();
      const orders = new Set();
      const referencedClaims = new Set();
      for (let i = 0; i < scenes.length; i += 1) {
        const scene = scenes[i];
        const sat = (field) => `${rel}:${line}: scenes[${i}].${field}`;
        if (!isPlainObject(scene)) {
          errors.push(`${rel}:${line}: scenes[${i}]: must be an object`);
          continue;
        }
        if (typeof scene.scene_id !== 'string' || !scene.scene_id.trim()) {
          errors.push(`${sat('scene_id')}: must be a non-empty string`);
        } else if (sceneIds.has(scene.scene_id)) {
          errors.push(`${sat('scene_id')}: duplicate "${scene.scene_id}"`);
        } else {
          sceneIds.add(scene.scene_id);
        }
        if (!Number.isInteger(scene.order) || scene.order < 1) errors.push(`${sat('order')}: must be a positive integer`);
        else if (orders.has(scene.order)) errors.push(`${sat('order')}: duplicate ${scene.order}`);
        else orders.add(scene.order);
        if (typeof scene.purpose !== 'string' || !scene.purpose.trim()) errors.push(`${sat('purpose')}: must be a non-empty string`);
        if (!Array.isArray(scene.characters)) errors.push(`${sat('characters')}: must be an array`);
        if (!Array.isArray(scene.claim_ids) || scene.claim_ids.length === 0) {
          errors.push(`${sat('claim_ids')}: must be a non-empty array`);
        } else {
          for (const cid of scene.claim_ids) {
            if (!claimIds.has(cid)) errors.push(`${sat('claim_ids')}: "${cid}" is not in claim_ledger`);
            else referencedClaims.add(cid);
          }
        }
      }
      for (const cid of claimIds) {
        if (!referencedClaims.has(cid)) errors.push(`${at('claim_ledger')}: claim "${cid}" is not referenced by any scene`);
      }
    });
    if (stories.length !== EXPECTED.stories) {
      errors.push(`${rel}: expected ${EXPECTED.stories} stories, got ${stories.length}`);
    }
    if (topicMap.size > 0 && storyTopics.size !== topicMap.size) {
      errors.push(`${rel}: must cover every taxonomy topic exactly once (${storyTopics.size}/${topicMap.size})`);
    }
    summary.stories = stories.length;
  }

  // ---- pipeline-status.json ----------------------------------------------
  if (statusLoaded) {
    const rel = p('pipeline-status.json');
    const status = statusLoaded.value;
    if (!isPlainObject(status)) {
      errors.push(`${rel}: root must be a JSON object`);
    } else {
      if (status.schema_version !== 1) errors.push(`${rel}: schema_version: must be 1`);
      if (typeof status.generated_by !== 'string' || !status.generated_by.trim()) errors.push(`${rel}: generated_by: must be a non-empty string`);
      if (status.staging_version !== STAGING_VERSION) errors.push(`${rel}: staging_version: must be "${STAGING_VERSION}"`);
      if (status.rights_status !== 'pending_review') errors.push(`${rel}: rights_status: must be "pending_review"`);
      if (!isPlainObject(status.answer_key_policy)) {
        errors.push(`${rel}: answer_key_policy: must be an object`);
      } else {
        if (status.answer_key_policy.policy !== 'no_guessed_keys_no_official_label') {
          errors.push(`${rel}: answer_key_policy.policy: must be "no_guessed_keys_no_official_label"`);
        }
        if (status.answer_key_policy.official_rows !== summary.official) {
          errors.push(`${rel}: answer_key_policy.official_rows: expected ${summary.official}, got ${status.answer_key_policy.official_rows}`);
        }
      }
      if (!isPlainObject(status.stages)) {
        errors.push(`${rel}: stages: must be a JSON object`);
      } else {
        for (const key of ['stage1', 'stage2', 'stage3', 'stage4']) {
          if (!Object.prototype.hasOwnProperty.call(status.stages, key)) {
            errors.push(`${rel}: stages.${key}: key is missing`);
          } else if (!isPlainObject(status.stages[key])) {
            errors.push(`${rel}: stages.${key}: must be an object`);
          }
        }
        const checkOutputsExist = (stageKey, outputs) => {
          if (!Array.isArray(outputs)) {
            errors.push(`${rel}: stages.${stageKey}.outputs: must be an array`);
            return;
          }
          for (const out of outputs) {
            if (typeof out !== 'string' || !out.trim()) {
              errors.push(`${rel}: stages.${stageKey}.outputs: invalid path`);
            } else if (!existsSync(toAbs(repoRoot, `${stagingBase}/${out}`))) {
              errors.push(`${rel}: stages.${stageKey}.outputs: "${out}" does not exist`);
            }
          }
        };
        const s1 = status.stages.stage1 || {};
        const s2 = status.stages.stage2 || {};
        const s3 = status.stages.stage3 || {};
        const s4 = status.stages.stage4 || {};
        checkOutputsExist('stage1', s1.outputs);
        checkOutputsExist('stage2', s2.outputs);
        checkOutputsExist('stage3', s3.outputs);
        checkOutputsExist('stage4', s4.outputs);
        if (!Array.isArray(s2.outputs) || !s2.outputs.includes('stage2/explanation-source-gaps.json')) {
          errors.push(`${rel}: stages.stage2.outputs: must include "stage2/explanation-source-gaps.json"`);
        }
        if (!Array.isArray(s4.outputs) || s4.outputs.length !== 0) {
          errors.push(`${rel}: stages.stage4.outputs: must be empty while audio is deferred`);
        }
        if (taxonomy && s1.taxonomy_version !== taxonomy.taxonomy_version) {
          errors.push(`${rel}: stages.stage1.taxonomy_version: must match taxonomy.json`);
        }
        if (s1.low_confidence_threshold !== LOW_CONFIDENCE_THRESHOLD) {
          errors.push(`${rel}: stages.stage1.low_confidence_threshold: must be ${LOW_CONFIDENCE_THRESHOLD}`);
        }
        if (s4.status !== 'deferred_by_owner') errors.push(`${rel}: stages.stage4.status: must be "deferred_by_owner"`);
        if (!isPlainObject(s4.counts) || s4.counts.audio_metadata !== 0) {
          errors.push(`${rel}: stages.stage4.counts.audio_metadata: must be 0 while audio is deferred`);
        }
        const countsChecks = [
          ['stage1', s1.counts?.occurrences, occurrences.length],
          ['stage1', s1.counts?.courses, summary.courses],
          ['stage1', s1.counts?.topics, summary.topics],
          ['stage1', s1.counts?.dossiers, dossiers.length],
          ['stage1', s1.counts?.flashcards, flashcards.length],
          ['stage1', s1.counts?.low_confidence_assignments, lowConfidenceQueue.length],
          ['stage1', s1.counts?.excluded, excludedLoaded?.value?.rows?.length ?? 0],
          ['stage2', s2.counts?.explanations, explanations.length],
          ['stage2', s2.counts?.official, summary.official],
          ['stage2', s2.counts?.provisional, summary.provisional],
          ['stage2', s2.counts?.derived_verified, summary.derivedVerified],
          ['stage2', s2.counts?.derived_needs_review, summary.derivedNeedsReview],
          ['stage2', s2.counts?.no_correct_option, summary.noCorrectOption],
          ['stage2', s2.counts?.multi_answer, summary.multiAnswer],
          ['stage2', s2.counts?.unresolved_after_research, summary.unresolved],
          ['stage2', s2.counts?.escalations, summary.escalations],
          ['stage2', s2.counts?.explanation_source_gaps, summary.explanationSourceGaps],
          ['stage2', s2.counts?.explanation_source_gap_bank_key_only, summary.sourceGapKeyOnly],
          ['stage2', s2.counts?.explanation_source_gap_corrupt, summary.sourceGapCorrupt],
          ['stage2', s2.counts?.explanation_source_gap_conflict_or_missing_shape, summary.sourceGapConflict],
          ['stage3', s3.counts?.stories, stories.length],
          ['stage3', s3.counts?.episodes, stories.length],
        ];
        for (const [stageKey, actual, expected] of countsChecks) {
          if (actual !== expected) {
            errors.push(`${rel}: stages.${stageKey}.counts: value ${JSON.stringify(actual)} does not match actual ${expected}`);
          }
        }
        if (existsSync(join(stagingAbs, 'stage4'))) {
          errors.push(`${stagingBase}/stage4: directory must not exist while audio is deferred`);
        }
      }
    }
  }

  // Remove internal helper maps from the returned summary.
  const cleanSummary = { ...summary };
  delete cleanSummary._canonicalIds;
  delete cleanSummary._occurrenceByQ;
  delete cleanSummary._occurrenceIds;
  delete cleanSummary._topicByQuestion;
  delete cleanSummary._statusCounts;
  delete cleanSummary._explanationByQuestion;

  return { ok: errors.length === 0, errors, summary: cleanSummary };
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

function parseCliArgs(argv) {
  let repoRoot = SCRIPT_REPO_ROOT;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--root') {
      const next = argv[i + 1];
      if (!next) throw new Error('--root requires a directory argument');
      repoRoot = resolve(next);
      i += 1;
    } else if (arg.startsWith('--root=')) {
      repoRoot = resolve(arg.slice('--root='.length));
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  return { repoRoot };
}

const isMain = process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1]);
if (isMain) {
  let result;
  try {
    const { repoRoot } = parseCliArgs(process.argv.slice(2));
    result = validateCoursePipelineStaging(repoRoot);
  } catch (err) {
    console.error('FAIL validate-course-pipeline-staging:');
    console.error(`  - ${err.message}`);
    process.exit(1);
  }
  if (!result.ok) {
    console.error('FAIL validate-course-pipeline-staging:');
    for (const err of result.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  const s = result.summary;
  console.log(
    `OK validate-course-pipeline-staging: ${s.occurrences} occurrences, ${s.courses} courses, ${s.topics} topics, ` +
      `${s.dossiers} dossiers, ${s.flashcards} flashcards, ${s.explanations} explanations ` +
      `(official=${s.official}, provisional=${s.provisional}, derived_verified=${s.derivedVerified}, ` +
      `derived_needs_review=${s.derivedNeedsReview}, no_correct_option=${s.noCorrectOption}, ` +
      `multi_answer=${s.multiAnswer}, unresolved=${s.unresolved}), ${s.escalations} escalations, ` +
      `${s.stories} stories, ${s.audioMetadata} audio metadata; stage4=${s.stage4}.`,
  );
}
