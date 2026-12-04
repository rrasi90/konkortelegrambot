/**
 * نگهبان نگاشت سؤال به فصل (فاز ۱).
 *
 * این تست خروجی تولیدشده را از زاویهٔ قواعد پلن می‌سنجد، نه از زاویهٔ شمارش:
 * ۱) هیچ سؤالی به فصل کتاب درس دیگر منتسب نشود.
 * ۲) اتصال مبهم یا بدون نگاشت، فصل اصلی نداشته باشد.
 * ۳) هر اتصال تأییدشده شاهد و شناسهٔ کتاب داشته باشد.
 * ۴) سؤال تألیفی هرگز سال یا مقطع رسمی نگیرد.
 */
import { describe, expect, it } from 'vitest';
import mapJson from '../../../docs/content-coverage/QUESTION-CHAPTER-MAP.json';
import { BOOK_CHAPTERS } from '../../data/bookChaptersRepo';
import { KNOWLEDGE_NODES } from '../../data/konkorData';
import { REFERENCE_BOOKS_DATABASE } from '../../data/referenceBooksRepo';
import { getCourseSectionForNode } from '../../data/subjectHubMeta';

interface MapRecord {
  questionId: string;
  courseSectionId: string;
  examLevel: string | null;
  examYear: number | null;
  primaryChapterId: string | null;
  bookId: string | null;
  candidateChapterIds: string[];
  mappingStatus: 'verified' | 'reviewed' | 'ambiguous' | 'unmapped';
  attachKind: string;
  evidence: string;
  reviewer: string | null;
  reviewedAt: string | null;
  unmappedReason: string | null;
}

const map = mapJson as unknown as {
  questionCount: number;
  statusCounts: Record<string, number>;
  attachCounts: Record<string, number>;
  metadataQuality: Record<string, number>;
  records: MapRecord[];
};

const sectionByBook = new Map<string, string>();
for (const book of REFERENCE_BOOKS_DATABASE) {
  if (!book.linkedNodeId) continue;
  const node = KNOWLEDGE_NODES.find((candidate) => candidate.id === book.linkedNodeId);
  if (!node) continue;
  const section = getCourseSectionForNode(node);
  if (section !== 'unmapped') sectionByBook.set(book.id, section);
}

const bookOfChapter = new Map<string, string>();
for (const [bookId, chapters] of Object.entries(BOOK_CHAPTERS)) {
  for (const chapter of chapters) bookOfChapter.set(chapter.id, bookId);
}

describe('question chapter map', () => {
  it('شمارش‌ها با ردیف‌ها می‌خوانند و هر ردیف نوع اتصال دارد', () => {
    expect(map.records).toHaveLength(map.questionCount);
    const statusSum = Object.values(map.statusCounts).reduce((sum, value) => sum + value, 0);
    expect(statusSum).toBe(map.questionCount);
    const attachSum = Object.values(map.attachCounts).reduce((sum, value) => sum + value, 0);
    expect(attachSum).toBe(map.questionCount);
    for (const record of map.records) {
      expect(record.attachKind, record.questionId).toMatch(
        /^(explicit_reference|unique_node|ambiguous_candidates|human_review|none)$/
      );
    }
  });

  it('هیچ سؤالی به فصل کتاب درس دیگر منتسب نشده است', () => {
    const offenders = map.records.filter((record) => {
      if (!record.bookId || !record.primaryChapterId) return false;
      const owner = sectionByBook.get(record.bookId);
      if (!owner) return false;
      // ارجاع صریح خود سؤال استثناست و در گزارش با هشدار شمرده می‌شود.
      if (record.attachKind === 'explicit_reference') return false;
      return owner !== record.courseSectionId;
    });
    expect(offenders.map((record) => record.questionId)).toEqual([]);
  });

  it('اتصال تأییدشده شاهد و کتاب دارد و اتصال مبهم فصل اصلی ندارد', () => {
    for (const record of map.records) {
      if (record.mappingStatus === 'verified' || record.mappingStatus === 'reviewed') {
        expect(record.primaryChapterId, record.questionId).toBeTruthy();
        expect(record.bookId, record.questionId).toBeTruthy();
        expect(record.evidence.trim().length, record.questionId).toBeGreaterThan(0);
        expect(bookOfChapter.has(record.primaryChapterId as string), record.questionId).toBe(true);
        expect(record.unmappedReason, record.questionId).toBeNull();
      } else {
        expect(record.primaryChapterId, record.questionId).toBeNull();
        expect(record.reviewer, record.questionId).toBeNull();
      }
      if (record.mappingStatus === 'ambiguous') {
        expect(record.candidateChapterIds.length, record.questionId).toBeGreaterThanOrEqual(2);
      }
      if (record.mappingStatus === 'unmapped') {
        expect(record.unmappedReason, record.questionId).not.toBeNull();
      }
    }
  });

  it('هر ردیف بازبینی‌شده ممیز و تاریخ دارد', () => {
    const reviewed = map.records.filter((record) => record.mappingStatus === 'reviewed');
    expect(reviewed.length).toBe(map.metadataQuality.reviewedRows);
    for (const record of reviewed) {
      expect(record.reviewer, record.questionId).toBeTruthy();
      expect(record.reviewedAt, record.questionId).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('سؤال تألیفی سال و مقطع رسمی ندارد', () => {
    const authored = map.records.filter((record) => record.questionId.startsWith('q.auth.'));
    expect(authored.length).toBeGreaterThan(200);
    for (const record of authored) {
      expect(record.examYear, record.questionId).toBeNull();
      expect(record.examLevel, record.questionId).toBeNull();
    }
  });
});
