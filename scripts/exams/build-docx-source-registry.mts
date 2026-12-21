/**
 * رجیستری منبع Word: هویت دفترچه، جدول بازهٔ درس‌ها و جدول کلید.
 *
 * ورودی فقط فایل‌های `.docx` tracked است؛ هیچ PDF و OCR در مسیر نیست.
 * خروجی deterministic است: بدون timestamp جاری، فهرست مرتب و hash پایدار.
 *
 *   node --import tsx scripts/exams/build-docx-source-registry.mts
 *
 * خروجی‌ها:
 *  - content/exam-sources/docx-manifest.json
 *  - content/exam-sources/exam-section-ranges.json
 *  - content/exam-sources/docx-parse-report.json
 *  - docs/exams/DOCX_SOURCE_INVENTORY_FA.md
 *  - docs/exams/EXAM_SECTION_RANGES_FA.md
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { readDocx, squash, type DocxBlock } from '../lib/docx-structure.mts';

const GENERATED_AT = '2026-12-06';
const TOOL_VERSION = 'docx-source-registry/1.0.0';
const OUT_DIR = 'content/exam-sources';
const DOCS_DIR = 'docs/exams';

export type ExamLevel = 'master' | 'doctorate';

export interface SectionRange {
  sectionOrdinal: number;
  sectionTitleRaw: string;
  courseSectionId: string | null;
  courseSectionCandidates: string[];
  questionStart: number;
  questionEnd: number;
  /** شمارهٔ چاپی سربرگ بخش (مثل «Questions 131–138») وقتی بازهٔ درس به شمارهٔ محلی ۱..N نرمال شده است. */
  printedQuestionStart?: number;
  printedQuestionEnd?: number;
  declaredCount: number | null;
  computedCount: number;
  rawRowText: string;
  evidenceKind: 'schedule_table' | 'section_heading' | 'booklet_declared_range';
  sourceBlockIndex: number;
  confidence: number;
  validationStatus: 'valid' | 'declared_mismatch' | 'multi_subject_range' | 'unmapped_title';
}

export interface BookletRecord {
  examId: string;
  examLevel: ExamLevel;
  examYear: number;
  examSetCode: string | null;
  bookletNumber: number;
  bookletControlCode: string;
  declaredQuestionCount: number | null;
  sections: SectionRange[];
  sectionsSource: 'schedule_table' | 'section_heading' | 'none';
  keyTable: {
    answerKeyCount: number;
    missingRuns: { start: number; end: number }[];
    conflicts: number[];
    hasKeyTable: boolean;
  };
}

export interface DocumentRecord {
  documentId: string;
  sourcePath: string;
  sourceSha256: string;
  sourceFileSize: number;
  paragraphCount: number;
  tableCount: number;
  examLevel: ExamLevel | null;
  examYear: number | null;
  examYearEvidence: 'header_text' | 'filename_derived' | null;
  examSetCode: string | null;
  bookletControlCodes: string[];
  identityEvidence: string[];
  identityConfidence: number;
  sourceTier: 'owner_word' | 'staging_extract';
  documentStatus: 'canonical' | 'variant' | 'duplicate' | 'incomplete' | 'identity_conflict';
  booklets: BookletRecord[];
}

/** نگاشت عنوان خام درس به شناسهٔ canonical؛ هر قاعده شناسه و اولویت دارد. */
const COURSE_RULES: { id: string; ruleId: string; test: RegExp }[] = [
  { id: 'business_transportation', ruleId: 'title.business_transportation', test: /بازرگانی\s*و\s*حمل/ },
  { id: 'transportation', ruleId: 'title.transportation', test: /حمل\s*و?\s*نقل/ },
  { id: 'english', ruleId: 'title.english', test: /زبان/ },
  { id: 'islamic', ruleId: 'title.islamic', test: /اسلام/ },
  { id: 'accounting', ruleId: 'title.accounting', test: /حسابداری/ },
  { id: 'math_stats', ruleId: 'title.math_stats', test: /ریاضی|آمار/ },
  { id: 'operations_research', ruleId: 'title.operations_research', test: /تحقیق\s*در\s*عملیات|پژوهش\s*عملیاتی/ },
  { id: 'public_finance', ruleId: 'title.public_finance', test: /مالیه/ },
  { id: 'financial_management', ruleId: 'title.financial_management', test: /مدیریت\s*مالی/ },
  { id: 'investment_risk', ruleId: 'title.investment_risk', test: /سرمایه\s*گذاری|ریسک/ },
  { id: 'human_resources', ruleId: 'title.human_resources', test: /منابع\s*انسانی/ },
  { id: 'entrepreneurship', ruleId: 'title.entrepreneurship', test: /کارآفرینی|نوآوری/ },
  { id: 'marketing', ruleId: 'title.marketing', test: /بازاریابی/ },
  { id: 'production', ruleId: 'title.production', test: /تولید|عملیات/ },
  { id: 'management_theories', ruleId: 'title.management_theories', test: /تئوری|نظریه|مبانی\s*سازمان|مدیریت\s*استراتژیک|مدیریت\s*دولتی|رفتار\s*سازمانی/ },
  { id: 'economics', ruleId: 'title.economics', test: /اقتصاد/ },
  { id: 'grammar', ruleId: 'title.grammar', test: /^grammar\b/i },
  { id: 'vocabulary', ruleId: 'title.vocabulary', test: /^vocabulary\b/i },
  {
    id: 'reading_comprehension',
    ruleId: 'title.reading_comprehension',
    test: /^reading\s+comprehension\b/i,
  },
];

/**
 * یک بازهٔ چنددرسی (مثل دفترچهٔ تخصصی دکتری) به یک درس نسبت داده نمی‌شود.
 * خروجی: درس یکتا، چند کاندید، یا هیچ.
 */
