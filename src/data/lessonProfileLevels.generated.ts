/**
 * فایل تولیدشدهٔ خودکار توسط scripts/audit/build-lesson-profile-levels.mjs
 * منبع: content/lesson-profiles/lesson-level-evidence.jsonl
 *
 * فقط ردیف‌های تأییدشده (review_status === 'approved') در این فایل قرار می‌گیرند.
 * این فایل را دستی ویرایش نکنید.
 */
import type { LessonLevel } from './lessonLevel';

export const APPROVED_LESSON_LEVEL_BY_QUESTION_ID: Readonly<Record<string, LessonLevel>> = {};

export const APPROVED_LESSON_LEVEL_BY_FLASHCARD_ID: Readonly<Record<string, LessonLevel>> = {
  "fc.management_theories.structure.01": "foundation"
};

export const APPROVED_LESSON_LEVEL_BY_TOPIC_ID: Readonly<Record<string, LessonLevel>> = {};

export const APPROVED_LESSON_LEVEL_SUMMARY = {
  questions: 0,
  flashcards: 1,
  topics: 0,
} as const;
