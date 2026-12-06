/**
 * ممیزی بازتولیدپذیر مدل سؤال، بخش آزمون، درس، فصل و تاکسونومی.
 *
 * هر یافته از دادهٔ فعلی محاسبه می‌شود؛ هیچ شمارشی دستی وارد گزارش نمی‌شود.
 * خروجی: docs/content-coverage/QUESTION-TAXONOMY-AUDIT.md و نسخهٔ JSON.
 *
 * اجرا: node --import tsx scripts/content/audit-question-taxonomy.mts
 */
import fs from 'node:fs';
import path from 'node:path';
import { KONKOR_COURSE_SECTIONS } from '../../src/data/yearlyKonkorExams';
import { REFERENCE_BOOKS_DATABASE } from '../../src/data/referenceBooksRepo';
import { BOOK_CHAPTERS } from '../../src/data/bookChaptersRepo';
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
  attachKind: string;
  evidence: string;
  unmappedReason: string | null;
}

interface RegistryRecord {
  questionId: string;
  status: string;
  contentOrigin: string;
  examYear: number | null;
  examLevel: string | null;
  bookletCode: string | null;
  keyEvidence: string | null;
  metadataStatus: string | null;
  reviewStatus: string | null;
  rightsStatus: string | null;
  source: { kind: string | null; locator: string | null } | null;
}

interface CoverageBook {
  bookId: string;
  courseName: string;
  chapters: { id: string; title: string; points: number; formulas?: number; flashcards?: number; questions?: number }[];
  totals: Record<string, number>;
}

const NUMBER = (value: number): string => value.toLocaleString('fa-IR');
const read = <T,>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;

const map = read<{ generatedAt: string; records: MapRecord[]; metadataQuality: Record<string, number>; rejectedDecisions: unknown[] }>(
  'docs/content-coverage/QUESTION-CHAPTER-MAP.json'
);
const registry = read<{ records: RegistryRecord[] }>('apps/worker/src/data/canonical-question-registry.json');
const coverage = read<CoverageBook[]>('docs/content-coverage/BOOKS-COVERAGE.json');
const taxonomyPath = 'docs/content-coverage/COURSE-TAXONOMY.json';
const taxonomy = fs.existsSync(taxonomyPath)
  ? read<{
      nodes: { id: string; kind: string; canonicalTitle: string; aliases: string[]; parentIds: string[]; status: string }[];
      integrity: { duplicateIds: string[]; aliasCollisions: unknown[]; missingParent: unknown[] };
      summary: Record<string, number>;
    }>(taxonomyPath)
  : null;

const sectionOfBook = new Map<string, string>();
for (const book of REFERENCE_BOOKS_DATABASE) {
  if (!book.linkedNodeId) continue;
  const node = KNOWLEDGE_NODES.find((candidate) => candidate.id === book.linkedNodeId);
  if (!node) continue;
  const section = getCourseSectionForNode(node);
  if (section !== 'unmapped') sectionOfBook.set(book.id, section);
}
const sectionOfChapter = new Map<string, string>();
for (const [bookId, chapters] of Object.entries(BOOK_CHAPTERS)) {
  for (const chapter of chapters) {
    const section = sectionOfBook.get(bookId);
    if (section) sectionOfChapter.set(chapter.id, section);
  }
}

const mapIds = new Set(map.records.map((record) => record.questionId));
const registryIds = new Set(registry.records.map((record) => record.questionId));
const officialSections = new Set<string>(KONKOR_COURSE_SECTIONS.map((section) => section.id));

const rowsInRegistryButNotMap = [...registryIds].filter((id) => !mapIds.has(id));
const rowsInMapButNotRegistry = [...mapIds].filter((id) => !registryIds.has(id));

const authoredWithYear = registry.records.filter(
  (record) => (record.status === 'authored' || record.contentOrigin === 'authored') && record.examYear !== null
);
const registryDuplicateIds = (() => {
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const record of registry.records) {
    if (seen.has(record.questionId)) duplicates.push(record.questionId);
    seen.add(record.questionId);
  }
  return duplicates;
})();

