// Deterministic knowledge-map builder.
// Builds the canonical lesson catalog, places every canonical exam question in its
// exam collection and lesson with an auditable status, and rewrites per-exam manifests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { extractDocxBodySections } from './docx-sections.mjs';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const MAP_DIR = path.join(ROOT, 'content/exam-map');
const GENERATED_AT = '2026-12-20';

// Only git-tracked files are valid source records. Local gitignored files (for
// example the root `pdf/` Markdown archive) must never change committed output.
const getTrackedFiles = () =>
  new Set(
    execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files', '-z'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    })
      .split('\0')
      .filter(Boolean)
      .map((item) => item.replace(/\\/g, '/')),
  );
const TRACKED_FILES = getTrackedFiles();

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const readJson = (rel) => JSON.parse(read(rel));
const write = (rel, data) => {
  const file = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
};
const numberFa = (value) => value.toLocaleString('fa-IR');

const EXAM_KEYS = {
  'sanjesh/bachelor/sarasi-1404': 'sarasi1404',
  'sanjesh/bachelor/daneshjo-moallem-1404': 'daneshjo-moallem1404',
  'sanjesh/master/1142-management': 'master1142',
  'sanjesh/doctorate/2107-management-legacy': 'phd2107',
  'sanjesh/doctorate/english-general': 'phdEnglish',
  'sanjesh/doctorate/2162-management': 'phd2162',
  'sanjesh/doctorate/2169-entrepreneurship-tech': 'phd2169',
  'sanjesh/doctorate/2170-tourism': 'phd2170',
  'sanjeshp/master-medical': 'master-medical1405',
  'sanjeshp/phd-medical': 'phd-medical1405',
};

const COLLECTION_BY_LEVEL_SET = new Map([
  ['master|1142', 'collection.master.1142'],
  ['doctorate|2107', 'collection.phd-msrt.2107'],
  ['doctorate|2162', 'collection.phd-msrt.2162'],
  ['doctorate|2169', 'collection.phd-msrt.2169'],
  ['doctorate|2170', 'collection.phd-msrt.2170'],
]);

const LEGACY_SECTION_LESSONS = [
  {
    key: 'publishing',
    id: 'lesson.master1142.legacy.publishing',
    titleFa: 'اصول و مبانی نشر',
    aliases: ['اصول و مبانی نشر'],
  },
  {
    key: 'governmental_accounting',
    id: 'lesson.master1142.legacy.governmental_accounting',
    titleFa: 'حسابداری دولتی',
    aliases: ['حسابداری دولتی'],
  },
];

const SECTION_ID_MAP = {
  'collection.master.1142': {
    english: 'lesson.master1142.english',
    islamic: 'lesson.master1142.islamic',
    math_stats: 'lesson.master1142.math_stats',
    management_theories: 'lesson.master1142.management_theories',
    economics: 'lesson.master1142.economics',
    public_finance: 'lesson.master1142.public_finance',
    human_resources: 'lesson.master1142.human_resources',
    operations_research: 'lesson.master1142.operations_research',
    financial_management: 'lesson.master1142.financial_management',
    production: 'lesson.master1142.production',
    marketing: 'lesson.master1142.marketing',
    investment_risk: 'lesson.master1142.investment_risk',
    entrepreneurship: 'lesson.master1142.entrepreneurship',
    accounting: 'lesson.master1142.accounting',
    transportation: 'lesson.master1142.transportation',
    business_transportation: 'lesson.master1142.business_transportation',
    publishing: 'lesson.master1142.legacy.publishing',
    governmental_accounting: 'lesson.master1142.legacy.governmental_accounting',
  },
  'collection.phd-msrt.2162': {
    english: 'lesson.phd2162.b1.c1',
  },
  'collection.phd-msrt.english-general': {
    grammar: 'lesson.phdEnglish.s1',
    vocabulary: 'lesson.phdEnglish.s2',
    reading_comprehension: 'lesson.phdEnglish.s3',
  },
};

function normFa(value) {
  return String(value ?? '')
    .replace(/[\u200c\u200e\u200f\u0640]/g, ' ')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[–—−]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripMetadataParens(value) {
  return normFa(
    normFa(value).replace(
      /\((?=[^)]*(?:کد\s*(?:کنترل|دفترچه)|س[ؤو]ال|س[ؤو]الات|دقیقه))[^)]*\)/g,
      ' '
    )
  );
}

const GENERIC_PARTS = new Set(['عمومی', 'تخصصی', 'پیشرفته', 'دروس تخصصی', 'مجموعه دروس تخصصی']);

function splitComponents(rawTitle) {
  let text = stripMetadataParens(rawTitle);
  text = text.replace(/^مجموعه\s*دروس\s*تخصصی\s*:?\s*/, '');
  if (text.startsWith('(')) text = text.slice(1);
  if (text.endsWith(')')) text = text.slice(0, -1);
  text = text.replace(/^-\s*/, '').trim();
  return text
    .split(/\s+-\s+/)
    .map((part) => stripMetadataParens(part).replace(/^-\s*/, '').trim())
    .filter((part) => part.length > 0 && !GENERIC_PARTS.has(part));
}

const MASTER_SUBJECT_ALIASES = {
  english: ['زبان عمومی و تخصصی', 'زبان انگلیسی'],
  operations_research: ['تحقیق در عملیات (بازرگانی و صنعتی)'],
  accounting: ['حسابداری (حسابداری مالی و حسابداری صنعتی)'],
  transportation: ['دانش حمل و نقل (دریایی، زمینی و هوایی)'],
};

const COMPONENT_ALIASES = {
  'زبان انگلیسی': ['زبان انگلیسی عمومی', 'زبان انگلیسی - عمومی', 'زبان عمومی و تخصصی'],
  'اصول و مبانی خط مشی گذاری در گردشگری': ['اصول و مبانی خط‌مشی‌گذاری در گردشگری'],
  'برنامه ریزی و توسعه و مدیریت گردشگری': ['برنامه ریزی توسعه و مدیریت گردشگری'],
  'تئوری های نوآوری': ['توری های نوآوری'],
};

const lessons = [];
const lessonIds = new Set();
const scopeMeta = [];

function addLesson(lesson) {
  if (lessonIds.has(lesson.id)) throw new Error(`duplicate lesson id: ${lesson.id}`);
  lessonIds.add(lesson.id);
  const aliases = [...new Set([lesson.titleFa, ...(lesson.aliases ?? [])].map(normFa).filter(Boolean))];
  lessons.push({ ...lesson, aliases });
}

function examFiles() {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name === 'exam.json') files.push(full);
    }
  };
  walk(path.join(MAP_DIR, 'exams'));
  return files.sort((a, b) => a.localeCompare(b));
}

const examDocs = examFiles().map((file) => {
  const relKey = path
    .relative(path.join(MAP_DIR, 'exams'), path.dirname(file))
    .split(path.sep)
    .join('/');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const key = EXAM_KEYS[relKey] ?? relKey.replace(/[^a-zA-Z0-9]+/g, '-');
  return {
    file,
    relFile: path.relative(ROOT, file).split(path.sep).join('/'),
    relKey,
    key,
    data,
  };
});

const collectionMetaById = new Map(
  examDocs
    .filter((doc) => String(doc.data.id).startsWith('collection.'))
    .map((doc) => [
      doc.data.id,
      {
        scopeId: doc.data.id,
        authorityId: doc.data.authorityId ?? null,
        familyId: doc.data.familyId ?? doc.data.id,
        levelId: doc.data.levelId ?? null,
        titleFa: doc.data.titleFa ?? doc.data.id,
        officialCode: doc.data.officialCode ?? null,
        bookletControlCodes: doc.data.bookletControlCodes ?? [],
      },
    ])
);

// Collections that declare booklet control codes but have no official set code
// (for example the independent general-English doctorate booklets) are resolved
// only from an explicit exam-map declaration, never by guessing a set code.
const COLLECTION_BY_LEVEL_CONTROL = new Map();
for (const doc of examDocs) {
  if (!String(doc.data.id).startsWith('collection.')) continue;
  const level = String(doc.data.levelId ?? '').replace(/^level\./, '');
  if (!level) continue;
  for (const control of doc.data.bookletControlCodes ?? []) {
    const key = `${level}|${control}`;
    const existing = COLLECTION_BY_LEVEL_CONTROL.get(key);
    if (existing && existing !== doc.data.id) {
      throw new Error(`booklet control code ${control} is declared by both ${existing} and ${doc.data.id}`);
    }
    COLLECTION_BY_LEVEL_CONTROL.set(key, doc.data.id);
  }
}

const ranges = readJson('content/exam-sources/exam-section-ranges.json');
const booklets = ranges.booklets || [];

