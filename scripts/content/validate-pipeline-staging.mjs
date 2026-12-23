#!/usr/bin/env node
/**
 * AEL â€” Ø§Ø¹ØªØ¨Ø§Ø±Ø³Ù†Ø¬ Ø®Ø±ÙˆØ¬ÛŒâ€ŒÙ‡Ø§ÛŒ staging Ù¾Ø§ÛŒÙ¾â€ŒÙ„Ø§ÛŒÙ† Ú†Ù‡Ø§Ø±Ù…Ø±Ø­Ù„Ù‡â€ŒØ§ÛŒ Ù…Ø­ØªÙˆØ§ (Ú©Ø¯ Û²Û±Û·Û° â€” Ø¯Ú©ØªØ±ÛŒ Ù…Ø¯ÛŒØ±ÛŒØª Ú¯Ø±Ø¯Ø´Ú¯Ø±ÛŒ).
 *
 * Ø¨Ø¯ÙˆÙ† Ù‡ÛŒÚ† ÙˆØ§Ø¨Ø³ØªÚ¯ÛŒ Ø®Ø§Ø±Ø¬ÛŒ (Ø¨Ø¯ÙˆÙ† ajv): ÛŒÚ© Ø²ÛŒØ±Ù…Ø¬Ù…ÙˆØ¹Ù‡Ù” Ù‡Ù…Ú¯Ø§Ù… Ø§Ø² JSON Schema Ø±Ø§ Ø§Ø¹ØªØ¨Ø§Ø±Ø³Ù†Ø¬ÛŒ Ù…ÛŒâ€ŒÚ©Ù†Ø¯ Ùˆ Ø³Ù¾Ø³
 * Ù‚ÙˆØ§Ø¹Ø¯ Ù…ÛŒØ§Ù†â€ŒÙØ§ÛŒÙ„ÛŒ Ù…Ø±Ø§Ø­Ù„ Û± ØªØ§ Û´ Ø±Ø§ Ø±ÙˆÛŒ Ù¾ÙˆØ´Ù‡Ù” staging Ø¨Ø±Ø±Ø³ÛŒ Ù…ÛŒâ€ŒÚ©Ù†Ø¯.
 *
 * Usage:
 *   node scripts/content/validate-pipeline-staging.mjs [--root <dir>]
 *
 * Ø®Ø±ÙˆØ¬ÛŒ: OK validate-pipeline-staging: ... ÛŒØ§ FAIL validate-pipeline-staging: Ø¨Ù‡ Ù‡Ù…Ø±Ø§Ù‡ ÙÙ‡Ø±Ø³Øª Ø®Ø·Ø§Ù‡Ø§.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const SCRIPT_REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DEFAULT_STAGING_RELATIVE = 'content/exam-import-staging/phd-tourism-2170-20261220';
export const EXPECTED_QUESTION_COUNT = 760;
export const EXPECTED_TOPIC_COUNT = 32;
export const EXPECTED_DOSSIER_COUNT = 32;
export const EXPECTED_COURSE_COUNT = 3;
export const MIN_FLASHCARDS = 30;
export const YEAR_MIN = 1396;
export const YEAR_MAX = 1405;
export const LESSON_IDS = ['lesson.phd2170.b2.c1', 'lesson.phd2170.b2.c2', 'lesson.phd2170.b2.c3'];
export const DUPLICATE_OPTION_QUESTIONS = [
  'q.phd2170.1397.134E.7',
  'q.phd2170.1400.333A.21',
  'q.phd2170.1400.333A.24',
];
export const DEFECTIVE_QUESTION = 'q.phd2170.1405.623A.23';
const DUPLICATE_OPTION_QUESTION_IDS = DUPLICATE_OPTION_QUESTIONS;
const DEFECTIVE_QUESTION_ID = DEFECTIVE_QUESTION;
export const DUPLICATE_OPTIONS_POLICY = 'preserve_exact_word_options_no_auto_edit';

export const SCHEMA_PATHS = {
  occurrence: 'content/schemas/exam-occurrence.schema.json',
  explanation: 'content/schemas/explanation-record.schema.json',
  story: 'content/schemas/story.schema.json',
  audio: 'content/schemas/audio-metadata.schema.json',
};

export const SUPPORTED_SCHEMA_KEYWORDS = [
  'type',
  'const',
  'enum',
  'pattern',
  'minLength',
  'maxLength',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'minItems',
  'maxItems',
  'uniqueItems',
  'required',
  'properties',
  'additionalProperties',
  'items',
  'oneOf',
  'anyOf',
  'allOf',
  'not',
];

const SOURCE_ID_RE = /^src\.phd2170\.\d{4}\.[A-Za-z0-9]+\.[0-9]+$/;
const FLASHCARD_ID_RE = /^fc\.phd2170\.[a-z0-9._-]+$/;
const DOSSIER_ID_RE = /^dos\.phd2170\.[a-z0-9._-]+$/;

// ---------------------------------------------------------------------------
// Built-in JSON Schema subset validator (synchronous, no dependencies)
// ---------------------------------------------------------------------------

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function deepEqual(a, b) {
  if (a === b) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => deepEqual(item, b[i]));
  }
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}

function matchesType(type, value) {
  switch (type) {
    case 'object':
      return isPlainObject(value);
    case 'array':
      return Array.isArray(value);
    case 'string':
      return typeof value === 'string';
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    default:
      return false;
  }
}

function describeType(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number' && Number.isInteger(value)) return 'integer';
  return typeof value;
}

function joinPath(base, key) {
  return base ? `${base}.${key}` : String(key);
}

function indexPath(base, index) {
  return `${base || ''}[${index}]`;
}

function validateNode(schema, value, path, errors) {
  if (schema === true || schema === undefined) return;
  if (schema === false) {
    errors.push({ path, message: 'is not allowed' });
    return;
  }
  if (!isPlainObject(schema)) return;

  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!types.some((t) => matchesType(t, value))) {
      errors.push({ path, message: `expected type ${types.join(' or ')}, got ${describeType(value)}` });
      return;
    }
  }

  if (Object.prototype.hasOwnProperty.call(schema, 'const') && !deepEqual(value, schema.const)) {
    errors.push({ path, message: `must equal ${JSON.stringify(schema.const)}` });
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => deepEqual(value, candidate))) {
    errors.push({ path, message: `must be one of ${schema.enum.map((v) => JSON.stringify(v)).join(', ')}` });
  }

  if (typeof value === 'string') {
    const length = Array.from(value).length;
    if (typeof schema.minLength === 'number' && length < schema.minLength) {
      errors.push({ path, message: `length ${length} is less than minLength ${schema.minLength}` });
    }
    if (typeof schema.maxLength === 'number' && length > schema.maxLength) {
      errors.push({ path, message: `length ${length} is greater than maxLength ${schema.maxLength}` });
    }
    if (typeof schema.pattern === 'string') {
      let regex = null;
      try {
        regex = new RegExp(schema.pattern);
      } catch {
        errors.push({ path, message: `invalid pattern in schema: ${schema.pattern}` });
      }
      if (regex && !regex.test(value)) {
        errors.push({ path, message: `must match pattern ${schema.pattern}` });
      }
    }
  }

  if (typeof value === 'number') {
    if (typeof schema.minimum === 'number' && value < schema.minimum) {
      errors.push({ path, message: `must be >= ${schema.minimum}, got ${value}` });
    }
    if (typeof schema.maximum === 'number' && value > schema.maximum) {
      errors.push({ path, message: `must be <= ${schema.maximum}, got ${value}` });
    }
    if (typeof schema.exclusiveMinimum === 'number' && value <= schema.exclusiveMinimum) {
      errors.push({ path, message: `must be > ${schema.exclusiveMinimum}, got ${value}` });
    }
    if (typeof schema.exclusiveMaximum === 'number' && value >= schema.exclusiveMaximum) {
      errors.push({ path, message: `must be < ${schema.exclusiveMaximum}, got ${value}` });
    }
  }

  if (Array.isArray(value)) {
    if (typeof schema.minItems === 'number' && value.length < schema.minItems) {
      errors.push({ path, message: `has ${value.length} item(s), expected at least ${schema.minItems}` });
    }
    if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) {
      errors.push({ path, message: `has ${value.length} item(s), expected at most ${schema.maxItems}` });
    }
    if (schema.uniqueItems === true) {
      for (let i = 0; i < value.length; i += 1) {
        for (let j = 0; j < i; j += 1) {
          if (deepEqual(value[i], value[j])) {
            errors.push({ path: indexPath(path, i), message: `duplicates item at index ${j} (uniqueItems)` });
            break;
          }
        }
      }
    }
    if (schema.items !== undefined && !Array.isArray(schema.items)) {
      for (let i = 0; i < value.length; i += 1) {
        validateNode(schema.items, value[i], indexPath(path, i), errors);
      }
    }
  }

  if (isPlainObject(value)) {
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (!Object.prototype.hasOwnProperty.call(value, key)) {
          errors.push({ path: joinPath(path, key), message: 'is required but missing' });
        }
      }
    }
    const props = isPlainObject(schema.properties) ? schema.properties : {};
    for (const key of Object.keys(value)) {
      const childPath = joinPath(path, key);
      if (Object.prototype.hasOwnProperty.call(props, key)) {
        validateNode(props[key], value[key], childPath, errors);
      } else if (schema.additionalProperties === false) {
        errors.push({ path: childPath, message: 'is an additional property, which is not allowed' });
      } else if (isPlainObject(schema.additionalProperties)) {
        validateNode(schema.additionalProperties, value[key], childPath, errors);
      }
    }
  }

  if (Array.isArray(schema.allOf)) {
    for (const sub of schema.allOf) validateNode(sub, value, path, errors);
  }
  if (Array.isArray(schema.anyOf)) {
    const matched = schema.anyOf.some((sub) => {
      const subErrors = [];
      validateNode(sub, value, path, subErrors);
      return subErrors.length === 0;
    });
    if (!matched) {
      errors.push({ path, message: 'must match at least one schema in anyOf' });
    }
  }
  if (Array.isArray(schema.oneOf)) {
    let matched = 0;
    for (const sub of schema.oneOf) {
      const subErrors = [];
      validateNode(sub, value, path, subErrors);
      if (subErrors.length === 0) matched += 1;
    }
    if (matched !== 1) {
      errors.push({ path, message: `must match exactly one schema in oneOf (matched ${matched})` });
    }
  }
  if (schema.not !== undefined) {
    const subErrors = [];
    validateNode(schema.not, value, path, subErrors);
    if (subErrors.length === 0) {
      errors.push({ path, message: 'must not match the schema in not' });
    }
  }
}

/**
 * Validate a value against a JSON Schema subset. Returns [{ path, message }].
 */