const crossSectionCandidates = map.records.filter(
  (record) =>
    record.courseSectionId !== 'unmapped' &&
    record.candidateChapterIds.some((chapterId) => {
      const chapterSection = sectionOfChapter.get(chapterId);
      return chapterSection !== undefined && chapterSection !== record.courseSectionId;
    })
);
const crossSectionAttached = map.records.filter(
  (record) =>
    record.primaryChapterId !== null &&
    sectionOfChapter.get(record.primaryChapterId) !== undefined &&
    sectionOfChapter.get(record.primaryChapterId) !== record.courseSectionId
);
const unknownChapter = map.records.filter(
  (record) => record.primaryChapterId !== null && !sectionOfChapter.has(record.primaryChapterId)
);
const unknownSection = map.records.filter(
  (record) => record.courseSectionId !== 'unmapped' && !officialSections.has(record.courseSectionId)
);
const unmappedWithoutReason = map.records.filter(
  (record) => record.mappingStatus === 'unmapped' && record.unmappedReason === null
);
const verifiedWithoutEvidence = map.records.filter(
  (record) => record.mappingStatus === 'verified' && !record.evidence.trim()
);
const chaptersWithoutQuestions = coverage.flatMap((book) =>
  book.chapters.filter((chapter) => (chapter.questions ?? 0) === 0).map((chapter) => `${book.bookId}/${chapter.id}`)
);
const chaptersWithoutCards = coverage.flatMap((book) =>
  book.chapters.filter((chapter) => (chapter.flashcards ?? 0) === 0).map((chapter) => `${book.bookId}/${chapter.id}`)
);
const chaptersBelowSixPoints = coverage.flatMap((book) =>
  book.chapters.filter((chapter) => chapter.points < 6).map((chapter) => `${chapter.id}:${chapter.points}`)
);
const chaptersMissingFromCoverage = Object.values(BOOK_CHAPTERS)
  .flat()
  .map((chapter) => chapter.id)
  .filter((id) => !coverage.some((book) => book.chapters.some((chapter) => chapter.id === id)));

const registryWithoutKey = registry.records.filter((record) => !record.keyEvidence || record.keyEvidence.trim() === '');
const registryWithoutLocator = registry.records.filter((record) => !record.source?.locator);
const rightsPending = registry.records.filter((record) => record.rightsStatus !== 'cleared');
const metadataUnverified = registry.records.filter((record) => record.metadataStatus !== 'verified');

const coursesWithoutChapter = KONKOR_COURSE_SECTIONS.filter(
  (section) => ![...sectionOfBook.values()].includes(section.id)
);

const courses = taxonomy ? taxonomy.nodes.filter((node) => node.kind === 'course') : [];
const conceptsWithoutDefinition = taxonomy
  ? taxonomy.nodes.filter((node) => node.kind === 'concept' && node.status === 'draft').length
  : 0;