// 1) Build the canonical lesson catalog from official exam-map structures.
for (const doc of examDocs) {
  const { data: exam, key } = doc;
  const scopeId = exam.id;
  const collectionId = String(exam.id).startsWith('collection.') ? exam.id : null;
  const familyId = exam.familyId || exam.id;
  const levelId = exam.levelId;
  const status = exam.status || 'official_verified';
  const evidenceIds = exam.evidenceIds || ['ev.exam-section-ranges-docx'];
  const base = {
    scopeId,
    collectionId,
    familyId,
    levelId,
    relKey: doc.relKey,
    examKey: key,
    examFile: doc.relFile,
    examId: exam.id,
    officialCode: exam.officialCode ?? null,
  };

  let count = 0;

  if (Array.isArray(exam.groups)) {
    for (const group of exam.groups) {
      const groupShort = String(group.id).split('.').pop();
      (group.subjects || []).forEach((subject, index) => {
        addLesson({
          ...base,
          id: `lesson.${key}.${groupShort}.s${index + 1}`,
          kind: 'subject',
          titleFa: subject.titleFa,
          aliases: [subject.note].filter(Boolean),
          parentId: group.id,
          officialMeta: {
            groupTitleFa: group.titleFa,
            groupKind: group.kind,
            officialNo: index + 1,
            coefficient: subject.coefficient ?? null,
          },
          status,
          evidenceIds,
        });
        count += 1;
      });
    }
  }

  if (Array.isArray(exam.components)) {
    exam.components.forEach((component, index) => {
      addLesson({
        ...base,
        id: `lesson.${key}.s${index + 1}`,
        kind: 'subject',
        titleFa: component.titleFa,
        aliases: component.aliases ?? [],
        topicGroupId: component.topicGroupId,
        sourceEntityId: component.id,
        parentId: exam.id,
        officialMeta: {
          officialNo: component.officialNo ?? index + 1,
          coefficient: component.coefficient ?? null,
        },
        status: component.status || status,
        evidenceIds: component.evidenceIds || evidenceIds,
      });
      count += 1;
    });
  }

  const hasBundleStructure =
    Array.isArray(exam.courseBundles) ||
    Array.isArray(exam.cycleData1406?.courseBundles) ||
    Boolean(exam.courseBundles1405);

  if (
    Array.isArray(exam.subjects) &&
    !hasBundleStructure &&
    Array.isArray(exam.cycleData1406?.subjects)
  ) {
    exam.subjects.forEach((subject, index) => {
      const localKey = String(subject.id).split('.').slice(2).join('.') || `s${index + 1}`;
      addLesson({
        ...base,
        id: `lesson.${key}.${localKey}`,
        kind: 'subject',
        titleFa: subject.titleFa,
        aliases: MASTER_SUBJECT_ALIASES[localKey] ?? [],
        sourceEntityId: subject.id,
        parentId: exam.id,
        officialMeta: {
          officialNo: subject.n || index + 1,
          questionCount: subject.questionCount ?? null,
        },
        status,
        evidenceIds,
      });
      count += 1;
    });
    // Legacy sections that appear in older booklets of this collection.
    for (const legacy of LEGACY_SECTION_LESSONS) {
      addLesson({
        ...base,
        id: legacy.id,
        kind: 'legacy',
        titleFa: legacy.titleFa,
        aliases: legacy.aliases,
        parentId: exam.id,
        officialMeta: {
          legacySectionKey: legacy.key,
          note: 'این درس فقط در دفترچه‌های قدیمی همین مجموعه دیده شده و با درس حسابداری فعلی ادغام نمی‌شود.',
        },
        status: 'legacy_booklet_section',
        evidenceIds: ['ev.master1142-repo-baseline', 'ev.exam-section-ranges-docx'],
      });
      count += 1;
    }
  }

  if (hasBundleStructure) {
    const officialBundles = Array.isArray(exam.cycleData1406?.courseBundles)
      ? exam.cycleData1406.courseBundles
      : exam.courseBundles || [];
    const historicalBundles = exam.courseBundles1405 || {};
    const bundleNumbers = [
      ...new Set([
        ...officialBundles.map((bundle) => String(bundle.officialNo)),
        ...Object.keys(historicalBundles),
      ]),
    ].sort((a, b) => Number(a) - Number(b));

    for (const officialNo of bundleNumbers) {
      const official = officialBundles.find((bundle) => String(bundle.officialNo) === officialNo);
      const historical = historicalBundles[officialNo];
      const components = [];
      const seen = new Set();
      const officialTitle = normFa(official?.titleFa || '');
      for (const title of official?.components || []) {
        const normalized = normFa(title);
        if (!normalized || seen.has(normalized)) continue;
        seen.add(normalized);
        components.push(title);
      }
      for (const title of Array.isArray(historical) ? historical : []) {
        const normalized = normFa(title);
        if (!normalized || seen.has(normalized)) continue;
        // The 1405 source stores the umbrella label as the only entry for bundle 2.
        // It is the bundle title, not a separate lesson; skip it when the 1406
        // bundle already lists its actual component courses.
        if ((official?.components?.length ?? 0) > 0 && normalized === officialTitle) continue;
        seen.add(normalized);
        components.push(title);
      }
      if (components.length === 0) continue;
      const bundleId = `lesson.${key}.bundle.${officialNo}`;
      const componentIds = components.map((_, index) => `lesson.${key}.b${officialNo}.c${index + 1}`);
      const bundleStatus = official?.status || status;
      const bundleEvidence = official?.evidenceIds || evidenceIds;
      const extraEvidence =
        historical && !official?.components?.every((title) => historical.some((h) => normFa(h) === normFa(title)))
          ? ['ev.phd1405-booklet-p24-25']
          : [];

      components.forEach((title, index) => {
        addLesson({
          ...base,
          id: componentIds[index],
          kind: 'component',
          titleFa: title,
          aliases: COMPONENT_ALIASES[normFa(title)] ?? [],
          parentLessonId: bundleId,
          officialMeta: {
            bundleOfficialNo: officialNo,
            componentIndex: index + 1,
          },
          status: bundleStatus,
          evidenceIds: extraEvidence.length && (historical || []).some((h) => normFa(h) === normFa(title))
            ? [...new Set([...bundleEvidence, ...extraEvidence])]
            : bundleEvidence,
        });
        count += 1;
      });

      const titleFa = official?.titleFa || `بستهٔ درسی ${officialNo}`;
      addLesson({
        ...base,
        id: bundleId,
        kind: 'bundle',
        titleFa,
        aliases: [components.join(' - '), components.join('، ')],
        componentLessonIds: componentIds,
        parentId: exam.id,
        officialMeta: {
          bundleOfficialNo: officialNo,
          components,
        },
        status: bundleStatus,
        evidenceIds: [...new Set([...bundleEvidence, ...(extraEvidence.length ? extraEvidence : [])])],
      });
      count += 1;
    }

    if (key === 'phd2162') {
      const aptitudeBundleId = 'lesson.phd2162.legacy.aptitude';
      const aptitudeParts = [
        { key: 'reading', titleFa: 'درک مطلب', aliases: ['درک مطلب'] },
        { key: 'quantitative', titleFa: 'استعداد کمی و ریاضیاتی', aliases: ['استعداد کمی و ریاضیاتی'] },
        { key: 'analytical', titleFa: 'توانایی تحلیلی', aliases: ['توانایی تحلیلی'] },
        { key: 'logical', titleFa: 'استعداد منطقی', aliases: ['استعداد منطقی', 'الف: استعداد منطقی'] },
      ];
      const aptitudeComponentIds = aptitudeParts.map(
        (part) => `lesson.phd2162.legacy.aptitude.${part.key}`
      );
      aptitudeParts.forEach((part, index) => {
        addLesson({
          ...base,
          id: aptitudeComponentIds[index],
          kind: 'component',
          titleFa: part.titleFa,
          aliases: part.aliases,
          parentLessonId: aptitudeBundleId,
          officialMeta: {
            note: 'بخش رسمی دفترچهٔ استعداد تحصیلی ۱۴۰۳ و ۱۴۰۴؛ از آزمون ۱۴۰۵ از مواد امتحانی حذف شده است.',
          },
          status: 'historical_booklet_section',
          evidenceIds: ['ev.exam-section-ranges-docx', 'ev.phd1405-booklet-p24-25'],
        });
        count += 1;
      });
      addLesson({
        ...base,
        id: aptitudeBundleId,
        kind: 'bundle',
        titleFa: 'استعداد تحصیلی (حذف‌شده از ۱۴۰۵)',
        aliases: ['استعداد تحصیلی'],
        componentLessonIds: aptitudeComponentIds,
        parentId: exam.id,
        officialMeta: {
          note: 'بخش‌های دفترچهٔ استعداد تحصیلی ۱۴۰۳ و ۱۴۰۴؛ از آزمون ۱۴۰۵ از مواد امتحانی حذف شده است.',
        },
        status: 'historical_booklet_section',
        evidenceIds: ['ev.exam-section-ranges-docx', 'ev.phd1405-booklet-p24-25'],
      });
      count += 1;
    }
  }

  if (Array.isArray(exam.examFields)) {
    for (const field of exam.examFields) {
      (field.subjects || []).forEach((subject, index) => {
        const row = field.officialRowNumber ?? String(field.id).split('.').pop();
        addLesson({
          ...base,
          id: `lesson.${key}.f${row}.s${index + 1}`,
          kind: 'subject',
          titleFa: subject.titleFa,
          sourceEntityId: subject.id,
          parentId: field.id,
          officialMeta: {
            fieldTitleFa: field.titleFa,
            officialRowNumber: field.officialRowNumber ?? null,
            officialNo: subject.officialNo ?? index + 1,
            coefficient: subject.coefficient ?? null,
          },
          status: subject.status || status,
          evidenceIds: subject.evidenceIds || evidenceIds,
        });
        count += 1;
      });
    }
  }

  scopeMeta.push({
    ...base,
    titleFa: exam.titleFa || exam.familyId || exam.id,
    cycleFa: exam.cycleFa ?? exam.baselineCycle ?? null,
    lessonCount: count,
  });
}

// Booklet-derived lessons for historical collections without a structured exam file.
const derivedBookletSets = ['2169'];
for (const setCode of derivedBookletSets) {
  const sections = booklets
    .filter((booklet) => String(booklet.examSetCode) === setCode)
    .flatMap((booklet) => booklet.sections || []);
  const components = new Map();
  for (const section of sections) {
    const raw = section.sectionTitleRaw || '';
    let parts = splitComponents(raw);
    if (parts.length === 0) {
      const single = stripMetadataParens(raw);
      if (single) parts = [single];
    }
    for (const part of parts) {
      const normalized = stripMetadataParens(part);
      if (!normalized || components.has(normalized)) continue;
      components.set(normalized, part.trim());
    }
  }
  const sorted = [...components.entries()].sort((a, b) => a[0].localeCompare(b[0], 'fa'));
  sorted.forEach(([normalized, display], index) => {
    addLesson({
      scopeId: `collection.phd-msrt.${setCode}`,
      collectionId: `collection.phd-msrt.${setCode}`,
      familyId: 'family.phd-msrt',
      levelId: 'level.doctorate',
      examKey: `phd${setCode}`,
      examFile: examDocs.find((doc) => doc.relKey.endsWith(`${setCode}-entrepreneurship-tech`))?.relFile ?? null,
      examId: `collection.phd-msrt.${setCode}`,
      officialCode: setCode,
      id: `lesson.phd${setCode}.booklet.${index + 1}`,
      kind: 'booklet_derived',
      titleFa: display,
      aliases: [normalized],
      officialMeta: {
        derivedFromBookletSections: true,
        note: 'عنوان درس از سربرگ‌های بخش دفترچه‌های Word رسمی همان سال‌ها استخراج شده و ساختار رسمی جاری مجموعه در دسترس نیست.',
      },
      status: 'booklet_derived',
      evidenceIds: ['ev.exam-section-ranges-docx'],
    });
  });
  const existing = scopeMeta.find((scope) => scope.collectionId === `collection.phd-msrt.${setCode}`);
  if (existing) existing.lessonCount = lessons.filter((l) => l.collectionId === existing.collectionId).length;
}

// Editorial topic groups connect the same discipline across exams without merging
// official lesson identities. They are navigation links, not official NOET labels.
const TOPIC_RULES = [
  { id: 'topic.aptitude', titleFa: 'استعداد تحصیلی و هوش', re: /استعداد|هوش|درک مطلب|توانایی تحلیلی/ },
  { id: 'topic.english', titleFa: 'زبان انگلیسی', re: /انگلیسی|زبان عمومی|زبان تخصصی/ },
  { id: 'topic.languages', titleFa: 'زبان و ادبیات فارسی و عربی', re: /ادبیات فارسی|زبان عربی/ },
  { id: 'topic.islamic', titleFa: 'مدیریت اسلامی و تعلیم و تربیت', re: /اسلام|تعلیم و تربیت/ },
  { id: 'topic.tourism', titleFa: 'گردشگری', re: /گردشگری/ },
  { id: 'topic.it_knowledge', titleFa: 'فناوری اطلاعات و مدیریت دانش', re: /انفورماتیک|ساختمان داده|شبکه|سیستم.*اطلاعات|مدیریت دانش|تکنولوژی آموزشی/ },
  { id: 'topic.math_stats_research', titleFa: 'ریاضی، آمار و روش تحقیق', re: /ریاضی|آمار|روش تحقیق|اپیدمیولوژی/ },
  { id: 'topic.accounting', titleFa: 'حسابداری', re: /حسابداری/ },
  { id: 'topic.finance', titleFa: 'مدیریت مالی، سرمایه‌گذاری و ریسک', re: /مالی|سرمایه|ریسک|بازارها و نهادهای مالی|بورس/ },
  { id: 'topic.public_finance', titleFa: 'مالیه عمومی و بودجه', re: /مالیه|بودجه/ },
  { id: 'topic.economics', titleFa: 'اقتصاد', re: /اقتصاد/ },
  { id: 'topic.operations', titleFa: 'تحقیق در عملیات و مدیریت تولید', re: /تحقیق در عملیات|تولید|عملیات/ },
  { id: 'topic.marketing', titleFa: 'بازاریابی', re: /بازاریابی/ },
  { id: 'topic.entrepreneurship', titleFa: 'کارآفرینی و نوآوری', re: /کارآفرینی|نوآوری/ },
  { id: 'topic.hr', titleFa: 'مدیریت منابع انسانی', re: /منابع انسانی/ },
  { id: 'topic.transport', titleFa: 'حمل و نقل و بازرگانی', re: /حمل|بازرگانی/ },
  { id: 'topic.publishing', titleFa: 'نشر', re: /نشر/ },
  { id: 'topic.management', titleFa: 'مبانی سازمان و مدیریت', re: /مدیریت|سازمان|خط مشی|رفتار سازمانی/ },
  { id: 'topic.health_medical', titleFa: 'بهداشت، سلامت و آموزش پزشکی', re: /بهداشت|سلامت|پزشکی|توانبخشی|رفاه و تأمین اجتماعی|ایمنی/ },
  { id: 'topic.art', titleFa: 'هنر', re: /هنر|تجسمی|خلاقیت/ },
  { id: 'topic.social_sciences', titleFa: 'علوم اجتماعی و انسانی', re: /جامعه|اجتماعی|تاریخ|جغرافیا|فلسفه|منطق|روان/ },
  { id: 'topic.basic_sciences', titleFa: 'علوم پایه', re: /فیزیک|شیمی|زیست|زمین/ },
  { id: 'topic.mixed_bundles', titleFa: 'بسته‌های چنددرسی', re: /$^/ },
  { id: 'topic.other', titleFa: 'موضوع‌های دیگر', re: /$^/ },
];
const TOPIC_TITLE_BY_ID = new Map(TOPIC_RULES.map((rule) => [rule.id, rule.titleFa]));
const lessonDraftById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
for (const lesson of lessons) {
  let groupId =
    lesson.topicGroupId && TOPIC_TITLE_BY_ID.has(lesson.topicGroupId) ? lesson.topicGroupId : null;
  if (lesson.kind === 'bundle' && (lesson.componentLessonIds || []).length > 0) {
    groupId = null;
    const childGroups = new Set(
      lesson.componentLessonIds.map((id) => lessonDraftById.get(id)?.topicGroupId).filter(Boolean)
    );
    if (childGroups.size === 1) groupId = [...childGroups][0];
    else if (lesson.scopeId === 'collection.phd-msrt.2162' && lesson.id === 'lesson.phd2162.legacy.aptitude') groupId = 'topic.aptitude';
  }
  if (!groupId) {
    const title = normFa(lesson.titleFa);
    const rule = TOPIC_RULES.find((item) => item.re.test(title)) ?? TOPIC_RULES[TOPIC_RULES.length - 1];
    groupId = rule.id;
  }
  lesson.topicGroupId = groupId;
}
// Re-evaluate bundles after their components received their own group.
for (const lesson of lessons) {
  if (lesson.kind !== 'bundle' || (lesson.componentLessonIds || []).length === 0) continue;
  const childGroups = new Set(
    lesson.componentLessonIds.map((id) => lessonDraftById.get(id)?.topicGroupId).filter(Boolean)
  );
  if (childGroups.size > 0) {
    lesson.topicGroupId = childGroups.size === 1 ? [...childGroups][0] : 'topic.mixed_bundles';
  }
}
lessons.sort((a, b) => a.id.localeCompare(b.id));
scopeMeta.sort((a, b) => a.relKey.localeCompare(b.relKey));

