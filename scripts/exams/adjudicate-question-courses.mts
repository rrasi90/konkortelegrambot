/**
 * تصمیم خودکار درس هر سؤال از بازهٔ رسمی Word.
 *
 * ترتیب شواهد (طبق ADR): هویت دفترچه ← شمارهٔ سؤال ← بازهٔ همان دفترچه.
 * فصل، موضوع و مفهوم در این مرحله تعیین نمی‌شوند؛ فقط درس. اگر بازهٔ Word
 * چنددرسی باشد (دفترچهٔ تخصصی دکتری)، درس خالی می‌ماند و حدس زده نمی‌شود.
 *
 *   node --import tsx scripts/exams/adjudicate-question-courses.mts
 *
 * خروجی: content/exam-adjudication/agent-adjudications.json
 *         docs/exams/AUTO_ADJUDICATION_REPORT_FA.md
 */
import fs from 'node:fs';
import path from 'node:path';

const GENERATED_AT = '2026-12-06';
const ALGORITHM_VERSION = 'course-adjudication/1.1.0';
const OUT_DIR = 'content/exam-adjudication';
const DOCS_DIR = 'docs/exams';

type Outcome =
  | 'AUTO_ACCEPTED_EXACT_RANGE'
  | 'COURSE_ACCEPTED_PRIOR_MAP_COMPOUND_RANGE'
  | 'COURSE_UNRESOLVED_COMPOUND_RANGE'
  | 'COURSE_UNRESOLVED_UNMAPPED_TITLE'
  | 'UNRESOLVED_NO_RANGE_FOR_NUMBER'
  | 'UNRESOLVED_NO_WORD_EVIDENCE'
  | 'UNRESOLVED_REGISTRY_BOOKLET_MISSING';

interface RegistryRecord {
  questionId: string;
  examLevel: string | null;
  examYear: number | null;
  bookletCode: string | null;
  bookletControlCode?: string | null;
  bookletQuestionNumber: number | null;
  nodeId: string | null;
}

interface RangeRecord {
  sectionOrdinal: number;
  sectionTitleRaw: string;
  courseSectionId: string | null;
  courseSectionCandidates: string[];
  questionStart: number;
  questionEnd: number;
  validationStatus: string;
  rawRowText: string;
  sourceBlockIndex: number;
  confidence: number;
}

interface BookletRecord {
  examId: string;
  examLevel: 'master' | 'doctorate';
  examYear: number;
  examSetCode: string | null;
  bookletNumber: number;
  bookletControlCode: string;
  sections: RangeRecord[];
  sourcePath: string;
  sourceSha256: string;
}

interface AdjudicationRecord {
  questionId: string;
  questionNumber: number | null;
  examIdentity: {
    examLevel: string;
    examYear: number | null;
    examSetCode: string | null;
    bookletControlCode: string | null;
    bookletNumber: number | null;
    examId: string | null;
  };
  outcome: Outcome;
  courseSectionId: string | null;
  candidateCourseSectionIds: string[];
  rangeId: string | null;
  decisionMethod: 'word_section_range' | 'prior_course_map' | 'none';
  decisionConfidence: number;
  decisionReason: string;
  previousCourseSectionId: string | null;
  changedFields: string[];
  algorithmVersion: string;
  adjudicatedAt: string;
}

const number = (value: number): string => value.toLocaleString('fa-IR');
const levelLabel: Record<string, string> = { master: 'ارشد', doctorate: 'دکتری' };