export function mapSectionTitle(title: string): { courseId: string | null; candidates: string[] } {
  const normalized = squash(title);
  // فقط خط تیره مرز عنوان‌های چنددرسی است؛ «،» داخل پرانتز (دریایی، زمینی و هوایی)
  // نباید عنوان را بشکند. محتوای پرانتز توضیح تکمیلی است (کد کنترل، تعداد سؤال،
  // زمان) و مرز درس نیست، پس پیش از شکستن حذف می‌شود.
  // فقط پرانتزهای فراداده (کد کنترل، تعداد/زمان آزمون یا شمارهٔ سؤال) حذف می‌شوند؛
  // پرانتزهایی که خودِ عنوان درس/مجموعه‌دروس را دربرمی‌گیرند باید حفظ شوند.
  const withoutMetadataParens = normalized
    .replace(/\((?=[^)]*(?:کد\s*(?:کنترل|دفترچه)|\d+\s*سؤال|\d+\s*دقیقه|سؤالات?\s*\d+))[^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const rawParts = withoutMetadataParens
    .split(/\s+[-–—]\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
  // «عمومی/تخصصی/پیشرفته» صفت دفترچه است، نه درس دوم.
  const subjectParts = rawParts.filter((part) => !/^(عمومی|تخصصی|پیشرفته)$/.test(part));
  const parts = subjectParts.length > 0 ? subjectParts : rawParts;
  const perPart = (parts.length > 1 ? parts : [withoutMetadataParens || normalized]).map(
    (part) => COURSE_RULES.find((rule) => rule.test.test(part))?.id ?? null
  );
  const distinct = [...new Set(perPart.filter((value): value is string => value !== null))];
  // بازهٔ چندجزئی فقط وقتی یک درس می‌گیرد که همهٔ اجزا نگاشت شده باشند. یک جزء ناشناخته
  // یعنی عنوان واقعاً «مجموعه دروس» است و نسبت‌دادن کل بازه به تنها درس شناخته‌شده جعل
  // نگاشت است (مثل «روش تحقیق و آمار — خط‌مشی‌گذاری — برنامه‌ریزی گردشگری» که نباید math_stats شود).
  const hasUnmappedPart = perPart.length > 1 && perPart.some((value) => value === null);
  if (!hasUnmappedPart && distinct.length === 1) return { courseId: distinct[0], candidates: distinct };
  if (distinct.length > 0) return { courseId: null, candidates: distinct };
  return { courseId: null, candidates: [] };
}

const toNumber = (value: string): number | null => {
  const normalized = squash(value).replace(/[^\d]/g, '');
  return normalized ? Number(normalized) : null;
};

const blockText = (block: DocxBlock): string =>
  block.kind === 'paragraph' ? squash(block.text) : block.rows.map((row) => row.join('|')).join('\n');

/** جدول مواد امتحانی: ستون‌ها از ردیف سربرگ خوانده می‌شوند، نه از ترتیب حدسی. */
function scheduleRows(block: DocxBlock): {
  rows: { row: string[]; index: number }[];
  cols: { title: number; count: number; from: number; to: number };
} | null {
  if (block.kind !== 'table') return null;
  const headerIndex = block.rows.findIndex((row) => row.some((cell) => squash(cell).includes('مواد امتحانی')));
  if (headerIndex < 0) return null;
  const header = block.rows[headerIndex].map((cell) => squash(cell));
  const titleCol = header.findIndex((cell) => cell.includes('مواد امتحانی'));
  const countCol = header.findIndex((cell) => cell.includes('تعداد'));
  const fromCol = header.findIndex((cell) => cell.includes('از شماره') || cell === 'از');
  const toCol = header.findIndex((cell) => cell.includes('تا شماره') || cell === 'تا');
  if ([titleCol, countCol, fromCol, toCol].some((index) => index < 0)) return null;
  const rows: { row: string[]; index: number }[] = [];
  for (let i = headerIndex + 1; i < block.rows.length; i += 1) {
    const row = block.rows[i];
    if (!row || row.length <= Math.max(titleCol, countCol, fromCol, toCol)) continue;
    const from = toNumber(row[fromCol]);
    const to = toNumber(row[toCol]);
    if (from === null || to === null) continue;
    rows.push({ row, index: i });
  }
  return rows.length > 0
    ? { rows, cols: { title: titleCol, count: countCol, from: fromCol, to: toCol } }
    : null;
}

const CONTROL_CODE_CELL_RE = /^[A-Za-z]?\d{2,4}[A-Za-z]?$/;
// کد کدرشته/مجموعه هرگز کد کنترل دفترچه نیست (۲۱۱۰ = گروه علوم انسانی در سربرگ زبان عمومی).
const REJECTED_CONTROL_TOKENS = new Set(['2110', '2107', '2162', '2169', '2170']);

/**
 * جدول هویت دفترچه: در فایل‌های Word تازه، شمارهٔ دفترچه و کد کنترل و تعداد سؤال در
 * «جدول هویت» بالای سند است، نه در پاراگراف. خواندن فقط از پاراگراف، کد کنترل را
 * UNKNOWN می‌گذاشت و سند را بی‌دلیل identity_conflict می‌کرد.
 *
 * در دفترچه‌های زبان عمومی ۱۴۰۰ و ۱۴۰۱ کل هویت در یک سلول متنی است: «کد دفترچه 551C»
 * و «کد ۱۵۱». کد ۱۵۱ فقط وقتی کد کنترل است که برچسب کد داشته باشد، چهاررقمی خالص نباشد
 * و در فهرست کدهای کدرشته رد شده نباشد؛ «کدرشته ۲۱۱۰» بدون فاصله با این الگو تطبیق نمی‌خورد.
 */
function identityTableFacts(blocks: DocxBlock[]): {
  controls: Map<number, string>;
  declared: Map<number, number>;
  printedStarts: Map<number, number>;
} {
  const controls = new Map<number, string>();
  const declared = new Map<number, number>();
  const printedStarts = new Map<number, number>();
  for (const block of blocks) {
    if (block.kind !== 'table') continue;
    let controlCol = -1;
    let bookletCol = -1;
    let declaredCol = -1;
    for (const row of block.rows) {
      const cells = row.map((cell) => squash(cell));
      const controlHeader = cells.findIndex((cell) => /^کد\s*(?:کنترل|دفترچه)$/.test(cell));
      if (controlHeader >= 0) {
        controlCol = controlHeader;
        bookletCol = cells.findIndex((cell) => /دفترچه\s*شماره/.test(cell));
        declaredCol = cells.findIndex((cell) => /تعداد(?:\s*کل)?\s*سؤالات/.test(cell));
        continue;
      }
      // «کد دفترچه 551C» داخل سلول متنی (دفترچه‌های زبان ۱۴۰۰ و ۱۴۰۱ که جدول هویت ندارند)
      for (const cell of cells) {
        const inline =
          cell.match(/کد\s*(?:کنترل|دفترچه)\s*[:：]?\s*([A-Za-z]?\d{2,4}[A-Za-z]?)/) ??
          cell.match(/(?:^|[\s(])کد\s+([A-Za-z]?\d{2,4}[A-Za-z]?)(?=[\s)]|$)/);
        if (!inline) continue;
        const candidate = inline[1].toUpperCase();
        if (REJECTED_CONTROL_TOKENS.has(candidate) || /^\d{4}$/.test(candidate)) continue;
        const bookletMatch = cell.match(/دفترچه\s*شماره\s*[\(]?\s*(\d+)/);
        const number = bookletMatch ? Number(bookletMatch[1]) : 1;
        if (!controls.has(number)) controls.set(number, candidate);
      }
      const rangeMatch = cells
        .map((cell) => cell.match(/سؤالات?\s*(\d{2,4})\s*تا\s*(\d{2,4})(?:\s*\(?([^)]*?)\)?)?/))
        .find((match): match is RegExpMatchArray => match !== null);
      if (rangeMatch) {
        const number = controlCol >= 0 && bookletCol >= 0
          ? Number((cells[bookletCol] ?? '').match(/(\d+)/)?.[1] ?? controls.size + 1)
          : 1;
        const from = Number(rangeMatch[1]);
        const to = Number(rangeMatch[2]);
        if (to >= from) {
          if (!printedStarts.has(number)) printedStarts.set(number, from);
          const explicit = rangeMatch[3]?.match(/(\d+)\s*سؤال/);
          const count = explicit ? Number(explicit[1]) : to - from + 1;
          if (!declared.has(number)) declared.set(number, count);
        }
      }
      if (controlCol < 0) continue;
      const control = (cells[controlCol] ?? '').toUpperCase();
      if (!CONTROL_CODE_CELL_RE.test(control) || REJECTED_CONTROL_TOKENS.has(control)) continue;
      const bookletMatch = bookletCol >= 0 ? (cells[bookletCol] ?? '').match(/(\d+)/) : null;
      const number = bookletMatch ? Number(bookletMatch[1]) : controls.size + 1;
      if (!controls.has(number)) controls.set(number, control);
      if (declaredCol >= 0) {
        const countMatch = (cells[declaredCol] ?? '').match(/(\d+)\s*سؤال/);
        if (countMatch && !declared.has(number)) declared.set(number, Number(countMatch[1]));
      }
    }
  }
  return { controls, declared, printedStarts };
}

const KEY_HEADER_RE = /^کلید\s*(اولیه)?\s*(سؤالات|پاسخ)/;
const KEY_GROUP_RE = /کلید\s*دفترچه/;
const BOOKLET_MENTION_RE = /دفترچه\s*شماره\s*(\d+)/;
const SECTION_RANGE_RE = /بخش\s+\S+.*?\(?سؤالات?\s*(\d+)\s*تا\s*(\d+)\)?/;
// سربرگ بخش دفترچه‌های زبان عمومی: «PART A: Grammar (Questions 131–138)»
const PART_RANGE_RE = /^PART\s+([A-Z])\s*[:：]\s*(.+?)\s*\(Questions\s+(\d+)\s*[–-]\s*(\d+)\)$/;

const sha256 = (buffer: Buffer): string => createHash('sha256').update(buffer).digest('hex');

/** فهرست tracked؛ ترتیب الفبایی برای خروجی پایدار. */
export function trackedDocxFiles(): string[] {
  const output = execFileSync('git', ['-c', 'core.quotepath=false', 'ls-files', '--', '*.docx'], {
    cwd: process.cwd(),
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.toLowerCase().endsWith('.docx'))
    .sort((a, b) => a.localeCompare(b));
}

interface ParsedDocument {
  record: DocumentRecord;
  keyByBooklet: Map<number, Map<number, number>>;
  issues: string[];
}

function parseDocument(sourcePath: string): ParsedDocument {
  const buffer = fs.readFileSync(sourcePath);
  const document = readDocx(sourcePath);
  const paragraphs = document.blocks.filter((block) => block.kind === 'paragraph') as Extract<
    DocxBlock,
    { kind: 'paragraph' }
  >[];
  const tables = document.blocks.filter((block) => block.kind === 'table');
  const headerLines = paragraphs
    .slice(0, 8)
    .map((block) => squash(block.text))
    .filter((text) => text.length > 0);

  const headerFlat = headerLines.join('\n');
  // جدول هویت در پنجرهٔ سربرگ هم خوانده می‌شود؛ کد مجموعه همچنان فقط از پاراگراف گرفته
  // می‌شود تا کد کنترل (مثل 134F) به‌اشتباه کد مجموعه (134) نشود.
  const headerWindow = document.blocks.slice(0, 14);
  const headerTableText = headerWindow
    .filter((block): block is Extract<DocxBlock, { kind: 'table' }> => block.kind === 'table')
    .map((block) => block.rows.map((row) => row.map((cell) => squash(cell)).join(' | ')).join('\n'))
    .join('\n');
  const identityText = [headerFlat, headerTableText].filter(Boolean).join('\n');
  const examLevel: ExamLevel | null = /کارشناسی\s*ارشد/.test(identityText)
    ? 'master'
    : /دکتری/.test(identityText)
      ? 'doctorate'
      : null;
  const yearMatch = identityText.match(/سال\s*(\d{4})/);
  let examYear: number | null = yearMatch ? Number(yearMatch[1]) : null;
  let examYearEvidence: DocumentRecord['examYearEvidence'] = yearMatch ? 'header_text' : null;
  const isGeneralEnglishDoc = /زبان\s*انگلیسی\s*[-–—]?\s*عمومی/.test(identityText);
  const setMatch = headerFlat.match(/کد\s*(?:مجموعه\s*امتحانی\s*)?[\(]?(\d{3,4})[\)]?/);
  const examSetCode = setMatch ? setMatch[1] : null;

  // دفترچه‌ها: اول فهرست «شامل: دفترچه شماره ۳ (... کد کنترل 620C)»، سپس سربرگ هر دفترچه.
  const bookletMap = new Map<number, string>();
  const bookletTitles = new Map<number, string>();
  for (const match of headerFlat.matchAll(
    /دفترچه\s*شماره\s*(\d+)\s*\(([^)]*?)کد\s*کنترل\s*([A-Za-z]?\d{2,4}[A-Za-z]?)/g
  )) {
    bookletMap.set(Number(match[1]), match[3].toUpperCase());
  }
  for (const block of paragraphs) {
    const text = squash(block.text);
    const mention = text.match(BOOKLET_MENTION_RE);
    const control = text.match(/کد\s*کنترل\s*([A-Za-z]?\d{2,4}[A-Za-z]?)/);
    if (mention && control) bookletMap.set(Number(mention[1]), control[1].toUpperCase());
  }
  const headerControls = [...headerFlat.matchAll(/کد\s*کنترل\s*(?:دفترچه)?\s*[:：]?\s*([A-Za-z]?\d{2,4}[A-Za-z]?)/g)].map(
    (match) => match[1].toUpperCase()
  );
  const tableFacts = identityTableFacts(headerWindow);
  for (const [number, control] of tableFacts.controls) {
    if (!bookletMap.has(number)) bookletMap.set(number, control);
  }
  if (bookletMap.size === 0 && headerControls.length > 0) bookletMap.set(1, headerControls[0]);
  if (bookletMap.size === 0) {
    // هیچ کد کنترلی خوانده نشد؛ هویت ناقص است و حدس زده نمی‌شود.
    bookletMap.set(1, 'UNKNOWN');
  }

  // استثنای صریح و مستند: دفترچه‌های زبان عمومی ۱۴۰۰ سال را در سربرگ ندارند. سال فقط
  // وقتی از نام فایل گرفته می‌شود که فایل زبان عمومی باشد و کد کنترل نام فایل دقیقاً با
  // کد کنترل سربرگ یکی باشد؛ در غیر این صورت سال null می‌ماند و سند identity_conflict است.
  if (examYear === null && isGeneralEnglishDoc) {
    const filenameMatch = path.basename(sourcePath).match(/Omoumi_(\d{4})_([A-Za-z0-9]+)\.docx$/);
    const controls = [...bookletMap.values()];
    if (
      filenameMatch &&
      controls.length === 1 &&
      controls[0] !== 'UNKNOWN' &&
      filenameMatch[2].toUpperCase() === controls[0]
    ) {
      examYear = Number(filenameMatch[1]);
      examYearEvidence = 'filename_derived';
    }
  }

  const issues: string[] = [];
  const rangesByBooklet = new Map<number, SectionRange[]>();
  const headingRangesByBooklet = new Map<number, SectionRange[]>();
  const declaredByBooklet = new Map<number, number>();
  const keyByBooklet = new Map<number, Map<number, number>>();
  const keyConflicts = new Map<number, number[]>();

  let currentBooklet = bookletMap.size === 1 ? [...bookletMap.keys()][0] : 0;
  let keyRegion = false;
  let keyGroupBooklet: number | null = null;

  const pushRange = (target: Map<number, SectionRange[]>, booklet: number, range: SectionRange): void => {
    const list = target.get(booklet) ?? [];
    // سربرگ تکراری یا بخش‌های موازی (ویژهٔ فنی/غیرفنی) بازهٔ یکسان می‌سازند؛
    // ردیف تکراری نگه داشته نمی‌شود تا overlap ساختگی ساخته نشود.
    if (list.some((item) => item.questionStart === range.questionStart && item.questionEnd === range.questionEnd)) {
      return;
    }
    list.push(range);
    target.set(booklet, list);
  };

  document.blocks.forEach((block, blockIndex) => {
    if (block.kind === 'paragraph') {
      const text = squash(block.text);
      if (KEY_HEADER_RE.test(text)) {
        keyRegion = true;
        const controlMention = text.match(/کد\s*([A-Za-z]?\d{2,4}[A-Za-z]?)/);
        const byControl = controlMention
          ? [...bookletMap.entries()].find(([, control]) => control.startsWith(controlMention[1].toUpperCase().slice(0, 3)))
          : undefined;
        keyGroupBooklet = byControl
          ? byControl[0]
          : bookletMap.size === 1
            ? [...bookletMap.keys()][0]
            : null;
        if (keyGroupBooklet !== null && !keyByBooklet.has(keyGroupBooklet)) {
          keyByBooklet.set(keyGroupBooklet, new Map());
        }
        return;
      }
      if (KEY_GROUP_RE.test(text)) {
        const answerSheet = text.match(/پاسخنامه\s*(\d+)/);
        const bookletNumber = text.match(/دفترچه\s*شماره\s*(\d+)/);
        const controlMention = text.match(/کد\s*([A-Za-z]?\d{2,4}[A-Za-z]?)/);
        const byControl = controlMention
          ? [...bookletMap.entries()].find(([, control]) => control.startsWith(controlMention[1].toUpperCase().slice(0, 3)))
          : undefined;
        keyGroupBooklet = answerSheet
          ? Number(answerSheet[1])
          : bookletNumber
            ? Number(bookletNumber[1])
            : byControl
              ? byControl[0]
              : bookletMap.size === 1
                ? [...bookletMap.keys()][0]
                : null;
        if (keyGroupBooklet !== null && !keyByBooklet.has(keyGroupBooklet)) {
          keyByBooklet.set(keyGroupBooklet, new Map());
        }
        return;
      }
      if (keyRegion) return;

      const mention = text.match(BOOKLET_MENTION_RE);
      if (mention) {
        if (!text.includes('شامل')) currentBooklet = Number(mention[1]);
        const title = text.replace(/^.*?دفترچه\s*شماره\s*\d+\s*(?:از\s*\d+)?\s*[:：]?\s*/, '').slice(0, 120);
        if (title.length > 3 && !bookletTitles.has(Number(mention[1]))) {
          bookletTitles.set(Number(mention[1]), title);
        }
      }
      const countMatch =
        text.match(/تعداد\s*(?:کل\s*)?سؤالات?\s*[:：]?\s*(\d{2,3})/) ?? text.match(/[-–—]\s*(\d{2,3})\s*سؤال/);
      if (countMatch && currentBooklet) {
        declaredByBooklet.set(currentBooklet, Number(countMatch[1]));
      }
      const partHeading = text.match(PART_RANGE_RE);
      if (partHeading && currentBooklet) {
        const printedFrom = Number(partHeading[3]);
        const printedTo = Number(partHeading[4]);
        // فقط وقتی دفترچه بازهٔ چاپی مستقل (مثل ۱۳۱ تا ۱۶۰) اعلام کرده است، شمارهٔ درس
        // به محلی ۱..N نرمال می‌شود؛ وگرنه شمارهٔ سربرگ همان شمارهٔ درس است.
        const declaredPrintedStart = tableFacts.printedStarts.get(currentBooklet);
        const from = declaredPrintedStart !== undefined ? printedFrom - declaredPrintedStart + 1 : printedFrom;
        const to = declaredPrintedStart !== undefined ? printedTo - declaredPrintedStart + 1 : printedTo;
        if (to >= from) {
          const title = partHeading[2].trim();
          const mapped = mapSectionTitle(title);
          pushRange(headingRangesByBooklet, currentBooklet, {
            sectionOrdinal: (headingRangesByBooklet.get(currentBooklet)?.length ?? 0) + 1,
            sectionTitleRaw: title,
            courseSectionId: mapped.courseId,
            courseSectionCandidates: mapped.candidates,
            questionStart: from,
            questionEnd: to,
            ...(declaredPrintedStart !== undefined
              ? { printedQuestionStart: printedFrom, printedQuestionEnd: printedTo }
              : {}),
            declaredCount: to - from + 1,
            computedCount: to - from + 1,
            rawRowText: text.slice(0, 300),
            evidenceKind: 'section_heading',
            sourceBlockIndex: blockIndex,
            confidence: 0.9,
            validationStatus: mapped.candidates.length > 1 ? 'multi_subject_range' : mapped.courseId ? 'valid' : 'unmapped_title',
          });
        }
        return;
      }
      const heading = text.match(SECTION_RANGE_RE);
      if (heading && currentBooklet) {
        const from = Number(heading[1]);
        const to = Number(heading[2]);
        if (to >= from) {
          const title = text.replace(/^.*?بخش\s+\S+\s*[:：]?\s*/, '').replace(/\s*\(?سؤالات?.*$/, '').trim();
          const mapped = mapSectionTitle(title);
          pushRange(headingRangesByBooklet, currentBooklet, {
            sectionOrdinal: (headingRangesByBooklet.get(currentBooklet)?.length ?? 0) + 1,
            sectionTitleRaw: title || text.slice(0, 120),
            courseSectionId: mapped.courseId,
            courseSectionCandidates: mapped.candidates,
            questionStart: from,
            questionEnd: to,
            declaredCount: to - from + 1,
            computedCount: to - from + 1,
            rawRowText: text.slice(0, 300),
            evidenceKind: 'section_heading',
            sourceBlockIndex: blockIndex,
            confidence: 0.9,
            validationStatus: mapped.candidates.length > 1 ? 'multi_subject_range' : mapped.courseId ? 'valid' : 'unmapped_title',
          });
        }
      }
      return;
    }

    if (keyRegion) {
      const target =
        keyGroupBooklet !== null
          ? keyByBooklet.get(keyGroupBooklet) ?? new Map<number, number>()
          : bookletMap.size === 1
            ? keyByBooklet.get([...bookletMap.keys()][0]) ?? new Map<number, number>()
            : null;
      if (!target) return;
      for (const row of block.rows) {
        const cells = row.map((cell) => squash(cell));
        for (let i = 0; i + 1 < cells.length; i += 2) {
          const questionNumber = toNumber(cells[i]);
          const option = toNumber(cells[i + 1]);
          if (questionNumber === null || option === null) continue;
          if (questionNumber < 1 || questionNumber > 400) continue;
          if (![1, 2, 3, 4].includes(option)) continue;
          const previous = target.get(questionNumber);
          if (previous !== undefined && previous !== option) {
            const booklet = keyGroupBooklet ?? 0;
            const list = keyConflicts.get(booklet) ?? [];
            list.push(questionNumber);
            keyConflicts.set(booklet, list);
            continue;
          }
          target.set(questionNumber, option);
        }
      }
      if (keyGroupBooklet !== null) keyByBooklet.set(keyGroupBooklet, target);
      return;
    }

    const schedule = scheduleRows(block);
    if (!schedule) return;
    const booklet = currentBooklet || [...bookletMap.keys()][0];
    if (!booklet) return;
    schedule.rows.forEach(({ row }, ordinal) => {
      const title = row[schedule.cols.title] ?? '';
      const from = toNumber(row[schedule.cols.from] ?? '');
      const to = toNumber(row[schedule.cols.to] ?? '');
      const declared = toNumber(row[schedule.cols.count] ?? '');
      if (from === null || to === null) return;
      const mapped = mapSectionTitle(title);
      const computed = to - from + 1;
      pushRange(rangesByBooklet, booklet, {
        sectionOrdinal: ordinal + 1,
        sectionTitleRaw: squash(title),
        courseSectionId: mapped.courseId,
        courseSectionCandidates: mapped.candidates,
        questionStart: from,
        questionEnd: to,
        declaredCount: declared,
        computedCount: computed,
        rawRowText: row.map((cell) => squash(cell)).join(' | ').slice(0, 300),
        evidenceKind: 'schedule_table',
        sourceBlockIndex: blockIndex,
        confidence: 0.99,
        validationStatus:
          declared !== null && declared !== computed
            ? 'declared_mismatch'
            : mapped.candidates.length > 1
              ? 'multi_subject_range'
              : mapped.courseId
                ? 'valid'
                : 'unmapped_title',
      });
    });
    if (!declaredByBooklet.has(booklet)) {
      const lastTo = toNumber(
        schedule.rows[schedule.rows.length - 1].row[schedule.cols.to] ?? ''
      );
      if (lastTo !== null) declaredByBooklet.set(booklet, lastTo);
    }
  });

  const booklets: BookletRecord[] = [...bookletMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([bookletNumber, controlCode]) => {
      const tableRanges = rangesByBooklet.get(bookletNumber) ?? [];
      const headingRanges = headingRangesByBooklet.get(bookletNumber) ?? [];
      let sections = tableRanges.length > 0 ? tableRanges : headingRanges;
      const keys = keyByBooklet.get(bookletNumber) ?? new Map<number, number>();
      const declared = declaredByBooklet.get(bookletNumber) ?? tableFacts.declared.get(bookletNumber) ?? null;
      // دفترچه‌ای که هیچ سربرگ بخش ندارد ولی عنوان و تعداد سؤالش روشن است: یک بازهٔ
      // کل دفترچه، فقط وقتی عنوان دفترچه درس را مشخص می‌کند؛ نه حدس از متن سؤال.
      if (sections.length === 0 && declared !== null && declared > 0) {
        const bookletTitle = bookletTitles.get(bookletNumber) ?? '';
        const mapped = mapSectionTitle(bookletTitle);
        const courseSectionId = mapped.courseId ?? (/زبان/.test(bookletTitle) ? 'english' : null);
        if (courseSectionId) {
          sections = [
            {
              sectionOrdinal: 1,
              sectionTitleRaw: bookletTitle,
              courseSectionId,
              courseSectionCandidates: [courseSectionId],
              questionStart: 1,
              questionEnd: declared,
              declaredCount: declared,
              computedCount: declared,
              rawRowText: `دفترچه ${controlCode} — ${declared} سؤال بر اساس عنوان دفترچه`,
              evidenceKind: 'booklet_declared_range',
              sourceBlockIndex: 0,
              confidence: 0.9,
              validationStatus: 'valid',
            },
          ];
        }
      }
      const total = declared ?? (sections.length > 0 ? Math.max(...sections.map((section) => section.questionEnd)) : keys.size);
      const missingRuns: { start: number; end: number }[] = [];
      let runStart: number | null = null;
      for (let question = 1; question <= total; question += 1) {
        if (!keys.has(question)) {
          if (runStart === null) runStart = question;
        } else if (runStart !== null) {
          missingRuns.push({ start: runStart, end: question - 1 });
          runStart = null;
        }
      }
      if (runStart !== null) missingRuns.push({ start: runStart, end: total });
      return {
        examId: `${examLevel ?? 'unknown'}:${examYear ?? 'unknown'}:${examSetCode ?? 'unknown'}:${controlCode}`,
        examLevel: examLevel ?? 'master',
        examYear: examYear ?? 0,
        examSetCode,
        bookletNumber,
        bookletControlCode: controlCode,
        declaredQuestionCount: declared,
        sections,
        sectionsSource: tableRanges.length > 0 ? 'schedule_table' : headingRanges.length > 0 ? 'section_heading' : 'none',
        keyTable: {
          answerKeyCount: keys.size,
          missingRuns,
          conflicts: [...new Set(keyConflicts.get(bookletNumber) ?? [])].sort((a, b) => a - b),
          hasKeyTable: keys.size > 0,
        },
      };
    });

  const identityEvidence = headerLines
    .filter((line) => /سال|کد|دفترچه|مجموعه/.test(line))
    .slice(0, 4);
  const identityFields = [examLevel, examYear, examSetCode, bookletMap.size > 0 && [...bookletMap.values()][0] !== 'UNKNOWN'];
  const identityConfidence = identityFields.filter(Boolean).length / identityFields.length;

  const documentRecord: DocumentRecord = {
    documentId: `docx-${sha256(buffer).slice(0, 12)}`,
    sourcePath: sourcePath.replace(/\\/g, '/'),
    sourceSha256: sha256(buffer),
    sourceFileSize: buffer.length,
    paragraphCount: paragraphs.length,
    tableCount: tables.length,
    examLevel,
    examYear,
    examYearEvidence,
    examSetCode,
    bookletControlCodes: [...bookletMap.values()].sort(),
    identityEvidence,
    identityConfidence: Number(identityConfidence.toFixed(2)),
    sourceTier: sourcePath.replace(/\\/g, '/').startsWith('konkor/') ? 'owner_word' : 'staging_extract',
    documentStatus:
      examLevel === null || examYear === null || [...bookletMap.values()].includes('UNKNOWN')
        ? 'identity_conflict'
        : booklets.every((booklet) => booklet.sections.length > 0)
          ? 'canonical'
          : 'incomplete',
    booklets,
  };

  return { record: documentRecord, keyByBooklet, issues };
}

const number = (value: number): string => value.toLocaleString('fa-IR');

function main(): void {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.mkdirSync(DOCS_DIR, { recursive: true });

  const files = trackedDocxFiles();
  const parsed = files.map((file) => parseDocument(file));

  // duplicate بر اساس sha256، نه بر اساس نام فایل.
  const byHash = new Map<string, string[]>();
  for (const document of parsed) {
    const list = byHash.get(document.record.sourceSha256) ?? [];
    list.push(document.record.sourcePath);
    byHash.set(document.record.sourceSha256, list);
  }
  const duplicates = [...byHash.entries()]
    .filter(([, paths]) => paths.length > 1)
    .map(([hash, paths]) => ({ sha256: hash, paths: paths.sort() }));
  for (const document of parsed) {
    if ((byHash.get(document.record.sourceSha256)?.length ?? 0) > 1) {
      document.record.documentStatus = 'duplicate';
    }
  }

  // variant: همان مقطع/سال/مجموعه با کد کنترل و sha متفاوت.
  const identityGroups = new Map<string, DocumentRecord[]>();
  for (const { record } of parsed) {
    if (!record.examLevel || !record.examYear || !record.examSetCode) continue;
    const key = `${record.examLevel}:${record.examYear}:${record.examSetCode}`;
    const list = identityGroups.get(key) ?? [];
    list.push(record);
    identityGroups.set(key, list);
  }
  for (const [key, group] of identityGroups) {
    if (group.length < 2) continue;
    const distinctControls = new Set(
      group.flatMap((record) => record.bookletControlCodes).filter((control) => control !== 'UNKNOWN')
    );
    if (distinctControls.size > 1) {
      for (const record of group) {
        if (record.documentStatus === 'canonical') record.documentStatus = 'variant';
      }
      for (const record of group) record.identityEvidence.push(`گروه variant ${key} با ${distinctControls.size} کد کنترل`);
    }
  }

  const rangeIssues: {
    examId: string;
    sourcePath: string;
    kind: 'overlap' | 'gap' | 'declared_mismatch' | 'unmapped_title' | 'multi_subject_range' | 'missing_ranges';
    detail: string;
  }[] = [];
  for (const { record } of parsed) {
    for (const booklet of record.booklets) {
      if (booklet.sections.length === 0) {
        rangeIssues.push({
          examId: booklet.examId,
          sourcePath: record.sourcePath,
          kind: 'missing_ranges',
          detail: 'هیچ جدول یا سربرگ بازه‌ای برای این دفترچه پیدا نشد',
        });
        continue;
      }
      for (const section of booklet.sections) {
        if (section.validationStatus === 'declared_mismatch') {
          rangeIssues.push({
            examId: booklet.examId,
            sourcePath: record.sourcePath,
            kind: 'declared_mismatch',
            detail: `ردیف ${section.sectionOrdinal}: اعلام ${section.declaredCount}، محاسبه ${section.computedCount}`,
          });
        }
        if (section.validationStatus === 'unmapped_title') {
          rangeIssues.push({
            examId: booklet.examId,
            sourcePath: record.sourcePath,
            kind: 'unmapped_title',
            detail: section.sectionTitleRaw,
          });
        }
        if (section.validationStatus === 'multi_subject_range') {
          rangeIssues.push({
            examId: booklet.examId,
            sourcePath: record.sourcePath,
            kind: 'multi_subject_range',
            detail: `${section.sectionTitleRaw} → ${section.courseSectionCandidates.join(', ')}`,
          });
        }
      }
      const sorted = [...booklet.sections].sort((a, b) => a.questionStart - b.questionStart);
      for (let i = 1; i < sorted.length; i += 1) {
        if (sorted[i].questionStart <= sorted[i - 1].questionEnd) {
          rangeIssues.push({
            examId: booklet.examId,
            sourcePath: record.sourcePath,
            kind: 'overlap',
            detail: `${sorted[i - 1].questionStart}-${sorted[i - 1].questionEnd} با ${sorted[i].questionStart}-${sorted[i].questionEnd}`,
          });
        } else if (sorted[i].questionStart > sorted[i - 1].questionEnd + 1) {
          rangeIssues.push({
            examId: booklet.examId,
            sourcePath: record.sourcePath,
            kind: 'gap',
            detail: `${sorted[i - 1].questionEnd + 1}-${sorted[i].questionStart - 1} بدون درس`,
          });
        }
      }
    }
  }

  const bookletRecords = parsed
    .flatMap(({ record }) => record.booklets.map((booklet) => ({ ...booklet, sourcePath: record.sourcePath, sourceSha256: record.sourceSha256 })))
    .sort((a, b) => a.examId.localeCompare(b.examId) || a.bookletNumber - b.bookletNumber);

  const manifest = {
    generatedAt: GENERATED_AT,
    toolVersion: TOOL_VERSION,
    policy:
      'هویت و بازه‌ها فقط از متن و جدول داخل فایل Word خوانده می‌شود؛ نام فایل شاهد هویت نیست. استثنای صریح: سال دفترچه‌های زبان عمومی ۱۴۰۰ در سربرگ نیست و فقط وقتی از نام فایل خوانده می‌شود (examYearEvidence = filename_derived) که کد کنترل نام فایل دقیقاً با کد کنترل سربرگ یکی باشد. هیچ PDF یا OCR در این مسیر استفاده نشده است.',
    sourceCount: parsed.length,
    documents: parsed.map(({ record }) => record),
    duplicates,
    counts: {
      canonical: parsed.filter(({ record }) => record.documentStatus === 'canonical').length,
      variant: parsed.filter(({ record }) => record.documentStatus === 'variant').length,
      duplicate: parsed.filter(({ record }) => record.documentStatus === 'duplicate').length,
      incomplete: parsed.filter(({ record }) => record.documentStatus === 'incomplete').length,
      identityConflict: parsed.filter(({ record }) => record.documentStatus === 'identity_conflict').length,
      booklets: bookletRecords.length,
      ranges: bookletRecords.reduce((total, booklet) => total + booklet.sections.length, 0),
      keyedBooklets: bookletRecords.filter((booklet) => booklet.keyTable.hasKeyTable).length,
    },
  };

  const ranges = {
    generatedAt: GENERATED_AT,
    toolVersion: TOOL_VERSION,
    rangeCount: bookletRecords.reduce((total, booklet) => total + booklet.sections.length, 0),
    booklets: bookletRecords,
    issues: rangeIssues,
  };

  const report = {
    generatedAt: GENERATED_AT,
    toolVersion: TOOL_VERSION,
    sources: parsed.length,
    byStatus: manifest.counts,
    identity: parsed.map(({ record }) => ({
      sourcePath: record.sourcePath,
      level: record.examLevel,
      year: record.examYear,
      yearEvidence: record.examYearEvidence,
      setCode: record.examSetCode,
      controls: record.bookletControlCodes,
      confidence: record.identityConfidence,
      evidence: record.identityEvidence,
      status: record.documentStatus,
    })),
    issues: rangeIssues,
    keyCoverage: bookletRecords.map((booklet) => ({
      examId: booklet.examId,
      sourcePath: booklet.sourcePath,
      controlCode: booklet.bookletControlCode,
      declared: booklet.declaredQuestionCount,
      keys: booklet.keyTable.answerKeyCount,
      missingRuns: booklet.keyTable.missingRuns,
      hasKeyTable: booklet.keyTable.hasKeyTable,
    })),
  };

  // جدول کلید خام Word فقط در پوشهٔ دادهٔ سرور می‌نشیند، نه در بستهٔ کلاینت و نه در
  // خروجی عمومی. منبع: همان جدولی که از Word خوانده شد.
  const keyTables: Record<string, unknown> = {};
  for (const { record, keyByBooklet } of parsed) {
    for (const booklet of record.booklets) {
      const keys = keyByBooklet.get(booklet.bookletNumber);
      if (!keys || keys.size === 0) continue;
      keyTables[booklet.examId] = {
        examId: booklet.examId,
        bookletControlCode: booklet.bookletControlCode,
        sourcePath: record.sourcePath,
        sourceSha256: record.sourceSha256,
        base: '1-based question number, 1-based option number as printed in the Word key table',
        keys: Object.fromEntries([...keys.entries()].sort((a, b) => a[0] - b[0])),
      };
    }
  }
  fs.mkdirSync('apps/worker/src/data', { recursive: true });
  fs.writeFileSync(
    'apps/worker/src/data/exam-docx-key-tables.json',
    `${JSON.stringify(
      {
        generatedAt: GENERATED_AT,
        note: 'کلیدهای جدول Word به‌صورت خام (شماره سؤال ۱-based، گزینه ۱-based چاپی). فقط سمت سرور؛ در بستهٔ کلاینت و خروجی آفلاین استفاده نمی‌شود.',
        booklets: keyTables,
      },
      null,
      2
    )}\n`,
    'utf8'
  );

  fs.writeFileSync(path.join(OUT_DIR, 'docx-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'exam-section-ranges.json'), `${JSON.stringify(ranges, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(OUT_DIR, 'docx-parse-report.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const inventoryLines = [
    '# موجودی منبع Word دفترچه‌ها',
    '',
    `**تاریخ:** ${GENERATED_AT} · **ابزار:** \`scripts/exams/build-docx-source-registry.mts\` · **داده:** \`content/exam-sources/docx-manifest.json\``,
    '',
    'همهٔ اعداد این گزارش از فایل‌های tracked مشتق شده‌اند. هیچ PDF باز نشده و هیچ OCR جدیدی اجرا نشده است. هویت از سربرگ داخل سند خوانده می‌شود، نه از نام فایل؛ تنها استثنای مستند، سال دفترچه‌های زبان عمومی ۱۴۰۰ است که در سربرگ نیست و با هم‌خوانی کد کنترل از نام فایل گرفته می‌شود (`examYearEvidence = filename_derived`).',
    '',
    '## ۱. خلاصه',
    '',
    '| سنجه | تعداد |',
    '|---|---:|',
    `| فایل Word کشف‌شده | ${number(manifest.sourceCount)} |`,
    `| سند canonical | ${number(manifest.counts.canonical)} |`,
    `| سند variant | ${number(manifest.counts.variant)} |`,
    `| سند تکراری با hash یکسان | ${number(manifest.counts.duplicate)} |`,
    `| سند ناقص (بدون بازه) | ${number(manifest.counts.incomplete)} |`,
    `| سند با هویت متناقض | ${number(manifest.counts.identityConflict)} |`,
    `| دفترچهٔ استخراج‌شده | ${number(manifest.counts.booklets)} |`,
    `| ردیف بازهٔ درس | ${number(manifest.counts.ranges)} |`,
    `| دفترچهٔ دارای جدول کلید | ${number(manifest.counts.keyedBooklets)} |`,
    '',
    '## ۲. فهرست اسناد',
    '',
    '| مسیر | ردهٔ منبع | مقطع | سال | مجموعه | کنترل | وضعیت | اطمینان هویت | دفترچه | بازه |',
    '|---|---|---|---:|---|---|---|---:|---:|---:|',
  ];
  for (const document of manifest.documents) {
    inventoryLines.push(
      `| \`${document.sourcePath}\` | ${document.sourceTier} | ${document.examLevel ?? '—'} | ${document.examYear ?? '—'} | ${document.examSetCode ?? '—'} | ${document.bookletControlCodes.join('، ') || '—'} | ${document.documentStatus} | ${document.identityConfidence} | ${number(document.booklets.length)} | ${number(document.booklets.reduce((total, booklet) => total + booklet.sections.length, 0))} |`
    );
  }
  if (duplicates.length > 0) {
    inventoryLines.push('', '## ۳. فایل‌های تکراری', '', '| sha256 | مسیرها |', '|---|---|');
    for (const duplicate of duplicates) {
      inventoryLines.push(`| \`${duplicate.sha256.slice(0, 16)}…\` | ${duplicate.paths.map((item) => `\`${item}\``).join('<br>')} |`);
    }
  }
  inventoryLines.push(
    '',
    '## ۴. محدودیت‌ها',
    '',
    '- فایل‌های OCR-editable دکتری فقط به‌عنوان Word خوانده شده‌اند؛ متن آن‌ها ممکن است نویز OCR داشته باشد و همین در ستون وضعیت/اطمینان دیده می‌شود.',
    '- سندی که جدول بازه ندارد «ناقص» است و بازه برایش ساخته نشده؛ هیچ بازه‌ای حدس زده نشده است.',
    '',
  );
  fs.writeFileSync(path.join(DOCS_DIR, 'DOCX_SOURCE_INVENTORY_FA.md'), `${inventoryLines.join('\n').trimEnd()}\n`, 'utf8');

  const rangeLines = [
    '# بازهٔ رسمی درس‌ها در دفترچه‌ها',
    '',
    `**تاریخ:** ${GENERATED_AT} · **ابزار:** \`scripts/exams/build-docx-source-registry.mts\` · **داده:** \`content/exam-sources/exam-section-ranges.json\``,
    '',
    'این جدول از «جدول مواد امتحانی» ابتدای دفترچه یا سربرگ بخش‌ها ساخته شده است. بازهٔ هر درس inclusive است و `computedCount = questionEnd - questionStart + 1`.',
    '',
    '| دفترچه | کنترل | منبع بازه | درس | از | تا | اعلام | محاسبه | وضعیت |',
    '|---|---|---|---|---:|---:|---:|---:|---|',
  ];
  for (const booklet of bookletRecords) {
    for (const section of booklet.sections) {
      rangeLines.push(
        `| \`${booklet.examId}\` | ${booklet.bookletControlCode} | ${section.evidenceKind} | ${section.courseSectionId ?? '—'} | ${number(section.questionStart)} | ${number(section.questionEnd)} | ${section.declaredCount === null ? '—' : number(section.declaredCount)} | ${number(section.computedCount)} | ${section.validationStatus} |`
      );
    }
  }
  rangeLines.push('', '## اختلاف‌ها و شکاف‌ها', '');
  if (rangeIssues.length === 0) {
    rangeLines.push('هیچ overlap، gap یا اختلاف شمارشی پیدا نشد.');
  } else {
    rangeLines.push('| دفترچه | نوع | جزئیات |', '|---|---|---|');
    for (const issue of rangeIssues) {
      rangeLines.push(`| \`${issue.examId}\` | ${issue.kind} | ${issue.detail.replace(/\|/g, '\\|')} |`);
    }
  }
  rangeLines.push('');
  fs.writeFileSync(path.join(DOCS_DIR, 'EXAM_SECTION_RANGES_FA.md'), `${rangeLines.join('\n').trimEnd()}\n`, 'utf8');

  console.log(
    `docx registry written | sources: ${manifest.sourceCount} | booklets: ${manifest.counts.booklets} | ranges: ${manifest.counts.ranges} | issues: ${rangeIssues.length} | canonical: ${manifest.counts.canonical} | incomplete: ${manifest.counts.incomplete} | conflict: ${manifest.counts.identityConflict}`
  );
}

// اجرای مستقیم؛ import برای تست نباید فایل تولید کند.
if (process.argv[1] && /build-docx-source-registry/.test(process.argv[1])) main();