const coverageGaps = readJson('content/exam-map/taxonomy/coverage-gaps.json');
const lessonSummary = {
  total: lessons.length,
  byKind: lessons.reduce((acc, lesson) => {
    acc[lesson.kind] = (acc[lesson.kind] ?? 0) + 1;
    return acc;
  }, {}),
  byStatus: lessons.reduce((acc, lesson) => {
    acc[lesson.status] = (acc[lesson.status] ?? 0) + 1;
    return acc;
  }, {}),
  byCollection: Object.fromEntries(
    scopeMeta
      .filter((scope) => scope.collectionId)
      .map((scope) => [
        scope.collectionId,
        {
          lessonCount: lessons.filter((lesson) => lesson.collectionId === scope.collectionId).length,
          examKey: scope.examKey,
          officialCode: scope.officialCode,
        },
      ])
  ),
};

write('content/exam-map/taxonomy/lessons.json', {
  schemaVersion: 'exam-map-lessons-v1',
  generatedAt: GENERATED_AT,
  note: 'هر درس با شناسهٔ پایدار و محدودهٔ آزمون/مجموعه تعریف شده است. عنوان مشترک دو آزمون به‌معنای یک درس مشترک نیست و هر درس فقط داخل مجموعهٔ خودش نگاشت می‌شود.',
  sources: [
    'content/exam-map/exams/**/exam.json',
    'content/exam-sources/exam-section-ranges.json',
    'content/exam-map/catalog/authorities.json',
    'content/exam-map/catalog/sources.json',
    'content/exam-map/taxonomy/coverage-gaps.json',
  ],
  summary: lessonSummary,
  familyCoverage: coverageGaps.families,
  scopes: scopeMeta,
  lessons,
});

// Subject groups and cross-exam lesson relations (navigation layer, not placement).
const topicGroups = TOPIC_RULES.map((rule) => ({
  id: rule.id,
  titleFa: rule.titleFa,
  lessonIds: lessons.filter((lesson) => lesson.topicGroupId === rule.id).map((lesson) => lesson.id),
})).filter((group) => group.lessonIds.length > 0);
const lessonByTitle = new Map();
for (const lesson of lessons) {
  if (!lessonByTitle.has(normFa(lesson.titleFa))) lessonByTitle.set(normFa(lesson.titleFa), []);
  lessonByTitle.get(normFa(lesson.titleFa)).push(lesson);
}
const subjectRelations = [];
for (const bundle of lessons.filter((lesson) => Array.isArray(lesson.componentLessonIds))) {
  for (const componentId of bundle.componentLessonIds) {
    subjectRelations.push({
      id: `rel.bundle.${bundle.id}.${componentId}`,
      type: 'bundle_contains_component',
      fromLessonId: bundle.id,
      toLessonId: componentId,
    });
  }
}
const legacyAccounting = 'lesson.master1142.legacy.governmental_accounting';
if (lessonIds.has(legacyAccounting) && lessonIds.has('lesson.master1142.accounting')) {
  subjectRelations.push({
    id: 'rel.legacy.master1142.governmental_accounting',
    type: 'legacy_parallel_to',
    fromLessonId: legacyAccounting,
    toLessonId: 'lesson.master1142.accounting',
    editorialNote: 'درس قدیمی حسابداری دولتی با حسابداری مالی و صنعتی ادغام نمی‌شود؛ این رابطه فقط برای ناوبری است.',
  });
}
for (const legacy of lessons.filter((lesson) => lesson.scopeId === 'collection.phd-msrt.2107')) {
  const matches = (lessonByTitle.get(normFa(legacy.titleFa)) || []).filter(
    (item) => item.scopeId === 'collection.phd-msrt.2162'
  );
  if (matches.length === 1) {
    subjectRelations.push({
      id: `rel.historical.2107.${legacy.id}.${matches[0].id}`,
      type: 'historical_title_parallel',
      fromLessonId: legacy.id,
      toLessonId: matches[0].id,
      editorialNote: 'عنوان دو درس یکسان است؛ این رابطه هم‌ارزی رسمی سرفصل یا مجازبودن داوطلب نیست.',
    });
  }
}
const subjectGroupsPayload = {
  schemaVersion: 'exam-map-subject-groups-v1',
  generatedAt: GENERATED_AT,
  note: 'گروه‌بندی موضوعی برای ناوبری و پیوند میان آزمون‌هاست، گروه رسمی سازمان سنجش نیست و در جای‌گذاری سؤال اثر ندارد.',
  summary: {
    groups: topicGroups.length,
    lessonsInGroups: topicGroups.reduce((sum, group) => sum + group.lessonIds.length, 0),
    relations: subjectRelations.length,
  },
  groups: topicGroups,
  relations: subjectRelations,
};
write('content/exam-map/taxonomy/subject-groups.json', subjectGroupsPayload);

// 2) Place every canonical exam question into its exact collection and lesson.
const registry = readJson('apps/worker/src/data/canonical-question-registry.json');
const records = registry.records || [];
const docxManifest = readJson('content/exam-sources/docx-manifest.json');

// Prefer official section headings inside canonical owner-Word booklets when they
// split a combined schedule-table range into finer subject ranges (for example
// the historical 2169/2170 booklets and early 2162 booklets).
const manifestDocByPath = new Map((docxManifest.documents || []).map((doc) => [doc.sourcePath, doc]));
const bookletByPathAndNo = new Map();
for (const booklet of booklets) {
  const key = `${booklet.sourcePath}|${booklet.bookletNumber}|${booklet.bookletControlCode}`;
  bookletByPathAndNo.set(key, booklet);
}
for (const doc of docxManifest.documents || []) {
  if (!['canonical', 'variant'].includes(doc.documentStatus)) continue;
  if (doc.sourceTier !== 'owner_word') continue;
  if ((doc.booklets || []).length !== 1) continue;
  const target = doc.booklets[0];
  const booklet = bookletByPathAndNo.get(`${doc.sourcePath}|${target.bookletNumber}|${target.bookletControlCode}`);
  if (!booklet) continue;
  const declared = booklet.declaredQuestionCount;
  if (!declared) continue;
  let bodySections = null;
  try {
    bodySections = extractDocxBodySections(path.join(ROOT, doc.sourcePath));
  } catch {
    bodySections = null;
  }
  if (!bodySections || bodySections.length === 0) continue;
  if (bodySections[bodySections.length - 1].questionEnd !== declared) continue;
  const existingCount = (booklet.sections || []).length;
  if (bodySections.length > existingCount) {
    booklet.sections = bodySections;
    booklet.sectionsSource = 'docx_body_heading';
    booklet.rangeExtraction = {
      method: 'docx_body_heading',
      sourcePath: doc.sourcePath,
      sourceSha256: doc.sourceSha256,
      sectionCount: bodySections.length,
    };
  }
}

const normalizeBooklet = (booklet) => {
  const sourcePath = booklet.sourcePath || '';
  return {
    ...booklet,
    set: booklet.examSetCode ? String(booklet.examSetCode) : null,
    control: booklet.bookletControlCode || null,
    tier: sourcePath.startsWith('konkor/') ? 'owner_word' : 'staging_extract',
  };
};
const normalizedBooklets = booklets.map(normalizeBooklet);
const bookletByExactKey = new Map();
const bookletByLooseKey = new Map();
for (const booklet of normalizedBooklets) {
  const exactKey = `${booklet.examLevel}|${booklet.set ?? 'null'}|${booklet.examYear}|${booklet.control ?? 'null'}`;
  if (!bookletByExactKey.has(exactKey)) bookletByExactKey.set(exactKey, []);
  bookletByExactKey.get(exactKey).push(booklet);
  const looseKey = `${booklet.examLevel}|${booklet.examYear}|${booklet.control ?? 'null'}`;
  if (!bookletByLooseKey.has(looseKey)) bookletByLooseKey.set(looseKey, []);
  bookletByLooseKey.get(looseKey).push(booklet);
}

const sectionSignature = (booklet) =>
  (booklet.sections || [])
    .map(
      (section) =>
        `${section.questionStart}-${section.questionEnd}:${section.sectionTitleRaw}:${section.courseSectionId ?? ''}`
    )
    .join('||');

function pickBooklet(candidates) {
  if (!candidates || candidates.length === 0) return { status: 'none' };
  const unique = [...new Map(candidates.map((booklet) => [booklet.examId, booklet])).values()];
  const owners = unique.filter((booklet) => booklet.tier === 'owner_word');
  const pool = owners.length > 0 ? owners : unique;
  if (pool.length === 1) return { status: 'ok', booklet: pool[0] };
  const signatures = new Set(pool.map(sectionSignature));
  if (signatures.size === 1) {
    const chosen = [...pool].sort((a, b) => String(a.sourcePath).localeCompare(String(b.sourcePath)))[0];
    return { status: 'ok', booklet: chosen, duplicateIdentical: true };
  }
  return {
    status: 'conflict',
    candidates: pool.map((booklet) => ({
      examId: booklet.examId,
      setCode: booklet.set,
      sourcePath: booklet.sourcePath,
    })),
  };
}

const lessonById = new Map(lessons.map((lesson) => [lesson.id, lesson]));
const lessonsByCollection = new Map();
for (const lesson of lessons) {
  if (!lesson.collectionId) continue;
  if (!lessonsByCollection.has(lesson.collectionId)) lessonsByCollection.set(lesson.collectionId, []);
  lessonsByCollection.get(lesson.collectionId).push(lesson);
}

const aliasIndexByCollection = new Map();
const bundleAliasByCollection = new Map();
const bundlesByCollection = new Map();
for (const [collectionId, list] of lessonsByCollection.entries()) {
  const aliasIndex = new Map();
  const bundleAlias = new Map();
  for (const lesson of list) {
    if (lesson.kind === 'bundle') {
      for (const alias of lesson.aliases || []) {
        if (!bundleAlias.has(alias)) bundleAlias.set(alias, []);
        bundleAlias.get(alias).push(lesson);
      }
      continue;
    }
    for (const alias of lesson.aliases || []) {
      if (!aliasIndex.has(alias)) aliasIndex.set(alias, new Set());
      aliasIndex.get(alias).add(lesson.id);
    }
  }
  aliasIndexByCollection.set(collectionId, aliasIndex);
  bundleAliasByCollection.set(collectionId, bundleAlias);
  bundlesByCollection.set(
    collectionId,
    list
      .filter((lesson) => lesson.kind === 'bundle')
      .map((bundle) => ({
        bundle,
        componentIds: bundle.componentLessonIds || [],
        componentNames: new Set(
          (bundle.componentLessonIds || [])
            .map((id) => lessonById.get(id))
            .filter(Boolean)
            .map((lesson) => normFa(lesson.titleFa))
        ),
      }))
  );
}

function expandBundle(bundle, method) {
  const componentIds = bundle.componentLessonIds || [];
  if (componentIds.length === 1) {
    return {
      placementStatus: 'single_lesson',
      primaryLessonId: componentIds[0],
      lessonIds: componentIds,
      bundleLessonId: bundle.id,
      matchMethod: method,
      unmatchedParts: [],
    };
  }
  return {
    placementStatus: 'multi_lesson_range',
    primaryLessonId: null,
    lessonIds: [...componentIds].sort(),
    bundleLessonId: bundle.id,
    matchMethod: method,
    unmatchedParts: [],
  };
}