/** شناسهٔ دکتری، هویت دفترچه را در خود دارد: q.phd2162.1403.620C.41 */
export function parseQuestionIdentity(record: RegistryRecord): {
  level: string;
  year: number | null;
  setCode: string | null;
  controlCode: string | null;
  questionNumber: number | null;
} {
  // هویت دکتری در شناسهٔ سؤال است؛ رجیستری کد دفترچه را برای این رکوردها خالی دارد.
  const match = record.questionId.match(/^q\.phd(\d{4})\.(\d{4})\.([^.]+)\.(\d+)$/);
  if (match) {
    return {
      level: 'doctorate',
      year: Number(match[2]),
      setCode: match[1],
      controlCode: match[3],
      questionNumber: Number(match[4]),
    };
  }
  // کد کنترل می‌تواند در رجیستری فقط در bookletControlCode ثبت شده باشد (مثل 1405 720A).
  const fallbackControlCode = record.bookletCode ?? record.bookletControlCode ?? null;
  if (record.examLevel && record.bookletQuestionNumber !== null) {
    return {
      level: record.examLevel,
      year: record.examYear,
      setCode: null,
      controlCode: fallbackControlCode,
      questionNumber: record.bookletQuestionNumber,
    };
  }
  return {
    level: record.examLevel ?? 'unknown',
    year: record.examYear,
    setCode: null,
    controlCode: fallbackControlCode,
    questionNumber: record.bookletQuestionNumber,
  };
}

const adjudicate = (
  record: RegistryRecord,
  bookletLookup: Map<string, BookletRecord>,
  previousCourse: string | null,
  priorUniformCourse: string | null
): AdjudicationRecord => {
  const identity = parseQuestionIdentity(record);
  const identityKey = `${identity.level}:${identity.year}:${identity.controlCode}`;
  const booklet = identity.controlCode ? bookletLookup.get(identityKey) : undefined;
  const base = {
    questionId: record.questionId,
    questionNumber: identity.questionNumber,
    examIdentity: {
      examLevel: identity.level,
      examYear: identity.year,
      examSetCode: identity.setCode,
      bookletControlCode: identity.controlCode,
      bookletNumber: booklet?.bookletNumber ?? null,
      examId: booklet?.examId ?? null,
    },
    previousCourseSectionId: previousCourse,
    algorithmVersion: ALGORITHM_VERSION,
    adjudicatedAt: GENERATED_AT,
  };

  if (!identity.controlCode) {
    return {
      ...base,
      outcome: 'UNRESOLVED_REGISTRY_BOOKLET_MISSING',
      courseSectionId: null,
      candidateCourseSectionIds: [],
      rangeId: null,
      decisionMethod: 'none',
      decisionConfidence: 0,
      decisionReason: 'رجیستری برای این سؤال کد دفترچه ندارد و هویت دفترچه از شناسه قابل بازیابی نیست',
      changedFields: [],
    };
  }
  if (!booklet) {
    return {
      ...base,
      outcome: 'UNRESOLVED_NO_WORD_EVIDENCE',
      courseSectionId: null,
      candidateCourseSectionIds: [],
      rangeId: null,
      decisionMethod: 'none',
      decisionConfidence: 0,
      decisionReason: `برای دفترچهٔ ${identity.level}/${identity.year}/${identity.controlCode} هیچ فایل Word هویت‌دار در مخزن نیست`,
      changedFields: [],
    };
  }
  if (identity.questionNumber === null) {
    return {
      ...base,
      outcome: 'UNRESOLVED_NO_RANGE_FOR_NUMBER',
      courseSectionId: null,
      candidateCourseSectionIds: [],
      rangeId: null,
      decisionMethod: 'none',
      decisionConfidence: 0,
      decisionReason: 'شمارهٔ سؤال در دفترچه مشخص نیست',
      changedFields: [],
    };
  }

  const section = booklet.sections.find(
    (candidate) =>
      identity.questionNumber! >= candidate.questionStart && identity.questionNumber! <= candidate.questionEnd
  );
  if (!section) {
    return {
      ...base,
      outcome: 'UNRESOLVED_NO_RANGE_FOR_NUMBER',
      courseSectionId: null,
      candidateCourseSectionIds: [],
      rangeId: null,
      decisionMethod: 'none',
      decisionConfidence: 0,
      decisionReason: `شمارهٔ ${number(identity.questionNumber)} در هیچ بازهٔ دفترچهٔ ${booklet.bookletControlCode} نیست (شکاف در جدول)`,
      changedFields: [],
    };
  }

  const rangeId = `${booklet.examId}#${section.sectionOrdinal}`;

  if (section.courseSectionId) {
    return {
      ...base,
      outcome: 'AUTO_ACCEPTED_EXACT_RANGE',
      courseSectionId: section.courseSectionId,
      candidateCourseSectionIds: section.courseSectionCandidates,
      rangeId,
      decisionMethod: 'word_section_range',
      decisionConfidence: 0.99,
      decisionReason: `سؤال ${number(identity.questionNumber)} در بازهٔ ${number(section.questionStart)}–${number(
        section.questionEnd
      )} دفترچهٔ ${booklet.bookletControlCode} است`,
      changedFields:
        previousCourse === section.courseSectionId
          ? []
          : ['courseSectionId'],
    };
  }

  const compound = section.courseSectionCandidates.length > 1;
  // بازهٔ ترکیبی که عنوانش دو درس را نام می‌برد، فقط وقتی به یک درس می‌رسد که
  // همهٔ سؤال‌های همان بازه در نگاشت قبلی یک درس مشترک داشته باشند و آن درس
  // در کاندیدهای عنوان باشد. این تصمیم «docx_range» نیست و شاهدش نگاشت قبلی است.
  if (compound && priorUniformCourse && section.courseSectionCandidates.includes(priorUniformCourse)) {
    return {
      ...base,
      outcome: 'COURSE_ACCEPTED_PRIOR_MAP_COMPOUND_RANGE',
      courseSectionId: priorUniformCourse,
      candidateCourseSectionIds: section.courseSectionCandidates,
      rangeId,
      decisionMethod: 'prior_course_map',
      decisionConfidence: 0.7,
      decisionReason: `بازهٔ ${number(section.questionStart)}–${number(section.questionEnd)} چند درس را در عنوان نام می‌برد (${section.courseSectionCandidates.join(
        '، '
      )})؛ همهٔ سؤال‌های این بازه در نگاشت قبلی «${priorUniformCourse}» بوده‌اند`,
      changedFields: previousCourse === priorUniformCourse ? [] : ['courseSectionId'],
    };
  }
  return {
    ...base,
    outcome: compound ? 'COURSE_UNRESOLVED_COMPOUND_RANGE' : 'COURSE_UNRESOLVED_UNMAPPED_TITLE',
    courseSectionId: null,
    candidateCourseSectionIds: section.courseSectionCandidates,
    rangeId,
    decisionMethod: 'word_section_range',
    decisionConfidence: compound ? 0.9 : 0.8,
    decisionReason: compound
      ? `بازهٔ ${number(section.questionStart)}–${number(section.questionEnd)} چند درس را پوشش می‌دهد و به یک درس نسبت داده نمی‌شود`
      : `عنوان بازه به هیچ درس canonical نگاشت نشد: ${section.sectionTitleRaw}`,
    changedFields: [],
  };
};

