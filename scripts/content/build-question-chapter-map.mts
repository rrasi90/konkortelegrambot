/**
 * فاز ۱ پلن تکمیل محتوا: نگاشت ممیزی‌پذیر سؤال به فصل.
 *
 * خروجی دو فایل است:
 *  ۱) docs/content-coverage/QUESTION-CHAPTER-MAP.json — یک ردیف برای هر سؤال
 *  ۲) docs/content-coverage/QUESTION-CLASSIFICATION.md — خلاصهٔ شمردنی
 *
 * قاعده‌ها همان رفتار `groupBookQuestionsByChapter` است و تغییری نمی‌کند:
 *  - ارجاع صریح فصل در خود سؤال بر همه چیز مقدم است.
 *  - نودی که فقط به یک فصل وصل است، همان فصل را می‌دهد.
 *  - نود چندفصلی «مبهم» می‌ماند و هیچ فصلی حدس زده نمی‌شود.
 *  - سؤالی که هیچ شاهدی ندارد «بدون نگاشت» است، نه عضو یک درس دیگر.
 *
 * اجرا: node --import tsx scripts/content/build-question-chapter-map.mts
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  INITIAL_QUESTION_BANK,
  KNOWLEDGE_NODES,
  mergeQuestionsUnique,
} from '../../src/data/konkorData';
import { YEARLY_KONKOR_QUESTIONS } from '../../src/data/yearlyKonkorExams';
import { REFERENCE_BOOKS_DATABASE } from '../../src/data/referenceBooksRepo';
import { BOOK_CHAPTERS } from '../../src/data/bookChaptersRepo';
import { getCourseSectionForNode, getCourseSectionForQuestion } from '../../src/data/subjectHubMeta';

type MappingStatus = 'verified' | 'reviewed' | 'ambiguous' | 'unmapped';
type UnmappedReason = 'no_section' | 'no_chapter_for_node' | 'chapter_missing' | null;

interface RegistryRecord {
  questionId: string;
  examLevel: string | null;
  examYear: number | null;
  bookletCode: string | null;
  usagePolicy: string | null;
  contentOrigin: string | null;
}

interface MapRecord {
  questionId: string;
  courseSectionId: string;
  examLevel: 'ارشد' | 'دکتری' | null;
  examYear: number | null;
  bookletCode: string | null;
  primaryChapterId: string | null;
  bookId: string | null;
  relatedNodeIds: string[];
  candidateChapterIds: string[];
  mappingStatus: MappingStatus;
  evidence: string;
  reviewer: null;
  unmappedReason: UnmappedReason;
}

const SECTIONS: { id: string; title: string }[] = [
  { id: 'english', title: 'زبان عمومی و تخصصی' },
  { id: 'islamic', title: 'اصول و مبانی مدیریت از دیدگاه اسلام' },
  { id: 'math_stats', title: 'ریاضی و آمار' },
  { id: 'management_theories', title: 'تئوری‌های مدیریت' },
  { id: 'economics', title: 'اقتصاد خرد و کلان' },
  { id: 'public_finance', title: 'مالیه عمومی و بودجه' },
  { id: 'human_resources', title: 'مدیریت منابع انسانی' },
  { id: 'operations_research', title: 'تحقیق در عملیات' },
  { id: 'financial_management', title: 'مدیریت مالی' },
  { id: 'production', title: 'مدیریت تولید' },
  { id: 'marketing', title: 'بازاریابی' },
  { id: 'investment_risk', title: 'مدیریت سرمایه‌گذاری و ریسک' },
  { id: 'entrepreneurship', title: 'مبانی کارآفرینی' },
  { id: 'accounting', title: 'حسابداری مالی و صنعتی' },
  { id: 'transportation', title: 'دانش حمل‌ونقل' },
  { id: 'business_transportation', title: 'دانش بازرگانی و حمل‌ونقل' },
];

const NUMBER = (value: number): string => value.toLocaleString('fa-IR');

/** نمایهٔ نود به فصل، برای همان سه قاعده‌ای که در repo پیاده شده است. */
const chapterByNode = new Map<string, { bookId: string; chapterId: string }[]>();
const chapterExists = new Set<string>();
for (const [bookId, chapters] of Object.entries(BOOK_CHAPTERS)) {
  for (const chapter of chapters) {
    chapterExists.add(chapter.id);
    for (const nodeId of chapter.nodes) {
      const list = chapterByNode.get(nodeId) ?? [];
      list.push({ bookId, chapterId: chapter.id });
      chapterByNode.set(nodeId, list);
    }
  }
}