function matchSection(section, collectionId) {
  const raw = section.sectionTitleRaw || '';
  const normalized = stripMetadataParens(raw);
  const aliasIndex = aliasIndexByCollection.get(collectionId) || new Map();
  const bundleAlias = bundleAliasByCollection.get(collectionId) || new Map();
  const bundles = bundlesByCollection.get(collectionId) || [];

  const bundleHit = bundleAlias.get(normalized);
  if (bundleHit && bundleHit.length === 1) return expandBundle(bundleHit[0], 'bundle_title');
  if (bundleHit && bundleHit.length > 1) {
    return {
      placementStatus: 'ambiguous_lesson_alias',
      primaryLessonId: null,
      lessonIds: [],
      bundleLessonId: null,
      matchMethod: 'bundle_title',
      unmatchedParts: [normalized],
    };
  }

  const exact = aliasIndex.get(normalized);
  if (exact && exact.size === 1) {
    const lessonId = [...exact][0];
    return {
      placementStatus: 'single_lesson',
      primaryLessonId: lessonId,
      lessonIds: [lessonId],
      bundleLessonId: null,
      matchMethod: 'title_exact',
      unmatchedParts: [],
    };
  }
  if (exact && exact.size > 1) {
    return {
      placementStatus: 'ambiguous_lesson_alias',
      primaryLessonId: null,
      lessonIds: [...exact].sort(),
      bundleLessonId: null,
      matchMethod: 'title_exact',
      unmatchedParts: [],
    };
  }

  let parts = splitComponents(raw);
  if (parts.length === 1) {
    const subParts = parts[0]
      .split(/[،,]/)
      .flatMap((segment) => segment.split(/\s+و\s+/))
      .map((part) => stripMetadataParens(part))
      .filter(Boolean);
    if (subParts.length > 1 && subParts.every((part) => aliasIndex.has(part) || bundleAlias.has(part))) {
      parts = subParts;
    }
  }
  if (parts.length > 0) {
    const normalizedParts = parts.map((part) => stripMetadataParens(part)).filter(Boolean);
    const partSet = new Set(normalizedParts);
    const matchingBundles = bundles.filter(
      (entry) =>
        entry.componentNames.size === partSet.size &&
        [...entry.componentNames].every((name) => partSet.has(name))
    );
    if (matchingBundles.length === 1) return expandBundle(matchingBundles[0].bundle, 'bundle_components');
    if (matchingBundles.length > 1) {
      const ids = [...new Set(matchingBundles.flatMap((entry) => entry.componentIds))].sort();
      return {
        placementStatus: ids.length > 1 ? 'multi_lesson_range' : 'single_lesson',
        primaryLessonId: ids.length === 1 ? ids[0] : null,
        lessonIds: ids,
        bundleLessonId: null,
        matchMethod: 'bundle_components',
        unmatchedParts: [],
      };
    }

    const mapped = new Set();
    const unmatched = [];
    for (const part of normalizedParts) {
      const candidates = aliasIndex.get(part);
      if (!candidates || candidates.size === 0) {
        unmatched.push(part);
        continue;
      }
      let chosen = [...candidates];
      if (chosen.length > 1) {
        const filtered = chosen.filter((lessonId) => {
          const lesson = lessonById.get(lessonId);
          const bundle = lesson?.parentLessonId ? lessonById.get(lesson.parentLessonId) : null;
          if (!bundle || !Array.isArray(bundle.componentLessonIds)) return false;
          const bundleNames = bundle.componentLessonIds
            .map((id) => lessonById.get(id))
            .filter(Boolean)
            .map((item) => normFa(item.titleFa));
          const overlap = bundleNames.filter((name) => partSet.has(name)).length;
          return overlap >= Math.min(2, bundleNames.length) || bundleNames.every((name) => partSet.has(name));
        });
        if (filtered.length > 0) chosen = filtered;
      }
      for (const lessonId of chosen) mapped.add(lessonId);
    }

    if (unmatched.length === 0 && mapped.size === 1) {
      return {
        placementStatus: 'single_lesson',
        primaryLessonId: [...mapped][0],
        lessonIds: [...mapped],
        bundleLessonId: null,
        matchMethod: 'compound_single',
        unmatchedParts: [],
      };
    }
    if (unmatched.length === 0 && mapped.size > 1) {
      return {
        placementStatus: 'multi_lesson_range',
        primaryLessonId: null,
        lessonIds: [...mapped].sort(),
        bundleLessonId: null,
        matchMethod: 'compound_multi',
        unmatchedParts: [],
      };
    }
    if (mapped.size > 0) {
      return {
        placementStatus: 'partial_lesson_range',
        primaryLessonId: null,
        lessonIds: [...mapped].sort(),
        bundleLessonId: null,
        matchMethod: 'compound_partial',
        unmatchedParts: unmatched,
      };
    }
  }

  const fallback = SECTION_ID_MAP[collectionId]?.[section.courseSectionId];
  if (fallback) {
    const lessonId = Array.isArray(fallback) ? fallback[0] : fallback;
    if (lessonById.has(lessonId) && lessonById.get(lessonId).collectionId === collectionId) {
      return {
        placementStatus: 'single_lesson',
        primaryLessonId: lessonId,
        lessonIds: [lessonId],
        bundleLessonId: null,
        matchMethod: 'section_id_fallback',
        unmatchedParts: [],
      };
    }
  }

  return {
    placementStatus: 'unmatched_section_title',
    primaryLessonId: null,
    lessonIds: [],
    bundleLessonId: null,
    matchMethod: 'none',
    unmatchedParts: parts.length > 0 ? parts.map(normFa) : [normalized],
  };
}

const provenanceOf = (record) => ({
  registrySourceKind: record.source?.kind ?? null,
  registrySourceGrade: record.source?.grade ?? null,
  registrySourceReference: record.source?.reference ?? null,
  registrySourceLocator: record.source?.locator ?? null,
  keyEvidence: record.keyEvidence ?? null,
  contentOrigin: record.contentOrigin ?? null,
  registryStatus: record.status ?? null,
});

const placementRecords = [];
for (const record of records) {
  if (!record.examLevel) continue;
  let level = record.examLevel;
  let setCode = record.examSetCode ? String(record.examSetCode) : null;
  let year = record.examYear ?? null;
  let control = record.bookletControlCode ?? record.bookletCode ?? null;
  let questionNumber = record.bookletQuestionNumber ?? null;
  let identitySource = 'registry_fields';

  const idMatch = String(record.questionId).match(/^q\.phd(\d{4})\.(\d{4})\.([^.]+)\.(\d+)$/);
  if (idMatch) {
    level = 'doctorate';
    setCode = idMatch[1];
    year = Number(idMatch[2]);
    control = idMatch[3];
    questionNumber = Number(idMatch[4]);
    identitySource = 'question_id_pattern';
  }
  const phdEngMatch = String(record.questionId).match(/^q\.phdeng\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/);
  if (phdEngMatch) {
    level = 'doctorate';
    setCode = null;
    year = Number(phdEngMatch[1]);
    control = phdEngMatch[2];
    questionNumber = Number(phdEngMatch[3]);
    identitySource = 'question_id_pattern';
  }

  if (!setCode && control && control !== 'UNKNOWN' && year !== null) {
    const loose = bookletByLooseKey.get(`${level}|${year}|${control}`) || [];
    const sets = [...new Set(loose.map((booklet) => booklet.set).filter(Boolean))];
    if (sets.length === 1) {
      setCode = sets[0];
      identitySource = 'booklet_range_unique';
    }
  }

  const base = {
    questionId: record.questionId,
    examLevel: level,
    examYear: year,
    examSetCode: setCode,
    bookletControlCode: control,
    bookletQuestionNumber: questionNumber,
    identitySource,
  };
  const provenance = provenanceOf(record);

  let collectionId = null;
  let collectionResolution = 'unresolved';
  let collectionReason = null;
  let editionCode = setCode;
  if (setCode) {
    collectionId = COLLECTION_BY_LEVEL_SET.get(`${level}|${setCode}`) ?? null;
    if (collectionId) {
      collectionResolution =
        identitySource === 'registry_fields'
          ? 'registry_set_code'
          : identitySource === 'question_id_pattern'
            ? 'question_id_set_code'
            : 'booklet_range_unique';
    } else {
      collectionReason = setCode === '2120' ? 'unknown_set_code_2120' : `unknown_set_code_${setCode}`;
    }
  } else {
    // A collection whose exam-map selector owns this exact questionId prefix or
    // whose exam-map explicitly declares this booklet control code: the collection
    // is known without inventing a set code, and the edition uses the collection's
    // internal officialCode.
    const prefixCollections = examDocs
      .filter(
        (doc) =>
          String(doc.data.id).startsWith('collection.') &&
          doc.data.questionBank?.registrySelector?.questionIdPrefix
      )
      .filter(
        (doc) =>
          doc.data.levelId === `level.${level}` &&
          String(record.questionId).startsWith(doc.data.questionBank.registrySelector.questionIdPrefix)
      );
    const prefixCollectionIds = new Set(prefixCollections.map((doc) => doc.data.id));
    const controlCollection =
      control && control !== 'UNKNOWN'
        ? COLLECTION_BY_LEVEL_CONTROL.get(`${level}|${control}`) ?? null
        : null;
    if (
      controlCollection &&
      (prefixCollections.length === 0 || prefixCollectionIds.has(controlCollection))
    ) {
      collectionId = controlCollection;
      editionCode = collectionMetaById.get(collectionId)?.officialCode ?? null;
      collectionResolution = 'booklet_control_code';
    } else if (prefixCollections.length === 1) {
      const matched = prefixCollections[0];
      collectionId = matched.data.id;
      editionCode = String(matched.data.officialCode);
      collectionResolution = 'collection_selector_prefix';
      identitySource = 'collection_selector_prefix';
    } else {
      collectionReason = control ? 'set_code_not_resolved' : 'booklet_identity_missing';
    }
  }

  if (!collectionId) {
    placementRecords.push({
      ...base,
      provenance,
      collectionId: null,
      collectionResolution,
      collectionReason,
      examEditionId: null,
      bookletId: null,
      rangeId: null,
      lessonIds: [],
      primaryLessonId: null,
      bundleLessonId: null,
      placementStatus: 'no_collection',
      matchMethod: 'none',
      unmatchedParts: [],
      path: {
        authorityId: null,
        levelId: `level.${level}`,
        familyId: null,
        scopeId: null,
        collectionId: null,
        examEditionId: null,
        bookletId: null,
        rangeId: null,
        lessonIds: [],
        primaryLessonId: null,
      },
    });
    continue;
  }

  const meta = collectionMetaById.get(collectionId) ?? {};
  const examEditionId = editionCode && year !== null ? `edition.${level}.${editionCode}.${year}` : null;
  const unresolvedLesson = (placementStatus, extra = {}) => ({
    ...base,
    provenance,
    collectionId,
    collectionResolution,
    collectionReason: null,
    examEditionId: extra.examEditionId ?? examEditionId,
    bookletId: extra.bookletId ?? null,
    rangeId: null,
    lessonIds: [],
    primaryLessonId: null,
    bundleLessonId: null,
    placementStatus,
    matchMethod: 'none',
    unmatchedParts: [],
    path: {
      authorityId: meta.authorityId ?? null,
      levelId: meta.levelId ?? `level.${level}`,
      familyId: meta.familyId ?? null,
      scopeId: meta.scopeId ?? collectionId,
      collectionId,
      examEditionId: extra.examEditionId ?? examEditionId,
      bookletId: extra.bookletId ?? null,
      rangeId: null,
      lessonIds: [],
      primaryLessonId: null,
    },
    ...extra,
  });

  if (!control || control === 'UNKNOWN' || year === null || questionNumber === null) {
    placementRecords.push(unresolvedLesson('no_booklet_evidence'));
    continue;
  }

  const exactKey = `${level}|${setCode}|${year}|${control}`;
  const picked = pickBooklet(bookletByExactKey.get(exactKey));
  if (picked.status === 'conflict') {
    placementRecords.push(
      unresolvedLesson('booklet_identity_conflict', {
        conflictCandidates: picked.candidates,
      })
    );
    continue;
  }
  if (picked.status === 'none') {
    placementRecords.push(unresolvedLesson('no_booklet_evidence'));
    continue;
  }

  const booklet = picked.booklet;
  const bookletId = `booklet.${level}.${editionCode}.${year}.${booklet.bookletNumber}.${control}`;
  const sections = booklet.sections || [];
  if (sections.length === 0) {
    placementRecords.push(
      unresolvedLesson('booklet_has_no_sections', { bookletId, examEditionId })
    );
    continue;
  }

  const matchingSections = sections.filter(
    (section) => questionNumber >= section.questionStart && questionNumber <= section.questionEnd
  );
  if (matchingSections.length === 0) {
    placementRecords.push(unresolvedLesson('no_section_for_question', { bookletId }));
    continue;
  }
  if (matchingSections.length > 1) {
    placementRecords.push(
      unresolvedLesson('overlapping_sections', {
        bookletId,
        overlappingSectionOrdinals: matchingSections.map((section) => section.sectionOrdinal),
      })
    );
    continue;
  }

  const section = matchingSections[0];
  const match = matchSection(section, collectionId);
  const rangeId = `${booklet.examId}#${section.sectionOrdinal}`;
  placementRecords.push({
    ...base,
    provenance,
    collectionId,
    collectionResolution,
    collectionReason: null,
    examEditionId,
    bookletId,
    rangeId,
    sectionOrdinal: section.sectionOrdinal,
    ...match,
    path: {
      authorityId: meta.authorityId ?? null,
      levelId: meta.levelId ?? `level.${level}`,
      familyId: meta.familyId ?? null,
      scopeId: meta.scopeId ?? collectionId,
      collectionId,
      examEditionId,
      bookletId,
      rangeId,
      lessonIds: match.lessonIds,
      primaryLessonId: match.primaryLessonId,
    },
  });
}

const countBy = (values) => {
  const map = {};
  for (const value of values) map[value] = (map[value] ?? 0) + 1;
  return map;
};
const countByStatus = (list) => countBy(list.map((row) => row.placementStatus));

