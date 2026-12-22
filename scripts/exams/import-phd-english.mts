/**
 * PhD general-English Word importer (three clean owner-Word booklets 1398/1400/1401).
 *
 * Parses the three booklets
 *   - konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1398_801C.docx
 *   - konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1400_551C.docx  (year ONLY in filename)
 *   - konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1401_151.docx
 * with tools/exam-import/parse-phd-english-docx.py and emits:
 *   - src/data/phdEnglishDocx.ts (questions + booklet registry, NO keys)
 *   - content/exam-import-staging/phd-english-1398-1401-20261221/import-report.json
 *   - updates the q.phdeng.* rows of content/questions/bank-official_traced_phd.json
 *   - content/exam-key-evidence/phd-english-duplicate-options-review.json
 *
 * Policy:
 *   - these booklets are general-English sections, not a numbered PhD collection;
 *     examSetCode stays null on purpose (no 2162 code is fabricated).
 *   - identity (year / booklet control code / booklet number / printed range) is
 *     cross-checked against content/exam-sources/docx-manifest.json; a mismatch
 *     quarantines the whole booklet.
 *   - the year 1400 is only in the filename. That single exception is explicit
 *     (yearEvidence = filename_derived) and accepted only when the filename control
 *     code equals the header control code.
 *   - printed numbering 131..160 stays in staging/sourceReference; local numbering
 *     1..30 is used for ids, bookletQuestionNumber and exam-map ranges.
 *   - no answer key is ever inferred; every question stays keyless.
 *
 * Run: npm run import:exam-phd-english
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAGING_PATH = 'content/exam-import-staging/phd-english-1398-1401-20261221/staging.json';
const REPORT_PATH = 'content/exam-import-staging/phd-english-1398-1401-20261221/import-report.json';
const GENERATED_TS_PATH = 'src/data/phdEnglishDocx.ts';
const BANK_PATH = 'content/questions/bank-official_traced_phd.json';
const DUPLICATE_REVIEW_PATH = 'content/exam-key-evidence/phd-english-duplicate-options-review.json';

interface StagingQuestion {
  number: number;
  printedNumber: number;
  sectionOrdinal: number | null;
  sectionTitleRaw: string | null;
  passage: string | null;
  passageLabel: string | null;
  stem: string;
  options: string[];
  sourceBlockIndex: number;
  optionTableBlocks: number[];
  optionParagraphBlocks: number[];
}
interface StagingDoc {
  sourceFile: string;
  sourceSha256: string;
  sizeBytes: number;
  identity: {
    examLevel: string;
    role: string;
    examYear: number | null;
    yearEvidence: string;
    yearEvidenceDetail: string;
    examSetCode: string | null;
    bookletNumber: string;
    bookletControlCode: string | null;
    controlEvidence: string | null;
    declaredQuestionCount: number | null;
    printedQuestionStart: number | null;
    printedQuestionEnd: number | null;
    durationMinutes: number | null;
    examDate: string | null;
  };
  sections: Array<{
    sectionOrdinal: number;
    labelRaw: string;
    sectionTitleRaw: string;
    courseSectionId: string | null;
    printedQuestionStart: number;
    printedQuestionEnd: number;
    questionStart: number;
    questionEnd: number;
    sourceBlockIndex: number;
    rawHeading: string;
  }>;
  questionCount: number;
  questions: StagingQuestion[];
  rejected: Array<{ number: number; printedNumber?: number; reason: string }>;
  declaredRows: number;
  answerKey: { hasKeyTable: boolean; answerKeyCount: number; source: string };
  anomalies: string[];
}
interface StagingFile {
  documents: StagingDoc[];
}

function runParser(): void {
  const candidates = process.env.PYTHON ? [process.env.PYTHON] : ['python3', 'python'];
  let lastError = '';
  for (const python of candidates) {
    const result = spawnSync(python, ['-I', 'tools/exam-import/parse-phd-english-docx.py', STAGING_PATH], {
      cwd: root,
      encoding: 'utf8',
    });
    if (result.status === 0) return;
    lastError = `${python}: ${result.error?.message ?? result.stderr ?? ''}`.slice(0, 400);
  }
  throw new Error(`PhD general-English parser failed: ${lastError}`);
}

const faDigits = (value: number): string => String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const SECTION_COMPONENT: Array<{
  pattern: RegExp;
  sectionId: 'grammar' | 'vocabulary' | 'reading_comprehension';
  title: string;
  lessonId: string;
}> = [
  {
    pattern: /^grammar$/i,
    sectionId: 'grammar',
    title: 'گرامر',
    lessonId: 'lesson.phdEnglish.s1',
  },
  {
    pattern: /^vocabulary$/i,
    sectionId: 'vocabulary',
    title: 'واژگان',
    lessonId: 'lesson.phdEnglish.s2',
  },
  {
    pattern: /^reading\s+comprehension$/i,
    sectionId: 'reading_comprehension',
    title: 'درک مطلب',
    lessonId: 'lesson.phdEnglish.s3',
  },
];

const EXPECTED_CONTROL: Record<number, string> = {
  1398: '801C',
  1400: '551C',
  1401: '151',
};

const normalizeText = (text: string): string =>
  text
    .replace(/[\u200c\u200e\u200f\u0640]/g, ' ')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

const fingerprint = (stem: string, options: string[]): string =>
  createHash('sha256')
    .update(`${normalizeText(stem)}\u0000${options.map(normalizeText).join('\u0001')}`)
    .digest('hex');

const normalizeOption = (value: string): string => value.replace(/[\u200c\s]+/g, ' ').trim();

function main(): void {
  runParser();
  const staging = JSON.parse(readFileSync(join(root, STAGING_PATH), 'utf8')) as StagingFile;
  const docxManifest = JSON.parse(readFileSync(join(root, 'content/exam-sources/docx-manifest.json'), 'utf8')) as {
    documents: Array<{
      sourcePath: string;
      sourceSha256: string;
      examLevel: string | null;
      examYear: number | null;
      examYearEvidence?: string | null;
      examSetCode: string | null;
      bookletControlCodes: string[];
      booklets?: Array<{
        bookletControlCode: string;
        declaredQuestionCount: number | null;
        sections: Array<{
          sectionOrdinal: number;
          sectionTitleRaw: string;
          courseSectionId: string | null;
          questionStart: number;
          questionEnd: number;
          printedQuestionStart?: number;
          printedQuestionEnd?: number;
        }>;
      }>;
    }>;
  };
  const manifestByPath = new Map(docxManifest.documents.map((doc) => [doc.sourcePath, doc]));

  const generatedQuestions: Array<Record<string, unknown>> = [];
  const booklets: Array<Record<string, unknown>> = [];
  const report: Array<Record<string, unknown>> = [];
  const exceptions: Array<Record<string, unknown>> = [];
  const fingerprintGroups = new Map<string, string[]>();
  const answerKeyEvidencePath = join(root, 'content/exam-key-evidence/phd-answer-key-sources.json');
  const externalKeys: Record<string, unknown> = existsSync(answerKeyEvidencePath)
    ? ((JSON.parse(readFileSync(answerKeyEvidencePath, 'utf8')) as { keys?: Record<string, unknown> }).keys ?? {})
    : {};

  const seenYears = new Set<number>();

  for (const doc of staging.documents) {
    const identity = doc.identity;
    const year = identity.examYear;
    const control = identity.bookletControlCode;
    const manifestDoc = manifestByPath.get(doc.sourceFile);
    const identityErrors: string[] = [];
    if (identity.examLevel !== 'doctorate') identityErrors.push(`exam_level:${identity.examLevel}`);
    if (identity.role !== 'english_general') identityErrors.push(`role:${identity.role}`);
    if (identity.examSetCode !== null) identityErrors.push(`set_code_mismatch:${identity.examSetCode}`);
    if (year === null || !(year in EXPECTED_CONTROL)) identityErrors.push(`year_unexpected:${year}`);
    else if (EXPECTED_CONTROL[year] !== control) identityErrors.push(`control_mismatch:${control}!=${EXPECTED_CONTROL[year]}`);
    if (year === 1400) {
      if (identity.yearEvidence !== 'filename_derived') identityErrors.push(`year_evidence_expected_filename_derived:${identity.yearEvidence}`);
    } else if (identity.yearEvidence !== 'header_text') {
      identityErrors.push(`year_evidence_unexpected:${identity.yearEvidence}`);
    }
    if (!manifestDoc) identityErrors.push('not_in_docx_manifest');
    else {
      if (manifestDoc.sourceSha256 !== doc.sourceSha256) identityErrors.push('sha256_mismatch');
      if (manifestDoc.examLevel !== 'doctorate') identityErrors.push(`manifest_level:${manifestDoc.examLevel}`);
      if (manifestDoc.examYear !== year) identityErrors.push(`manifest_year:${manifestDoc.examYear}`);
      if (manifestDoc.examSetCode !== null) identityErrors.push(`manifest_set:${manifestDoc.examSetCode}`);
      if (manifestDoc.examYearEvidence !== undefined && manifestDoc.examYearEvidence !== identity.yearEvidence) {
        identityErrors.push(`manifest_year_evidence:${manifestDoc.examYearEvidence}`);
      }
      if (!control || !manifestDoc.bookletControlCodes.includes(control)) {
        identityErrors.push(`manifest_control:${manifestDoc.bookletControlCodes.join(',')}`);
      }
    }
    if (year !== null) {
      if (seenYears.has(year)) identityErrors.push('duplicate_year');
      seenYears.add(year);
    }
    if (identityErrors.length > 0) {
      exceptions.push({
        type: 'booklet_quarantined',
        sourceFile: doc.sourceFile,
        year,
        control,
        reasons: identityErrors,
        candidates: doc.questions.length,
      });
      report.push({
        year,
        code: 'ENG',
        control,
        declared: identity.declaredQuestionCount ?? 0,
        parsed: doc.questions.length,
        accepted: 0,
        rejected: 0,
        duplicate_candidates: 0,
        keyed: 0,
        keyless: 0,
        incomplete: doc.rejected.length,
        unmapped: 0,
        quarantined: doc.questions.length,
        identityErrors,
        sourceFile: doc.sourceFile,
        sourceSha256: doc.sourceSha256,
        declaredVerified: false,
      });
      continue;
    }

    const yearNum = year as number;
    const controlCode = control as string;
    const manifestBooklet = manifestDoc?.booklets?.find((item) => item.bookletControlCode === controlCode);
    const sectionsResolved = doc.sections.map((section) => {
      const component = SECTION_COMPONENT.find((item) => item.pattern.test(section.sectionTitleRaw));
      const start = section.questionStart;
      const end = section.questionEnd;
      const manifestSection = manifestBooklet?.sections.find((item) => item.sectionOrdinal === section.sectionOrdinal);
      if (manifestSection) {
        if (manifestSection.questionStart !== start || manifestSection.questionEnd !== end) {
          exceptions.push({
            type: 'section_range_mismatch_with_manifest',
            sectionOrdinal: section.sectionOrdinal,
            staging: { start, end },
            manifest: { start: manifestSection.questionStart, end: manifestSection.questionEnd },
            sourceFile: doc.sourceFile,
          });
        }
        if (component && manifestSection.courseSectionId !== component.sectionId) {
          exceptions.push({
            type: 'section_course_id_mismatch_with_manifest',
            sectionOrdinal: section.sectionOrdinal,
            staging: component.sectionId,
            manifest: manifestSection.courseSectionId,
            sourceFile: doc.sourceFile,
          });
        }
        if (
          manifestSection.printedQuestionStart !== section.printedQuestionStart ||
          manifestSection.printedQuestionEnd !== section.printedQuestionEnd
        ) {
          exceptions.push({
            type: 'section_printed_range_mismatch_with_manifest',
            sectionOrdinal: section.sectionOrdinal,
            staging: { printedStart: section.printedQuestionStart, printedEnd: section.printedQuestionEnd },
            manifest: {
              printedStart: manifestSection.printedQuestionStart ?? null,
              printedEnd: manifestSection.printedQuestionEnd ?? null,
            },
            sourceFile: doc.sourceFile,
          });
        }
      }
      return { ...section, component };
    });
    const sectionFor = (ordinal: number | null) => sectionsResolved.find((s) => s.sectionOrdinal === ordinal);

    let accepted = 0;
    let rejectedCount = 0;
    let unmapped = 0;
    const rejectedByReason: Record<string, number> = {};
    for (const rejected of doc.rejected) {
      rejectedCount += 1;
      rejectedByReason[rejected.reason] = (rejectedByReason[rejected.reason] ?? 0) + 1;
      exceptions.push({
        type: 'question_rejected',
        questionId: `q.phdeng.${yearNum}.${controlCode}.${rejected.number}`,
        year: yearNum,
        control: controlCode,
        number: rejected.number,
        printedNumber: rejected.printedNumber ?? null,
        reasonCode: rejected.reason,
        sourceFile: doc.sourceFile,
        sourceSha256: doc.sourceSha256,
        locator: { questionNumber: rejected.number },
      });
    }

    for (const question of doc.questions) {
      const section = sectionFor(question.sectionOrdinal);
      const component = section?.component;
      const id = `q.phdeng.${yearNum}.${controlCode}.${question.number}`;
      if (!component) {
        unmapped += 1;
        rejectedCount += 1;
        rejectedByReason.unmapped_section = (rejectedByReason.unmapped_section ?? 0) + 1;
        exceptions.push({
          type: 'question_rejected',
          questionId: id,
          year: yearNum,
          control: controlCode,
          number: question.number,
          printedNumber: question.printedNumber,
          reasonCode: 'unmapped_section',
          sectionTitleRaw: question.sectionTitleRaw,
          sourceFile: doc.sourceFile,
        });
        continue;
      }
      const options = question.options;
      if (options.length !== 4 || options.some((option) => !option.trim())) {
        rejectedCount += 1;
        rejectedByReason.incomplete_options = (rejectedByReason.incomplete_options ?? 0) + 1;
        exceptions.push({ type: 'question_rejected', questionId: id, reasonCode: 'incomplete_options', sourceFile: doc.sourceFile });
        continue;
      }
      if (id in externalKeys) {
        throw new Error(`PhD general-English external key evidence needs manual identity review: ${id}`);
      }
      const text = question.passage ? `${question.passage}\n\n${question.stem}` : question.stem;
      const sourceRef =
        `کنکور دکتری زبان انگلیسی عمومی ${yearNum} (کد کنترل ${controlCode}) — بخش «${component.title}» — ` +
        `سؤال ${faDigits(question.printedNumber)} (شمارهٔ محلی ${faDigits(question.number)}) — ` +
        'متن از فایل Word رسمی مالک — کلید رسمی در منابع بررسی‌شده در دسترس نیست';
      generatedQuestions.push({
        id,
        nodeId: 'phd.general_english',
        examYear: yearNum,
        examLevel: 'دکتری',
        role: 'english_general',
        bookletQuestionNumber: question.number,
        printedQuestionNumber: question.printedNumber,
        courseSectionId: component.sectionId,
        courseSectionTitle: component.title,
        designedFromTextbook:
          `دفترچهٔ رسمی دکتری زبان انگلیسی عمومی ${yearNum} — کد کنترل ${controlCode}` +
          (identity.yearEvidence === 'filename_derived' ? ' — سال از نام فایل (filename_derived)' : ''),
        sourceReference: sourceRef,
        text,
        options,
        expectedTimeMs: 45_000,
        answerKeyStatus: 'missing',
      });
      const fp = fingerprint(question.stem, options);
      if (!fingerprintGroups.has(fp)) fingerprintGroups.set(fp, []);
      fingerprintGroups.get(fp)!.push(id);
      accepted += 1;
    }

    const keyedInBooklet = doc.answerKey.hasKeyTable || doc.answerKey.answerKeyCount > 0;
    if (keyedInBooklet) throw new Error('PhD general-English unexpected key table: manual review required');

    booklets.push({
      year: yearNum,
      examSetCode: null,
      bookletNumber: identity.bookletNumber,
      bookletControlCode: controlCode,
      role: 'english_general',
      title: sectionsResolved.map((s) => s.component?.title ?? s.sectionTitleRaw).join(' — '),
      totalQuestionsInBooklet: identity.declaredQuestionCount,
      parsedQuestionParagraphs: doc.questionCount,
      docxKeyCount: doc.answerKey.answerKeyCount,
      declaredVerified:
        accepted === identity.declaredQuestionCount &&
        doc.anomalies.length === 0 &&
        doc.rejected.length === 0,
      declaredEvidence: [
        'content/exam-sources/docx-manifest.json',
        'content/exam-import-staging/phd-english-1398-1401-20261221/import-report.json',
      ],
      yearEvidence: identity.yearEvidence,
      yearEvidenceDetail: identity.yearEvidenceDetail,
      durationMinutes: identity.durationMinutes,
      examDate: identity.examDate,
      printedQuestionStart: identity.printedQuestionStart,
      printedQuestionEnd: identity.printedQuestionEnd,
      sections: sectionsResolved.map((s) => ({
        title: s.component?.title ?? s.sectionTitleRaw,
        sectionId: s.component?.sectionId ?? null,
        fromQuestion: s.questionStart,
        toQuestion: s.questionEnd,
        printedFromQuestion: s.printedQuestionStart,
        printedToQuestion: s.printedQuestionEnd,
        lessonId: s.component?.lessonId ?? null,
      })),
      sourceFile: doc.sourceFile,
      sourceSha256: doc.sourceSha256,
    });

    report.push({
      year: yearNum,
      code: 'ENG',
      control: controlCode,
      yearEvidence: identity.yearEvidence,
      declared: identity.declaredQuestionCount,
      printedRange: [identity.printedQuestionStart, identity.printedQuestionEnd],
      parsed: doc.questionCount,
      accepted,
      rejected: rejectedCount,
      duplicate_candidates: 0,
      keyed: 0,
      keyless: accepted,
      incomplete: rejectedCount,
      unmapped,
      rejectedByReason,
      answerKey: {
        state: 'missing',
        reason: 'no_key_table_in_docx_and_no_published_english_general_evidence',
        count: 0,
      },
      sections: sectionsResolved.map((s) => ({
        title: s.component?.title ?? s.sectionTitleRaw,
        sectionId: s.component?.sectionId ?? null,
        from: s.questionStart,
        to: s.questionEnd,
        printedFrom: s.printedQuestionStart,
        printedTo: s.printedQuestionEnd,
        lessonId: s.component?.lessonId ?? null,
      })),
      sourceFile: doc.sourceFile,
      sourceSha256: doc.sourceSha256,
      declaredVerified:
        doc.anomalies.length === 0 &&
        doc.rejected.length === 0 &&
        accepted === identity.declaredQuestionCount,
    });
  }

  let duplicateCandidates = 0;
  for (const [fp, ids] of fingerprintGroups) {
    if (ids.length < 2) continue;
    duplicateCandidates += ids.length - 1;
    exceptions.push({
      type: 'duplicate_candidate_not_merged',
      fingerprint: fp,
      questionIds: [...ids].sort(),
      policy: 'no_auto_merge_without_review',
    });
  }
  for (const row of report) {
    if (typeof row.year === 'number' && duplicateCandidates > 0) {
      let count = 0;
      for (const ids of fingerprintGroups.values()) {
        if (ids.length > 1 && ids.some((id) => id.startsWith(`q.phdeng.${row.year}.`))) count += 1;
      }
      row.duplicate_candidates = count;
    }
  }

  const structuralExceptions = exceptions.filter(
    (item) =>
      item.type === 'booklet_quarantined' ||
      item.type === 'section_range_mismatch_with_manifest' ||
      item.type === 'section_course_id_mismatch_with_manifest' ||
      item.type === 'section_printed_range_mismatch_with_manifest',
  );
  const allDeclaredVerified =
    report.length === 3 && report.every((row) => row.declaredVerified === true && row.year !== null);
  if (structuralExceptions.length > 0 || staging.documents.length !== 3 || !allDeclaredVerified) {
    throw new Error(
      `PhD general-English import failed validation: documents=${staging.documents.length} ` +
        `accepted=${report.reduce((sum, row) => sum + Number(row.accepted ?? 0), 0)} ` +
        `declared=${report.reduce((sum, row) => sum + Number(row.declared ?? 0), 0)} ` +
        `structuralExceptions=${structuralExceptions.length}`,
    );
  }

  // Deterministic TS generation.
  const header = `/**
 * GENERATED FILE — دست نزنید.
 *
 * سؤال‌های دفترچه‌های رسمی دکتری زبان انگلیسی عمومی (۱۳۹۸، ۱۴۰۰ و ۱۴۰۱) که از فایل Word
 * رسمی مالک استخراج شده‌اند. شناسه: q.phdeng.<سال>.<کد کنترل>.<شمارهٔ محلی ۱..۳۰>.
 * examSetCode عمداً null است؛ این دفترچه‌ها بخش زبان عمومی‌اند و کد مجموعهٔ ۲۱۶۲
 * برایشان جعل نمی‌شود. سال ۱۴۰۰ فقط در نام فایل است (yearEvidence = filename_derived).
 * هیچ کلید پاسخی در این فایل نیست.
 *
 * بازتولید: npm run import:exam-phd-english
 */