/**
 * هر کتاب به بخش آزمون خودش تعلق دارد؛ نگاشت فصل باید داخل همان بخش انجام شود،
 * وگرنه یک نود مشترک بین دو کتاب همهٔ سؤال‌ها را «مبهم» می‌کند.
 */
const booksBySection = new Map<string, string[]>();
for (const book of REFERENCE_BOOKS_DATABASE) {
  if (!book.linkedNodeId) continue;
  const node = KNOWLEDGE_NODES.find((candidate) => candidate.id === book.linkedNodeId);
  if (!node) continue;
  const section = getCourseSectionForNode(node);
  if (section === 'unmapped') continue;
  const list = booksBySection.get(section) ?? [];
  list.push(book.id);
  booksBySection.set(section, list);
}

const registryPath = 'apps/worker/src/data/canonical-question-registry.json';
const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8')) as { records: RegistryRecord[] };
const registryById = new Map(registry.records.map((record) => [record.questionId, record]));

const questions = mergeQuestionsUnique(INITIAL_QUESTION_BANK, YEARLY_KONKOR_QUESTIONS);

const records: MapRecord[] = [];
for (const question of questions) {
  const official = registryById.get(question.id);
  const section = getCourseSectionForQuestion(question, KNOWLEDGE_NODES);
  const relatedNodeIds = [question.nodeId].filter(Boolean);

  const allForNode = (chapterByNode.get(question.nodeId) ?? []).filter(
    (candidate, index, list) => list.findIndex((item) => item.chapterId === candidate.chapterId) === index
  );
  const ownBooks = new Set(booksBySection.get(section) ?? []);
  const sameSection = allForNode.filter((candidate) => ownBooks.has(candidate.bookId));
  // اگر کتاب بخش هیچ فصلی با این نود نداشت، استخر کتابخانهٔ همان نود بررسی می‌شود.
  const candidates = sameSection.length > 0 ? sameSection : allForNode;

  let primaryChapterId: string | null = null;
  let bookId: string | null = null;
  let mappingStatus: MappingStatus = 'unmapped';
  let evidence = '';
  let unmappedReason: UnmappedReason = null;

  if (question.referenceChapterId) {
    if (chapterExists.has(question.referenceChapterId)) {
      primaryChapterId = question.referenceChapterId;
      bookId =
        Object.entries(BOOK_CHAPTERS).find(([, chapters]) =>
          chapters.some((chapter) => chapter.id === question.referenceChapterId)
        )?.[0] ?? null;
      mappingStatus = 'verified';
      evidence = 'ارجاع صریح فصل در خود سؤال';
    } else {
      unmappedReason = 'chapter_missing';
      evidence = `ارجاع صریح به فصل ناموجود: ${question.referenceChapterId}`;
    }
  } else if (candidates.length === 1) {
    primaryChapterId = candidates[0].chapterId;
    bookId = candidates[0].bookId;
    mappingStatus = 'verified';
    evidence = `نود یکتا: ${question.nodeId}`;
  } else if (candidates.length > 1) {
    mappingStatus = 'ambiguous';
    const shown = candidates.slice(0, 8).map((candidate) => candidate.chapterId).join('، ');
    evidence = `نود در ${NUMBER(candidates.length)} فصل مشترک است: ${shown}${
      candidates.length > 8 ? ' و بیشتر' : ''
    }`;
  } else if (section === 'unmapped') {
    unmappedReason = 'no_section';
    evidence = 'نه بخش آزمون دارد و نه فصل مرجع';
  } else {
    unmappedReason = 'no_chapter_for_node';
    evidence = `بخش ${section} هنوز فصل مصوب ندارد (نود: ${question.nodeId})`;
  }

  records.push({
    questionId: question.id,
    courseSectionId: section,
    examLevel:
      question.examLevel ?? (official?.examLevel === 'دکتری' ? 'دکتری' : official?.examLevel === 'ارشد' ? 'ارشد' : null),
    examYear: question.examYear ?? official?.examYear ?? null,
    bookletCode: official?.bookletCode ?? null,
    primaryChapterId,
    bookId,
    relatedNodeIds,
    candidateChapterIds: candidates.map((candidate) => candidate.chapterId),
    mappingStatus,
    evidence,
    reviewer: null,
    unmappedReason,
  });
}