const issues: {
  id: string;
  title: string;
  severity: 'P0' | 'P1' | 'P2' | 'P3';
  count: number;
  evidence: string;
  samples: string[];
}[] = [
  {
    id: 'Q-01',
    title: 'شناسهٔ تکراری در رجیستری مرکزی',
    severity: 'P0',
    count: registryDuplicateIds.length,
    evidence: 'پیمایش `canonical-question-registry.json`',
    samples: registryDuplicateIds.slice(0, 5),
  },
  {
    id: 'Q-02',
    title: 'سؤال تألیفی با سال آزمون رسمی',
    severity: 'P0',
    count: authoredWithYear.length,
    evidence: 'status/contentOrigin برابر authored و examYear غیرتهی',
    samples: authoredWithYear.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-03',
    title: 'سؤال متصل به فصل یک بخش دیگر',
    severity: 'P0',
    count: crossSectionAttached.length,
    evidence: 'primaryChapterId و بخش کتاب مالک فصل',
    samples: crossSectionAttached.slice(0, 5).map((record) => `${record.questionId}→${record.primaryChapterId}`),
  },
  {
    id: 'Q-04',
    title: 'کاندید فصل از بخش آزمون دیگر',
    severity: 'P1',
    count: crossSectionCandidates.length,
    evidence: 'candidateChapterIds شامل فصل کتاب بخش دیگر',
    samples: crossSectionCandidates.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-05',
    title: 'سؤال با بخش آزمون ناشناخته',
    severity: 'P1',
    count: unknownSection.length,
    evidence: 'courseSectionId خارج از `KONKOR_COURSE_SECTIONS`',
    samples: unknownSection.slice(0, 5).map((record) => `${record.questionId}:${record.courseSectionId}`),
  },
  {
    id: 'Q-06',
    title: 'سؤال متصل به فصل ناموجود',
    severity: 'P0',
    count: unknownChapter.length,
    evidence: 'primaryChapterId بدون فصل در `BOOK_CHAPTERS`',
    samples: unknownChapter.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-07',
    title: 'سؤال بدون نگاشت ولی بدون دلیل ثبت‌شده',
    severity: 'P2',
    count: unmappedWithoutReason.length,
    evidence: 'unmappedReason تهی در وضعیت unmapped',
    samples: unmappedWithoutReason.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-08',
    title: 'نگاشت تأییدشده بدون شاهد متنی',
    severity: 'P0',
    count: verifiedWithoutEvidence.length,
    evidence: 'evidence خالی در وضعیت verified',
    samples: verifiedWithoutEvidence.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-09',
    title: 'رکورد رجیستری بدون ردیف نگاشت',
    severity: 'P1',
    count: rowsInRegistryButNotMap.length,
    evidence: 'اختلاف مجموعهٔ شناسه‌ها بین رجیستری و نگاشت',
    samples: rowsInRegistryButNotMap.slice(0, 5),
  },
  {
    id: 'Q-10',
    title: 'ردیف نگاشت بدون رکورد رجیستری',
    severity: 'P1',
    count: rowsInMapButNotRegistry.length,
    evidence: 'اختلاف مجموعهٔ شناسه‌ها بین نگاشت و رجیستری',
    samples: rowsInMapButNotRegistry.slice(0, 5),
  },
  {
    id: 'Q-11',
    title: 'بخش آزمون بدون هیچ کتاب و فصل',
    severity: 'P1',
    count: coursesWithoutChapter.length,
    evidence: 'بخش بدون کتاب متصل در `REFERENCE_BOOKS_DATABASE`',
    samples: coursesWithoutChapter.map((section) => section.id),
  },
  {
    id: 'Q-12',
    title: 'فصل موجود بدون سؤال',
    severity: 'P2',
    count: chaptersWithoutQuestions.length,
    evidence: 'ستون questions در `BOOKS-COVERAGE.json`',
    samples: chaptersWithoutQuestions.slice(0, 8),
  },
  {
    id: 'Q-13',
    title: 'فصل بدون فلش‌کارت مستقل',
    severity: 'P2',
    count: chaptersWithoutCards.length,
    evidence: 'ستون flashcards در `BOOKS-COVERAGE.json`',
    samples: chaptersWithoutCards.slice(0, 8),
  },
  {
    id: 'Q-14',
    title: 'فصل زیر آستانهٔ شش نکته',
    severity: 'P2',
    count: chaptersBelowSixPoints.length,
    evidence: 'ستون points در `BOOKS-COVERAGE.json`',
    samples: chaptersBelowSixPoints.slice(0, 8),
  },
  {
    id: 'Q-15',
    title: 'فصل کتاب بدون ردیف در گزارش پوشش',
    severity: 'P1',
    count: chaptersMissingFromCoverage.length,
    evidence: 'اختلاف `BOOK_CHAPTERS` و `BOOKS-COVERAGE.json`',
    samples: chaptersMissingFromCoverage.slice(0, 5),
  },
  {
    id: 'Q-16',
    title: 'رکورد رجیستری بدون شاهد کلید',
    severity: 'P0',
    count: registryWithoutKey.length,
    evidence: 'keyEvidence خالی',
    samples: registryWithoutKey.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-17',
    title: 'رکورد رجیستری بدون locator منبع',
    severity: 'P2',
    count: registryWithoutLocator.length,
    evidence: 'source.locator تهی',
    samples: registryWithoutLocator.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-18',
    title: 'رکورد با وضعیت حقوقی پاک‌نشده',
    severity: 'P1',
    count: rightsPending.length,
    evidence: 'rightsStatus غیر از cleared',
    samples: rightsPending.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-19',
    title: 'متادیتای تأییدنشده در رجیستری',
    severity: 'P2',
    count: metadataUnverified.length,
    evidence: 'metadataStatus غیر از verified',
    samples: metadataUnverified.slice(0, 5).map((record) => record.questionId),
  },
  {
    id: 'Q-20',
    title: 'تصمیم بازبینی ردشده',
    severity: 'P1',
    count: map.rejectedDecisions.length,
    evidence: 'خروجی سازندهٔ نگاشت',
    samples: [],
  },
  {
    id: 'Q-21',
    title: 'نود تاکسونومی تکراری',
    severity: 'P1',
    count: taxonomy?.integrity.duplicateIds.length ?? 0,
    evidence: '`COURSE-TAXONOMY.json` integrity.duplicateIds',
    samples: (taxonomy?.integrity.duplicateIds ?? []).slice(0, 5),
  },
  {
    id: 'Q-22',
    title: 'برخورد alias بین نودها',
    severity: 'P2',
    count: taxonomy?.integrity.aliasCollisions.length ?? 0,
    evidence: 'alias یکسان برای دو نود هم‌نوع',
    samples: [],
  },
  {
    id: 'Q-23',
    title: 'نود با والد ناموجود',
    severity: 'P1',
    count: taxonomy?.integrity.missingParent.length ?? 0,
    evidence: 'parentIds خارج از رجیستری',
    samples: [],
  },
];

