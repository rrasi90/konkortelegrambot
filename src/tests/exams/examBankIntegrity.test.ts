/**
 * نگهبان بانک سؤال آزمون‌های مدیریت.
 *
 * این تست جلوی پس‌رفت‌های خاموش را می‌گیرد: سؤال بدون کلیدِ ثبت‌نشده، گزینهٔ ناقص،
 * شمارهٔ تکراری، شمارهٔ بیرون از بازهٔ دفترچه، و اختلاف تازه با کلید رسمی
 * بازیابی‌شده. اختلاف‌های شناخته‌شده در `content/exam-key-evidence` ثبت شده‌اند.
 * از ۱۴۰۵/۰۹ تکرار متنِ بین‌سال‌ها و گزینهٔ هم‌متنِ داخل دفترچه‌های رسمی (منبع
 * Word مالک) اصیل شمرده می‌شوند و دیگر پس‌رفت نیستند.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { YEARLY_KONKOR_BOOKLETS, YEARLY_KONKOR_QUESTIONS } from '../../data/yearlyKonkorExams';
import { EXAM_ARCHIVE_DOCX_QUESTIONS } from '../../data/examArchiveDocx';
import { PHD_TOURISM_2170_DOCX_QUESTIONS } from '../../data/phdTourism2170Docx';
import { PHD_2107_DOCX_QUESTIONS } from '../../data/phd2107Docx';
import { getArshadCoverage, isDoctorateQuestion } from '../../data/examCoverage';
import { CLIENT_BANK_ANSWER_KEYS } from '../../../apps/worker/src/data/client-bank-keys.server';

const evidenceDir = join(process.cwd(), 'content', 'exam-key-evidence');
const evidence = JSON.parse(readFileSync(join(evidenceDir, 'answers-by-year.json'), 'utf8')) as {
  years: Record<string, { entries: Record<string, number> }>;
};
const conflicts = JSON.parse(readFileSync(join(evidenceDir, 'known-key-conflicts.json'), 'utf8')) as {
  conflicts: { id: string }[];
};
const docxImportReport = JSON.parse(
  readFileSync(
    join(process.cwd(), 'content', 'exam-import-staging', 'arshad-docx-20261128', 'import-report.json'),
    'utf8',
  ),
) as { keyConflicts: { id: string }[]; keylessQuestions: { id: string }[] };
const phdImportReport = JSON.parse(
  readFileSync(
    join(process.cwd(), 'content', 'exam-import-staging', 'phd-docx-20261129', 'import-report.json'),
    'utf8',
  ),
) as { keylessQuestions: { id: string }[] };

const tourismImportReport = JSON.parse(
  readFileSync(
    join(process.cwd(), 'content', 'exam-import-staging', 'phd-tourism-2170-20261220', 'import-report.json'),
    'utf8',
  ),
) as { keylessQuestions: { id: string }[] };
const management2107ImportReport = JSON.parse(
  readFileSync(
    join(process.cwd(), 'content', 'exam-import-staging', 'phd-2107-1395-20261221', 'import-report.json'),
    'utf8',
  ),
) as { keylessQuestions: { id: string }[] };
const phdEnglishImportReport = JSON.parse(
  readFileSync(
    join(
      process.cwd(),
      'content',
      'exam-import-staging',
      'phd-english-1398-1401-20261221',
      'import-report.json',
    ),
    'utf8',
  ),
) as { keylessQuestions: { id: string }[] };

const serverKeys = new Map(CLIENT_BANK_ANSWER_KEYS.map((key) => [key.id, key.correctOption]));
const bookletByYear = new Map(YEARLY_KONKOR_BOOKLETS.map((booklet) => [booklet.year, booklet]));
const docxIds = new Set([
  ...EXAM_ARCHIVE_DOCX_QUESTIONS.map((question) => question.id),
  ...PHD_TOURISM_2170_DOCX_QUESTIONS.map((question) => String(question.id)),
  ...PHD_2107_DOCX_QUESTIONS.map((question) => String(question.id)),
]);
/** سؤال‌هایی که طبق سیاست ثبت‌شده عمداً بدون کلید سمت سرور مانده‌اند (NEEDS_SOURCE ارشد و دکتری). */
const documentedKeyless = new Set(
  [
    ...docxImportReport.keyConflicts,
    ...docxImportReport.keylessQuestions,
    ...phdImportReport.keylessQuestions,
    ...tourismImportReport.keylessQuestions,
    ...management2107ImportReport.keylessQuestions,
    ...phdEnglishImportReport.keylessQuestions,
  ].map((row) => row.id),
);
const normalize = (text: string) => text.replace(/[\u200c\s]+/g, ' ').trim();