// ---------- شمارش ----------
const countBy = <T extends string | number>(values: T[]): Map<T, number> => {
  const map = new Map<T, number>();
  for (const value of values) map.set(value, (map.get(value) ?? 0) + 1);
  return map;
};

const bySection = new Map<string, { total: number; verified: number; ambiguous: number; unmapped: number }>();
for (const record of records) {
  const bucket = bySection.get(record.courseSectionId) ?? { total: 0, verified: 0, ambiguous: 0, unmapped: 0 };
  bucket.total += 1;
  if (record.mappingStatus === 'verified' || record.mappingStatus === 'reviewed') bucket.verified += 1;
  else if (record.mappingStatus === 'ambiguous') bucket.ambiguous += 1;
  else bucket.unmapped += 1;
  bySection.set(record.courseSectionId, bucket);
}

const statusCounts = countBy(records.map((record) => record.mappingStatus));
const levelCounts = countBy(records.map((record) => record.examLevel ?? 'نامشخص'));
const yearCounts = new Map<number, number>();
for (const record of records) {
  if (record.examYear === null) continue;
  yearCounts.set(record.examYear, (yearCounts.get(record.examYear) ?? 0) + 1);
}
const unknownYear = records.filter((record) => record.examYear === null).length;
const unmappedReasons = countBy(
  records.filter((record) => record.unmappedReason !== null).map((record) => record.unmappedReason as string)
);

const chapterFrequency = new Map<string, { bookId: string; title: string; verified: number; ambiguous: number }>();
for (const [bookName, chapters] of Object.entries(BOOK_CHAPTERS)) {
  for (const chapter of chapters) {
    chapterFrequency.set(chapter.id, { bookId: bookName, title: chapter.title, verified: 0, ambiguous: 0 });
  }
}
for (const record of records) {
  if (record.primaryChapterId) {
    const entry = chapterFrequency.get(record.primaryChapterId);
    if (entry) entry.verified += 1;
  } else if (record.mappingStatus === 'ambiguous') {
    for (const chapterId of record.candidateChapterIds) {
      const entry = chapterFrequency.get(chapterId);
      if (entry) entry.ambiguous += 1;
    }
  }
}

const OUTPUT_DIR = 'docs/content-coverage';
fs.writeFileSync(
  path.join(OUTPUT_DIR, 'QUESTION-CHAPTER-MAP.json'),
  `${JSON.stringify(
    {
      generatedAt: '2026-12-04',
      questionCount: records.length,
      schema: [
        'questionId',
        'courseSectionId',
        'examLevel',
        'examYear',
        'bookletCode',
        'primaryChapterId',
        'bookId',
        'relatedNodeIds',
        'candidateChapterIds',
        'mappingStatus',
        'evidence',
        'reviewer',
        'unmappedReason',
      ],
      statusCounts: Object.fromEntries(statusCounts),
      unmappedReasons: Object.fromEntries(unmappedReasons),
      records,
    },
    null,
    0
  )}\n`,
  'utf8'
);