import type { YearlyKonkorQuestion } from './yearlyKonkorExams';

export interface PhdEnglishBooklet {
  year: number;
  examSetCode: null;
  bookletNumber: string;
  bookletControlCode: string;
  role: 'english_general';
  title: string;
  totalQuestionsInBooklet: number | null;
  parsedQuestionParagraphs: number;
  docxKeyCount: number;
  declaredVerified?: boolean;
  declaredEvidence?: string[];
  yearEvidence: string;
  yearEvidenceDetail: string;
  durationMinutes: number | null;
  examDate: string | null;
  printedQuestionStart: number | null;
  printedQuestionEnd: number | null;
  sections: Array<{
    title: string;
    sectionId: string | null;
    fromQuestion: number;
    toQuestion: number;
    printedFromQuestion: number;
    printedToQuestion: number;
    lessonId: string | null;
  }>;
  sourceFile: string;
  sourceSha256: string;
}

export const PHD_ENGLISH_DOCX_QUESTIONS: YearlyKonkorQuestion[] = ${JSON.stringify(generatedQuestions)} as unknown as YearlyKonkorQuestion[];

export const PHD_ENGLISH_BOOKLETS: PhdEnglishBooklet[] = ${JSON.stringify(booklets, null, 2)};
`;
  writeFileSync(join(root, GENERATED_TS_PATH), header, 'utf8');

  // Idempotent update of the PhD bank: replace q.phdeng.* rows, keep every other row
  // byte-for-byte. No correctOption/explanation is written for keyless questions.
  const bank = JSON.parse(readFileSync(join(root, BANK_PATH), 'utf8')) as {
    counts?: Record<string, number>;
    questions: Array<Record<string, unknown>>;
    [key: string]: unknown;
  };
  const otherQuestions = (bank.questions ?? []).filter((q) => !String(q.id).startsWith('q.phdeng.'));
  const englishBankRows = generatedQuestions.map((q) => ({
    id: q.id,
    tier: 'official_traced_phd',
    examLevel: 'دکتری',
    examYear: q.examYear,
    bookletCode: null,
    bookletQuestionNumber: q.bookletQuestionNumber,
    courseId: null,
    courseSectionId: q.courseSectionId,
    sourceNodeId: q.nodeId,
    sourceReference: q.sourceReference,
    questionText: q.text,
    options: q.options,
    expectedTimeMs: q.expectedTimeMs,
    difficulty: 'unclassified',
    cognitiveLevel: 'unclassified',
    questionType: 'official_traced',
    verificationStatus: 'transcribed_pending_key_review',
    reviewStatus: 'not_reviewed',
    // سند Word رسمی مالک (owner_attested_permission)؛ این وضعیت به‌معنی تأیید کلید پاسخ نیست.
    copyrightStatus: 'owner_attested_permission',
  }));
  bank.questions = [...otherQuestions, ...englishBankRows];
  bank.counts = {
    ...(bank.counts ?? {}),
    total: bank.questions.length,
    official_traced_phd: bank.questions.length,
    phdEnglish: englishBankRows.length,
  };

  // corpusTotal مجموع سه فایل بانک است؛ با افزودن/حذف مهارشدهٔ ردیف‌های زبان عمومی
  // هر سه فایل را همگام نگه می‌داریم تا قرارداد `questionBank.test.ts` نشکند.
  const bankFiles = [
    { path: 'content/questions/bank-official_traced_arshad.json' },
    { path: BANK_PATH },
    { path: 'content/questions/bank-quarantine.json' },
  ];
  const loadedBanks = bankFiles.map(({ path }) => {
    if (path === BANK_PATH) return { path, data: bank };
    return {
      path,
      data: JSON.parse(readFileSync(join(root, path), 'utf8')) as {
        counts?: Record<string, number>;
        questions: Array<Record<string, unknown>>;
        [key: string]: unknown;
      },
    };
  });
  const corpusTotal = loadedBanks.reduce((sum, entry) => sum + entry.data.questions.length, 0);
  for (const entry of loadedBanks) {
    entry.data.counts = { ...(entry.data.counts ?? {}), corpusTotal };
    writeFileSync(join(root, entry.path), `${JSON.stringify(entry.data, null, 2)}\n`, 'utf8');
  }

  const reportPayload = {
    schemaVersion: 'phd-english-import-report-v1',
    generatedBy: 'scripts/exams/import-phd-english.mts',
    staging: STAGING_PATH,
    policy:
      'هویت از سربرگ Word و جدول manifest تطبیق داده می‌شود؛ اختلاف کل دفترچه را قرنطینه می‌کند. ' +
      'examSetCode برای بخش زبان عمومی null است. سال ۱۴۰۰ فقط با هم‌خوانی کد کنترل از نام فایل ' +
      '(filename_derived) پذیرفته می‌شود. کلید پاسخ حدس زده نمی‌شود. شمارهٔ چاپی ۱۳۱..۱۶۰ حفظ و ' +
      'شمارهٔ محلی ۱..۳۰ برای شناسه و بازهٔ درس استفاده می‌شود.',
    totals: {
      documents: staging.documents.length,
      declared: report.reduce((sum, row) => sum + Number(row.declared ?? 0), 0),
      parsed: report.reduce((sum, row) => sum + Number(row.parsed ?? 0), 0),
      accepted: report.reduce((sum, row) => sum + Number(row.accepted ?? 0), 0),
      rejected: report.reduce((sum, row) => sum + Number(row.rejected ?? 0), 0),
      duplicate_candidates: duplicateCandidates,
      keyed: 0,
      keyless: report.reduce((sum, row) => sum + Number(row.keyless ?? 0), 0),
      incomplete: report.reduce((sum, row) => sum + Number(row.incomplete ?? 0), 0),
      unmapped: report.reduce((sum, row) => sum + Number(row.unmapped ?? 0), 0),
    },
    byYear: report,
    keylessQuestions: generatedQuestions.map((question) => ({
      id: question.id,
      reason: 'missing_answer_key',
      sourceFile: report.find((row) => String(question.id).includes(`.${row.year}.${row.control}.`))?.sourceFile ?? null,
    })),
    exceptions,
    answerKeyPolicy: {
      state: 'missing',
      reason: 'the three general-English Word booklets contain no key table and no published evidence exists in repo',
      conflicts: [],
      countByYear: Object.fromEntries(
        report.map((row) => [String(row.year), { verified: 0, missing: Number(row.accepted ?? 0), conflict: 0 }]),
      ),
    },
    sourceFiles: staging.documents.map((doc) => ({
      sourceFile: doc.sourceFile,
      sha256: doc.sourceSha256,
      identity: doc.identity,
      sections: doc.sections,
      declaredRows: doc.declaredRows,
    })),
  };
  mkdirSync(dirname(join(root, REPORT_PATH)), { recursive: true });
  writeFileSync(join(root, REPORT_PATH), `${JSON.stringify(reportPayload, null, 2)}\n`, 'utf8');

  // ثبت مستقیم تکرار گزینه‌ها در Word مالک (اگر وجود داشته باشد) به‌عنوان شاهد منبع؛
  // این تکرارها اصیل‌اند و حذف/تغییر نمی‌شوند.
  const duplicateItems: Array<Record<string, unknown>> = [];
  for (const doc of staging.documents) {
    const year = doc.identity.examYear;
    const control = doc.identity.bookletControlCode;
    if (year === null || !control) continue;
    for (const question of doc.questions) {
      const groups = new Map<string, number[]>();
      question.options.forEach((option, index) => {
        const key = normalizeOption(option);
        groups.set(key, [...(groups.get(key) ?? []), index + 1]);
      });
      const duplicateGroups = [...groups.entries()]
        .filter(([, indexes]) => indexes.length > 1)
        .map(([, indexes]) => ({
          indexes: indexes.sort((a, b) => a - b),
          text: question.options[indexes[0] - 1],
        }));
      if (duplicateGroups.length === 0) continue;
      duplicateItems.push({
        id: `q.phdeng.${year}.${control}.${question.number}`,
        duplicateGroups,
        status: 'source_docx_duplicate_confirmed',
        sourceFile: doc.sourceFile,
        sourceSha256: doc.sourceSha256,
        locator: {
          examYear: year,
          bookletControlCode: control,
          questionNumber: question.number,
          printedQuestionNumber: question.printedNumber,
        },
        policy: 'preserve_exact_word_options_no_auto_edit',
      });
    }
  }
  const duplicateReview = {
    schemaVersion: 'phd-english-duplicate-options-review-v1',
    generatedBy: 'scripts/exams/import-phd-english.mts',
    note: 'گزینه‌های هم‌متن در Word رسمی مالک حفظ شده‌اند؛ این فهرست شاهد منبع برای ممیزی است.',
    items: duplicateItems.sort((a, b) => String(a.id).localeCompare(String(b.id), 'en')),
  };
  writeFileSync(join(root, DUPLICATE_REVIEW_PATH), `${JSON.stringify(duplicateReview, null, 2)}\n`, 'utf8');

  console.log(
    `phd english: documents=${staging.documents.length} declared=${reportPayload.totals.declared} ` +
      `parsed=${reportPayload.totals.parsed} accepted=${reportPayload.totals.accepted} ` +
      `rejected=${reportPayload.totals.rejected} keyless=${reportPayload.totals.keyless} ` +
      `duplicate_candidates=${duplicateCandidates} duplicate_option_items=${duplicateItems.length}`,
  );
}

main();
