/**
 * رجیستری کنترل‌شدهٔ تاکسونومی درس، موضوع و مفهوم.
 *
 * این ابزار هیچ عنوان علمی از خودش نمی‌سازد؛ فقط هویت‌هایی را که در دادهٔ
 * مخزن وجود دارند به یک واژگان کنترل‌شده تبدیل می‌کند:
 *  - درس از بخش رسمی آزمون و هاب درس
 *  - موضوع از فصل کتاب
 *  - مفهوم از گرهٔ دانش
 *
 * وضعیت هر نود صادقانه است: درس و فصل داده‌دار «verified» نیستند مگر شاهدی
 * داشته باشند؛ مفهوم بدون تعریف مستقل «draft» می‌ماند.
 *
 * اجرا: node --import tsx scripts/content/build-course-taxonomy.mts
 */
import fs from 'node:fs';
import path from 'node:path';
import { KNOWLEDGE_NODES } from '../../src/data/konkorData';
import { KONKOR_COURSE_SECTIONS } from '../../src/data/yearlyKonkorExams';
import { SUBJECT_COURSE_DEFINITIONS, getCourseSectionForNode } from '../../src/data/subjectHubMeta';
import { REFERENCE_BOOKS_DATABASE } from '../../src/data/referenceBooksRepo';
import { BOOK_CHAPTERS } from '../../src/data/bookChaptersRepo';

type NodeKind = 'course' | 'topic' | 'concept';

interface TaxonomyNode {
  id: string;
  kind: NodeKind;
  canonicalTitle: string;
  aliases: string[];
  englishTerms: string[];
  definition: string;
  parentIds: string[];
  relatedIds: string[];
  scope: string[];
  sourceEvidenceIds: string[];
  status: 'draft' | 'verified' | 'deprecated';
  taxonomyVersion: string;
}

const TAXONOMY_VERSION = '2026.12.1';
const OUTPUT = 'docs/content-coverage/COURSE-TAXONOMY.json';
const PROGRAM_ID = 'program.master_management_1142';

const nodes: TaxonomyNode[] = [];
const evidenceIndex: Record<string, string> = {
  [PROGRAM_ID]: 'مدل رسمی آزمون ارشد مدیریت، کد ۱۱۴۲؛ بازه‌های بخش‌ها در `KONKOR_COURSE_SECTIONS`',
};

/** درس: از ۱۶ بخش رسمی آزمون. */
const sectionById = new Map(KONKOR_COURSE_SECTIONS.map((section) => [section.id, section]));
const definitionBySection = new Map(SUBJECT_COURSE_DEFINITIONS.map((course) => [course.id, course]));
const hubBySection = new Map<string, string>();
for (const node of KNOWLEDGE_NODES) {
  if (!node.id.endsWith('_hub')) continue;
  const section = getCourseSectionForNode(node);
  if (!section || section === 'unmapped') continue;
  if (!hubBySection.has(section)) hubBySection.set(section, node.id);
}

/** کتاب به بخش آزمون؛ همان قاعدهٔ سازندهٔ نگاشت. */
const sectionByBook = new Map<string, string>();
for (const book of REFERENCE_BOOKS_DATABASE) {
  if (!book.linkedNodeId) continue;
  const node = KNOWLEDGE_NODES.find((candidate) => candidate.id === book.linkedNodeId);
  if (!node) continue;
  const section = getCourseSectionForNode(node);
  if (section === 'unmapped') continue;
  sectionByBook.set(book.id, section);
}

for (const section of KONKOR_COURSE_SECTIONS) {
  const definition = definitionBySection.get(section.id);
  const hub = hubBySection.get(section.id);
  const evidence = [`section:${section.id}`];
  if (hub) evidence.push(`node:${hub}`);
  nodes.push({
    id: `course.${section.id}`,
    kind: 'course',
    canonicalTitle: section.title,
    aliases: definition ? [definition.shortTitle, definition.title].filter((title) => title !== section.title) : [],
    englishTerms: definition?.englishTitle ? [definition.englishTitle] : [],
    definition: definition
      ? `درس ${definition.shortTitle} با ${definition.questionCountInExam}.`
      : `بخش رسمی ${section.title} در آزمون ارشد مدیریت.`,
    parentIds: [PROGRAM_ID],
    relatedIds: hub ? [`concept.${hub}`] : [],
    scope: ['master.1142'],
    sourceEvidenceIds: evidence,
    status: hub ? 'verified' : 'draft',
    taxonomyVersion: TAXONOMY_VERSION,
  });
}