const collectionIds = [
  ...new Set(placementRecords.map((row) => row.collectionId).filter(Boolean)),
].sort();
const byCollection = {};
for (const collectionId of collectionIds) {
  const rows = placementRecords.filter((row) => row.collectionId === collectionId);
  const primaryLessonCounts = {};
  const multiLessonCounts = {};
  for (const lesson of lessons.filter((item) => item.collectionId === collectionId)) {
    primaryLessonCounts[lesson.id] = 0;
    multiLessonCounts[lesson.id] = 0;
  }
  for (const row of rows) {
    if (row.primaryLessonId) {
      primaryLessonCounts[row.primaryLessonId] = (primaryLessonCounts[row.primaryLessonId] ?? 0) + 1;
    } else {
      for (const lessonId of row.lessonIds ?? []) {
        if (lessonId in multiLessonCounts) multiLessonCounts[lessonId] += 1;
      }
    }
  }
  const totalLessonCounts = {};
  for (const lessonId of Object.keys(primaryLessonCounts)) {
    totalLessonCounts[lessonId] = (primaryLessonCounts[lessonId] ?? 0) + (multiLessonCounts[lessonId] ?? 0);
  }
  byCollection[collectionId] = {
    total: rows.length,
    byStatus: countByStatus(rows),
    primaryLessonCounts,
    multiLessonCounts,
    totalLessonCounts,
  };
}
const unresolvedCollectionRecords = placementRecords.filter((row) => row.collectionId === null);

const placementPayload = {
  schemaVersion: 'exam-map-question-placement-v1',
  generatedAt: GENERATED_AT,
  policy:
    'هر سؤال آزمونی فقط از هویت کامل دفترچه (مقطع، کد مجموعه، سال، کد کنترل و شمارهٔ سؤال) به مجموعه و درس می‌رسد. بازهٔ چنددرسی به یک درس جعلی نسبت داده نمی‌شود؛ بازهٔ ناشناخته یا دفترچهٔ مبهم صریحاً فاقد نگاشت می‌ماند.',
  inputs: {
    registry: 'apps/worker/src/data/canonical-question-registry.json',
    ranges: 'content/exam-sources/exam-section-ranges.json',
    lessons: 'content/exam-map/taxonomy/lessons.json',
  },
  summary: {
    totalExamRecords: placementRecords.length,
    placedInKnownCollection: placementRecords.filter((row) => row.collectionId).length,
    unresolvedCollection: unresolvedCollectionRecords.length,
    byPlacementStatus: countByStatus(placementRecords),
    unresolvedCollectionReasons: countBy(
      unresolvedCollectionRecords.map((row) => row.collectionReason ?? 'unknown')
    ),
    byCollection,
  },
};

// 2b) Master catalog of every available exam edition, booklet, range and source file.
// Text sources are hashed and measured with normalized LF line endings so the
// committed catalog is identical on Windows (CRLF checkout) and Linux CI (LF).
const normalizeTextBuffer = (rel, buf) => {
  if (!/\.(txt|json|md|csv)$/i.test(rel)) return buf;
  if (!buf.includes(0x0d)) return buf;
  return Buffer.from(buf.toString('utf8').replace(/\r\n/g, '\n').replace(/\r/g, '\n'), 'utf8');
};
const readSourceBuffer = (rel) => {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return null;
  return normalizeTextBuffer(rel, fs.readFileSync(full));
};
const sha256File = (rel) => {
  const buf = readSourceBuffer(rel);
  return buf ? crypto.createHash('sha256').update(buf).digest('hex') : null;
};
const fileSize = (rel) => {
  const buf = readSourceBuffer(rel);
  return buf ? buf.length : null;
};
const sourceFiles = [];
for (const doc of docxManifest.documents || []) {
  const level = doc.examLevel || null;
  const setCode = doc.examSetCode ? String(doc.examSetCode) : null;
  const year = doc.examYear || null;
  let collectionId =
    level && setCode && year ? COLLECTION_BY_LEVEL_SET.get(`${level}|${setCode}`) ?? null : null;
  let editionCode = setCode;
  if (!collectionId && level && year && !setCode) {
    const controls = (doc.bookletControlCodes || []).filter((code) => code && code !== 'UNKNOWN');
    const matched = [
      ...new Set(
        controls
          .map((code) => COLLECTION_BY_LEVEL_CONTROL.get(`${level}|${code}`) ?? null)
          .filter(Boolean)
      ),
    ];
    if (matched.length === 1) {
      collectionId = matched[0];
      editionCode = collectionMetaById.get(collectionId)?.officialCode ?? null;
    }
  }
  const editionId =
    collectionId && year && editionCode ? `edition.${level}.${editionCode}.${year}` : null;
  let unresolvedReason = null;
  if (!editionId) {
    if (!level || !year) unresolvedReason = 'identity_missing_level_or_year';
    else if (!setCode) unresolvedReason = 'collection_code_missing';
    else if (!collectionId) unresolvedReason = `collection_not_in_map:${setCode}`;
  }
  sourceFiles.push({
    path: doc.sourcePath,
    format: 'docx',
    role: doc.sourceTier === 'owner_word' ? 'owner_word_booklet' : 'staging_ocr_extract',
    sha256: doc.sourceSha256,
    sizeBytes: doc.sourceFileSize,
    identity: { level, year, setCode, controls: doc.bookletControlCodes || [] },
    identityStatus: doc.documentStatus,
    editionId,
    unresolvedReason,
  });
}
const masterPdfDir = path.join(ROOT, 'konkor/master/ارشد مدیریت/pdf');
if (fs.existsSync(masterPdfDir)) {
  for (const name of fs.readdirSync(masterPdfDir).filter((item) => item.toLowerCase().endsWith('.pdf')).sort()) {
    const match = name.match(/^IT1142(\d+)\.pdf$/i);
    if (!match) continue;
    const rawYear = match[1];
    const year = rawYear.length <= 2 ? 1300 + Number(rawYear) : Number(rawYear);
    const rel = `konkor/master/ارشد مدیریت/pdf/${name}`;
    sourceFiles.push({
      path: rel,
      format: 'pdf',
      role: 'question_booklet_pdf',
      sha256: sha256File(rel),
      sizeBytes: fileSize(rel),
      identity: { level: 'master', year, setCode: '1142', controls: [] },
      identityStatus: 'filename_derived',
      editionId: `edition.master.1142.${year}`,
      unresolvedReason: null,
    });
  }
}
const extractedDir = path.join(ROOT, 'konkor/phd/extracted');
if (fs.existsSync(extractedDir)) {
  for (const name of fs.readdirSync(extractedDir).sort()) {
    if (!/\.(txt|json)$/i.test(name)) continue;
    const rel = `konkor/phd/extracted/${name}`;
    sourceFiles.push({
      path: rel,
      format: path.extname(name).slice(1).toLowerCase(),
      role: /\.json$/i.test(name) ? 'processed_extraction' : 'extracted_text',
      sha256: sha256File(rel),
      sizeBytes: fileSize(rel),
      identity: { level: 'doctorate', year: null, setCode: null, controls: [] },
      identityStatus: 'derived_no_independent_identity',
      editionId: null,
      unresolvedReason: 'derived_from_source_file_not_independent_identity',
    });
  }
}
const pdfMdDir = path.join(ROOT, 'pdf');
const toLatinDigitsSimple = (value) =>
  String(value ?? '').replace(/[۰-۹]/g, (ch) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(ch)));
if (fs.existsSync(pdfMdDir)) {
  for (const name of fs.readdirSync(pdfMdDir).filter((item) => item.endsWith('.md') && item !== '_CONVERSION_REPORT.md').sort()) {
    const rel = `pdf/${name}`;
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const front = content.split('---')[1] || '';
    const metaType = (front.match(/^document_type:\s*(.+)$/m) || [])[1]?.trim() ?? null;
    const metaYear = (front.match(/^exam_year:\s*(.+)$/m) || [])[1]?.trim() ?? null;
    const metaSet = (front.match(/^exam_set_code:\s*(.+)$/m) || [])[1]?.trim() ?? null;
    const latinName = toLatinDigitsSimple(name);
    const yearMatch = latinName.match(/(?:^|\D)(13\d{2}|14\d{2})(?:\D|$)/);
    const year = metaYear && metaYear !== 'null' ? Number(metaYear) : yearMatch ? Number(yearMatch[1]) : null;
    const isAnswerKey = metaType === 'answer_key' || /^جواب/.test(name);
    // The root pdf/ folder is the converted archive of master 1142 management
    // papers and keys; frontmatter years were often left unknown by conversion.
    const setCode = metaSet && metaSet !== 'null' ? metaSet : /مدیریت|modiriat|1142|جواب|دفترچه|دانلود/i.test(name) ? '1142' : null;
    const editionId = year && setCode === '1142' ? `edition.master.1142.${year}` : null;
    sourceFiles.push({
      path: rel,
      format: 'md',
      role: isAnswerKey ? 'answer_key_markdown' : metaType === 'exam_paper' ? 'exam_paper_markdown' : 'pdf_text_markdown',
      sha256: sha256File(rel),
      sizeBytes: fileSize(rel),
      identity: { level: 'master', year, setCode, controls: [] },
      identityStatus: metaYear && metaYear !== 'null' ? 'frontmatter_metadata' : year ? 'filename_derived' : 'identity_missing_year',
      editionId,
      unresolvedReason: editionId ? null : year ? 'collection_not_resolved' : 'identity_missing_year',
    });
  }
}
sourceFiles.sort((a, b) => a.path.localeCompare(b.path));
const trackedSourceFiles = sourceFiles.filter((file) => TRACKED_FILES.has(file.path));
sourceFiles.length = 0;
sourceFiles.push(...trackedSourceFiles);

const resolveBookletCollection = (booklet) => {
  if (!booklet.examLevel || !booklet.examYear) return null;
  if (booklet.set) {
    const collectionId = COLLECTION_BY_LEVEL_SET.get(`${booklet.examLevel}|${booklet.set}`) ?? null;
    return collectionId ? { collectionId, editionCode: booklet.set } : null;
  }
  if (!booklet.control || booklet.control === 'UNKNOWN') return null;
  const collectionId = COLLECTION_BY_LEVEL_CONTROL.get(`${booklet.examLevel}|${booklet.control}`) ?? null;
  if (!collectionId) return null;
  const editionCode = collectionMetaById.get(collectionId)?.officialCode ?? null;
  return editionCode ? { collectionId, editionCode } : null;
};

