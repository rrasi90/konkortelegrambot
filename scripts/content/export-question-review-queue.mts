/**
 * صف بازبینی انسانی سؤال‌ها — خروجی CSV و JSON از نگاشت فاز ۱.
 *
 * این ابزار تصمیم نمی‌گیرد و چیزی را متصل نمی‌کند؛ فقط ردیف‌های نیازمند
 * تصمیم را با شواهد قابل‌بررسی بیرون می‌دهد تا ممیز انسانی آن‌ها را در
 * `docs/content-coverage/question-review-decisions.json` ثبت کند.
 *
 * اجرا:
 *   node --import tsx scripts/content/export-question-review-queue.mts
 *   node --import tsx scripts/content/export-question-review-queue.mts --status unmapped --section financial_management
 *   node --import tsx scripts/content/export-question-review-queue.mts --out /tmp/queue
 */
import fs from 'node:fs';
import path from 'node:path';
import { BOOK_CHAPTERS } from '../../src/data/bookChaptersRepo';
import { REFERENCE_BOOKS_DATABASE } from '../../src/data/referenceBooksRepo';
import { KNOWLEDGE_NODES } from '../../src/data/konkorData';
import { getCourseSectionForNode } from '../../src/data/subjectHubMeta';

interface MapRecord {
  questionId: string;
  courseSectionId: string;
  examLevel: string | null;
  examYear: number | null;
  bookletCode: string | null;
  primaryChapterId: string | null;
  bookId: string | null;
  relatedNodeIds: string[];
  candidateChapterIds: string[];
  mappingStatus: 'verified' | 'reviewed' | 'ambiguous' | 'unmapped';
  courseAssignmentStatus?: 'docx_range' | 'node_taxonomy' | 'unresolved';
  rangeId?: string | null;
  attachKind: string;
  evidence: string;
  reviewer: string | null;
  reviewedAt: string | null;
  unmappedReason: string | null;
}

/**
 * صف واحد «مبهم» برای تصمیم‌گیری کافی نیست. هر ردیف یک علت اصلی می‌گیرد تا
 * ممیز بداند دنبال چه شاهدی است؛ علت‌های فرعی در پاورقی می‌مانند و کار تکراری نمی‌سازند.
 */
type QueueType =
  | 'cross_section_conflict'
  | 'missing_section'
  | 'chapter_missing'
  | 'no_chapter_for_course'
  | 'course_not_in_catalog'
  | 'course_identity_unresolved'
  | 'multi_candidate'
  | 'metadata_incomplete';

/**
 * هر ردیف معلق یک کلاس دارد: تصمیم انسانی، شکاف محتوا، شکاف هویت یا یکپارچگی.
 * فقط کلاس اول واقعاً منتظر انسان است؛ بقیه کار محتوا/داده‌اند و نباید صف انسانی را
 * شلوغ کنند.
 */
type QueueClass = 'human_decision' | 'content_gap' | 'identity_gap' | 'integrity_review';

const QUEUE_CLASS: Record<QueueType, QueueClass> = {
  cross_section_conflict: 'integrity_review',
  missing_section: 'identity_gap',
  chapter_missing: 'content_gap',
  no_chapter_for_course: 'content_gap',
  course_not_in_catalog: 'content_gap',
  course_identity_unresolved: 'identity_gap',
  multi_candidate: 'human_decision',
  metadata_incomplete: 'identity_gap',
};

const MAP_PATH = 'docs/content-coverage/QUESTION-CHAPTER-MAP.json';

const sectionByBook = new Map<string, string>();
for (const book of REFERENCE_BOOKS_DATABASE) {
  if (!book.linkedNodeId) continue;
  const node = KNOWLEDGE_NODES.find((candidate) => candidate.id === book.linkedNodeId);
  if (!node) continue;
  const section = getCourseSectionForNode(node);
  if (section !== 'unmapped') sectionByBook.set(book.id, section);
}
const sectionOfChapter = new Map<string, string>();
for (const [bookId, chapters] of Object.entries(BOOK_CHAPTERS)) {
  const section = sectionByBook.get(bookId);
  if (!section) continue;
  for (const chapter of chapters) sectionOfChapter.set(chapter.id, section);
}