const bySeverity = { P0: 0, P1: 0, P2: 0, P3: 0 };
for (const issue of issues) bySeverity[issue.severity] += 1;

fs.writeFileSync(
  'docs/content-coverage/QUESTION-TAXONOMY-AUDIT.json',
  `${JSON.stringify(
    {
      generatedAt: '2026-12-04',
      generator: 'scripts/content/audit-question-taxonomy.mts',
      totals: {
        questionsInMap: map.records.length,
        recordsInRegistry: registry.records.length,
        sections: KONKOR_COURSE_SECTIONS.length,
        chapters: Object.values(BOOK_CHAPTERS).flat().length,
        taxonomyNodes: taxonomy?.nodes.length ?? 0,
      },
      issues,
      bySeverity,
    },
    null,
    2
  )}\n`,
  'utf8'
);

const lines: string[] = [
  '# ممیزی تاکسونومی سؤال، درس و فصل',
  '',
  '**تاریخ:** ۲۰۲۶-۱۲-۰۴ · **ابزار:** `scripts/content/audit-question-taxonomy.mts` · **داده:** `QUESTION-CHAPTER-MAP.json`، `canonical-question-registry.json`، `BOOKS-COVERAGE.json`، `COURSE-TAXONOMY.json`',
  '',
  'این سند خروجی ماشین است، نه حافظه. هر عدد با اجرای دوبارهٔ ابزار بازتولید می‌شود.',
  '',
  '## ۱. حجم مبنا',
  '',
  '| سنجه | تعداد |',
  '|---|---:|',
  `| سؤال در نگاشت | ${NUMBER(map.records.length)} |`,
  `| رکورد در رجیستری | ${NUMBER(registry.records.length)} |`,
  `| بخش رسمی آزمون | ${NUMBER(KONKOR_COURSE_SECTIONS.length)} |`,
  `| فصل کتاب | ${NUMBER(Object.values(BOOK_CHAPTERS).flat().length)} |`,
  `| نود تاکسونومی | ${NUMBER(taxonomy?.nodes.length ?? 0)} |`,
  '',
  '## ۲. یافته‌ها با شدت',
  '',
  '| شناسه | یافته | شدت | تعداد | شاهد |',
  '|---|---|---|---:|---|',
];
for (const issue of issues) {
  lines.push(`| ${issue.id} | ${issue.title} | ${issue.severity} | ${NUMBER(issue.count)} | ${issue.evidence} |`);
}
lines.push(
  '',
  '## ۳. نمونه‌ها',
  '',
  'هر نمونه شناسهٔ قابل جست‌وجو در داده است؛ برای دیدن متن کامل سؤال از بانک استفاده کنید.',
  ''
);
for (const issue of issues.filter((entry) => entry.count > 0)) {
  lines.push(`### ${issue.id} — ${issue.title}`, '', `تعداد: ${NUMBER(issue.count)}`, '');
  if (issue.samples.length === 0) lines.push('نمونهٔ شناسه‌ای در این اجرا ثبت نشد.', '');
  else lines.push(`نمونه‌ها: ${issue.samples.join('، ')}`, '');
}

lines.push(
  '## ۴. محدودیت‌های این ممیزی',
  '',
  '۱. تکرار مفهومی سؤال از متن سؤال محاسبه نمی‌شود، چون نگاشت متن سؤال را حمل نمی‌کند؛ این بررسی در ابزار تکرار جداگانه انجام می‌شود.',
  '۲. کیفیت OCR و شکل‌های ازدست‌رفته به دادهٔ تصویری دفترچه نیاز دارد و در این ابزار سنجیده نمی‌شود.',
  '۳. وضعیت `human_reviewed` فقط از فایل تصمیم انسانی می‌آید؛ عدد صفر یعنی هیچ ممیز واقعی تصمیمی ثبت نکرده است.',
  ''
);

fs.writeFileSync('docs/content-coverage/QUESTION-TAXONOMY-AUDIT.md', `${lines.join('\n')}\n`, 'utf8');
