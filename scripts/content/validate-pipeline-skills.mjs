#!/usr/bin/env node
/**
 * AEL — اعتبارسنج یکپارچگی پایپ‌لاین چهارمرحله‌ای محتوا و مهارت‌ها.
 *
 * بررسی می‌کند:
 * 1) هر ۴ مهارت اصلی در `skills/` دارای SKILL.md با frontmatter معتبر، مراجع موجود و evals.json معتبر باشند.
 * 2) هر ۴ اسکیمای JSON Schema Draft 2020-12 در `content/schemas/` معتبر، دارای $id/$schema/required باشند.
 * 3) enum مشترک `rights_status` در تمام مراحل پایپ‌لاین کاملاً یکسان باشد.
 * 4) زنجیرهٔ تحویل بین مراحل (Stage 1 -> Stage 2 -> Stage 3 -> Stage 4) دارای کلیدهای اتصال معتبر باشد.
 * 5) فایل‌های `.agents/skills/README.md` و `AGENTS.md` هر ۴ مهارت پایپ‌لاین را ثبت کرده باشند.
 *
 * Usage:
 *   node scripts/content/validate-pipeline-skills.mjs
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const EXPECTED_PIPELINE_SKILLS = [
  'exam-knowledge-flashcard-architect',
  'question-explanation-architect',
  'scientific-storytelling-architect',
  'persian-multivoice-audio-producer',
];

export const EXPECTED_SCHEMAS = [
  'exam-occurrence.schema.json',
  'explanation-record.schema.json',
  'story.schema.json',
  'audio-metadata.schema.json',
  'lesson-profile.schema.json',
  'lesson-level-evidence.schema.json',
];

export const EXPECTED_LESSON_LEVEL_ENUM = ['foundation', 'intermediate', 'advanced'];

export const EXPECTED_RIGHTS_ENUM = [
  'pending_review',
  'cleared_internal',
  'cleared_public',
  'restricted',
  'blocked',
];

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const lines = match[1].split(/\r?\n/);
  const data = {};
  let currentKey = null;
  for (const line of lines) {
    if (!line.trim()) continue;
    const nested = line.match(/^\s{2,}([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (nested && currentKey) {
      if (typeof data[currentKey] !== 'object' || data[currentKey] === null) {
        data[currentKey] = {};
      }
      data[currentKey][nested[1]] = nested[2].replace(/^["']|["']$/g, '').trim();
      continue;
    }
    const top = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
    if (top) {
      currentKey = top[1];
      const value = top[2].replace(/^["']|["']$/g, '').trim();
      data[currentKey] = value === '' ? {} : value;
    }
  }
  return data;
}

function sameArray(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((v, i) => v === b[i]);
}

export function validatePipeline(repoRoot = root) {
  const errors = [];
  const summary = {
    skillsChecked: 0,
    schemasChecked: 0,
    referencesChecked: 0,
    evalFilesChecked: 0,
  };

  // 1) Validate skills/*
  for (const skillName of EXPECTED_PIPELINE_SKILLS) {
    const skillDir = join(repoRoot, 'skills', skillName);
    const skillMdPath = join(skillDir, 'SKILL.md');
    const refsDir = join(skillDir, 'references');
    const evalsPath = join(skillDir, 'evals', 'evals.json');

    if (!existsSync(skillMdPath)) {
      errors.push(`Missing SKILL.md for skills/${skillName}`);
      continue;
    }

    const md = readFileSync(skillMdPath, 'utf8');
    const fm = parseFrontmatter(md);
    if (!fm) {
      errors.push(`Invalid or missing YAML frontmatter in skills/${skillName}/SKILL.md`);
    } else {
      if (fm.name !== skillName) {
        errors.push(`Frontmatter name mismatch in skills/${skillName}: expected "${skillName}", got "${fm.name}"`);
      }
      if (!fm.description || String(fm.description).length < 20) {
        errors.push(`Frontmatter description too short or missing in skills/${skillName}`);
      }
      if (!fm.metadata?.version) {
        errors.push(`Missing metadata.version in skills/${skillName}`);
      }
      if (fm.metadata?.language !== 'fa') {
        errors.push(`Expected metadata.language="fa" in skills/${skillName}, got "${fm.metadata?.language}"`);
      }
    }

    if (!existsSync(refsDir)) {
      errors.push(`Missing references/ directory in skills/${skillName}`);
    } else {
      const refFiles = readdirSync(refsDir).filter((f) => f.endsWith('.md'));
      if (refFiles.length === 0) {
        errors.push(`Empty references/ directory in skills/${skillName}`);
      }
      summary.referencesChecked += refFiles.length;
    }

    if (!existsSync(evalsPath)) {
      errors.push(`Missing evals/evals.json in skills/${skillName}`);
    } else {
      try {
        const evalData = JSON.parse(readFileSync(evalsPath, 'utf8'));
        const cases = Array.isArray(evalData) ? evalData : (evalData.evals ?? evalData.cases);
        if (!Array.isArray(cases) || cases.length === 0) {
          errors.push(`evals/evals.json has no eval cases in skills/${skillName}`);
        } else {
          summary.evalCasesCount = (summary.evalCasesCount ?? 0) + cases.length;
        }
        summary.evalFilesChecked += 1;
      } catch (err) {
        errors.push(`Invalid JSON in skills/${skillName}/evals/evals.json: ${err.message}`);
      }
    }

    summary.skillsChecked += 1;
  }

  // 2) Validate content/schemas/*.schema.json
  const loadedSchemas = new Map();
  for (const filename of EXPECTED_SCHEMAS) {
    const schemaPath = join(repoRoot, 'content', 'schemas', filename);
    if (!existsSync(schemaPath)) {
      errors.push(`Missing schema file content/schemas/${filename}`);
      continue;
    }
    try {
      const schema = JSON.parse(readFileSync(schemaPath, 'utf8'));
      if (schema.$schema !== 'https://json-schema.org/draft/2020-12/schema') {
        errors.push(`Schema ${filename} must use Draft 2020-12 $schema`);
      }
      if (!schema.$id || !schema.$id.endsWith(`/${filename}`)) {
        errors.push(`Schema ${filename} has missing or mismatched $id: ${schema.$id}`);
      }
      if (schema.type !== 'object' || !Array.isArray(schema.required) || !schema.properties) {
        errors.push(`Schema ${filename} must define type=object, required[], and properties`);
      }
      if (schema.additionalProperties !== false) {
        errors.push(`Schema ${filename} should set additionalProperties=false`);
      }
      loadedSchemas.set(filename, schema);
      summary.schemasChecked += 1;
    } catch (err) {
      errors.push(`Invalid JSON in content/schemas/${filename}: ${err.message}`);
    }
  }

  // 3) Cross-stage enum & handoff checks
  const occSchema = loadedSchemas.get('exam-occurrence.schema.json');
  const expSchema = loadedSchemas.get('explanation-record.schema.json');
  const storySchema = loadedSchemas.get('story.schema.json');
  const audioSchema = loadedSchemas.get('audio-metadata.schema.json');
  const lessonEvidenceSchema = loadedSchemas.get('lesson-level-evidence.schema.json');

  for (const [name, schema, path] of [
    ['exam-occurrence', occSchema, (s) => s?.properties?.rights_status?.enum],
    ['explanation-record', expSchema, (s) => s?.properties?.rights_status?.enum],
    ['story', storySchema, (s) => s?.properties?.rights_status?.enum],
    ['audio-metadata.script_rights', audioSchema, (s) => s?.properties?.rights_clearance?.properties?.script_rights?.enum],
    ['audio-metadata.voice_rights', audioSchema, (s) => s?.properties?.rights_clearance?.properties?.voice_rights?.enum],
    ['audio-metadata.model_rights', audioSchema, (s) => s?.properties?.rights_clearance?.properties?.model_rights?.enum],
    ['audio-metadata.distribution_status', audioSchema, (s) => s?.properties?.rights_clearance?.properties?.distribution_status?.enum],
  ]) {
    const actual = path(schema);
    if (!sameArray(actual, EXPECTED_RIGHTS_ENUM)) {
      errors.push(`rights_status enum drift in ${name}: got ${JSON.stringify(actual)}`);
    }
  }

  if (lessonEvidenceSchema) {
    const actualLevels = lessonEvidenceSchema.properties?.lesson_level?.enum;
    if (!sameArray(actualLevels, EXPECTED_LESSON_LEVEL_ENUM)) {
      errors.push(`lesson_level enum drift in lesson-level-evidence: got ${JSON.stringify(actualLevels)}`);
    }
  }
  if (storySchema?.properties?.lesson_level) {
    const actualStoryLevels = storySchema.properties.lesson_level.enum;
    if (!sameArray(actualStoryLevels, EXPECTED_LESSON_LEVEL_ENUM)) {
      errors.push(`lesson_level enum drift in story: got ${JSON.stringify(actualStoryLevels)}`);
    }
  }

  if (occSchema && expSchema) {
    if (!occSchema.required.includes('canonical_question_id') || !expSchema.required.includes('question_id')) {
      errors.push('Stage 1 -> Stage 2 handoff broken: canonical_question_id / question_id missing from required');
    }
  }
  if (storySchema && audioSchema) {
    if (
      !storySchema.required.includes('reference_text_sha256') ||
      !audioSchema.required.includes('reference_text_sha256') ||
      !audioSchema.required.includes('tts_text_sha256')
    ) {
      errors.push('Stage 3 -> Stage 4 handoff broken: reference_text_sha256 / tts_text_sha256 missing from required');
    }
  }

  // 4) Registration in .agents/skills/README.md and AGENTS.md
  const skillsReadmePath = join(repoRoot, '.agents', 'skills', 'README.md');
  if (existsSync(skillsReadmePath)) {
    const readme = readFileSync(skillsReadmePath, 'utf8');
    for (const skillName of EXPECTED_PIPELINE_SKILLS) {
      if (!readme.includes(skillName)) {
        errors.push(`.agents/skills/README.md does not register skills/${skillName}`);
      }
    }
  } else {
    errors.push('Missing .agents/skills/README.md');
  }

  const agentsMdPath = join(repoRoot, 'AGENTS.md');
  if (existsSync(agentsMdPath)) {
    const agents = readFileSync(agentsMdPath, 'utf8');
    for (const skillName of EXPECTED_PIPELINE_SKILLS) {
      if (!agents.includes(skillName)) {
        errors.push(`AGENTS.md does not route to skills/${skillName}`);
      }
    }
  } else {
    errors.push('Missing AGENTS.md');
  }

  return { ok: errors.length === 0, errors, summary };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const result = validatePipeline(root);
  if (!result.ok) {
    console.error('FAIL validate-pipeline-skills:');
    for (const err of result.errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(
    `OK validate-pipeline-skills: ${result.summary.skillsChecked} skills, ` +
      `${result.summary.referencesChecked} refs, ${result.summary.evalFilesChecked} eval files, ` +
      `${result.summary.schemasChecked} schemas verified.`,
  );
}