const classifyQueue = (record: MapRecord): QueueType => {
  if (record.attachKind === 'explicit_reference' && record.courseSectionId !== 'unmapped') {
    if (record.primaryChapterId && sectionOfChapter.get(record.primaryChapterId) !== record.courseSectionId) {
      return 'cross_section_conflict';
    }
  }
  // بازهٔ Word پیدا شد ولی عنوانش در کاتالوگ ۱۶درس نیست؛ این شکاف کاتالوگ است،
  // نه بی‌هویتی سؤال.
  if (record.courseAssignmentStatus === 'unresolved' && record.rangeId) return 'course_not_in_catalog';
  if (record.courseSectionId === 'unmapped') return 'course_identity_unresolved';
  if (record.unmappedReason === 'chapter_missing') return 'chapter_missing';
  if (record.unmappedReason === 'no_chapter_for_node') return 'no_chapter_for_course';
  if (record.mappingStatus === 'ambiguous') return 'multi_candidate';
  return 'metadata_incomplete';
};

const args = process.argv.slice(2);
const flag = (name: string): string | null => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : null;
};

const statusFilter = flag('--status') ?? 'pending';
const sectionFilter = flag('--section');
const queueFilter = flag('--queue');
const outDir = flag('--out') ?? 'docs/content-coverage';
const limit = Number(flag('--limit') ?? '0');

if (!['pending', 'ambiguous', 'unmapped', 'all'].includes(statusFilter)) {
  console.error(`status نامعتبر: ${statusFilter}`);
  process.exit(2);
}

const map = JSON.parse(fs.readFileSync(MAP_PATH, 'utf8')) as { records: MapRecord[]; generatedAt: string };

let rows = map.records.filter((record) =>
  statusFilter === 'all'
    ? true
    : statusFilter === 'pending'
      ? record.mappingStatus === 'ambiguous' || record.mappingStatus === 'unmapped'
      : record.mappingStatus === statusFilter
);
if (sectionFilter) rows = rows.filter((record) => record.courseSectionId === sectionFilter);
if (queueFilter) rows = rows.filter((record) => classifyQueue(record) === queueFilter);
if (limit > 0) rows = rows.slice(0, limit);