export function validateAgainstSchema(schema, value, rootPath = '') {
  const errors = [];
  validateNode(schema, value, rootPath, errors);
  return errors;
}

// ---------------------------------------------------------------------------
// File helpers
// ---------------------------------------------------------------------------

function toAbs(repoRoot, relPath) {
  return join(repoRoot, ...relPath.split('/'));
}

function readJsonlFile(repoRoot, relPath, errors, { required = true } = {}) {
  const abs = toAbs(repoRoot, relPath);
  if (!existsSync(abs)) {
    if (required) errors.push(`${relPath}: file is missing`);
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

function checkUniqueValues(items, getValue, label, field, errors) {
  const seen = new Map();
  for (const item of items) {
    const value = getValue(item);
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const key = String(value);
    if (seen.has(key)) {
      const first = seen.get(key);
      const where = first.line != null ? ` (first seen on line ${first.line})` : '';
      errors.push(`${label}:${item.line}: duplicate ${field} "${key}"${where}`);
    } else {
      seen.set(key, { line: item.line });
    }
  }
  return seen;
}

function compareQuestionIdSet(actualIds, canonicalIds, label, errors) {
  if (canonicalIds.length === 0) return;
  const expected = new Set(canonicalIds);
  const actual = new Set(actualIds);
  const missing = canonicalIds.filter((id) => !actual.has(id));
  const unexpected = [...actual].filter((id) => !expected.has(id));
  if (missing.length > 0) {
    const preview = missing.slice(0, 5).join(', ');
    errors.push(`${label}: missing ${missing.length} canonical question id(s): ${preview}${missing.length > 5 ? ', â€¦' : ''}`);
  }
  if (unexpected.length > 0) {
    const preview = unexpected.slice(0, 5).join(', ');
    errors.push(`${label}: contains ${unexpected.length} non-canonical question id(s): ${preview}${unexpected.length > 5 ? ', â€¦' : ''}`);
  }
}

// ---------------------------------------------------------------------------
// Canonical question IDs from src/data/phdTourism2170Docx.ts
// ---------------------------------------------------------------------------

function parseCanonicalIds(tsText) {
  const normalized = tsText.replace(/\r\n/g, '\n');
  const startMarker = 'PHD_TOURISM_2170_DOCX_QUESTIONS: YearlyKonkorQuestion[] = ';
  const endMarker = '\nexport const PHD_TOURISM_2170_BOOKLETS';
  const start = normalized.indexOf(startMarker);
  if (start === -1) throw new Error(`start marker "${startMarker.trim()}" not found`);
  const end = normalized.indexOf(endMarker, start + startMarker.length);
  if (end === -1) throw new Error('end marker "export const PHD_TOURISM_2170_BOOKLETS" not found');
  let body = normalized.slice(start + startMarker.length, end).trim();
  if (body.endsWith(';')) body = body.slice(0, -1).trim();
  const castSuffix = ' as unknown as YearlyKonkorQuestion[]';
  if (body.endsWith(castSuffix)) body = body.slice(0, -castSuffix.length).trim();
  const parsed = JSON.parse(body);
  if (!Array.isArray(parsed)) throw new Error('PHD_TOURISM_2170_DOCX_QUESTIONS is not an array');
  return parsed.map((item, i) => {
    if (!isPlainObject(item) || typeof item.id !== 'string' || item.id.length === 0) {
      throw new Error(`question array item at index ${i} has no string id`);
    }
    return item.id;
  });
}

function loadCanonicalIds(repoRoot, expectedQuestions, errors) {
  const rel = 'src/data/phdTourism2170Docx.ts';
  const abs = toAbs(repoRoot, rel);
  if (!existsSync(abs)) {
    errors.push(`${rel}: file is missing (cannot load canonical question ids)`);
    return [];
  }
  let tsText;
  try {
    tsText = readFileSync(abs, 'utf8');
  } catch (err) {
    errors.push(`${rel}: cannot read file: ${err.message}`);
    return [];
  }
  let ids;
  try {
    ids = parseCanonicalIds(tsText);
  } catch (err) {
    errors.push(`${rel}: failed to parse canonical question ids: ${err.message}`);
    return [];
  }
  const dup = new Set();
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) dup.add(id);
    seen.add(id);
  }
  if (dup.size > 0) {
    errors.push(`${rel}: duplicate canonical question id(s): ${[...dup].slice(0, 5).join(', ')}`);
  }
  if (ids.length !== expectedQuestions) {
    errors.push(`${rel}: expected ${expectedQuestions} canonical questions, found ${ids.length}`);
  }
  return ids;
}

// ---------------------------------------------------------------------------
// Main validator
// ---------------------------------------------------------------------------