describe('بانک سؤال آزمون‌ها', () => {
  it('هر سؤال چهار گزینهٔ پر دارد؛ هم‌متنِ گزینه‌ها فقط در منبع رسمی docx مجاز است', () => {
    const broken = YEARLY_KONKOR_QUESTIONS.filter((question) => {
      if (!Array.isArray(question.options) || question.options.length !== 4) return true;
      if (question.options.some((option) => !option || !option.trim())) return true;
      // دفترچه‌های رسمی گاهی دو گزینهٔ هم‌متن دارند (مثل دو «۶,۰۰۰» در ۱۳۹۲)؛
      // متن Word مالک منبع حقیقت است و این هم‌متن‌ها اصیل‌اند. در منابع OCR
      // گزینهٔ تکراری نشانهٔ خطای پارس بود و همان‌طور سخت‌گیرانه می‌ماند.
      if (docxIds.has(question.id)) return false;
      return new Set(question.options.map((option) => normalize(option))).size !== 4;
    }).map((question) => question.id);

    expect(broken).toEqual([]);
  });

  it('شناسه‌ها یکتا هستند', () => {
    // یکتایی متن از ۱۴۰۵/۰۹ حذف شد: دفترچه‌های رسمی سؤال‌ها را بین سال‌ها تکرار
    // می‌کنند و تکرار متنِ اصیل خطا نیست.
    const ids = YEARLY_KONKOR_QUESTIONS.map((question) => question.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('شمارهٔ سؤال در هر سال و مقطع (و برای دکتری، در هر دفترچه) یکتاست و بیرون از بازهٔ دفترچه نیست', () => {
    // دفترچه‌های چتری دکتری چند booklet با شماره‌گذاری مستقل در یک سال دارند؛
    // یکتایی با قطعهٔ کد کنترل شناسه (q.phd<کد>.<سال>.<کنترل>.<n>) سنجیده می‌شود.
    const seen = new Set<string>();
    const problems: string[] = [];

    for (const question of YEARLY_KONKOR_QUESTIONS) {
      if (typeof question.bookletQuestionNumber !== 'number') continue;
      const level = isDoctorateQuestion(question) ? 'دکتری' : 'ارشد';
      const controlMatch =
        /^q\.phd(?:\d{4}\.\d{4}|eng\.\d{4})\.([A-Za-z0-9]+)\.\d+$/.exec(String(question.id));
      const bookletSegment = level === 'دکتری' ? (controlMatch?.[1] ?? 'core') : '';
      const tuple = `${question.examYear}|${level}|${bookletSegment}|${question.bookletQuestionNumber}`;
      if (seen.has(tuple)) problems.push(`تکرار ${tuple}`);
      seen.add(tuple);

      const booklet = typeof question.examYear === 'number' ? bookletByYear.get(question.examYear) : undefined;
      if (level === 'ارشد' && booklet && question.bookletQuestionNumber > booklet.totalQuestionsInBooklet) {
        problems.push(`${question.id} خارج از بازهٔ ${question.examYear}`);
      }
    }

    expect(problems).toEqual([]);
  });

  it('کلید سمت سرور هر سؤال معتبر است یا نبودش در سند ورود docx ثبت شده است', () => {
    const missing = YEARLY_KONKOR_QUESTIONS.filter((question) => {
      const key = serverKeys.get(question.id);
      return key === undefined || !Number.isInteger(key) || key < 0 || key > 3;
    }).map((question) => question.id);

    // سیاست ۱۴۰۵/۰۹: تعارض کلید docx و شاهد رسمی تا داوری مالک بدون کلید می‌ماند
    // و سؤال‌های NEEDS_SOURCE هم بی‌کلید وارد بانک می‌شوند؛ اما همهٔ آن‌ها باید
    // در سند قبول/رد ورود ثبت شده باشند.
    const undocumented = missing.filter((id) => !documentedKeyless.has(id));
    expect(undocumented).toEqual([]);
  });

  it('اختلاف کلید با شاهد رسمی فقط در فهرست ثبت‌شده است', () => {
    const registered = new Set(conflicts.conflicts.map((conflict) => conflict.id));
    const unregistered: string[] = [];

    for (const question of YEARLY_KONKOR_QUESTIONS) {
      if (isDoctorateQuestion(question)) continue;
      if (typeof question.bookletQuestionNumber !== 'number') continue;
      const official = evidence.years[String(question.examYear)]?.entries[String(question.bookletQuestionNumber)];
      if (official === undefined) continue;
      const key = serverKeys.get(question.id);
      if (key === undefined) continue;
      if (key + 1 !== official && !registered.has(question.id)) {
        unregistered.push(`${question.id} بانک=${key + 1} رسمی=${official}`);
      }
    }

    expect(unregistered).toEqual([]);
  });

  it('جدول بازهٔ درس‌های دفترچه‌های کامل‌شده با سؤال اعلام‌شده می‌خواند', () => {
    // سال‌هایی که جدول بازهٔ درس‌هایشان از سربرگ دفترچه کامل شده است؛
    // از ۱۴۰۵/۰۹ جدول ۱۳۹۱ تا ۱۴۰۴ هم از فایل‌های Word رسمی مالک کامل شده است.
    const completedYears = new Set([1391, 1392, 1393, 1394, 1395, 1396, 1397, 1398, 1399, 1400, 1401, 1402, 1403, 1404, 1405]);
    const problems: string[] = [];

    for (const booklet of YEARLY_KONKOR_BOOKLETS) {
      if (!completedYears.has(booklet.year)) continue;
      const sum = booklet.subjectRanges.reduce((total, range) => total + range.count, 0);
      if (sum !== booklet.totalQuestionsInBooklet) problems.push(`${booklet.year}: ${sum} ≠ ${booklet.totalQuestionsInBooklet}`);
      let next = 1;
      for (const range of [...booklet.subjectRanges].sort((a, b) => a.fromQuestion - b.fromQuestion)) {
        if (range.fromQuestion !== next) problems.push(`${booklet.year}: بازهٔ ناپیوسته در ${range.fromQuestion}`);
        if (range.toQuestion - range.fromQuestion + 1 !== range.count) problems.push(`${booklet.year}: شمارش ${range.sectionId}`);
        next = range.toQuestion + 1;
      }
      if (next - 1 !== booklet.totalQuestionsInBooklet) problems.push(`${booklet.year}: پایان ${next - 1}`);
    }

    expect(problems).toEqual([]);
  });

  it('هیچ سال ارشد بی‌سؤال نمی‌ماند و پوشش صادقانه گزارش می‌شود', () => {
    const coverage = getArshadCoverage();
    expect(coverage.bookletCount).toBe(15);
    expect(coverage.byYear.every((row) => row.available > 0)).toBe(true);
    expect(coverage.available).toBe(coverage.byYear.reduce((sum, row) => sum + row.available, 0));
    expect(coverage.percent).toBeLessThanOrEqual(100);
  });
});