const editionGroups = new Map();
for (const booklet of normalizedBooklets) {
  const resolved = resolveBookletCollection(booklet);
  if (!resolved) continue;
  const editionId = `edition.${booklet.examLevel}.${resolved.editionCode}.${booklet.examYear}`;
  if (!editionGroups.has(editionId)) {
    editionGroups.set(editionId, {
      editionId,
      level: booklet.examLevel,
      setCode: resolved.editionCode,
      year: booklet.examYear,
      collectionId: resolved.collectionId,
      booklets: [],
    });
  }
  editionGroups.get(editionId).booklets.push(booklet);
}
const editions = [];
const placedByEdition = new Map();
for (const placement of placementRecords) {
  if (!placement.examEditionId) continue;
  if (!placedByEdition.has(placement.examEditionId)) placedByEdition.set(placement.examEditionId, []);
  placedByEdition.get(placement.examEditionId).push(placement);
}
for (const group of [...editionGroups.values()].sort((a, b) => a.editionId.localeCompare(b.editionId))) {
  const meta = collectionMetaById.get(group.collectionId) ?? {};
  const owners = group.booklets.filter((booklet) => booklet.tier === 'owner_word');
  const bookletsForRanges = owners.length > 0 ? owners : [];
  const booklets = bookletsForRanges
    .slice()
    .sort((a, b) => a.bookletNumber - b.bookletNumber || String(a.control).localeCompare(String(b.control)))
    .map((booklet) => {
      const ranges = (booklet.sections || []).map((section) => {
        const match = matchSection(section, group.collectionId);
        return {
          rangeId: `${booklet.examId}#${section.sectionOrdinal}`,
          sectionOrdinal: section.sectionOrdinal,
          questionStart: section.questionStart,
          questionEnd: section.questionEnd,
          rawTitle: section.sectionTitleRaw,
          lessonIds: match.lessonIds,
          primaryLessonId: match.primaryLessonId,
          bundleLessonId: match.bundleLessonId,
          placementStatus: match.placementStatus,
          matchMethod: match.matchMethod,
          unmatchedParts: match.unmatchedParts,
          evidenceKind: section.evidenceKind ?? null,
          confidence: section.confidence ?? null,
          rangeSource: booklet.sectionsSource || 'none',
        };
      });
      return {
        bookletId: `booklet.${group.level}.${group.setCode}.${group.year}.${booklet.bookletNumber}.${booklet.control}`,
        bookletNumber: booklet.bookletNumber,
        bookletControlCode: booklet.control,
        declaredQuestionCount: booklet.declaredQuestionCount ?? null,
        rangeSource: booklet.sectionsSource || 'none',
        sourcePath: booklet.sourcePath,
        sourceSha256: booklet.sourceSha256 ?? null,
        questionRangeCount: ranges.length,
        ranges,
      };
    });
  const editionPlacements = placedByEdition.get(group.editionId) || [];
  const byStatus = countBy(editionPlacements.map((row) => row.placementStatus));
  const rangeCount = booklets.reduce((sum, booklet) => sum + booklet.ranges.length, 0);
  const editionSources = sourceFiles.filter((file) => file.editionId === group.editionId);
  const state = bookletsForRanges.length > 0
    ? (rangeCount > 0 ? 'ranged_from_owner_word' : 'owner_source_no_ranges')
    : editionSources.some((file) => file.role === 'staging_ocr_extract')
      ? 'staging_sources_only'
      : 'source_files_only';
  editions.push({
    id: group.editionId,
    authorityId: meta.authorityId ?? null,
    levelId: meta.levelId ?? `level.${group.level}`,
    familyId: meta.familyId ?? null,
    collectionId: group.collectionId,
    scopeId: meta.scopeId ?? group.collectionId,
    officialCode: group.setCode,
    examYear: group.year,
    titleFa: `${meta.titleFa ?? group.collectionId} — سال ${group.year}`,
    status: state,
    booklets,
    sourceFiles: editionSources.map((file) => file.path),
    questionCoverage: {
      total: editionPlacements.length,
      byPlacementStatus: byStatus,
      linkedToRange: editionPlacements.filter((row) => row.rangeId).length,
      coverageStatus:
        rangeCount === 0
          ? editionPlacements.length > 0 ? 'questions_without_ranges' : 'no_ranges_no_questions'
          : editionPlacements.length > 0 ? 'ranges_and_questions' : 'ranges_only_no_questions',
    },
  });
}
const availableEditionIds = new Set(editions.map((edition) => edition.id));
for (const file of sourceFiles) {
  if (file.editionId && !availableEditionIds.has(file.editionId)) {
    file.unresolvedReason = 'edition_not_present_in_source_ranges';
    file.editionId = null;
  }
}
const editionSummary = {
  editions: editions.length,
  rangedEditions: editions.filter((edition) => edition.booklets.some((booklet) => booklet.questionRangeCount > 0)).length,
  editionsWithQuestions: editions.filter((edition) => edition.questionCoverage.total > 0).length,
  totalBooklets: editions.reduce((sum, edition) => sum + edition.booklets.length, 0),
  totalRanges: editions.reduce((sum, edition) => sum + edition.booklets.reduce((s, booklet) => s + booklet.questionRangeCount, 0), 0),
  sourceFiles: sourceFiles.length,
  attachedSourceFiles: sourceFiles.filter((file) => file.editionId).length,
  unresolvedSourceFiles: sourceFiles.filter((file) => !file.editionId).length,
  sourceFilesByFormat: countBy(sourceFiles.map((file) => file.format)),
  sourceFilesByRole: countBy(sourceFiles.map((file) => file.role)),
  canonicalQuestionsLinkedToEdition: placementRecords.filter((row) => row.examEditionId).length,
};
const scopeSummary = examDocs.map((doc) => {
  const exam = doc.data;
  const scopeId = exam.id;
  const scopeEditions = editions.filter((edition) => edition.scopeId === scopeId || edition.collectionId === scopeId);
  return {
    scopeId,
    examKey: doc.key,
    examFile: doc.relFile,
    authorityId: exam.authorityId ?? null,
    levelId: exam.levelId ?? null,
    familyId: exam.familyId ?? exam.id,
    officialCode: exam.officialCode ?? null,
    titleFa: exam.titleFa ?? exam.id,
    kind: String(scopeId).startsWith('collection.') ? 'collection' : 'exam',
    lessonCount: lessons.filter((lesson) => lesson.scopeId === scopeId).length,
    editionCount: scopeEditions.length,
    rangedEditionCount: scopeEditions.filter((edition) => edition.booklets.some((booklet) => booklet.questionRangeCount > 0)).length,
    questionCount: placementRecords.filter((row) => row.collectionId === scopeId).length,
    sourceCoverage: scopeEditions.length > 0 ? 'has_source_editions' : 'no_exam_source_file',
  };
});
const examEditionsPayload = {
  schemaVersion: 'exam-map-exam-editions-v1',
  generatedAt: GENERATED_AT,
  note: 'کاتالوگ همهٔ دفترچه‌ها و فایل‌های منبع موجود است. هر ویرایش آزمون از سال، مقطع و کد مجموعه ساخته می‌شود؛ هر کتابچه بازهٔ رسمی درس‌ها را دارد. فایل‌های بدون هویت کامل در فهرست منبع با دلیل باز می‌مانند و حدس نمی‌شوند.',
  summary: {
    ...editionSummary,
    scopes: scopeSummary.length,
    scopesWithSourceEditions: scopeSummary.filter((scope) => scope.editionCount > 0).length,
    scopesWithoutExamSourceFile: scopeSummary.filter((scope) => scope.editionCount === 0).length,
  },
  scopes: scopeSummary,
  editions,
  sourceFiles,
};
write('content/exam-map/taxonomy/exam-editions.json', examEditionsPayload);

const placementHead = JSON.stringify(placementPayload, null, 2);
const headWithoutRecords = placementHead.slice(0, placementHead.lastIndexOf('}')).trimEnd();
const recordBlock = placementRecords.map((record) => `    ${JSON.stringify(record)}`).join(',\n');
const placementPath = path.join(ROOT, 'content/exam-map/taxonomy/question-placement.json');
fs.mkdirSync(path.dirname(placementPath), { recursive: true });
fs.writeFileSync(
  placementPath,
  `${headWithoutRecords},\n  "records": [\n${recordBlock}\n  ]\n}\n`,
  'utf8'
);

// 3) Rebuild per-exam question manifests with byLesson grouping.
function selectRows(selector, examId) {
  if (!selector || !selector.examLevel) throw new Error(`${examId}: missing examLevel selector`);
  let rows = records.filter((record) => record.examLevel === selector.examLevel);
  if (selector.examSetCode) rows = rows.filter((record) => String(record.examSetCode) === String(selector.examSetCode));
  if (selector.questionIdPrefix) rows = rows.filter((record) => record.questionId.startsWith(selector.questionIdPrefix));
  if (!selector.examSetCode && !selector.questionIdPrefix) {
    throw new Error(`${examId}: non-restrictive question selector`);
  }
  if (selector.examSetCode && selector.questionIdPrefix) {
    throw new Error(`${examId}: selector must use only one of examSetCode or questionIdPrefix`);
  }
  return rows;
}

const placementByQuestion = new Map(placementRecords.map((row) => [row.questionId, row]));

function buildQuestionManifest(doc) {
  const exam = doc.data;
  const selector = exam.questionBank?.registrySelector;
  if (!selector) return;
  const rows = selectRows(selector, exam.id);
  const byYear = {};
  const byLesson = {};
  const byMultipleLessons = {};
  const statusCounts = {};
  for (const row of rows) {
    const year = String(row.examYear == null ? '—' : row.examYear);
    if (!byYear[year]) byYear[year] = { count: 0, questionIds: [] };
    byYear[year].count += 1;
    byYear[year].questionIds.push(row.questionId);

    const placement = placementByQuestion.get(row.questionId);
    if (!placement) throw new Error(`${exam.id}: ${row.questionId} has no placement record`);
    if (placement.collectionId !== exam.id) {
      throw new Error(
        `${exam.id}: selector matched ${row.questionId} whose resolved collection is ${placement.collectionId ?? 'none'}`
      );
    }
    statusCounts[placement.placementStatus] = (statusCounts[placement.placementStatus] ?? 0) + 1;
    if (placement.primaryLessonId) {
      if (!byLesson[placement.primaryLessonId]) {
        byLesson[placement.primaryLessonId] = { count: 0, questionIds: [] };
      }
      byLesson[placement.primaryLessonId].count += 1;
      byLesson[placement.primaryLessonId].questionIds.push(row.questionId);
    } else if (placement.lessonIds?.length > 0) {
      for (const lessonId of placement.lessonIds) {
        if (!byMultipleLessons[lessonId]) byMultipleLessons[lessonId] = { count: 0, questionIds: [] };
        byMultipleLessons[lessonId].count += 1;
        byMultipleLessons[lessonId].questionIds.push(row.questionId);
      }
    }
  }
  for (const year of Object.keys(byYear)) byYear[year].questionIds.sort();
  for (const key of Object.keys(byLesson)) byLesson[key].questionIds.sort();
  for (const key of Object.keys(byMultipleLessons)) byMultipleLessons[key].questionIds.sort();

  const manifestFile = path.join(path.dirname(doc.file), exam.questionBank.manifest || 'question-manifest.json');
  fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
  fs.writeFileSync(
    manifestFile,
    `${JSON.stringify(
      {
        examId: exam.id,
        examTitleFa: exam.titleFa,
        sourceRegistry: 'apps/worker/src/data/canonical-question-registry.json',
        sourcePlacement: 'content/exam-map/taxonomy/question-placement.json',
        selector,
        mappingStatus: rows.length ? 'mapped' : 'no_canonical_questions_yet',
        note: 'شناسه‌های canonical فهرست می‌شوند؛ متن سؤال تکثیر نمی‌شود. نتیجه صفر به معنی نبود آزمون یا سؤال رسمی نیست.',
        total: rows.length,
        byYear,
        byLesson,
        byMultipleLessons,
        placementStatusCounts: statusCounts,
      },
      null,
      2
    )}\n`,
    'utf8'
  );
}
for (const doc of examDocs) buildQuestionManifest(doc);

// Flashcard manifest (canonical shared cards; unchanged semantics).
const flashcardsMain = read('src/data/flashcards.ts');
const flashcardsExpansion = read('src/data/flashcards-expansion.ts');
function idsFromArray(source, marker, endMarker) {
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`Flashcard array not found: ${marker}`);
  const begin = source.indexOf('[', start);
  const end = source.indexOf(endMarker, begin);
  if (end < 0) throw new Error(`Flashcard array end not found: ${endMarker}`);
  return Array.from(source.slice(begin, end).matchAll(/\bid:\s*['"]([^'"]+)['"]/g), (match) => match[1]);
}
const cardIds = idsFromArray(flashcardsMain, 'export const FLASHCARDS: Flashcard[] = [', '...FLASHCARD_EXPANSION').concat(
  idsFromArray(flashcardsExpansion, 'export const FLASHCARD_EXPANSION: Flashcard[] = [', '];')
);
if (new Set(cardIds).size !== cardIds.length) throw new Error('Duplicate canonical flashcard IDs');
write('content/exam-map/exams/sanjesh/master/1142-management/flashcard-manifest.json', {
  scope: 'shared_content_library',
  count: cardIds.length,
  mappingStatus: 'not_fully_exam_or_specialization_mapped',
  sources: ['src/data/flashcards.ts#FLASHCARDS', 'src/data/flashcards-expansion.ts#FLASHCARD_EXPANSION'],
  note: 'فقط اشیای واقعی دو آرایه کارت شمرده شده‌اند؛ شناسه‌های FLASHCARD_COURSES کارت نیستند. تا نگاشت هر کارت به مبحث و مسیر آزمونی تکمیل نشده، فهرست به همه گرایش‌ها تخصیص خودکار نمی‌یابد.',
  ids: cardIds.slice().sort(),
});