export function validatePipelineStaging(repoRoot = SCRIPT_REPO_ROOT, options = {}) {
  const errors = [];
  const summary = {
    occurrences: 0,
    topics: 0,
    flashcards: 0,
    dossiers: 0,
    explanations: 0,
    verifiedExplanations: 0,
    derivedVerifiedExplanations: 0,
    derivedNeedsReviewExplanations: 0,
    unresolvedExplanations: 0,
    escalations: 0,
    stories: 0,
    audioMetadata: 0,
    stage4: 'absent',
    pilotExplanations: 0,
    questionTopics: 0,
    courses: 0,
    canonicalQuestions: 0,
  };

  const expectedQuestions = Number.isInteger(options.expectedQuestionCount)
    ? options.expectedQuestionCount
    : EXPECTED_QUESTION_COUNT;
  const fullRun = expectedQuestions === EXPECTED_QUESTION_COUNT;
  const expectedTopics =
    options.expectedTopics ?? options.expectedTopicCount ?? (fullRun ? EXPECTED_TOPIC_COUNT : null);
  const expectedDossiers =
    options.expectedDossiers ?? (fullRun ? EXPECTED_DOSSIER_COUNT : null);
  const minFlashcards =
    options.expectedFlashcardsMin ?? options.minFlashcards ?? (fullRun ? MIN_FLASHCARDS : 1);
  const stagingBase = options.stagingRelative ?? DEFAULT_STAGING_RELATIVE;
  const stagingLabel = stagingBase;

  const exists = (relPath) => existsSync(toAbs(repoRoot, relPath));
  const p = (sub) => `${stagingBase}/${sub}`;

  const stagingAbs = toAbs(repoRoot, stagingBase);
  if (!existsSync(stagingAbs)) {
    errors.push(`${stagingLabel}: staging directory is missing`);
  }

  // ---- Schemas -----------------------------------------------------------
  const schemas = { occurrence: null, explanation: null, story: null, audio: null };
  const schemaFiles = {
    occurrence: readJsonFile(repoRoot, SCHEMA_PATHS.occurrence, errors),
    explanation: readJsonFile(repoRoot, SCHEMA_PATHS.explanation, errors),
    story: readJsonFile(repoRoot, SCHEMA_PATHS.story, errors),
    audio: readJsonFile(repoRoot, SCHEMA_PATHS.audio, errors),
  };
  for (const key of Object.keys(schemas)) {
    const loaded = schemaFiles[key];
    if (loaded && !isPlainObject(loaded.value)) {
      errors.push(`${SCHEMA_PATHS[key]}: schema root must be a JSON object`);
      continue;
    }
    if (loaded) schemas[key] = loaded.value;
  }

  // ---- Canonical IDs -----------------------------------------------------
  const canonicalIds = loadCanonicalIds(repoRoot, expectedQuestions, errors);
  const canonicalKnown = canonicalIds.length > 0;
  const canonicalSet = new Set(canonicalIds);
  summary.canonicalQuestions = canonicalIds.length;

  // =========================================================================
  // Stage 1
  // =========================================================================

  // ---- 1.1 occurrences.jsonl --------------------------------------------
  const occRel = p('stage1/occurrences.jsonl');
  const occRows = readJsonlFile(repoRoot, occRel, errors);
  const occurrences = [];
  const occurrenceIds = new Set();
  const occIdsByQuestion = new Map();

  if (occRows) {
    summary.occurrences = occRows.length;
    if (occRows.length !== expectedQuestions) {
      errors.push(`${occRel}: expected ${expectedQuestions} rows, found ${occRows.length}`);
    }
    checkUniqueValues(occRows, (r) => r?.value?.occurrence_id, occRel, 'occurrence_id', errors);
    checkUniqueValues(occRows, (r) => r?.value?.canonical_question_id, occRel, 'canonical_question_id', errors);

    const actualCanonical = [];
    for (const row of occRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${occRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      reportSchemaErrors(schemas.occurrence, rec, occRel, row.line, errors);
      occurrences.push({ line: row.line, rec });

      if (typeof rec.occurrence_id === 'string' && rec.occurrence_id) occurrenceIds.add(rec.occurrence_id);
      if (typeof rec.canonical_question_id === 'string' && rec.canonical_question_id) {
        actualCanonical.push(rec.canonical_question_id);
        if (!occIdsByQuestion.has(rec.canonical_question_id)) {
          occIdsByQuestion.set(rec.canonical_question_id, new Set());
        }
        if (typeof rec.occurrence_id === 'string') occIdsByQuestion.get(rec.canonical_question_id).add(rec.occurrence_id);
      }

      const at = (field) => `${occRel}:${row.line}: ${field}`;
      if (rec.answer_key_status !== 'missing') {
        errors.push(`${at('answer_key_status')}: must be "missing", got ${JSON.stringify(rec.answer_key_status)}`);
      }
      if (rec.rights_status !== 'pending_review') {
        errors.push(`${at('rights_status')}: must be "pending_review", got ${JSON.stringify(rec.rights_status)}`);
      }
      if (rec.verification_status !== 'unverified') {
        errors.push(`${at('verification_status')}: must be "unverified", got ${JSON.stringify(rec.verification_status)}`);
      }
      if (rec.match_disposition !== 'canonical_first_seen') {
        errors.push(`${at('match_disposition')}: must be "canonical_first_seen", got ${JSON.stringify(rec.match_disposition)}`);
      }
      const yearOk =
        typeof rec.exam_year === 'number' &&
        Number.isInteger(rec.exam_year) &&
        rec.exam_year >= YEAR_MIN &&
        rec.exam_year <= YEAR_MAX;
      if (!yearOk) {
        errors.push(`${at('exam_year')}: must be an integer in ${YEAR_MIN}..${YEAR_MAX}, got ${JSON.stringify(rec.exam_year)}`);
      }
      if (typeof rec.source_id !== 'string' || !SOURCE_ID_RE.test(rec.source_id)) {
        errors.push(`${at('source_id')}: must match ${SOURCE_ID_RE}, got ${JSON.stringify(rec.source_id)}`);
      } else if (yearOk) {
        const m = rec.source_id.match(/^src\.phd2170\.(\d{4})\./);
        if (m && Number(m[1]) !== rec.exam_year) {
          errors.push(`${at('source_id')}: year ${m[1]} does not match exam_year ${rec.exam_year}`);
        }
      }
    }
    if (canonicalKnown) compareQuestionIdSet(actualCanonical, canonicalIds, occRel, errors);
  }

  // ---- 1.2 taxonomy.json ------------------------------------------------
  const taxRel = p('stage1/taxonomy.json');
  const taxLoaded = readJsonFile(repoRoot, taxRel, errors);
  let taxonomy = null;
  const courseIds = new Set();
  const topicCourse = new Map(); // topic_id -> course_id
  const taxonomyTopics = []; // { topic_id, course_id, question_count? , line? }

  if (taxLoaded) {
    const tax = taxLoaded.value;
    if (!isPlainObject(tax)) {
      errors.push(`${taxRel}: root must be a JSON object`);
      taxonomy = null;
    } else {
      taxonomy = tax;
      if (!Array.isArray(tax.courses)) {
        errors.push(`${taxRel}: courses: must be an array`);
      } else {
        if (expectedTopics !== null && fullRun && tax.courses.length !== EXPECTED_COURSE_COUNT) {
          errors.push(`${taxRel}: courses: expected ${EXPECTED_COURSE_COUNT} courses, found ${tax.courses.length}`);
        }
        if (!fullRun && options.expectedCourses != null && tax.courses.length !== options.expectedCourses) {
          errors.push(`${taxRel}: courses: expected ${options.expectedCourses} courses, found ${tax.courses.length}`);
        }
        summary.courses = tax.courses.length;
        const topicIdCounts = new Map();
        tax.courses.forEach((course, ci) => {
          const cAt = `courses[${ci}]`;
          if (!isPlainObject(course)) {
            errors.push(`${taxRel}: ${cAt}: must be an object`);
            return;
          }
          if (typeof course.course_id !== 'string' || course.course_id.trim() === '') {
            errors.push(`${taxRel}: ${cAt}.course_id: must be a non-empty string`);
          } else if (courseIds.has(course.course_id)) {
            errors.push(`${taxRel}: ${cAt}.course_id: duplicate course_id "${course.course_id}"`);
          } else {
            courseIds.add(course.course_id);
          }
          if (!Array.isArray(course.topics) || course.topics.length === 0) {
            errors.push(`${taxRel}: ${cAt}.topics: must be a non-empty array`);
            return;
          }
          course.topics.forEach((topic, ti) => {
            const tAt = `${cAt}.topics[${ti}]`;
            if (!isPlainObject(topic)) {
              errors.push(`${taxRel}: ${tAt}: must be an object`);
              return;
            }
            if (typeof topic.topic_id !== 'string' || topic.topic_id.trim() === '') {
              errors.push(`${taxRel}: ${tAt}.topic_id: must be a non-empty string`);
            } else {
              const count = (topicIdCounts.get(topic.topic_id) ?? 0) + 1;
              topicIdCounts.set(topic.topic_id, count);
              if (count > 1) {
                errors.push(`${taxRel}: ${tAt}.topic_id: duplicate topic_id "${topic.topic_id}"`);
              } else {
                topicCourse.set(topic.topic_id, course.course_id);
              }
            }
            for (const field of ['slug', 'title', 'summary']) {
              if (typeof topic[field] !== 'string' || topic[field].trim() === '') {
                errors.push(`${taxRel}: ${tAt}.${field}: must be a non-empty string`);
              }
            }
            if (!Array.isArray(topic.key_concepts)) {
              errors.push(`${taxRel}: ${tAt}.key_concepts: must be an array`);
            }
            if (Object.prototype.hasOwnProperty.call(topic, 'question_count') && !Number.isInteger(topic.question_count)) {
              errors.push(`${taxRel}: ${tAt}.question_count: must be an integer`);
            }
            taxonomyTopics.push({
              topic_id: topic.topic_id,
              course_id: course.course_id,
              hasQuestionCount: Object.prototype.hasOwnProperty.call(topic, 'question_count'),
              question_count: topic.question_count,
              path: tAt,
            });
          });
        });
      }
    }
  }
  summary.topics = taxonomyTopics.length;
  if (taxonomy && expectedTopics !== null && taxonomyTopics.length !== expectedTopics) {
    errors.push(`${taxRel}: expected ${expectedTopics} topics in total, found ${taxonomyTopics.length}`);
  }

  // ---- 1.3 question-topics.jsonl ----------------------------------------
  const qtRel = p('stage1/question-topics.jsonl');
  const qtRows = readJsonlFile(repoRoot, qtRel, errors);
  const qtCountByTopic = new Map();
  const qtQuestions = [];
  const qtOccByQuestion = new Map();
  if (qtRows) {
    summary.questionTopics = qtRows.length;
    if (qtRows.length !== expectedQuestions) {
      errors.push(`${qtRel}: expected ${expectedQuestions} rows, found ${qtRows.length}`);
    }
    checkUniqueValues(qtRows, (r) => r?.value?.question_id, qtRel, 'question_id', errors);

    const actualQuestions = [];
    for (const row of qtRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${qtRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      const at = (field) => `${qtRel}:${row.line}: ${field}`;
      if (rec.schema_version !== 1) {
        errors.push(`${at('schema_version')}: must be 1, got ${JSON.stringify(rec.schema_version)}`);
      }
      for (const field of ['question_id', 'occurrence_id', 'course_id', 'topic_id', 'assignment_method']) {
        if (typeof rec[field] !== 'string' || rec[field].trim() === '') {
          errors.push(`${at(field)}: must be a non-empty string`);
        }
      }
      if (rec.review_required !== true) {
        errors.push(`${at('review_required')}: must be true, got ${JSON.stringify(rec.review_required)}`);
      }
      if (typeof rec.question_id === 'string') {
        actualQuestions.push(rec.question_id);
        qtQuestions.push(rec.question_id);
      }
      if (typeof rec.topic_id === 'string') {
        qtCountByTopic.set(rec.topic_id, (qtCountByTopic.get(rec.topic_id) ?? 0) + 1);
        if (taxonomy && !topicCourse.has(rec.topic_id)) {
          errors.push(`${at('topic_id')}: unknown topic_id "${rec.topic_id}" (not in taxonomy)`);
        }
      }
      if (typeof rec.course_id === 'string' && taxonomy && !courseIds.has(rec.course_id)) {
        errors.push(`${at('course_id')}: unknown course_id "${rec.course_id}" (not in taxonomy)`);
      }
      if (typeof rec.topic_id === 'string' && topicCourse.has(rec.topic_id) && typeof rec.course_id === 'string') {
        const owner = topicCourse.get(rec.topic_id);
        if (owner !== rec.course_id) {
          errors.push(
            `${at('course_id')}: topic_id "${rec.topic_id}" belongs to course "${owner}", not "${rec.course_id}"`,
          );
        }
      }
      if (typeof rec.question_id === 'string' && typeof rec.occurrence_id === 'string') {
        const known = occIdsByQuestion.get(rec.question_id);
        if (!known || !known.has(rec.occurrence_id)) {
          errors.push(
            `${at('occurrence_id')}: occurrence_id "${rec.occurrence_id}" does not exist in occurrences.jsonl for question "${rec.question_id}"`,
          );
        }
        qtOccByQuestion.set(rec.question_id, rec.occurrence_id);
      }
    }
    if (canonicalKnown) compareQuestionIdSet(actualQuestions, canonicalIds, qtRel, errors);
  }

  // cross-check taxonomy question_count against question-topics actual counts
  if (taxonomy && taxonomyTopics.length > 0) {
    let anyDeclared = false;
    let declaredSum = 0;
    for (const topic of taxonomyTopics) {
      if (typeof topic.topic_id !== 'string') continue;
      const declared = topic.hasQuestionCount;
      const actual = qtCountByTopic.get(topic.topic_id) ?? 0;
      if (declared) {
        anyDeclared = true;
        if (Number.isInteger(topic.question_count)) {
          declaredSum += topic.question_count;
          if (topic.question_count !== actual) {
            errors.push(
              `${taxRel}: ${topic.path}.question_count: declares ${topic.question_count} but question-topics.jsonl has ${actual} row(s) for topic "${topic.topic_id}"`,
            );
          }
        }
      }
    }
    if (anyDeclared && declaredSum !== expectedQuestions) {
      errors.push(`${taxRel}: sum of topic question_count is ${declaredSum}, expected ${expectedQuestions}`);
    }
  }

  // ---- 1.4 topic-recurrence.json ----------------------------------------
  const recRel = p('stage1/topic-recurrence.json');
  const recLoaded = readJsonFile(repoRoot, recRel, errors);
  if (recLoaded) {
    const rec = recLoaded.value;
    if (!isPlainObject(rec)) {
      errors.push(`${recRel}: root must be a JSON object`);
    } else if (!Array.isArray(rec.topics)) {
      errors.push(`${recRel}: topics: must be an array`);
    } else {
      const seenTopics = new Map();
      let totalSum = 0;
      rec.topics.forEach((entry, i) => {
        const eAt = `topics[${i}]`;
        if (!isPlainObject(entry)) {
          errors.push(`${recRel}: ${eAt}: must be an object`);
          return;
        }
        if (typeof entry.topic_id !== 'string' || entry.topic_id.trim() === '') {
          errors.push(`${recRel}: ${eAt}.topic_id: must be a non-empty string`);
          return;
        }
        if (seenTopics.has(entry.topic_id)) {
          errors.push(`${recRel}: ${eAt}.topic_id: duplicate topic_id "${entry.topic_id}"`);
        } else {
          seenTopics.set(entry.topic_id, i);
        }
        if (taxonomy && !topicCourse.has(entry.topic_id)) {
          errors.push(`${recRel}: ${eAt}.topic_id: unknown topic_id "${entry.topic_id}" (not in taxonomy)`);
        }
        if (!Number.isInteger(entry.total) || entry.total < 0) {
          errors.push(`${recRel}: ${eAt}.total: must be a non-negative integer, got ${JSON.stringify(entry.total)}`);
        } else {
          totalSum += entry.total;
          const actual = qtCountByTopic.get(entry.topic_id) ?? 0;
          if (qtRows && entry.total !== actual) {
            errors.push(
              `${recRel}: ${eAt}.total: is ${entry.total} but question-topics.jsonl has ${actual} row(s) for topic "${entry.topic_id}"`,
            );
          }
        }
        if (!isPlainObject(entry.by_year)) {
          errors.push(`${recRel}: ${eAt}.by_year: must be an object`);
        } else {
          let byYearSum = 0;
          let byYearValid = true;
          for (const [yearKey, yearCount] of Object.entries(entry.by_year)) {
            if (!/^\d{4}$/.test(yearKey)) {
              errors.push(`${recRel}: ${eAt}.by_year.${yearKey}: key must be a 4-digit year string`);
              byYearValid = false;
            } else {
              const y = Number(yearKey);
              if (y < YEAR_MIN || y > YEAR_MAX) {
                errors.push(`${recRel}: ${eAt}.by_year.${yearKey}: year must be within ${YEAR_MIN}..${YEAR_MAX}`);
                byYearValid = false;
              }
            }
            if (!Number.isInteger(yearCount) || yearCount < 0) {
              errors.push(`${recRel}: ${eAt}.by_year.${yearKey}: must be a non-negative integer, got ${JSON.stringify(yearCount)}`);
              byYearValid = false;
            } else {
              byYearSum += yearCount;
            }
          }
          if (byYearValid && Number.isInteger(entry.total) && byYearSum !== entry.total) {
            errors.push(`${recRel}: ${eAt}.by_year: values sum to ${byYearSum}, expected total ${entry.total}`);
          }
        }
      });
      if (taxonomy) {
        const missing = [];
        for (const topic of taxonomyTopics) {
          if (typeof topic.topic_id === 'string' && !seenTopics.has(topic.topic_id)) missing.push(topic.topic_id);
        }
        if (missing.length > 0) {
          errors.push(
            `${recRel}: missing ${missing.length} taxonomy topic(s): ${missing.slice(0, 5).join(', ')}${missing.length > 5 ? ', â€¦' : ''}`,
          );
        }
      }
      if (totalSum !== expectedQuestions) {
        errors.push(`${recRel}: sum of topic totals is ${totalSum}, expected ${expectedQuestions}`);
      }
    }
  }

  // ---- 1.5 flashcards.jsonl ---------------------------------------------
  const fcRel = p('stage1/flashcards.jsonl');
  const fcRows = readJsonlFile(repoRoot, fcRel, errors);
  if (fcRows) {
    summary.flashcards = fcRows.length;
    if (fcRows.length < minFlashcards) {
      errors.push(`${fcRel}: expected at least ${minFlashcards} rows, found ${fcRows.length}`);
    }
    checkUniqueValues(fcRows, (r) => r?.value?.card_id, fcRel, 'card_id', errors);
    for (const row of fcRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${fcRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      const at = (field) => `${fcRel}:${row.line}: ${field}`;
      if (rec.schema_version !== 1) {
        errors.push(`${at('schema_version')}: must be 1, got ${JSON.stringify(rec.schema_version)}`);
      }
      if (typeof rec.card_id !== 'string' || !FLASHCARD_ID_RE.test(rec.card_id)) {
        errors.push(`${at('card_id')}: must match ${FLASHCARD_ID_RE}, got ${JSON.stringify(rec.card_id)}`);
      }
      if (typeof rec.course_id !== 'string' || (taxonomy && !courseIds.has(rec.course_id))) {
        errors.push(`${at('course_id')}: unknown course_id ${JSON.stringify(rec.course_id)} (not in taxonomy)`);
      }
      if (typeof rec.topic_id !== 'string' || (taxonomy && !topicCourse.has(rec.topic_id))) {
        errors.push(`${at('topic_id')}: unknown topic_id ${JSON.stringify(rec.topic_id)} (not in taxonomy)`);
      } else if (taxonomy && typeof rec.course_id === 'string' && topicCourse.get(rec.topic_id) !== rec.course_id) {
        errors.push(
          `${at('topic_id')}: topic "${rec.topic_id}" belongs to course "${topicCourse.get(rec.topic_id)}", not "${rec.course_id}"`,
        );
      }
      if (!['L1', 'L2', 'L3'].includes(rec.layer)) {
        errors.push(`${at('layer')}: must be one of L1, L2, L3, got ${JSON.stringify(rec.layer)}`);
      }
      for (const field of ['front', 'back']) {
        if (typeof rec[field] !== 'string' || rec[field].trim() === '') {
          errors.push(`${at(field)}: must be a non-empty string`);
        }
      }
      if (rec.verified !== false) {
        errors.push(`${at('verified')}: must be false, got ${JSON.stringify(rec.verified)}`);
      }
      if (rec.rights_status !== 'pending_review') {
        errors.push(`${at('rights_status')}: must be "pending_review", got ${JSON.stringify(rec.rights_status)}`);
      }
    }
  }

  // ---- 1.6 dossiers.jsonl -----------------------------------------------
  const dosRel = p('stage1/dossiers.jsonl');
  const dosRows = readJsonlFile(repoRoot, dosRel, errors);
  if (dosRows) {
    summary.dossiers = dosRows.length;
    const expectedDossierTotal = taxonomyTopics.length > 0 ? taxonomyTopics.length : expectedDossiers;
    if (expectedDossierTotal !== null && dosRows.length !== expectedDossierTotal) {
      errors.push(`${dosRel}: expected ${expectedDossierTotal} rows (one per taxonomy topic), found ${dosRows.length}`);
    }
    if (expectedDossiers !== null && expectedDossierTotal !== null && expectedDossiers !== expectedDossierTotal) {
      errors.push(`${taxRel}: taxonomy has ${expectedDossierTotal} topics, expected ${expectedDossiers}`);
    }
    checkUniqueValues(dosRows, (r) => r?.value?.dossier_id, dosRel, 'dossier_id', errors);
    checkUniqueValues(dosRows, (r) => r?.value?.topic_id, dosRel, 'topic_id', errors);
    const coveredTopics = new Set();
    for (const row of dosRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${dosRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      const at = (field) => `${dosRel}:${row.line}: ${field}`;
      if (rec.schema_version !== 1) {
        errors.push(`${at('schema_version')}: must be 1, got ${JSON.stringify(rec.schema_version)}`);
      }
      if (typeof rec.dossier_id !== 'string' || !DOSSIER_ID_RE.test(rec.dossier_id)) {
        errors.push(`${at('dossier_id')}: must match ${DOSSIER_ID_RE}, got ${JSON.stringify(rec.dossier_id)}`);
      }
      if (typeof rec.course_id !== 'string' || (taxonomy && !courseIds.has(rec.course_id))) {
        errors.push(`${at('course_id')}: unknown course_id ${JSON.stringify(rec.course_id)} (not in taxonomy)`);
      }
      if (typeof rec.topic_id !== 'string' || (taxonomy && !topicCourse.has(rec.topic_id))) {
        errors.push(`${at('topic_id')}: unknown topic_id ${JSON.stringify(rec.topic_id)} (not in taxonomy)`);
      } else {
        coveredTopics.add(rec.topic_id);
        if (taxonomy && typeof rec.course_id === 'string' && topicCourse.get(rec.topic_id) !== rec.course_id) {
          errors.push(
            `${at('topic_id')}: topic "${rec.topic_id}" belongs to course "${topicCourse.get(rec.topic_id)}", not "${rec.course_id}"`,
          );
        }
      }
      for (const field of ['title', 'summary']) {
        if (typeof rec[field] !== 'string' || rec[field].trim() === '') {
          errors.push(`${at(field)}: must be a non-empty string`);
        }
      }
      if (!Array.isArray(rec.claims) || rec.claims.length === 0) {
        errors.push(`${at('claims')}: must be a non-empty array`);
      } else {
        const claimIds = new Set();
        rec.claims.forEach((claim, ci) => {
          const cAt = `claims[${ci}]`;
          if (!isPlainObject(claim)) {
            errors.push(`${at(cAt)}: must be an object`);
            return;
          }
          if (typeof claim.claim_id !== 'string' || claim.claim_id.trim() === '') {
            errors.push(`${at(`${cAt}.claim_id`)}: must be a non-empty string`);
          } else if (claimIds.has(claim.claim_id)) {
            errors.push(`${at(`${cAt}.claim_id`)}: duplicate claim_id "${claim.claim_id}" within dossier`);
          } else {
            claimIds.add(claim.claim_id);
          }
          if (typeof claim.text !== 'string' || claim.text.trim() === '') {
            errors.push(`${at(`${cAt}.text`)}: must be a non-empty string`);
          }
          if (typeof claim.uncertainty !== 'string') {
            errors.push(`${at(`${cAt}.uncertainty`)}: must be a string`);
          }
        });
      }
      if (!Array.isArray(rec.question_ids) || rec.question_ids.length === 0) {
        errors.push(`${at('question_ids')}: must be a non-empty array of canonical question ids`);
      } else if (canonicalKnown) {
        rec.question_ids.forEach((qid, qi) => {
          if (typeof qid !== 'string' || !canonicalSet.has(qid)) {
            errors.push(`${at(`question_ids[${qi}]`)}: "${qid}" is not a canonical question id`);
          }
        });
      }
    }
    if (taxonomy) {
      const missingTopics = taxonomyTopics
        .filter((t) => typeof t.topic_id === 'string' && !coveredTopics.has(t.topic_id))
        .map((t) => t.topic_id);
      if (missingTopics.length > 0) {
        errors.push(
          `${dosRel}: missing dossier for ${missingTopics.length} topic(s): ${missingTopics.slice(0, 5).join(', ')}${missingTopics.length > 5 ? ', â€¦' : ''}`,
        );
      }
    }
  }

  // =========================================================================
  // Stage 2
  // =========================================================================

  // ---- 2.1 pilot-explanations.jsonl (optional) ---------------------------
  const pilotRel = p('stage2/pilot-explanations.jsonl');
  let pilotRows = null;
  if (exists(pilotRel)) {
    pilotRows = readJsonlFile(repoRoot, pilotRel, errors) ?? [];
    summary.pilotExplanations = pilotRows.length;
    if (pilotRows.length < 1) {
      errors.push(`${pilotRel}: must contain at least 1 record`);
    }
    checkUniqueValues(pilotRows, (r) => r?.value?.question_id, pilotRel, 'question_id', errors);
    for (const row of pilotRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${pilotRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      reportSchemaErrors(schemas.explanation, rec, pilotRel, row.line, errors);
    }
  }

  // ---- 2.2 explanations.jsonl -------------------------------------------
  const expRel = p('stage2/explanations.jsonl');
  const expRows = readJsonlFile(repoRoot, expRel, errors);
  const explanationsByQuestion = new Map();
  let verifiedCount = 0;
  let derivedVerifiedCount = 0;
  let derivedNeedsReviewCount = 0;
  let unresolvedCount = 0;

  // optional derived-key ledger: stage2/derived-keys.json
  const derivedKeysRel = p('stage2/derived-keys.json');
  const derivedKeyByQuestion = new Map();
  const derivedKeysAbs = toAbs(repoRoot, derivedKeysRel);
  if (existsSync(derivedKeysAbs)) {
    const derivedLoaded = readJsonFile(repoRoot, derivedKeysRel, errors);
    if (derivedLoaded) {
      const parsed = derivedLoaded.value;
      const list = Array.isArray(parsed) ? parsed : parsed?.keys;
      if (!Array.isArray(list)) {
        errors.push(`${derivedKeysRel}: must be an array or an object with a keys array`);
      } else {
        for (const key of list) {
          if (!isPlainObject(key) || typeof key.question_id !== 'string') {
            errors.push(`${derivedKeysRel}: every key must be an object with question_id`);
            continue;
          }
          if (derivedKeyByQuestion.has(key.question_id)) {
            errors.push(`${derivedKeysRel}: duplicate question_id "${key.question_id}"`);
            continue;
          }
          if (!Number.isInteger(key.answer) || key.answer < 1 || key.answer > 4) {
            errors.push(`${derivedKeysRel}: "${key.question_id}" answer must be an integer in 1..4`);
          }
          if (!['derived_verified', 'derived_needs_review'].includes(key.adjudication_status)) {
            errors.push(
              `${derivedKeysRel}: "${key.question_id}" adjudication_status must be derived_verified or derived_needs_review`,
            );
          }
          if (typeof key.rationale !== 'string' || key.rationale.trim().length === 0) {
            errors.push(`${derivedKeysRel}: "${key.question_id}" is missing a rationale`);
          }
          if (
            DUPLICATE_OPTION_QUESTION_IDS.includes(key.question_id) ||
            key.question_id === DEFECTIVE_QUESTION_ID
          ) {
            errors.push(
              `${derivedKeysRel}: escalated question "${key.question_id}" must not receive a derived key`,
            );
          }
          derivedKeyByQuestion.set(key.question_id, key);
        }
      }
    }
  }
  if (expRows) {
    summary.explanations = expRows.length;
    if (expRows.length !== expectedQuestions) {
      errors.push(`${expRel}: expected ${expectedQuestions} rows, found ${expRows.length}`);
    }
    checkUniqueValues(expRows, (r) => r?.value?.explanation_id, expRel, 'explanation_id', errors);
    checkUniqueValues(expRows, (r) => r?.value?.question_id, expRel, 'question_id', errors);

    const actualQuestions = [];
    for (const row of expRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${expRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      reportSchemaErrors(schemas.explanation, rec, expRel, row.line, errors);
      if (typeof rec.question_id === 'string') {
        actualQuestions.push(rec.question_id);
        if (!explanationsByQuestion.has(rec.question_id)) explanationsByQuestion.set(rec.question_id, rec);
      }
      const at = (field) => `${expRel}:${row.line}: ${field}`;

      if (rec.language !== 'fa') {
        errors.push(`${at('language')}: must be "fa", got ${JSON.stringify(rec.language)}`);
      }
      if (rec.status !== 'candidate') {
        errors.push(`${at('status')}: must be "candidate", got ${JSON.stringify(rec.status)}`);
      }
      if (rec.rights_status !== 'pending_review') {
        errors.push(`${at('rights_status')}: must be "pending_review", got ${JSON.stringify(rec.rights_status)}`);
      }
      if (!isPlainObject(rec.review) || rec.review.status !== 'pending') {
        errors.push(`${at('review.status')}: must be "pending", got ${JSON.stringify(rec.review?.status)}`);
      }

      const finalAnswer = isPlainObject(rec.final_answer) ? rec.final_answer : {};
      if (finalAnswer.official_key_status !== 'missing') {
        errors.push(
          `${at('final_answer.official_key_status')}: must be "missing", got ${JSON.stringify(finalAnswer.official_key_status)}`,
        );
      }
      if (rec.adjudication_status === 'official') {
        errors.push(`${at('adjudication_status')}: "official" is forbidden in staging (no official key exists)`);
      }
      if (finalAnswer.basis === 'official_key') {
        errors.push(`${at('final_answer.basis')}: "official_key" is forbidden in staging`);
      }

      if (!Array.isArray(rec.sources) || rec.sources.length === 0) {
        errors.push(`${at('sources')}: must be a non-empty array`);
      } else {
        rec.sources.forEach((source, si) => {
          if (!isPlainObject(source) || source.evidence_tier !== 'S4') {
            errors.push(
              `${at(`sources[${si}].evidence_tier`)}: must be "S4", got ${JSON.stringify(source?.evidence_tier)}`,
            );
          }
        });
      }
      if (!Array.isArray(rec.reasoning_steps) || rec.reasoning_steps.length === 0) {
        errors.push(`${at('reasoning_steps')}: must be a non-empty array`);
      }

      const rationales = Array.isArray(rec.option_rationales) ? rec.option_rationales : [];
      if (rationales.length !== 4) {
        errors.push(`${at('option_rationales')}: must have length 4, got ${rationales.length}`);
      } else {
        const ids = rationales.map((r) => (isPlainObject(r) ? String(r.option_id) : ''));
        const expectedIds = ['1', '2', '3', '4'];
        const sortedIds = [...ids].sort();
        if (sortedIds.join(',') !== expectedIds.join(',')) {
          errors.push(
            `${at('option_rationales')}: option_id values must be exactly [1,2,3,4], got ${JSON.stringify(ids)}`,
          );
        }
      }

      const supported = rationales.filter((r) => isPlainObject(r) && r.classification === 'supported');
      const nonSupportedOther = ['contradicted', 'partially_true', 'irrelevant', 'ambiguous'];

      if (rec.adjudication_status === 'independently_verified') {
        verifiedCount += 1;
        if (finalAnswer.basis !== 'independent_verification') {
          errors.push(
            `${at('final_answer.basis')}: independently_verified requires "independent_verification", got ${JSON.stringify(finalAnswer.basis)}`,
          );
        }
        const optionId = finalAnswer.option_id;
        const optionOk =
          (typeof optionId === 'number' && Number.isInteger(optionId) && optionId >= 1 && optionId <= 4) ||
          (typeof optionId === 'string' && ['1', '2', '3', '4'].includes(optionId));
        if (!optionOk) {
          errors.push(`${at('final_answer.option_id')}: must be in 1..4, got ${JSON.stringify(optionId)}`);
        }
        if (supported.length !== 1) {
          errors.push(
            `${at('option_rationales')}: independently_verified requires exactly one "supported" rationale, found ${supported.length}`,
          );
        } else if (optionOk && String(supported[0].option_id) !== String(optionId)) {
          errors.push(
            `${at('option_rationales')}: supported rationale option_id ${JSON.stringify(supported[0].option_id)} does not match final_answer.option_id ${JSON.stringify(optionId)}`,
          );
        }
        rationales.forEach((r, ri) => {
          if (!isPlainObject(r)) return;
          if (r.classification === 'supported') return;
          if (!nonSupportedOther.includes(r.classification)) {
            errors.push(
              `${at(`option_rationales[${ri}].classification`)}: must be one of contradicted, partially_true, irrelevant, ambiguous (or the single supported), got ${JSON.stringify(r.classification)}`,
            );
          }
        });
      } else if (
        rec.adjudication_status === 'derived_verified' ||
        rec.adjudication_status === 'derived_needs_review'
      ) {
        if (rec.adjudication_status === 'derived_verified') derivedVerifiedCount += 1;
        else derivedNeedsReviewCount += 1;
        if (finalAnswer.basis !== 'provisional_analysis') {
          errors.push(
            `${at('final_answer.basis')}: ${rec.adjudication_status} requires "provisional_analysis", got ${JSON.stringify(finalAnswer.basis)}`,
          );
        }
        const optionId = finalAnswer.option_id;
        const optionOk =
          (typeof optionId === 'number' && Number.isInteger(optionId) && optionId >= 1 && optionId <= 4) ||
          (typeof optionId === 'string' && ['1', '2', '3', '4'].includes(optionId));
        if (!optionOk) {
          errors.push(`${at('final_answer.option_id')}: must be in 1..4, got ${JSON.stringify(optionId)}`);
        }
        if (supported.length !== 1) {
          errors.push(
            `${at('option_rationales')}: ${rec.adjudication_status} requires exactly one "supported" rationale, found ${supported.length}`,
          );
        } else if (optionOk && String(supported[0].option_id) !== String(optionId)) {
          errors.push(
            `${at('option_rationales')}: supported rationale option_id ${JSON.stringify(supported[0].option_id)} does not match final_answer.option_id ${JSON.stringify(optionId)}`,
          );
        }
        rationales.forEach((r, ri) => {
          if (!isPlainObject(r)) return;
          if (r.classification === 'supported') return;
          if (!nonSupportedOther.includes(r.classification)) {
            errors.push(
              `${at(`option_rationales[${ri}].classification`)}: must be one of contradicted, partially_true, irrelevant, ambiguous (or the single supported), got ${JSON.stringify(r.classification)}`,
            );
          }
        });
        const ledgerKey = derivedKeyByQuestion.get(rec.question_id);
        if (derivedKeysAbs && existsSync(derivedKeysAbs)) {
          if (!ledgerKey) {
            errors.push(`${expRel}:${row.line}: derived explanation "${rec.question_id}" has no entry in derived-keys.json`);
          } else {
            if (String(ledgerKey.answer) !== String(optionId)) {
              errors.push(
                `${expRel}:${row.line}: answer for "${rec.question_id}" (${JSON.stringify(optionId)}) does not match derived-keys.json (${JSON.stringify(ledgerKey.answer)})`,
              );
            }
            if (ledgerKey.adjudication_status !== rec.adjudication_status) {
              errors.push(
                `${expRel}:${row.line}: adjudication_status for "${rec.question_id}" does not match derived-keys.json`,
              );
            }
          }
        }
        if (
          DUPLICATE_OPTION_QUESTION_IDS.includes(rec.question_id) ||
          rec.question_id === DEFECTIVE_QUESTION_ID
        ) {
          errors.push(
            `${expRel}:${row.line}: escalated question "${rec.question_id}" must remain unresolved_after_research`,
          );
        }
      } else if (rec.adjudication_status === 'unresolved_after_research') {
        unresolvedCount += 1;
        if (finalAnswer.option_id !== null) {
          errors.push(
            `${at('final_answer.option_id')}: unresolved_after_research requires null, got ${JSON.stringify(finalAnswer.option_id)}`,
          );
        }
        if (finalAnswer.basis !== 'unresolved') {
          errors.push(
            `${at('final_answer.basis')}: unresolved_after_research requires "unresolved", got ${JSON.stringify(finalAnswer.basis)}`,
          );
        }
        rationales.forEach((r, ri) => {
          if (isPlainObject(r) && r.classification !== 'unresolved') {
            errors.push(
              `${at(`option_rationales[${ri}].classification`)}: must be "unresolved" for unresolved_after_research, got ${JSON.stringify(r.classification)}`,
            );
          }
        });
      } else {
        // other non-official statuses are allowed by the schema; nothing further to require here
      }
    }
    if (canonicalKnown) compareQuestionIdSet(actualQuestions, canonicalIds, expRel, errors);
  }
  summary.verifiedExplanations = verifiedCount;
  summary.derivedVerifiedExplanations = derivedVerifiedCount;
  summary.derivedNeedsReviewExplanations = derivedNeedsReviewCount;
  summary.unresolvedExplanations = unresolvedCount;

  // pilot carry-over checks
  if (pilotRows) {
    if (expRows) {
      for (const row of pilotRows) {
        const rec = row.value;
        if (!isPlainObject(rec) || typeof rec.question_id !== 'string') continue;
        const carried = explanationsByQuestion.get(rec.question_id);
        if (!carried) {
          errors.push(`${pilotRel}:${row.line}: question_id "${rec.question_id}" is missing from explanations.jsonl`);
        } else if (!deepEqual(carried, rec)) {
          errors.push(
            `${pilotRel}:${row.line}: explanation for "${rec.question_id}" in explanations.jsonl is not deep-equal to the pilot record`,
          );
        }
      }
      // count of independently_verified rows must equal number of pilot rows
      const pilotUniqueQuestions = new Set(
        pilotRows.filter((r) => isPlainObject(r.value) && typeof r.value.question_id === 'string').map((r) => r.value.question_id),
      );
      if (verifiedCount !== pilotRows.length) {
        errors.push(
          `${expRel}: count of independently_verified rows (${verifiedCount}) must equal pilot rows count (${pilotRows.length})`,
        );
      }
      if (expRows.length === expectedQuestions) {
        const expectedDerived = derivedKeyByQuestion.size;
        if (derivedVerifiedCount + derivedNeedsReviewCount !== expectedDerived) {
          errors.push(
            `${expRel}: count of derived rows (${derivedVerifiedCount + derivedNeedsReviewCount}) must equal derived-keys.json entries (${expectedDerived})`,
          );
        }
        const expectedUnresolved = expectedQuestions - pilotUniqueQuestions.size - expectedDerived;
        if (unresolvedCount !== expectedUnresolved) {
          errors.push(
            `${expRel}: count of unresolved_after_research rows (${unresolvedCount}) must equal ${expectedUnresolved} (${expectedQuestions} - ${pilotUniqueQuestions.size} pilot rows - ${expectedDerived} derived keys)`,
          );
        }
      }
      for (const qid of derivedKeyByQuestion.keys()) {
        if (pilotUniqueQuestions.has(qid)) {
          errors.push(`${derivedKeysRel}: "${qid}" has both a pilot explanation and a derived key`);
        }
      }
    } else {
      errors.push(`${pilotRel}: exists but explanations.jsonl is missing or unreadable`);
    }
  }

  // ---- 2.3 escalations.json ---------------------------------------------
  const escRel = p('stage2/escalations.json');
  const escLoaded = readJsonFile(repoRoot, escRel, errors);
  if (escLoaded) {
    const esc = escLoaded.value;
    if (!isPlainObject(esc)) {
      errors.push(`${escRel}: root must be a JSON object`);
    } else if (!Array.isArray(esc.items) || esc.items.length === 0) {
      errors.push(`${escRel}: items: must be a non-empty array`);
    } else {
      summary.escalations = esc.items.length;
      const escIds = new Set();
      const itemsByQuestion = new Map();
      esc.items.forEach((item, i) => {
        const at = (field) => `${escRel}: items[${i}].${field}`;
        if (!isPlainObject(item)) {
          errors.push(`${escRel}: items[${i}]: must be an object`);
          return;
        }
        if (typeof item.escalation_id !== 'string' || item.escalation_id.trim() === '') {
          errors.push(`${at('escalation_id')}: must be a non-empty string`);
        } else if (escIds.has(item.escalation_id)) {
          errors.push(`${at('escalation_id')}: duplicate escalation_id "${item.escalation_id}"`);
        } else {
          escIds.add(item.escalation_id);
        }
        if (typeof item.question_id !== 'string' || item.question_id.trim() === '') {
          errors.push(`${at('question_id')}: must be a non-empty string`);
        } else {
          if (canonicalKnown && !canonicalSet.has(item.question_id)) {
            errors.push(`${at('question_id')}: "${item.question_id}" is not a canonical question id`);
          }
          if (!itemsByQuestion.has(item.question_id)) itemsByQuestion.set(item.question_id, []);
          itemsByQuestion.get(item.question_id).push(item);
        }
        if (typeof item.kind !== 'string' || item.kind.trim() === '') {
          errors.push(`${at('kind')}: must be a non-empty string`);
        }
        if (item.status !== 'open') {
          errors.push(`${at('status')}: must be "open", got ${JSON.stringify(item.status)}`);
        }
        if (typeof item.summary !== 'string' || item.summary.trim() === '') {
          errors.push(`${at('summary')}: must be a non-empty string`);
        }
      });

      for (const qid of DUPLICATE_OPTION_QUESTIONS) {
        const list = itemsByQuestion.get(qid) ?? [];
        const match = list.find(
          (item) => item.kind === 'duplicate_options' && item.policy === DUPLICATE_OPTIONS_POLICY,
        );
        if (!match) {
          errors.push(
            `${escRel}: items: missing escalation for "${qid}" with kind "duplicate_options" and policy "${DUPLICATE_OPTIONS_POLICY}"`,
          );
        }
      }
      const defectiveList = itemsByQuestion.get(DEFECTIVE_QUESTION) ?? [];
      if (!defectiveList.some((item) => item.kind === 'question_defective')) {
        errors.push(`${escRel}: items: missing escalation for "${DEFECTIVE_QUESTION}" with kind "question_defective"`);
      }
    }
  }

  // =========================================================================
  // Stage 3
  // =========================================================================

  const storiesRel = p('stage3/stories.jsonl');
  const storyRows = readJsonlFile(repoRoot, storiesRel, errors);
  const storyEpisodeIds = new Set();
  const storyByEpisode = new Map();
  if (storyRows) {
    summary.stories = storyRows.length;
    if (storyRows.length < 1) {
      errors.push(`${storiesRel}: expected at least 1 row, found ${storyRows.length}`);
    }
    checkUniqueValues(storyRows, (r) => r?.value?.story_id, storiesRel, 'story_id', errors);
    checkUniqueValues(storyRows, (r) => r?.value?.episode_id, storiesRel, 'episode_id', errors);

    for (const row of storyRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${storiesRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      reportSchemaErrors(schemas.story, rec, storiesRel, row.line, errors);
      const at = (field) => `${storiesRel}:${row.line}: ${field}`;

      if (typeof rec.story_id === 'string' && typeof rec.episode_id === 'string') {
        storyEpisodeIds.add(rec.episode_id);
        storyByEpisode.set(rec.episode_id, rec);
      }
      if (typeof rec.reference_text === 'string') {
        const computed = createHash('sha256').update(rec.reference_text, 'utf8').digest('hex');
        if (computed !== rec.reference_text_sha256) {
          errors.push(
            `${at('reference_text_sha256')}: sha256 of reference_text is "${computed}", does not match "${rec.reference_text_sha256}"`,
          );
        }
      }
      if (rec.rights_status !== 'pending_review') {
        errors.push(`${at('rights_status')}: must be "pending_review", got ${JSON.stringify(rec.rights_status)}`);
      }
      if (rec.review_status !== 'DRAFT') {
        errors.push(`${at('review_status')}: must be "DRAFT", got ${JSON.stringify(rec.review_status)}`);
      }
      if (!LESSON_IDS.includes(rec.course_id)) {
        errors.push(
          `${at('course_id')}: must be one of ${LESSON_IDS.join(', ')}, got ${JSON.stringify(rec.course_id)}`,
        );
      }
      if (!Array.isArray(rec.learning_objectives) || rec.learning_objectives.length === 0) {
        errors.push(`${at('learning_objectives')}: must be a non-empty array`);
      } else {
        rec.learning_objectives.forEach((obj, oi) => {
          if (!isPlainObject(obj)) return;
          const relIds = obj.related_question_ids;
          if (relIds !== undefined) {
            if (!Array.isArray(relIds)) {
              errors.push(`${at(`learning_objectives[${oi}].related_question_ids`)}: must be an array`);
            } else if (canonicalKnown) {
              relIds.forEach((qid, qi) => {
                if (typeof qid !== 'string' || !canonicalSet.has(qid)) {
                  errors.push(
                    `${at(`learning_objectives[${oi}].related_question_ids[${qi}]`)}: "${qid}" is not a canonical question id`,
                  );
                }
              });
            }
          }
        });
      }

      const ledgerIds = new Set();
      if (!Array.isArray(rec.claim_ledger)) {
        errors.push(`${at('claim_ledger')}: must be an array`);
      } else {
        rec.claim_ledger.forEach((claim, ci) => {
          if (!isPlainObject(claim)) {
            errors.push(`${at(`claim_ledger[${ci}]`)}: must be an object`);
            return;
          }
          if (typeof claim.claim_id !== 'string' || claim.claim_id.trim() === '') {
            errors.push(`${at(`claim_ledger[${ci}].claim_id`)}: must be a non-empty string`);
            return;
          }
          if (ledgerIds.has(claim.claim_id)) {
            errors.push(`${at(`claim_ledger[${ci}].claim_id`)}: duplicate claim_id "${claim.claim_id}"`);
          } else {
            ledgerIds.add(claim.claim_id);
          }
        });
      }

      if (!Array.isArray(rec.scenes) || rec.scenes.length === 0) {
        errors.push(`${at('scenes')}: must be a non-empty array`);
      } else {
        rec.scenes.forEach((scene, si) => {
          if (!isPlainObject(scene) || !Array.isArray(scene.claim_ids)) return;
          scene.claim_ids.forEach((cid, ci) => {
            if (typeof cid !== 'string' || !ledgerIds.has(cid)) {
              errors.push(
                `${at(`scenes[${si}].claim_ids[${ci}]`)}: claim_id ${JSON.stringify(cid)} does not exist in this story's claim_ledger`,
              );
            }
          });
        });
      }
    }
  }

  // =========================================================================
  // Stage 4 (optional / deferred)
  // =========================================================================

  const audioRel = p('stage4/audio-metadata.jsonl');
  if (exists(audioRel)) {
    const audioRows = readJsonlFile(repoRoot, audioRel, errors) ?? [];
    summary.audioMetadata = audioRows.length;
    summary.stage4 = audioRows.length > 0 ? 'present' : 'absent';
    checkUniqueValues(audioRows, (r) => r?.value?.audio_id, audioRel, 'audio_id', errors);
    for (const row of audioRows) {
      const rec = row.value;
      if (!isPlainObject(rec)) {
        errors.push(`${audioRel}:${row.line}: record must be a JSON object`);
        continue;
      }
      reportSchemaErrors(schemas.audio, rec, audioRel, row.line, errors);
      const at = (field) => `${audioRel}:${row.line}: ${field}`;

      if (storyRows && typeof rec.episode_id === 'string' && !storyEpisodeIds.has(rec.episode_id)) {
        errors.push(`${at('episode_id')}: "${rec.episode_id}" does not exist in stage3/stories.jsonl`);
      }
      const provider = isPlainObject(rec.engine) ? rec.engine.provider : undefined;
      const modelId = isPlainObject(rec.engine) ? rec.engine.model_id : undefined;
      if (provider === 'VoiceStudio' && typeof modelId === 'string' && /omnivoice/i.test(modelId)) {
        const modelRights = rec.rights_clearance?.model_rights;
        const publicationStatus = rec.publication_status;
        if (modelRights === 'cleared_public') {
          errors.push(
            `${at('rights_clearance.model_rights')}: OmniVoice (CC-BY-NC) must not be "cleared_public"; use restricted/blocked/pending_review`,
          );
        }
        if (publicationStatus === 'published' || publicationStatus === 'approved_candidate') {
          errors.push(
            `${at('publication_status')}: OmniVoice (CC-BY-NC) must not be "${publicationStatus}"; it cannot be published or approved for public use`,
          );
        }
      }
    }
  } else {
    summary.audioMetadata = 0;
    summary.stage4 = 'absent';
  }

  // ---- pipeline-status.json ---------------------------------------------
  const statusRel = p('pipeline-status.json');
  const statusLoaded = readJsonFile(repoRoot, statusRel, errors);
  if (statusLoaded) {
    const status = statusLoaded.value;
    if (!isPlainObject(status)) {
      errors.push(`${statusRel}: root must be a JSON object`);
    } else if (!isPlainObject(status.stages)) {
      errors.push(`${statusRel}: stages: must be a JSON object`);
    } else {
      for (const key of ['stage1', 'stage2', 'stage3', 'stage4']) {
        if (!Object.prototype.hasOwnProperty.call(status.stages, key)) {
          errors.push(`${statusRel}: stages.${key}: key is missing`);
        }
      }
    }
  }

  return { ok: errors.length === 0, errors, summary };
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
    result = validatePipelineStaging(repoRoot);
  } catch (err) {
    console.error('FAIL validate-pipeline-staging:');
    console.error(`  - ${err.message}`);
    process.exit(1);
  }
  if (!result.ok) {
    console.error('FAIL validate-pipeline-staging:');
    for (const err of result.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  const s = result.summary;
  console.log(
    `OK validate-pipeline-staging: ${s.occurrences} occurrences, ${s.topics} topics, ${s.flashcards} flashcards, ` +
      `${s.dossiers} dossiers, ${s.explanations} explanations (${s.verifiedExplanations} verified, ${s.unresolvedExplanations} unresolved), ` +
      `${s.escalations} escalations, ${s.stories} stories, ${s.audioMetadata} audio metadata; stage4=${s.stage4}.`,
  );
}