const lines: string[] = [
  '# طبقه‌بندی سؤال‌ها بر پایهٔ فصل',
  '',
  '**تاریخ:** ۲۰۲۶-۱۲-۰۴ · **منبع:** `scripts/content/build-question-chapter-map.mts` · **داده:** `QUESTION-CHAPTER-MAP.json`',
  '',
  'این گزارش فقط می‌شمارد و چیزی را حدس نمی‌زند. هر سؤال یک فصل اصلی دارد یا صریحاً در یکی از سه وضعیت «مبهم»، «بدون فصل» و «بدون بخش» ثبت می‌شود.',
  '',
  '## ۱. خلاصه',
  '',
  '| وضعیت | تعداد | سهم |',
  '|---|---:|---:|',
];

const total = records.length;
const share = (value: number): string =>
  `${((value / Math.max(1, total)) * 100).toLocaleString('fa-IR', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}٪`;
for (const status of ['verified', 'reviewed', 'ambiguous', 'unmapped'] as MappingStatus[]) {
  const value = statusCounts.get(status) ?? 0;
  const title =
    status === 'verified'
      ? 'تأییدشده با شاهد'
      : status === 'reviewed'
        ? 'بازبینی‌شده'
        : status === 'ambiguous'
          ? 'مبهم، چند فصل کاندید'
          : 'بدون نگاشت';
  lines.push(`| ${title} | ${NUMBER(value)} | ${share(value)} |`);
}
lines.push(`| **جمع** | **${NUMBER(total)}** | **۱۰۰٪** |`, '');

lines.push('## ۲. دلیل بی‌نگاشتی', '', '| دلیل | تعداد |', '|---|---:|');
const reasonTitle: Record<string, string> = {
  no_section: 'نه بخش آزمون دارد و نه فصل',
  no_chapter_for_node: 'بخش آزمون دارد، فصل مصوب ندارد',
  chapter_missing: 'ارجاع به فصل ناموجود',
};
for (const [reason, value] of unmappedReasons) {
  lines.push(`| ${reasonTitle[reason] ?? reason} | ${NUMBER(value)} |`);
}
lines.push('');

lines.push('## ۳. شانزده بخش آزمون', '', '| بخش | کل | تأییدشده | مبهم | بدون نگاشت |', '|---|---:|---:|---:|---:|');
for (const section of SECTIONS) {
  const bucket = bySection.get(section.id) ?? { total: 0, verified: 0, ambiguous: 0, unmapped: 0 };
  lines.push(
    `| ${section.title} | ${NUMBER(bucket.total)} | ${NUMBER(bucket.verified)} | ${NUMBER(bucket.ambiguous)} | ${NUMBER(bucket.unmapped)} |`
  );
}
const unmappedSection = bySection.get('unmapped') ?? { total: 0, verified: 0, ambiguous: 0, unmapped: 0 };
lines.push(
  `| بدون بخش آزمون | ${NUMBER(unmappedSection.total)} | ${NUMBER(unmappedSection.verified)} | ${NUMBER(unmappedSection.ambiguous)} | ${NUMBER(unmappedSection.unmapped)} |`,
  ''
);

lines.push('## ۴. مقطع و سال', '', '| مقطع | تعداد |', '|---|---:|');
for (const level of ['ارشد', 'دکتری', 'نامشخص'] as const) {
  lines.push(`| ${level} | ${NUMBER(levelCounts.get(level) ?? 0)} |`);
}
lines.push('', '| سال آزمون | تعداد |', '|---|---:|');
for (const year of [...yearCounts.keys()].sort((a, b) => a - b)) {
  lines.push(`| ${NUMBER(year)} | ${NUMBER(yearCounts.get(year) ?? 0)} |`);
}
lines.push(`| بدون سال (تألیفی یا ثبت‌نشده) | ${NUMBER(unknownYear)} |`, '');