/** موضوع: هر فصل کتاب یک موضوع سازمان‌دهنده است، نه یک مفهوم علمی. */
for (const [bookId, chapters] of Object.entries(BOOK_CHAPTERS)) {
  const section = sectionByBook.get(bookId);
  for (const chapter of chapters) {
    nodes.push({
      id: `topic.${chapter.id}`,
      kind: 'topic',
      canonicalTitle: chapter.title,
      aliases: [],
      englishTerms: [],
      definition: `موضوع فصل «${chapter.title}» از کتاب ${bookId}.`,
      parentIds: section ? [`course.${section}`] : [PROGRAM_ID],
      relatedIds: chapter.nodes.map((nodeId) => `concept.${nodeId}`),
      scope: ['master.1142'],
      sourceEvidenceIds: [`chapter:${chapter.id}`, `book:${bookId}`],
      status: 'verified',
      taxonomyVersion: TAXONOMY_VERSION,
    });
  }
}

/**
 * مفهوم: گرهٔ دانش موجود. تعریف علمی مستقل هنوز ندارد، پس draft است و
 * هیچ ابزاری حق ندارد آن را verified اعلام کند.
 */
const conceptIds = new Set<string>();
for (const node of KNOWLEDGE_NODES) {
  if (node.id.endsWith('_hub')) continue;
  if (conceptIds.has(node.id)) continue;
  conceptIds.add(node.id);
  const parents: string[] = [];
  for (const [bookId, chapters] of Object.entries(BOOK_CHAPTERS)) {
    for (const chapter of chapters) {
      if (chapter.nodes.includes(node.id)) {
        parents.push(`topic.${chapter.id}`);
        break;
      }
    }
    if (parents.length > 0) break;
  }
  nodes.push({
    id: `concept.${node.id}`,
    kind: 'concept',
    canonicalTitle: node.topic || node.chapter || node.id,
    aliases: node.chapter && node.chapter !== node.topic ? [node.chapter] : [],
    englishTerms: [],
    definition: '',
    parentIds: parents.length > 0 ? parents : [`course.${getCourseSectionForNode(node) === 'unmapped' ? 'management_theories' : getCourseSectionForNode(node)}`],
    relatedIds: [`concept.${node.id}`],
    scope: ['master.1142'],
    sourceEvidenceIds: [`node:${node.id}`],
    status: 'draft',
    taxonomyVersion: TAXONOMY_VERSION,
  });
}

// خودارجاعی در relatedIds حذف می‌شود؛ رابطه باید معنادار بماند.
for (const entry of nodes) entry.relatedIds = entry.relatedIds.filter((id) => id !== entry.id);

const idCounts = new Map<string, number>();
for (const entry of nodes) idCounts.set(entry.id, (idCounts.get(entry.id) ?? 0) + 1);
const duplicateIds = [...idCounts.entries()].filter(([, count]) => count > 1).map(([id]) => id);

const aliasOwner = new Map<string, string>();
const aliasCollisions: { alias: string; first: string; second: string }[] = [];
for (const entry of nodes) {
  for (const alias of entry.aliases) {
    const key = `${entry.kind}:${alias.trim()}`;
    const owner = aliasOwner.get(key);
    if (owner && owner !== entry.id) aliasCollisions.push({ alias, first: owner, second: entry.id });
    else aliasOwner.set(key, entry.id);
  }
}

const missingParent = nodes.flatMap((entry) =>
  entry.parentIds.filter((id) => id !== PROGRAM_ID && !idCounts.has(id)).map((id) => ({ node: entry.id, parent: id }))
);

const summary = {
  courses: nodes.filter((entry) => entry.kind === 'course').length,
  topics: nodes.filter((entry) => entry.kind === 'topic').length,
  concepts: nodes.filter((entry) => entry.kind === 'concept').length,
  verified: nodes.filter((entry) => entry.status === 'verified').length,
  draft: nodes.filter((entry) => entry.status === 'draft').length,
};

fs.writeFileSync(
  OUTPUT,
  `${JSON.stringify(
    {
      schemaVersion: 1,
      taxonomyVersion: TAXONOMY_VERSION,
      generatedAt: '2026-12-04',
      generator: 'scripts/content/build-course-taxonomy.mts',
      note: 'درس، موضوع، مفهوم و تگ چهار لایهٔ متفاوت‌اند. مفهوم بدون تعریف مستقل draft است و نباید verified گزارش شود.',
      programId: PROGRAM_ID,
      summary,
      integrity: { duplicateIds, aliasCollisions, missingParent },
      nodes,
    },
    null,
    2
  )}\n`,
  'utf8'
);

console.log(
  `taxonomy written | nodes: ${nodes.length} | courses: ${summary.courses} | topics: ${summary.topics} | concepts: ${summary.concepts} | duplicates: ${duplicateIds.length} | alias collisions: ${aliasCollisions.length} | missing parents: ${missingParent.length}`
);
