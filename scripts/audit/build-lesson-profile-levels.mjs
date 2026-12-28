#!/usr/bin/env node
/**
 * تولید ماژول TypeScript سطح‌های تأییدشدهٔ درس از دفتر شواهد سطح.
 *
 * فقط ردیف‌هایی که `review_status === 'approved'` دارند وارد خروجی می‌شوند؛
 * ردیف‌های `pending_review` و `rejected` هرگز مصرف نمی‌شوند.
 *
 * Usage:
 *   node scripts/audit/build-lesson-profile-levels.mjs
 *   node scripts/audit/build-lesson-profile-levels.mjs --check
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const VALID_LEVELS = new Set(['foundation', 'intermediate', 'advanced']);
const VALID_TARGET_TYPES = new Set(['topic', 'question', 'flashcard']);

export function buildLessonProfileLevelsSource(repoRoot = process.cwd()) {
  const ledgerPath = join(repoRoot, 'content', 'lesson-profiles', 'lesson-level-evidence.jsonl');
  const rows = existsSync(ledgerPath)
    ? readFileSync(ledgerPath, 'utf8')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => JSON.parse(line))
    : [];

  const approved = rows.filter((r) => r.review_status === 'approved');
  const byQuestion = {};
  const byFlashcard = {};
  const byTopic = {};

  for (const r of approved) {
    if (!VALID_LEVELS.has(r.lesson_level) || !VALID_TARGET_TYPES.has(r.target_type)) {
      throw new Error(`Invalid approved evidence row ${JSON.stringify(r.evidence_id)}`);
    }
    if (r.target_type === 'question') byQuestion[r.target_id] = r.lesson_level;
    else if (r.target_type === 'flashcard') byFlashcard[r.target_id] = r.lesson_level;
    else if (r.target_type === 'topic') byTopic[r.target_id] = r.lesson_level;
  }

  const sortObj = (obj) =>
    Object.fromEntries(Object.keys(obj).sort().map((k) => [k, obj[k]]));

  return `/**
 * فایل تولیدشدهٔ خودکار توسط scripts/audit/build-lesson-profile-levels.mjs
 * منبع: content/lesson-profiles/lesson-level-evidence.jsonl
 *
 * فقط ردیف‌های تأییدشده (review_status === 'approved') در این فایل قرار می‌گیرند.
 * این فایل را دستی ویرایش نکنید.
 */
import type { LessonLevel } from './lessonLevel';

export const APPROVED_LESSON_LEVEL_BY_QUESTION_ID: Readonly<Record<string, LessonLevel>> = ${JSON.stringify(sortObj(byQuestion), null, 2)};

export const APPROVED_LESSON_LEVEL_BY_FLASHCARD_ID: Readonly<Record<string, LessonLevel>> = ${JSON.stringify(sortObj(byFlashcard), null, 2)};

export const APPROVED_LESSON_LEVEL_BY_TOPIC_ID: Readonly<Record<string, LessonLevel>> = ${JSON.stringify(sortObj(byTopic), null, 2)};

export const APPROVED_LESSON_LEVEL_SUMMARY = {
  questions: ${Object.keys(byQuestion).length},
  flashcards: ${Object.keys(byFlashcard).length},
  topics: ${Object.keys(byTopic).length},
} as const;
`;
}

function main() {
  const check = process.argv.includes('--check');
  const outPath = resolve(join(process.cwd(), 'src', 'data', 'lessonProfileLevels.generated.ts'));
  const expected = buildLessonProfileLevelsSource(process.cwd());

  if (check) {
    if (!existsSync(outPath)) {
      console.error('FAIL lessonProfileLevels.generated.ts is missing. Run: npm run build:lesson-profile-levels');
      process.exit(1);
    }
    const actual = readFileSync(outPath, 'utf8');
    if (actual !== expected) {
      console.error('FAIL lessonProfileLevels.generated.ts is out of date. Run: npm run build:lesson-profile-levels');
      process.exit(1);
    }
    console.log('OK lessonProfileLevels.generated.ts is up to date.');
    return;
  }

  writeFileSync(outPath, expected, 'utf8');
  console.log('OK build-lesson-profile-levels: wrote src/data/lessonProfileLevels.generated.ts');
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirectRun) {
  main();
}