function main(): void {
  const registry = JSON.parse(
    fs.readFileSync('apps/worker/src/data/canonical-question-registry.json', 'utf8')
  ) as { records: RegistryRecord[] };
  const ranges = JSON.parse(fs.readFileSync('content/exam-sources/exam-section-ranges.json', 'utf8')) as {
    booklets: BookletRecord[];
  };
  const map = JSON.parse(
    fs.readFileSync('docs/content-coverage/QUESTION-CHAPTER-MAP.json', 'utf8')
  ) as { records: { questionId: string; courseSectionId: string }[] };
  const previousByQuestion = new Map(map.records.map((record) => [record.questionId, record.courseSectionId]));

  // یک هویت باید یک دفترچه داشته باشد؛ اگر چند منبع بود، منبع مالک اولویت دارد.
  const bookletLookup = new Map<string, BookletRecord & { sourceTier: string }>();
  for (const booklet of ranges.booklets) {
    const sourceTier = booklet.sourcePath.startsWith('konkor/') ? 'owner_word' : 'staging_extract';
    const key = `${booklet.examLevel}:${booklet.examYear}:${booklet.bookletControlCode}`;
    const existing = bookletLookup.get(key);
    if (!existing || (existing.sourceTier === 'staging_extract' && sourceTier === 'owner_word')) {
      bookletLookup.set(key, { ...booklet, sourceTier });
    } else if (existing.sourceTier === sourceTier && existing.sourcePath !== booklet.sourcePath) {
      // دو سند هم‌رده با همان هویت: اگر یکی سربرگ بخش دارد همان انتخاب می‌شود؛
      // فقط وقتی هر دو بازه دارند تعارض منبع ثبت می‌شود، نه انتخاب تصادفی.
      const existingHasSections = existing.sections.length > 0;
      const incomingHasSections = booklet.sections.length > 0;
      if (incomingHasSections && !existingHasSections) {
        bookletLookup.set(key, { ...booklet, sourceTier });
      } else if (existingHasSections && !incomingHasSections) {
        // سند کامل موجود را نگه می‌داریم.
      } else if (existingHasSections && incomingHasSections) {
        existing.sections = existing.sections.map((section) => ({
          ...section,
          validationStatus: 'source_conflict',
        }));
      }
    }
  }

  const examRecords = registry.records.filter(
    (record) => record.examYear !== null || /^q\.phd\d{4}\./.test(record.questionId)
  );

  // پیش‌سنجی ثبات نگاشت قبلی در هر بازهٔ چنددرسی: فقط وقتی همهٔ سؤال‌های بازه
  // یک درس غیرخالی مشترک داشته باشند، آن درس نامزد پذیرش است.
  const rangePrior = new Map<string, { course: string | null; uniform: boolean }>();
  for (const record of examRecords) {
    const identity = parseQuestionIdentity(record);
    if (!identity.controlCode || identity.questionNumber === null) continue;
    const booklet = bookletLookup.get(`${identity.level}:${identity.year}:${identity.controlCode}`);
    if (!booklet) continue;
    const section = booklet.sections.find(
      (candidate) =>
        identity.questionNumber! >= candidate.questionStart && identity.questionNumber! <= candidate.questionEnd
    );
    if (!section || section.courseSectionId || section.courseSectionCandidates.length <= 1) continue;
    const rangeId = `${booklet.examId}#${section.sectionOrdinal}`;
    const prior = previousByQuestion.get(record.questionId) ?? null;
    const entry = rangePrior.get(rangeId) ?? { course: null, uniform: true };
    if (prior === null) {
      entry.uniform = false;
    } else if (entry.course === null) {
      entry.course = prior;
    } else if (entry.course !== prior) {
      entry.uniform = false;
    }
    rangePrior.set(rangeId, entry);
  }
  const priorUniformCourseByRange = new Map<string, string>();
  for (const [rangeId, entry] of rangePrior) {
    if (entry.uniform && entry.course) priorUniformCourseByRange.set(rangeId, entry.course);
  }

  const records = examRecords.map((record) => {
    const identity = parseQuestionIdentity(record);
    const booklet = identity.controlCode
      ? bookletLookup.get(`${identity.level}:${identity.year}:${identity.controlCode}`)
      : undefined;
    const section =
      booklet && identity.questionNumber !== null
        ? booklet.sections.find(
            (candidate) =>
              identity.questionNumber! >= candidate.questionStart && identity.questionNumber! <= candidate.questionEnd
          )
        : undefined;
    const rangeId = booklet && section ? `${booklet.examId}#${section.sectionOrdinal}` : null;
    const priorUniform = rangeId ? priorUniformCourseByRange.get(rangeId) ?? null : null;
    return adjudicate(record, bookletLookup, previousByQuestion.get(record.questionId) ?? null, priorUniform);
  });

  const byOutcome: Record<string, number> = {};
  for (const record of records) byOutcome[record.outcome] = (byOutcome[record.outcome] ?? 0) + 1;
  const byLevel: Record<string, Record<string, number>> = {};
  for (const record of records) {
    const level = record.examIdentity.examLevel;
    byLevel[level] = byLevel[level] ?? {};
    byLevel[level][record.outcome] = (byLevel[level][record.outcome] ?? 0) + 1;
  }
  const overrides = records.filter(
    (record) => record.courseSectionId && record.previousCourseSectionId !== record.courseSectionId
  );
  const rangeCovered = records.filter((record) => record.rangeId !== null);
  const resolved = records.filter(
    (record) =>
      record.outcome === 'AUTO_ACCEPTED_EXACT_RANGE' ||
      record.outcome === 'COURSE_ACCEPTED_PRIOR_MAP_COMPOUND_RANGE'
  );

  // شاهد هر بازه یک‌بار نگه داشته می‌شود، نه تکرار در هر یک از هزاران رکورد.
  const rangeEvidence: Record<string, Record<string, unknown>> = {};
  for (const booklet of bookletLookup.values()) {
    for (const section of booklet.sections) {
      rangeEvidence[`${booklet.examId}#${section.sectionOrdinal}`] = {
        sourcePath: booklet.sourcePath,
        sourceSha256: booklet.sourceSha256,
        sourceBlockIndex: section.sourceBlockIndex,
        sectionOrdinal: section.sectionOrdinal,
        sectionTitleRaw: section.sectionTitleRaw,
        courseSectionId: section.courseSectionId,
        questionStart: section.questionStart,
        questionEnd: section.questionEnd,
        rawRowText: section.rawRowText,
      };
    }
  }

  const payload = {
    generatedAt: GENERATED_AT,
    algorithmVersion: ALGORITHM_VERSION,
    policy:
      'درس فقط از بازهٔ رسمی Word همان دفترچه تعیین می‌شود. بازهٔ چنددرسی به درس جعلی نسبت داده نمی‌شود و هیچ fallback میان‌درسی وجود ندارد.',
    inputs: {
      registry: 'apps/worker/src/data/canonical-question-registry.json',
      ranges: 'content/exam-sources/exam-section-ranges.json',
      priorMap: 'docs/content-coverage/QUESTION-CHAPTER-MAP.json',
    },
    counts: {
      examCandidates: examRecords.length,
      rangeCovered: rangeCovered.length,
      resolved: resolved.length,
      overriddenFromPrevious: overrides.length,
      byOutcome,
      byLevel,
    },
    rangeEvidence,
    records,
  };

  // هر رکورد در یک خط: قابل بازبینی، بدون تکرار شاهد و بدون فایل چندمگابایتی.
  const head: Record<string, unknown> = { ...payload };
  delete head.records;
  delete head.rangeEvidence;
  const headSerialized = JSON.stringify(head, null, 2);
  const headJson = headSerialized.slice(0, headSerialized.lastIndexOf('}')).trimEnd();
  const recordsBlock = records.map((record) => `    ${JSON.stringify(record)}`).join(',\n');
  const serialized = `${headJson},\n  "rangeEvidence": ${JSON.stringify(rangeEvidence, null, 2).replace(/\n/g, '\n  ')},\n  "records": [\n${recordsBlock}\n  ]\n}\n`;

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(DOCS_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'agent-adjudications.json'), serialized, 'utf8');

  const outcomeRows: [Outcome, string][] = [
    ['AUTO_ACCEPTED_EXACT_RANGE', 'درس قطعی از بازهٔ Word'],
    ['COURSE_ACCEPTED_PRIOR_MAP_COMPOUND_RANGE', 'بازهٔ چنددرسی با ثبات نگاشت قبلی'],
    ['COURSE_UNRESOLVED_COMPOUND_RANGE', 'بازهٔ چنددرسی؛ درس خالی'],
    ['COURSE_UNRESOLVED_UNMAPPED_TITLE', 'عنوان بازه بدون نگاشت'],
    ['UNRESOLVED_NO_RANGE_FOR_NUMBER', 'شماره خارج از همهٔ بازه‌ها'],
    ['UNRESOLVED_NO_WORD_EVIDENCE', 'بدون Word برای آن دفترچه'],
    ['UNRESOLVED_REGISTRY_BOOKLET_MISSING', 'رجیستری بدون کد دفترچه'],
  ];
  const lines = [
    '# تصمیم خودکار درس سؤال‌ها',
    '',
    `**تاریخ:** ${GENERATED_AT} · **الگوریتم:** \`${ALGORITHM_VERSION}\` · **ابزار:** \`scripts/exams/adjudicate-question-courses.mts\` · **داده:** \`content/exam-adjudication/agent-adjudications.json\``,
    '',
    'این تصمیم‌ها machine-adjudicated هستند، نه human-reviewed. هر تصمیم شاهد بازهٔ Word با مسیر، hash و ردیف جدول دارد. تصمیم فقط «درس» را تعیین می‌کند؛ فصل/موضوع/مفهوم در جای خودشان و با شاهد جداگانه تصمیم می‌شوند.',
    '',
    '## ۱. نتیجه',
    '',
    '| نتیجه | تعداد |',
    '|---|---:|',
  ];
  for (const [outcome, title] of outcomeRows) {
    lines.push(`| ${title} (\`${outcome}\`) | ${number(byOutcome[outcome] ?? 0)} |`);
  }
  lines.push(
    `| **جمع نامزدهای آزمونی** | **${number(examRecords.length)}** |`,
    '',
    '## ۲. پوشش به تفکیک مقطع',
    '',
    '| مقطع | کل | درس قطعی | بازه چنددرسی (نگاشت قبلی) | بازه چنددرسی حل‌نشده | بدون Word |',
    '|---|---:|---:|---:|---:|---:|'
  );
  for (const level of Object.keys(byLevel).sort()) {
    const bucket = byLevel[level];
    const total = Object.values(bucket).reduce((sum, value) => sum + value, 0);
    const noWord =
      (bucket.UNRESOLVED_NO_WORD_EVIDENCE ?? 0) + (bucket.UNRESOLVED_REGISTRY_BOOKLET_MISSING ?? 0);
    lines.push(
      `| ${levelLabel[level] ?? level} | ${number(total)} | ${number(bucket.AUTO_ACCEPTED_EXACT_RANGE ?? 0)} | ${number(
        bucket.COURSE_ACCEPTED_PRIOR_MAP_COMPOUND_RANGE ?? 0
      )} | ${number(bucket.COURSE_UNRESOLVED_COMPOUND_RANGE ?? 0)} | ${number(noWord)} |`
    );
  }
  lines.push(
    '',
    '## ۳. تغییر نسبت به نگاشت قبلی',
    '',
    `- سؤال‌هایی که بازهٔ Word برایشان پیدا شد: **${number(rangeCovered.length)}**`,
    `- سؤال‌هایی که درسشان با تصمیم Word تغییر کرد: **${number(overrides.length)}**`,
    `- سؤال‌هایی که درس قبلی‌شان تأیید شد: **${number(resolved.length - overrides.length)}**`,
    '',
    'نمونهٔ تغییرها (حداکثر ۲۵ ردیف):',
    '',
    '| سؤال | درس قبلی | درس Word | دفترچه |',
    '|---|---|---|---|'
  );
  for (const record of overrides.slice(0, 25)) {
    lines.push(
      `| \`${record.questionId}\` | ${record.previousCourseSectionId ?? '—'} | ${record.courseSectionId} | ${record.examIdentity.bookletControlCode ?? '—'} |`
    );
  }
  lines.push('');
  fs.writeFileSync(path.join(DOCS_DIR, 'AUTO_ADJUDICATION_REPORT_FA.md'), `${lines.join('\n').trimEnd()}\n`, 'utf8');

  console.log(
    `adjudication written | candidates: ${examRecords.length} | resolved: ${resolved.length} | rangeCovered: ${rangeCovered.length} | overrides: ${overrides.length} | ${JSON.stringify(byOutcome)}`
  );
}

main();