// 4) Human-readable Persian report for lesson coverage and question placement.
const reportLines = [
  '# پوشش درس‌ها و جای‌گذاری سؤال‌های کنکور',
  '',
  `**تاریخ:** ${GENERATED_AT} · **سازنده:** \`content/exam-map/scripts/build-knowledge-map.mjs\``,
  '',
  'این گزارش از فایل‌های ماشین‌خوان `content/exam-map/taxonomy/lessons.json`، `content/exam-map/taxonomy/question-placement.json`، `content/exam-map/taxonomy/exam-editions.json` و `content/exam-map/taxonomy/subject-groups.json` ساخته می‌شود. هیچ عنوان یا نگاشتی حدس زده نمی‌شود.',
  '',
  '## ۱. خلاصهٔ درس‌ها',
  '',
  '| شاخص | تعداد |',
  '|---|---:|',
  `| درس در کاتالوگ | ${numberFa(lessonSummary.total)} |`,
  `| بستهٔ درسی (گروه چند درس) | ${numberFa(lessonSummary.byKind.bundle ?? 0)} |`,
  `| مجموعه با کاتالوگ درس | ${numberFa(Object.keys(lessonSummary.byCollection).length)} |`,
  `| گروه موضوعی برای پیوند میان آزمون‌ها | ${numberFa(subjectGroupsPayload.summary.groups)} |`,
  `| ویرایش آزمون شناسایی‌شده | ${numberFa(editionSummary.editions)} |`,
  `| ویرایش دارای بازهٔ درس | ${numberFa(editionSummary.rangedEditions)} |`,
  `| بازهٔ درس در دفترچه‌ها | ${numberFa(editionSummary.totalRanges)} |`,
  `| فایل منبع شناسایی‌شده | ${numberFa(editionSummary.sourceFiles)} |`,
  `| فایل منبع متصل به ویرایش | ${numberFa(editionSummary.attachedSourceFiles)} |`,
  `| فایل منبع بدون هویت کامل | ${numberFa(editionSummary.unresolvedSourceFiles)} |`,
  `| سؤال آزمونی در رجیستری | ${numberFa(placementPayload.summary.totalExamRecords)} |`,
  `| سؤال با مجموعهٔ مشخص | ${numberFa(placementPayload.summary.placedInKnownCollection)} |`,
  `| سؤال با یک درس مشخص | ${numberFa(placementPayload.summary.byPlacementStatus.single_lesson ?? 0)} |`,
  `| سؤال در بازهٔ چنددرسی | ${numberFa(placementPayload.summary.byPlacementStatus.multi_lesson_range ?? 0)} |`,
  `| سؤال با نگاشت ناقص عنوان | ${numberFa(placementPayload.summary.byPlacementStatus.partial_lesson_range ?? 0)} |`,
  `| سؤال بدون مجموعهٔ شناخته‌شده | ${numberFa(placementPayload.summary.unresolvedCollection)} |`,
  '',
  '## ۲. کاتالوگ درس به تفکیک مجموعه',
  '',
  '| مجموعه | کد رسمی | تعداد درس | تعداد سؤال | یک درس | چند درس | بدون نگاشت درس |',
  '|---|---|---:|---:|---:|---:|---:|',
];
for (const scope of scopeMeta.filter((item) => item.collectionId)) {
  const bucket =
    placementPayload.summary.byCollection[scope.collectionId] ??
    { total: 0, byStatus: {}, totalLessonCounts: {} };
  const single = bucket.byStatus.single_lesson ?? 0;
  const multi = bucket.byStatus.multi_lesson_range ?? 0;
  const unresolvedLesson =
    (bucket.byStatus.partial_lesson_range ?? 0) +
    (bucket.byStatus.unmatched_section_title ?? 0) +
    (bucket.byStatus.ambiguous_lesson_alias ?? 0) +
    (bucket.byStatus.no_booklet_evidence ?? 0) +
    (bucket.byStatus.booklet_identity_conflict ?? 0) +
    (bucket.byStatus.booklet_has_no_sections ?? 0) +
    (bucket.byStatus.no_section_for_question ?? 0) +
    (bucket.byStatus.overlapping_sections ?? 0);
  reportLines.push(
    `| <bdi>${scope.collectionId}</bdi> | ${scope.officialCode ?? '—'} | ${numberFa(scope.lessonCount)} | ${numberFa(bucket.total)} | ${numberFa(single)} | ${numberFa(multi)} | ${numberFa(unresolvedLesson)} |`
  );
}
reportLines.push(
  '',
  '## ۳. توزیع وضعیت جای‌گذاری',
  '',
  '| وضعیت | معنا | تعداد |',
  '|---|---|---:|'
);
const statusMeaning = {
  single_lesson: 'یک درس مشخص از بازه یا عنوان رسمی',
  multi_lesson_range: 'بازهٔ رسمی چند درس را پوشش می‌دهد و سؤال به همهٔ آن درس‌ها وصل است',
  partial_lesson_range: 'بخشی از عنوان‌های بازه شناخته شد و بخشی ناشناخته ماند',
  ambiguous_lesson_alias: 'عنوان به بیش از یک درس در همان مجموعه می‌خورد',
  unmatched_section_title: 'عنوان بخش در کاتالوگ همان مجموعه نیست',
  no_section_for_question: 'شمارهٔ سؤال در هیچ بازهٔ دفترچه نیست',
  no_booklet_evidence: 'دفترچه یا شمارهٔ سؤال قابل بازیابی نیست',
  booklet_identity_conflict: 'چند دفترچه با همان هویت و بازه‌های متفاوت وجود دارد',
  booklet_has_no_sections: 'دفترچه در مخزن بازهٔ درس ندارد',
  overlapping_sections: 'دو بازهٔ هم‌پوشان در دفترچه',
  no_collection: 'مجموعهٔ آزمون در نقشه تعریف نشده یا هویت مجموعه معلوم نیست',
};
for (const [status, count] of Object.entries(placementPayload.summary.byPlacementStatus).sort((a, b) => b[1] - a[1])) {
  reportLines.push(`| <bdi>${status}</bdi> | ${statusMeaning[status] ?? '—'} | ${numberFa(count)} |`);
}

reportLines.push(
  '',
  '## ۴. درس‌های بدون سؤال و شکاف‌های مجموعه',
  '',
  'سؤال‌های بازهٔ چنددرسی در شمارش همهٔ درس‌های کاندید همان بازه شمرده می‌شوند. درس‌هایی که هیچ سؤالی در مانیفست ندارند به‌عنوان شکاف محتوا ثبت می‌شوند و حذف نمی‌شوند.',
  '',
  '| مجموعه | درس بدون سؤال |',
  '|---|---|'
);
for (const scope of scopeMeta.filter((item) => item.collectionId)) {
  const bucket = placementPayload.summary.byCollection[scope.collectionId];
  if (!bucket) continue;
  const empty = Object.entries(bucket.totalLessonCounts ?? {})
    .filter(([lessonId, count]) => count === 0 && lessonById.get(lessonId)?.kind !== 'bundle')
    .map(([lessonId]) => lessonById.get(lessonId)?.titleFa ?? lessonId);
  reportLines.push(
    `| <bdi>${scope.collectionId}</bdi> | ${empty.length ? empty.slice(0, 12).join('، ') + (empty.length > 12 ? ' و بیشتر' : '') : 'ندارد'} |`
  );
}

reportLines.push(
  '',
  '## ۵. ویرایش‌های آزمون و فایل‌های منبع',
  '',
  'هر ویرایش از مقطع، کد مجموعه و سال ساخته می‌شود. بازهٔ هر کتابچه از جدول رسمی یا سربرگ بخش دفترچهٔ Word مالک گرفته می‌شود. جزئیات هر بازه در `docs/exam-map/exam-ranges.md` و دادهٔ ماشین‌خوان در `content/exam-map/taxonomy/exam-editions.json` است.',
  '',
  '| شاخص | تعداد |',
  '|---|---:|',
  `| ویرایش رده‌بندی‌شده | ${numberFa(editionSummary.editions)} |`,
  `| ویرایش با بازهٔ درس | ${numberFa(editionSummary.rangedEditions)} |`,
  `| ویرایش با سؤال canonical | ${numberFa(editionSummary.editionsWithQuestions)} |`,
  `| دفترچه کاتالوگ‌شده | ${numberFa(editionSummary.totalBooklets)} |`,
  `| بازهٔ درس | ${numberFa(editionSummary.totalRanges)} |`,
  `| سؤال متصل به ویرایش | ${numberFa(editionSummary.canonicalQuestionsLinkedToEdition)} |`,
  '',
  '| قالب فایل منبع | تعداد |',
  '|---|---:|'
);
for (const [format, count] of Object.entries(editionSummary.sourceFilesByFormat).sort((a, b) => b[1] - a[1])) {
  reportLines.push(`| <bdi>${format}</bdi> | ${numberFa(count)} |`);
}
reportLines.push(
  '',
  '## ۶. شکاف خانواده‌های آزمون',
  '',
  '| خانواده | وضعیت پوشش | مورد باز |',
  '|---|---|---|'
);
for (const [familyId, gap] of Object.entries(coverageGaps.families)) {
  reportLines.push(
    `| <bdi>${familyId}</bdi> | <bdi>${gap.coverageStatus}</bdi> | ${(gap.unresolved || []).join('؛ ')} (${(gap.unresolvedItemIds || []).join('، ') || '—'}) |`
  );
}
reportLines.push(
  '',
  '## ۷. محدودیت نگاشت فصل و کتاب',
  '',
  'نگاشت فصل کتاب در مخزن فعلی فقط برای ۱۶ درس مجموعهٔ ۱۱۴۲ در `KONKOR_COURSE_SECTIONS` تعریف شده است. برای درس‌های سایر مجموعه‌ها و درس‌های قدیمی همین مجموعه، فصل و کتاب مصوب وجود ندارد و این گزارش آن‌ها را با وضعیت بدون نگاشت فصل نگه می‌دارد.',
  ''
);
fs.writeFileSync(path.join(ROOT, 'docs/exam-map/lesson-coverage.md'), `${reportLines.join('\n')}`, 'utf8');

// 5) Human-readable range map for every edition and booklet.
const rangeLines = [
  '# نقشهٔ بازهٔ سؤال‌ها در کنکورهای موجود',
  '',
  `**تاریخ:** ${GENERATED_AT} · **سازنده:** \`content/exam-map/scripts/build-knowledge-map.mjs\``,
  '',
  'این گزارش همهٔ ویرایش‌های موجود در فایل‌های منبع را نشان می‌دهد. هر ردیف می‌گوید از کدام شمارهٔ سؤال تا کدام شماره برای چه درسی است. بازه‌های چنددرسی به همهٔ درس‌های کاندید وصل شده‌اند و درس اصلی جعلی ندارند.',
  '',
  `جمع ویرایش‌ها: ${numberFa(editionSummary.editions)} · دفترچه‌ها: ${numberFa(editionSummary.totalBooklets)} · بازه‌ها: ${numberFa(editionSummary.totalRanges)}`,
  '',
];
const lessonTitle = (id) => lessonById.get(id)?.titleFa ?? id;
for (const edition of editions) {
  const rangeCount = edition.booklets.reduce((sum, booklet) => sum + booklet.ranges.length, 0);
  rangeLines.push(
    `## ${String(edition.titleFa).replace(/\s*—\s*سال\s*\d+\s*$/, '')}، سال ${numberFa(edition.examYear)}`,
    '',
    `- شناسهٔ ویرایش: \`${edition.id}\``,
    `- خانواده: \`${edition.familyId ?? '—'}\` · مجموعه: \`${edition.collectionId}\``,
    `- وضعیت پوشش: \`${edition.questionCoverage.coverageStatus}\` · سؤال canonical: ${numberFa(edition.questionCoverage.total)}`,
    `- تعداد دفترچه: ${numberFa(edition.booklets.length)} · تعداد بازه: ${numberFa(rangeCount)}`,
    ''
  );
  if (rangeCount === 0) {
    rangeLines.push('این ویرایش در فایل‌های مالک بازهٔ درس ندارد؛ بازه‌ها حدس زده نمی‌شوند.', '');
    continue;
  }
  for (const booklet of edition.booklets) {
    if (booklet.ranges.length === 0) {
      rangeLines.push(`- دفترچهٔ ${numberFa(booklet.bookletNumber)} با کد کنترل \`${booklet.bookletControlCode}\` بازهٔدرس ندارد.`);
      continue;
    }
    rangeLines.push(
      `### دفترچهٔ ${numberFa(booklet.bookletNumber)} — کد کنترل \`${booklet.bookletControlCode}\``,
      '',
      '| از سؤال | تا سؤال | عنوان رسمی بخش | درس(ها) | وضعیت نگاشت | روش استخراج |',
      '|---:|---:|---|---|---|---|'
    );
    for (const range of booklet.ranges) {
      const lessons = range.primaryLessonId
        ? lessonTitle(range.primaryLessonId)
        : range.lessonIds.map(lessonTitle).join('، ') || '—';
      rangeLines.push(
        `| ${numberFa(range.questionStart)} | ${numberFa(range.questionEnd)} | ${range.rawTitle.replace(/\|/g, '\\|')} | ${lessons.replace(/\|/g, '\\|')} | <bdi>${range.placementStatus}</bdi> | <bdi>${range.rangeSource}</bdi> |`
      );
    }
    rangeLines.push('');
  }
}
rangeLines.push(
  '## فایل‌های منبع بدون هویت کامل',
  '',
  'این فایل‌ها در کاتالوگ منبع مانده‌اند و به ویرایش قطعی وصل نشده‌اند. دلیل بازماندن آن‌ها ثبت شده و حدس زده نمی‌شود.',
  '',
  '| مسیر فایل | نقش | وضعیت هویت | دلیل بازماندن |',
  '|---|---|---|---|'
);
for (const file of sourceFiles.filter((item) => !item.editionId)) {
  rangeLines.push(
    `| \`${file.path}\` | <bdi>${file.role}</bdi> | <bdi>${file.identityStatus}</bdi> | <bdi>${file.unresolvedReason}</bdi> |`
  );
}
rangeLines.push('');
fs.writeFileSync(path.join(ROOT, 'docs/exam-map/exam-ranges.md'), `${rangeLines.join('\n')}`, 'utf8');

// 5) Runtime application catalog consumed by Mini App and Worker.
// This is a deterministic projection of the canonical taxonomy above; it adds no
// titles, placements or question metadata that are not already in the taxonomy.
const catalogMajors = readJson('data/catalog/majors.json').majors || [];
const catalogSubjects = readJson('data/catalog/subjects.json').subjects || [];

const FOUNDATION_SCOPE_BY_SCOPE = {
  'collection.phd-msrt.2107': 'collection.master.1142',
  'collection.phd-msrt.2162': 'collection.master.1142',
  'collection.phd-msrt.2169': 'collection.master.1142',
  'collection.phd-msrt.2170': 'collection.master.1142',
  'family.phd-medical': 'family.master-medical',
};

