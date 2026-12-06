/**
 * صداقت دادهٔ سؤال تألیفی فصل‌ها.
 *
 * سؤال تألیفی نه سال آزمون رسمی دارد، نه مقطع، و ارجاع فصلش باید واقعاً
 * وجود داشته باشد و داخل کتاب همان بخش آزمون باشد. این تست جلوی بازگشت
 * `examYear: 1405` و انتساب فصل میان‌درسی را می‌گیرد.
 */
import { describe, expect, it } from 'vitest';
import { CHAPTER_AUTHORED_QUESTIONS } from '../../data/chapterAuthoredQuestions';
import { BOOK_CHAPTERS } from '../../data/bookChaptersRepo';
import { KNOWLEDGE_NODES } from '../../data/konkorData';
import { REFERENCE_BOOKS_DATABASE } from '../../data/referenceBooksRepo';
import { getCourseSectionForNode } from '../../data/subjectHubMeta';

const bookOfChapter = new Map<string, string>();
for (const [bookId, chapters] of Object.entries(BOOK_CHAPTERS)) {
  for (const chapter of chapters) bookOfChapter.set(chapter.id, bookId);
}

const sectionByBook = new Map<string, string>();
for (const book of REFERENCE_BOOKS_DATABASE) {
  if (!book.linkedNodeId) continue;
  const node = KNOWLEDGE_NODES.find((candidate) => candidate.id === book.linkedNodeId);
  if (!node) continue;
  const section = getCourseSectionForNode(node);
  if (section !== 'unmapped') sectionByBook.set(book.id, section);
}

describe('authored chapter questions', () => {
  it('سال و مقطع آزمون رسمی ندارد', () => {
    for (const question of CHAPTER_AUTHORED_QUESTIONS) {
      expect(question.examYear, question.id).toBeUndefined();
      expect(question.examLevel, question.id).toBeUndefined();
      expect(String(question.sourceReference), question.id).not.toMatch(/کنکور\s*\d{4}/);
    }
  });

  it('ارجاع فصل هر سؤال وجود دارد و داخل بخش خودش است', () => {
    for (const question of CHAPTER_AUTHORED_QUESTIONS) {
      const chapterId = question.referenceChapterId as string;
      expect(chapterId, question.id).toBeTruthy();
      const bookId = bookOfChapter.get(chapterId);
      expect(bookId, `${question.id} → ${chapterId}`).toBeTruthy();
      const section = sectionByBook.get(bookId as string);
      if (question.courseSectionId) {
        expect(question.courseSectionId, question.id).toBe(section);
      }
    }
  });

  it('هر سؤال چهار گزینه و متن مستقل دارد', () => {
    for (const question of CHAPTER_AUTHORED_QUESTIONS) {
      expect(question.options, question.id).toHaveLength(4);
      expect(question.text.trim().length, question.id).toBeGreaterThan(10);
      expect(question.id.startsWith('q.auth.'), question.id).toBe(true);
    }
  });
});
