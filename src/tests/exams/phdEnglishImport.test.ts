/**
 * قرارداد واردسازی دفترچه‌های مستقل دکتری زبان انگلیسی عمومی (۱۳۹۸، ۱۴۰۰ و ۱۴۰۱).
 *
 * این تست‌ها قفل می‌کنند که ۹۰ سؤال از سه Word رسمی مالک با کد کنترل صریح و
 * بدون جعل کد مجموعهٔ ۲۱۶۲ (examSetCode = null) وارد شده‌اند، سال ۱۴۰۰ فقط
 * با شاهد filename_derived پذیرفته شده، بخش‌ها و شمارهٔ چاپی ۱۳۱–۱۶۰ حفظ شده‌اند،
 * هیچ کلید حدسی ساخته نشده و گزارش/staging/manifest/بانک با هم reconcile‌اند.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  PHD_ENGLISH_BOOKLETS,
  PHD_ENGLISH_DOCX_QUESTIONS,
} from '../../data/phdEnglishDocx';

const stagingDir = join('content', 'exam-import-staging', 'phd-english-1398-1401-20261221');

const report = JSON.parse(readFileSync(join(process.cwd(), stagingDir, 'import-report.json'), 'utf8')) as {
  schemaVersion: string;
  totals: Record<string, number>;
  byYear: Array<{
    year: number;
    code: string;
    control: string;
    yearEvidence: string;
    declared: number;
    printedRange: [number, number];
    parsed: number;
    accepted: number;
    rejected: number;
    keyed: number;
    keyless: number;
    answerKey: { state: string; count: number };
    sections: Array<{
      title: string;
      sectionId: string;
      from: number;
      to: number;
      printedFrom: number;
      printedTo: number;
      lessonId: string | null;
    }>;
    sourceFile: string;
    sourceSha256: string;
  }>;
  keylessQuestions: Array<{ id: string; reason: string }>;
  exceptions: unknown[];
  answerKeyPolicy: { state: string; countByYear: Record<string, { missing: number }> };
};

const staging = JSON.parse(readFileSync(join(process.cwd(), stagingDir, 'staging.json'), 'utf8')) as {
  schemaVersion: string;
  sourceCount: number;
  documents: Array<{
    sourceFile: string;
    sourceSha256: string;
    questionCount: number;
    rejected: unknown[];
    anomalies: string[];
    identity: {
      examSetCode: string | null;
      examYear: number | null;
      yearEvidence: string;
      yearEvidenceDetail: string;
      bookletNumber: string;
      bookletControlCode: string | null;
      printedQuestionStart: number | null;
      printedQuestionEnd: number | null;
    };
    questions: Array<{
      number: number;
      printedNumber: number;
      sectionOrdinal: number | null;
      passage: string | null;
    }>;
  }>;
};

const manifest = JSON.parse(
  readFileSync(
    join(
      process.cwd(),
      'content',
      'exam-map',
      'exams',
      'sanjesh',
      'doctorate',
      'english-general',
      'question-manifest.json',
    ),
    'utf8',
  ),
) as {
  examId: string;
  total: number;
  byYear: Record<string, { count: number }>;
  byLesson: Record<string, { count: number }>;
  placementStatusCounts: Record<string, number>;
};

const bank = JSON.parse(
  readFileSync(join(process.cwd(), 'content', 'questions', 'bank-official_traced_phd.json'), 'utf8'),
) as {
  questions: Array<{
    id: string;
    examYear: number;
    bookletCode: string | null;
    bookletQuestionNumber: number;
    sourceNodeId: string;
    options: string[];
    sourceReference: string;
  }>;
};

const duplicateReview = JSON.parse(
  readFileSync(
    join(process.cwd(), 'content', 'exam-key-evidence', 'phd-english-duplicate-options-review.json'),
    'utf8',
  ),
) as { schemaVersion: string; items: unknown[] };

const bankEnglish = bank.questions.filter((row) => row.id.startsWith('q.phdeng.'));

describe('واردسازی دکتری زبان انگلیسی عمومی (۱۳۹۸، ۱۴۰۰، ۱۴۰۱)', () => {
  it('۹۰ سؤال با شناسهٔ قطعی و کد کنترل صریح هر سال دارد', () => {
    expect(PHD_ENGLISH_DOCX_QUESTIONS).toHaveLength(90);
    const ids = PHD_ENGLISH_DOCX_QUESTIONS.map((question) => String(question.id));
    expect(new Set(ids).size).toBe(90);
    const expected: Record<number, { control: string; count: number }> = {
      1398: { control: '801C', count: 30 },
      1400: { control: '551C', count: 30 },
      1401: { control: '151', count: 30 },
    };
    for (const [yearKey, config] of Object.entries(expected)) {
      const year = Number(yearKey);
      const rows = PHD_ENGLISH_DOCX_QUESTIONS.filter((question) => question.examYear === year);
      expect(rows).toHaveLength(config.count);
      expect(rows.every((question) => question.id.startsWith(`q.phdeng.${year}.${config.control}.`))).toBe(
        true,
      );
      const localNumbers = rows
        .map((question) => Number(question.bookletQuestionNumber))
        .sort((a, b) => a - b);
      expect(localNumbers).toEqual(Array.from({ length: 30 }, (_, index) => index + 1));
      const printedNumbers = rows
        .map((question) => Number((question as unknown as Record<string, unknown>).printedQuestionNumber))
        .sort((a, b) => a - b);
      expect(printedNumbers).toEqual(Array.from({ length: 30 }, (_, index) => index + 131));
    }
    for (const question of PHD_ENGLISH_DOCX_QUESTIONS) {
      expect(String(question.id)).toMatch(/^q\.phdeng\.(1398|1400|1401)\.([A-Za-z0-9]+)\.\d+$/);
      expect(question.examLevel).toBe('دکتری');
      expect((question as unknown as Record<string, unknown>).role).toBe('english_general');
      expect(question.nodeId).toBe('phd.general_english');
      expect(question.expectedTimeMs).toBe(45000);
      expect(question.options).toHaveLength(4);
      expect(question.options.every((option) => option.trim().length > 0)).toBe(true);
      expect(question.sourceReference).toContain('کلید رسمی در منابع بررسی‌شده در دسترس نیست');
      const raw = question as unknown as Record<string, unknown>;
      expect(raw.examSetCode, String(question.id)).toBeUndefined();
      expect(raw.bookletCode, String(question.id)).toBeUndefined();
    }
  });

  it('هیچ کلید یا پاسخ حدسی ندارد', () => {
    expect(
      PHD_ENGLISH_DOCX_QUESTIONS.every((question) => question.answerKeyStatus === 'missing'),
    ).toBe(true);
    for (const question of PHD_ENGLISH_DOCX_QUESTIONS) {
      const raw = question as unknown as Record<string, unknown>;
      expect(raw.correctOption, String(question.id)).toBeUndefined();
      expect(raw.correct_option, String(question.id)).toBeUndefined();
      expect(raw.explanation, String(question.id)).toBeUndefined();
    }
    expect(report.totals.keyed).toBe(0);
    expect(report.totals.keyless).toBe(90);
    expect(report.keylessQuestions).toHaveLength(90);
    expect(report.keylessQuestions.every((row) => row.reason === 'missing_answer_key')).toBe(true);
    expect(report.answerKeyPolicy.state).toBe('missing');
    expect(report.answerKeyPolicy.countByYear).toEqual({
      1398: expect.objectContaining({ missing: 30 }),
      1400: expect.objectContaining({ missing: 30 }),
      1401: expect.objectContaining({ missing: 30 }),
    });
    expect(bankEnglish).toHaveLength(90);
    expect(bankEnglish.every((row) => row.bookletCode === null)).toBe(true);
    expect(bankEnglish.every((row) => row.options.length === 4)).toBe(true);
    for (const row of bankEnglish) {
      const raw = row as unknown as Record<string, unknown>;
      expect(raw.correctOption, row.id).toBeUndefined();
      expect(raw.correct_option, row.id).toBeUndefined();
      expect(raw.explanation, row.id).toBeUndefined();
      expect(raw.answerKey, row.id).toBeUndefined();
    }
  });

  it('سه بخش Grammar/Vocabulary/Reading Comprehension را با شمارهٔ محلی و چاپی درست نگه می‌دارد', () => {
    const rowsIn = (year: number, sectionId: string) =>
      PHD_ENGLISH_DOCX_QUESTIONS.filter(
        (question) =>
          question.examYear === year &&
          (question.courseSectionId as string) === sectionId,
      );
    const expectRange = (
      year: number,
      sectionId: string,
      localFrom: number,
      localTo: number,
      printedFrom: number,
      printedTo: number,
    ) => {
      const rows = rowsIn(year, sectionId);
      expect(rows).toHaveLength(localTo - localFrom + 1);
      expect(rows.map((row) => Number(row.bookletQuestionNumber)).sort((a, b) => a - b)).toEqual(
        Array.from({ length: localTo - localFrom + 1 }, (_, index) => index + localFrom),
      );
      expect(
        rows
          .map((row) => Number((row as unknown as Record<string, unknown>).printedQuestionNumber))
          .sort((a, b) => a - b),
      ).toEqual(
        Array.from({ length: printedTo - printedFrom + 1 }, (_, index) => index + printedFrom),
      );
      for (const row of rows) {
        expect(String(row.id)).toBe(
          `q.phdeng.${year}.${year === 1398 ? '801C' : year === 1400 ? '551C' : '151'}.${row.bookletQuestionNumber}`,
        );
      }
    };
    for (const year of [1398, 1400]) {
      expectRange(year, 'grammar', 1, 8, 131, 138);
      expectRange(year, 'vocabulary', 9, 20, 139, 150);
      expectRange(year, 'reading_comprehension', 21, 30, 151, 160);
    }
    expectRange(1401, 'grammar', 1, 10, 131, 140);
    expectRange(1401, 'vocabulary', 11, 20, 141, 150);
    expectRange(1401, 'reading_comprehension', 21, 30, 151, 160);

    const reading = PHD_ENGLISH_DOCX_QUESTIONS.filter(
      (question) =>
        question.examYear === 1398 &&
        (question.courseSectionId as string) === 'reading_comprehension',
    );
    expect(reading[0].text).toContain('dust devil');
    expect(reading.every((question) => question.text.length > 1000)).toBe(true);
  });

  it('رجیستر دفترچه‌ها examSetCode را null نگه می‌دارد و سال ۱۴۰۰ فقط filename_derived است', () => {
    expect(PHD_ENGLISH_BOOKLETS).toHaveLength(3);
    const byYear = new Map(PHD_ENGLISH_BOOKLETS.map((booklet) => [booklet.year, booklet]));
    const expected = {
      1398: {
        control: '801C',
        bookletNumber: '2',
        yearEvidence: 'header_text',
        examDate: '1397/12/3',
        sourceSha256: 'abb8f09e8a95071a10d5267ef6136d2564b7e9282b675f1fab22f31a77dc48c9',
        sourceFile: 'konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1398_801C.docx',
      },
      1400: {
        control: '551C',
        bookletNumber: '1',
        yearEvidence: 'filename_derived',
        examDate: null,
        sourceSha256: '43917b02fd5716c497cdde40f9238a9a6ac51552b7b89e5cf436c42f1641f38b',
        sourceFile: 'konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1400_551C.docx',
      },
      1401: {
        control: '151',
        bookletNumber: '1',
        yearEvidence: 'header_text',
        examDate: null,
        sourceSha256: 'd61fa2494117ad3cda76b6dd4f5b0c6b76a686cd4db9d30966fa75fc2514fc8c',
        sourceFile: 'konkor/phd/new/Azmoon_Doktori_Zaban_Omoumi_1401_151.docx',
      },
    } as const;
    for (const [yearKey, config] of Object.entries(expected)) {
      const booklet = byYear.get(Number(yearKey));
      expect(booklet, yearKey).toBeDefined();
      expect(booklet).toMatchObject({
        year: Number(yearKey),
        examSetCode: null,
        bookletNumber: config.bookletNumber,
        bookletControlCode: config.control,
        role: 'english_general',
        totalQuestionsInBooklet: 30,
        parsedQuestionParagraphs: 30,
        docxKeyCount: 0,
        declaredVerified: true,
        durationMinutes: null,
        yearEvidence: config.yearEvidence,
        examDate: config.examDate,
        printedQuestionStart: 131,
        printedQuestionEnd: 160,
        sourceFile: config.sourceFile,
        sourceSha256: config.sourceSha256,
      });
      expect(booklet?.sections.map((section) => section.lessonId)).toEqual([
        'lesson.phdEnglish.s1',
        'lesson.phdEnglish.s2',
        'lesson.phdEnglish.s3',
      ]);
    }
    const booklet1400 = byYear.get(1400)!;
    expect(booklet1400.yearEvidenceDetail).toContain('551C');
    expect(booklet1400.yearEvidenceDetail).toContain('نام فایل');
    expect(booklet1400.sections[0]).toMatchObject({ fromQuestion: 1, toQuestion: 8 });
    const booklet1401 = byYear.get(1401)!;
    expect(booklet1401.sections[0]).toMatchObject({
      fromQuestion: 1,
      toQuestion: 10,
      printedFromQuestion: 131,
      printedToQuestion: 140,
    });
  });

  it('گزارش، staging، manifest امتحان و شاهد تکرار گزینه با منبع reconcile است', () => {
    expect(report.schemaVersion).toBe('phd-english-import-report-v1');
    expect(report.totals).toMatchObject({
      documents: 3,
      declared: 90,
      parsed: 90,
      accepted: 90,
      rejected: 0,
      keyed: 0,
      keyless: 90,
      incomplete: 0,
      unmapped: 0,
      duplicate_candidates: 0,
    });
    expect(report.exceptions).toEqual([]);
    expect(report.byYear).toHaveLength(3);
    expect(report.byYear.map((row) => [row.year, row.code, row.control, row.yearEvidence])).toEqual([
      [1398, 'ENG', '801C', 'header_text'],
      [1400, 'ENG', '551C', 'filename_derived'],
      [1401, 'ENG', '151', 'header_text'],
    ]);
    for (const row of report.byYear) {
      expect(row).toMatchObject({
        declared: 30,
        printedRange: [131, 160],
        parsed: 30,
        accepted: 30,
        rejected: 0,
        keyed: 0,
        keyless: 30,
        answerKey: { state: 'missing', count: 0 },
      });
      expect(row.sections).toHaveLength(3);
      expect(row.sections.map((section) => [section.from, section.to])).toEqual(
        row.year === 1401
          ? [
              [1, 10],
              [11, 20],
              [21, 30],
            ]
          : [
              [1, 8],
              [9, 20],
              [21, 30],
            ],
      );
      expect(row.sections.map((section) => [section.printedFrom, section.printedTo])).toEqual(
        row.year === 1401
          ? [
              [131, 140],
              [141, 150],
              [151, 160],
            ]
          : [
              [131, 138],
              [139, 150],
              [151, 160],
            ],
      );
    }

    expect(staging.schemaVersion).toBe('phd-english-staging-v1');
    expect(staging.sourceCount).toBe(3);
    expect(staging.documents).toHaveLength(3);
    const stagingByYear = new Map(
      staging.documents.map((doc) => [doc.identity.examYear, doc] as const),
    );
    for (const doc of staging.documents) {
      expect(doc.identity.examSetCode).toBeNull();
      expect(doc.identity.yearEvidence).not.toBe('missing');
      expect(doc.questionCount).toBe(30);
      expect(doc.rejected).toEqual([]);
      expect(doc.anomalies).toEqual([]);
      expect(doc.questions).toHaveLength(30);
      expect(doc.questions.map((question) => question.printedNumber)).toEqual(
        Array.from({ length: 30 }, (_, index) => index + 131),
      );
    }
    expect(stagingByYear.get(1400)?.identity.yearEvidence).toBe('filename_derived');
    expect(stagingByYear.get(1398)?.identity.yearEvidence).toBe('header_text');
    expect(stagingByYear.get(1401)?.identity.yearEvidence).toBe('header_text');
    for (const doc of staging.documents) {
      expect(doc.sourceSha256).toBe(bySha(doc.sourceFile));
      const reading = doc.questions.filter((question) => question.sectionOrdinal === 3);
      expect(reading).toHaveLength(10);
      expect(reading.every((question) => (question.passage ?? '').length > 1000)).toBe(true);
    }

    expect(manifest.examId).toBe('collection.phd-msrt.english-general');
    expect(manifest.total).toBe(90);
    expect(Object.fromEntries(Object.entries(manifest.byYear).map(([year, value]) => [year, value.count]))).toEqual({
      1398: 30,
      1400: 30,
      1401: 30,
    });
    expect(Object.fromEntries(Object.entries(manifest.byLesson).map(([id, value]) => [id, value.count]))).toEqual({
      'lesson.phdEnglish.s1': 26,
      'lesson.phdEnglish.s2': 34,
      'lesson.phdEnglish.s3': 30,
    });
    expect(manifest.placementStatusCounts).toEqual({ single_lesson: 90 });

    expect(duplicateReview.schemaVersion).toBe('phd-english-duplicate-options-review-v1');
    expect(duplicateReview.items).toEqual([]);
  });
});

function bySha(sourceFile: string): string {
  const booklet = PHD_ENGLISH_BOOKLETS.find((row) => row.sourceFile === sourceFile);
  if (!booklet) throw new Error(`missing booklet for ${sourceFile}`);
  return booklet.sourceSha256;
}
