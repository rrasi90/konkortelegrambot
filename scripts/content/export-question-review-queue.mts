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
  attachKind: string;
  evidence: string;
  reviewer: string | null;
  reviewedAt: string | null;
  unmappedReason: string | null;
}

const MAP_PATH = 'docs/content-coverage/QUESTION-CHAPTER-MAP.json';

const args = process.argv.slice(2);
const flag = (name: string): string | null => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : null;
};

const statusFilter = flag('--status') ?? 'pending';
const sectionFilter = flag('--section');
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
      record.candidateChapterIds.join('|'),
      record.evidence,
    ]
      .map(escapeCsv)
      .join(',')
  );
}

const bySection = new Map<string, { ambiguous: number; unmapped: number }>();
for (const record of rows) {
  const bucket = bySection.get(record.courseSectionId) ?? { ambiguous: 0, unmapped: 0 };
  if (record.mappingStatus === 'ambiguous') bucket.ambiguous += 1;
  if (record.mappingStatus === 'unmapped') bucket.unmapped += 1;
  bySection.set(record.courseSectionId, bucket);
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
      rows: rows.map((record) => ({
        questionId: record.questionId,
        courseSectionId: record.courseSectionId,
        mappingStatus: record.mappingStatus,
        candidateChapterIds: record.candidateChapterIds,
        evidence: record.evidence,
      })),
    },
    null,
    0
  )}\n`,
  'utf8'
);

console.log(`review queue written | rows: ${rows.length} | status: ${statusFilter} | section: ${sectionFilter ?? 'all'} | out: ${outDir}`);