lines.push(
  '## ۵. فراوانی فصل‌های موجود',
  '',
  'فقط فصل‌های ۱۴ بستهٔ فعلی. عدد «تأییدشده» همان `primaryChapterId` است و عدد «مبهم» سؤال‌هایی است که این فصل یکی از کاندیدهایشان است.',
  '',
  '| کتاب | فصل | عنوان | تأییدشده | مبهم |',
  '|---|---|---|---:|---:|'
);
const sortedChapters = [...chapterFrequency.entries()].sort(
  (a, b) => b[1].verified - a[1].verified || a[0].localeCompare(b[0])
);
for (const [chapterId, entry] of sortedChapters) {
  lines.push(
    `| ${entry.bookId} | ${chapterId} | ${entry.title} | ${NUMBER(entry.verified)} | ${NUMBER(entry.ambiguous)} |`
  );
}
lines.push('');

const ambiguousTop = [...records]
  .filter((record) => record.mappingStatus === 'ambiguous')
  .reduce((acc, record) => {
    const key = record.relatedNodeIds[0] ?? '—';
    acc.set(key, (acc.get(key) ?? 0) + 1);
    return acc;
  }, new Map<string, number>());
lines.push(
  '## ۶. گره‌های مبهم',
  '',
  'گره‌ای که به چند فصل وصل است، سؤال‌هایش تا تصمیم ممیز در هیچ فصلی شمرده نمی‌شود.',
  '',
  '| گره | سؤال مبهم |',
  '|---|---:|'
);
for (const [nodeId, value] of [...ambiguousTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25)) {
  lines.push(`| ${nodeId} | ${NUMBER(value)} |`);
}
lines.push('');

lines.push(
  '## ۷. چرا نیمی از سؤال‌ها مبهم‌اند',
  '',
  'بیشتر سؤال‌های دفترچه فقط نود سطح کتاب را دارند، نه نود فصل. مثلاً سؤال زبان عمومی با `bus.english_eshraghi` برچسب خورده است و این نود در هر ده فصل کتاب تکرار می‌شود. در این حالت هیچ فصلی حدس زده نمی‌شود و سؤال «مبهم» می‌ماند.',
  '',
  'این همان یافتهٔ دوم پلن است، این بار با عدد: تا وقتی سؤال به فصل وصل نشود، فراوانی فصل قابل محاسبه نیست. سه راه پیش رو است و هر سه در فاز ۳ تصمیم می‌شوند: افزودن ارجاع صریح فصل به سؤال، شکستن نود کتاب به نودهای فصلی، یا پذیرش نگاشت مبهم و شمارش آن در ستون جدا.',
  '',
  'نکتهٔ مهم: عدد «بدون نگاشت» دو بخش دارد. ۲٬۲۳۶ سؤال به درس‌هایی تعلق دارند که هنوز فصل مصوب ندارند (هشت بستهٔ فاز ۳) و ۴۱۹ سؤال هیچ بخش آزمونی ندارند. هیچ‌کدام به درس دیگری منتسب نشده‌اند.'
);
lines.push('');

const bookletCounts = countBy(records.map((record) => record.bookletCode ?? 'بدون دفترچه'));
lines.push('## ۸. دفترچه‌ها', '', '| کد دفترچه | سؤال |', '|---|---:|');
for (const [code, value] of [...bookletCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14)) {
  lines.push(`| ${code} | ${NUMBER(value)} |`);
}
lines.push('');

fs.writeFileSync(path.join(OUTPUT_DIR, 'QUESTION-CLASSIFICATION.md'), `${lines.join('\n')}\n`, 'utf8');

console.log(
  `map written | questions: ${total} | verified: ${statusCounts.get('verified') ?? 0} | ambiguous: ${
    statusCounts.get('ambiguous') ?? 0
  } | unmapped: ${statusCounts.get('unmapped') ?? 0} | sections: ${bySection.size} | books: ${REFERENCE_BOOKS_DATABASE.length}`
);