const SHORT_SCOPE_TITLES = {
  'collection.master.1142': 'کارشناسی ارشد مدیریت (۱۱۴۲)',
  'collection.phd-msrt.2162': 'دکتری مدیریت (۲۱۶۲)',
  'collection.phd-msrt.2170': 'دکتری گردشگری (۲۱۷۰)',
  'collection.phd-msrt.2169': 'دکتری کارآفرینی و فناوری (۲۱۶۹)',
  'collection.phd-msrt.2107': 'دکتری مدیریت تاریخی (۲۱۰۷)',
  'collection.phd-msrt.english-general': 'دکتری زبان عمومی (۱۳۹۸ تا ۱۴۰۱)',
  'family.master-medical': 'کارشناسی ارشد علوم پزشکی',
  'family.phd-medical': 'دکتری علوم پزشکی',
  'exam.sanjesh.sarasi.1404': 'کارشناسی سراسری ۱۴۰۴',
  'exam.sanjesh.daneshjo-moallem.1404': 'کارشناسی فرهنگیان ۱۴۰۴',
};

const SCOPE_DISPLAY_ORDER = [
  'collection.master.1142',
  'collection.phd-msrt.2162',
  'collection.phd-msrt.2170',
  'collection.phd-msrt.2169',
  'collection.phd-msrt.2107',
  'collection.phd-msrt.english-general',
  'family.master-medical',
  'family.phd-medical',
  'exam.sanjesh.sarasi.1404',
  'exam.sanjesh.daneshjo-moallem.1404',
];

const TRACK_SCOPE_MAP = {
  // Legacy onboarding IDs stay mapped for existing local profiles.
  phd_all: 'collection.phd-msrt.2162',
  bachelor_general: 'exam.sanjesh.sarasi.1404',
};
for (const major of catalogMajors) {
  const canonical = major.id === 'phd_management_all' ? 'phd_all' : major.id;
  let scopeId = null;
  if (major.levelId === 'doctorate') {
    if (major.id === 'phd_tourism_management' || String(major.examCode) === '2170') {
      scopeId = 'collection.phd-msrt.2170';
    } else {
      // Current official management doctorate collection; historical 2117 is not a separate collection.
      scopeId = 'collection.phd-msrt.2162';
    }
  } else if (major.levelId === 'master') {
    scopeId = 'collection.master.1142';
  } else if (major.levelId === 'bachelor') {
    scopeId = 'exam.sanjesh.sarasi.1404';
  }
  if (scopeId) TRACK_SCOPE_MAP[canonical] = scopeId;
  if (scopeId) TRACK_SCOPE_MAP[major.id] = scopeId;
}

const SUBJECT_TOPIC_MAP = {
  english: ['topic.english'],
  islamic: ['topic.islamic'],
  math_stats: ['topic.math_stats_research'],
  research_methodology: ['topic.math_stats_research'],
  management_theories: ['topic.management'],
  economics: ['topic.economics'],
  or_production: ['topic.operations'],
  marketing: ['topic.marketing'],
  financial_management: ['topic.finance', 'topic.accounting', 'topic.public_finance'],
  tourism_policy: ['topic.tourism'],
  tourism_planning_management: ['topic.tourism'],
};

const questionById = new Map((records || []).map((row) => [row.questionId, row]));
const lessonStats = {};
const statBuckets = new Map();
for (const lesson of lessons) {
  const bucket = {
    all: new Set(),
    direct: new Set(),
    multi: new Set(),
  };
  statBuckets.set(lesson.id, bucket);
  lessonStats[lesson.id] = {
    questionCount: 0,
    directQuestionCount: 0,
    multiRangeQuestionCount: 0,
    byYear: {},
    questionIds: [],
    directQuestionIds: [],
    multiRangeQuestionIds: [],
  };
}
const addMembership = (lessonId, questionId, kind) => {
  const bucket = statBuckets.get(lessonId);
  if (!bucket) return;
  bucket.all.add(questionId);
  if (kind === 'direct') bucket.direct.add(questionId);
  if (kind === 'multi') bucket.multi.add(questionId);
};
for (const placement of placementRecords) {
  if (placement.primaryLessonId) {
    addMembership(placement.primaryLessonId, placement.questionId, 'direct');
  }
  for (const lessonId of placement.lessonIds || []) {
    addMembership(lessonId, placement.questionId, placement.primaryLessonId ? 'direct' : 'multi');
  }
  if (placement.bundleLessonId) {
    addMembership(placement.bundleLessonId, placement.questionId, 'bundle');
  }
}
for (const lesson of lessons) {
  const bucket = statBuckets.get(lesson.id);
  const stats = lessonStats[lesson.id];
  stats.questionIds = [...bucket.all].sort();
  stats.directQuestionIds = [...bucket.direct].sort();
  stats.multiRangeQuestionIds = [...bucket.multi].sort();
  stats.questionCount = stats.questionIds.length;
  stats.directQuestionCount = stats.directQuestionIds.length;
  stats.multiRangeQuestionCount = stats.multiRangeQuestionIds.length;
  for (const questionId of stats.questionIds) {
    const registryRow = questionById.get(questionId);
    const year = registryRow?.examYear ?? null;
    if (year === null || year === undefined) continue;
    const key = String(year);
    stats.byYear[key] = (stats.byYear[key] ?? 0) + 1;
  }
}

const appScopes = scopeMeta
  .map((scope) => {
    const scopeId = scope.scopeId;
    const collectionId = scope.collectionId ?? null;
    const scopeEditions = editions.filter((edition) => edition.scopeId === scopeId);
    const scopePlacements = placementRecords.filter((row) => row.collectionId === scopeId);
    const placed = scopePlacements.filter(
      (row) => row.primaryLessonId || (row.lessonIds && row.lessonIds.length > 0) || row.bundleLessonId
    );
    const rangeCount = scopeEditions.reduce(
      (sum, edition) =>
        sum +
        (edition.booklets || []).reduce((inner, booklet) => inner + (booklet.ranges || []).length, 0),
      0
    );
    const years = [...new Set(scopeEditions.map((edition) => edition.examYear).filter(Boolean))].sort(
      (a, b) => a - b
    );
    const foundationScopeId = FOUNDATION_SCOPE_BY_SCOPE[scopeId] ?? null;
    return {
      id: scopeId,
      scopeId,
      collectionId,
      familyId: scope.familyId ?? null,
      levelId: scope.levelId ?? null,
      examKey: scope.examKey ?? null,
      officialCode: scope.officialCode ?? null,
      titleFa: scope.titleFa ?? scopeId,
      shortTitleFa: SHORT_SCOPE_TITLES[scopeId] ?? scope.titleFa ?? scopeId,
      cycleFa: scope.cycleFa ?? null,
      kind: collectionId ? 'collection' : 'exam',
      displayOrder: SCOPE_DISPLAY_ORDER.indexOf(scopeId) >= 0 ? SCOPE_DISPLAY_ORDER.indexOf(scopeId) : 99,
      lessonCount: lessons.filter((lesson) => lesson.scopeId === scopeId).length,
      lessonWithQuestionsCount: lessons.filter(
        (lesson) => lesson.scopeId === scopeId && lessonStats[lesson.id].questionCount > 0
      ).length,
      questionCount: scopePlacements.length,
      placedQuestionCount: placed.length,
      editionCount: scopeEditions.length,
      rangeCount,
      years,
      foundationScopeId,
      sourceCoverage: scopeEditions.length > 0 ? 'has_source_editions' : 'no_exam_source_file',
    };
  })
  .sort((a, b) => a.displayOrder - b.displayOrder || a.id.localeCompare(b.id));

const appLessons = lessons.map((lesson) => ({
  id: lesson.id,
  scopeId: lesson.scopeId,
  collectionId: lesson.collectionId ?? null,
  familyId: lesson.familyId ?? null,
  levelId: lesson.levelId ?? null,
  examKey: lesson.examKey ?? null,
  officialCode: lesson.officialCode ?? null,
  kind: lesson.kind,
  titleFa: lesson.titleFa,
  aliases: lesson.aliases ?? [],
  topicGroupId: lesson.topicGroupId ?? null,
  parentLessonId: lesson.parentLessonId ?? null,
  componentLessonIds: lesson.componentLessonIds ?? [],
  officialMeta: lesson.officialMeta ?? null,
  status: lesson.status,
}));

// Compact placement rows keep the runtime bundle small while retaining the exact
// collection, lesson and status of every canonical question. Field order is
// documented in the catalog's placementFields.
const PLACEMENT_FIELDS = [
  'scopeId',
  'examLevel',
  'examYear',
  'placementStatus',
  'primaryLessonId',
  'lessonIds',
  'bundleLessonId',
];
const appPlacements = {};
for (const placement of placementRecords) {
  appPlacements[placement.questionId] = [
    placement.collectionId ?? null,
    placement.examLevel ?? null,
    placement.examYear ?? null,
    placement.placementStatus,
    placement.primaryLessonId ?? null,
    placement.lessonIds ?? [],
    placement.bundleLessonId ?? null,
  ];
}

const topicById = new Map(topicGroups.map((group) => [group.id, group]));
const subjectLessons = {};
for (const subject of catalogSubjects) {
  const groupIds = new Set(SUBJECT_TOPIC_MAP[subject.id] ?? []);
  if (groupIds.size === 0) continue;
  const byScope = {};
  for (const lesson of lessons) {
    if (!groupIds.has(lesson.topicGroupId)) continue;
    const key = lesson.scopeId;
    if (!byScope[key]) byScope[key] = [];
    byScope[key].push(lesson.id);
  }
  for (const key of Object.keys(byScope)) byScope[key].sort();
  subjectLessons[subject.id] = byScope;
}
const scopeSubjectIds = {};
for (const scope of appScopes) {
  scopeSubjectIds[scope.id] = catalogSubjects
    .filter((subject) => (subjectLessons[subject.id]?.[scope.id] ?? []).length > 0)
    .map((subject) => subject.id);
}

const appFoundations = Object.fromEntries(
  Object.entries(FOUNDATION_SCOPE_BY_SCOPE)
    .filter(([scopeId, foundationScopeId]) => appScopes.some((scope) => scope.id === scopeId) && appScopes.some((scope) => scope.id === foundationScopeId))
    .map(([scopeId, foundationScopeId]) => [
      scopeId,
      {
        scopeId: foundationScopeId,
        relation: 'study_foundation',
        titleFa: 'مباحث پایهٔ کارشناسی ارشد برای مطالعهٔ دکتری',
        noteFa: 'این درس‌ها فقط برای مطالعه و مرور پیش‌نیاز نمایش داده می‌شوند و هویت رسمی آزمون دکتری را تغییر نمی‌دهند.',
      },
    ])
);

const appCatalog = {
  schemaVersion: 'exam-map-app-catalog-v1',
  generatedAt: GENERATED_AT,
  note: 'کاتالوگ اجرایی برنامه از روی نقشهٔ ملی آزمون ساخته می‌شود. جایگذاری سؤال‌ها، درس‌ها، موضوع‌ها و لایهٔ پایهٔ ارشد برای مطالعهٔ دکتری همگی مشتق مستقیم از تاکسونومی هستند و هیچ سؤال یا درسی حدس زده نمی‌شود.',
  sources: [
    'content/exam-map/taxonomy/lessons.json',
    'content/exam-map/taxonomy/question-placement.json',
    'content/exam-map/taxonomy/exam-editions.json',
    'content/exam-map/taxonomy/subject-groups.json',
    'data/catalog/majors.json',
    'data/catalog/subjects.json',
  ],
  placementFields: PLACEMENT_FIELDS,
  summary: {
    scopes: appScopes.length,
    collections: appScopes.filter((scope) => scope.collectionId).length,
    lessons: appLessons.length,
    topics: topicGroups.length,
    placements: placementRecords.length,
    placedInCollection: placementPayload.summary.placedInKnownCollection,
    placedInLesson: placementRecords.filter((row) => row.primaryLessonId || (row.lessonIds || []).length > 0 || row.bundleLessonId).length,
    lessonsWithQuestions: appLessons.filter((lesson) => lessonStats[lesson.id].questionCount > 0).length,
    foundations: Object.keys(appFoundations).length,
  },
  trackScopeMap: TRACK_SCOPE_MAP,
  foundations: appFoundations,
  scopes: appScopes,
  lessons: appLessons,
  topics: topicGroups.map((group) => ({
    id: group.id,
    titleFa: topicById.get(group.id)?.titleFa ?? group.id,
    lessonIds: [...group.lessonIds].sort(),
  })),
  subjectLessons,
  scopeSubjectIds,
  questionPlacements: appPlacements,
};
// Compact JSON: this file is imported by client and worker bundles.
fs.writeFileSync(
  path.join(ROOT, 'content/exam-map/taxonomy/app-catalog.json'),
  `${JSON.stringify(appCatalog)}\n`,
  'utf8'
);

console.log(
  `knowledge map written | lessons: ${lessons.length} | records: ${placementRecords.length} | placed: ${placementPayload.summary.placedInKnownCollection} | appCatalogScopes: ${appScopes.length} | foundations: ${Object.keys(appFoundations).length} | statuses: ${JSON.stringify(placementPayload.summary.byPlacementStatus)}`
);