const escapeCsv = (value: unknown): string => {
  const text = String(value ?? '');
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const header = [
  'questionId',
  'courseSectionId',
  'examLevel',
  'examYear',
  'bookletCode',
  'nodeId',
  'mappingStatus',
  'attachKind',
  'queueType',
  'candidateChapterIds',
  'evidence',
];
const lines = [header.join(',')];
for (const record of rows) {
  lines.push(
    [
      record.questionId,
      record.courseSectionId,
      record.examLevel ?? '',
      record.examYear ?? '',
      record.bookletCode ?? '',
      record.relatedNodeIds[0] ?? '',
      record.mappingStatus,
      record.attachKind,
      classifyQueue(record),
      record.candidateChapterIds.join('|'),
      record.evidence,
    ]
      .map(escapeCsv)
      .join(',')
  );
}

const bySection = new Map<string, { ambiguous: number; unmapped: number }>();
const byQueue = new Map<QueueType, MapRecord[]>();
const byClass: Record<QueueClass, number> = {
  human_decision: 0,
  content_gap: 0,
  identity_gap: 0,
  integrity_review: 0,
};
for (const record of rows) {
  const bucket = bySection.get(record.courseSectionId) ?? { ambiguous: 0, unmapped: 0 };
  if (record.mappingStatus === 'ambiguous') bucket.ambiguous += 1;
  if (record.mappingStatus === 'unmapped') bucket.unmapped += 1;
  bySection.set(record.courseSectionId, bucket);
  const queue = classifyQueue(record);
  byClass[QUEUE_CLASS[queue]] += 1;
  const list = byQueue.get(queue) ?? [];
  list.push(record);
  byQueue.set(queue, list);
}

fs.mkdirSync(outDir, { recursive: true });
const csvName = sectionFilter ? `QUESTION-REVIEW-QUEUE.${sectionFilter}.csv` : 'QUESTION-REVIEW-QUEUE.csv';
const jsonName = sectionFilter ? `QUESTION-REVIEW-QUEUE.${sectionFilter}.json` : 'QUESTION-REVIEW-QUEUE.json';
fs.writeFileSync(path.join(outDir, csvName), `\ufeff${lines.join('\r\n')}\r\n`, 'utf8');
fs.writeFileSync(
  path.join(outDir, jsonName),
  `${JSON.stringify(
    {
      generatedAt: map.generatedAt,
      filter: { status: statusFilter, section: sectionFilter ?? 'all' },
      total: rows.length,
      bySection: Object.fromEntries([...bySection.entries()].sort((a, b) => b[1].ambiguous + b[1].unmapped - (a[1].ambiguous + a[1].unmapped))),
      byQueue: Object.fromEntries([...byQueue.entries()].map(([queue, list]) => [queue, list.length])),
      byClass,
      humanDecisionQueue: byClass.human_decision,
      rows: rows.map((record) => ({
        questionId: record.questionId,
        courseSectionId: record.courseSectionId,
        mappingStatus: record.mappingStatus,
        queueType: classifyQueue(record),
        queueClass: QUEUE_CLASS[classifyQueue(record)],
        candidateChapterIds: record.candidateChapterIds,
        evidence: record.evidence,
      })),
    },
    null,
    0
  )}\n`,
  'utf8'
);

// یک فایل جدا برای هر صف، تا ممیز برای هر نوع مسئله راهنمای خودش را داشته باشد.
const queueCsv = (queue: QueueType, list: MapRecord[]): void => {
  const queueLines = [header.join(',')];
  for (const record of list) {
    queueLines.push(
      [
        record.questionId,
        record.courseSectionId,
        record.examLevel ?? '',
        record.examYear ?? '',
        record.bookletCode ?? '',
        record.relatedNodeIds[0] ?? '',
        record.mappingStatus,
        record.attachKind,
        classifyQueue(record),
        record.candidateChapterIds.join('|'),
        record.evidence,
      ]
        .map(escapeCsv)
        .join(',')
    );
  }
  fs.writeFileSync(path.join(outDir, `QUESTION-REVIEW-QUEUE.${queue}.csv`), `\ufeff${queueLines.join('\r\n')}\r\n`, 'utf8');
};
for (const [queue, list] of byQueue.entries()) queueCsv(queue, list);

fs.writeFileSync(
  path.join(outDir, 'QUESTION-REVIEW-QUEUES.json'),
  `${JSON.stringify(
    {
      generatedAt: map.generatedAt,
      total: rows.length,
      note: 'هر ردیف یک علت اصلی دارد. فقط کلاس human_decision منتظر تصمیم انسانی است؛ شکاف محتوا/هویت کار جدا دارد.',
      queues: Object.fromEntries([...byQueue.entries()].map(([queue, list]) => [queue, list.length])),
      byClass,
      humanDecisionQueue: byClass.human_decision,
    },
    null,
    2
  )}\n`,
  'utf8'
);

console.log(
  `review queue written | rows: ${rows.length} | status: ${statusFilter} | section: ${sectionFilter ?? 'all'} | queues: ${
    Object.entries(Object.fromEntries([...byQueue.entries()].map(([queue, list]) => [queue, list.length])))
      .map(([queue, count]) => `${queue}=${count}`)
      .join(' ')
  } | out: ${outDir}`
);
