/**
 * آدیت بانک سؤال آزمون‌های مدیریت — ساختار، کلید و پوشش.
 *
 * سه خانوادهٔ بررسی:
 *   ۱. ساختار: شناسه، متن، گزینه‌ها، تکرار و بازهٔ شمارهٔ سؤال در دفترچه.
 *   ۲. کلید: هر سؤال بانک باید کلید سمت سرور داشته باشد؛ اختلاف با کلید رسمی
 *      بازیابی‌شده فقط اگر در `content/exam-key-evidence/known-key-conflicts.json`
 *      ثبت شده باشد پذیرفته است.
 *   ۳. پوشش: نسبت سؤال موجود به سؤال اعلام‌شدهٔ هر دفترچه، به تفکیک مقطع.
 *
 * اجرا: npm run audit:exam-bank   (کد خروج ۱ یعنی نقض قابل‌اصلاح)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YEARLY_KONKOR_BOOKLETS, YEARLY_KONKOR_QUESTIONS } from '../../src/data/yearlyKonkorExams';
import { YEARLY_PHD_BOOKLETS } from '../../src/data/phdKonkorBooklets';
import { PHD_TOURISM_2170_BOOKLETS } from '../../src/data/phdTourism2170Docx';
import { PHD_2107_BOOKLETS } from '../../src/data/phd2107Docx';
import { PHD_ENGLISH_BOOKLETS } from '../../src/data/phdEnglishDocx';
import { CLIENT_BANK_ANSWER_KEYS } from '../../apps/worker/src/data/client-bank-keys.server';
import { getArshadCoverage, getDoctorateCoverage, isDoctorateQuestion } from '../../src/data/examCoverage';
import { DOCTORATE_EXAM_YEAR_STRUCTURES } from '@ael/contracts';
import { corroborates, docxText } from '../lib/docx-text.mts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const evidenceDir = join(root, 'content', 'exam-key-evidence');

interface KeyEvidenceFile {
  correctOptionBase: 1 | 0;
  years: Record<string, {
    keyStatus: 'preliminary' | 'final' | 'unknown';
    entries: Record<string, number>;
    maxQuestion: number | null;
  }>;
}

interface ConflictFile {
  conflicts: { id: string; year: number; number: number; bankKey: number; officialKey: number; verdict: string }[];
}

interface DuplicateOptionSourceReview {
  items: {
    id: string;
    duplicateOptions?: number[];
    duplicateText?: string;
    duplicateGroups?: { indexes: number[]; text: string }[];
    status: string;
    scoringPolicy?: string;
    acceptedEquivalentOptionNumbers?: number[];
    keyEvidence?: { officialAnswerOption?: number | null };
  }[];
}

const duplicateOptionReviewPaths = [
  join(evidenceDir, 'duplicate-option-source-review-2026-12-01.json'),
  join(evidenceDir, 'phd-tourism-2170-duplicate-options-review.json'),
  join(evidenceDir, 'phd-2107-duplicate-options-review.json'),
  join(evidenceDir, 'phd-english-duplicate-options-review.json'),
];
const duplicateOptionReview: DuplicateOptionSourceReview = {
  items: duplicateOptionReviewPaths
    .filter((file) => existsSync(file))
    .flatMap((file) => (JSON.parse(readFileSync(file, 'utf8')) as DuplicateOptionSourceReview).items),
};
const duplicateOptionReviewById = new Map(duplicateOptionReview.items.map((item) => [item.id, item]));
const sourceConfirmedOptionDefects: string[] = [];
const hasDocumentedDuplicateScoring = (id: string): boolean => {
  const review = duplicateOptionReviewById.get(id);
  if (!review) return false;
  const official = review.keyEvidence?.officialAnswerOption;
  const accepted = review.acceptedEquivalentOptionNumbers;
  return typeof official === 'number' &&
    Array.isArray(accepted) &&
    accepted.includes(official) &&
    typeof review.scoringPolicy === 'string' && review.scoringPolicy.trim().length > 0;
};

const evidence = JSON.parse(readFileSync(join(evidenceDir, 'answers-by-year.json'), 'utf8')) as KeyEvidenceFile;
const conflicts = JSON.parse(readFileSync(join(evidenceDir, 'known-key-conflicts.json'), 'utf8')) as ConflictFile;
const conflictIds = new Set(conflicts.conflicts.map((c) => c.id));

const serverKeys = new Map(CLIENT_BANK_ANSWER_KEYS.map((key) => [key.id, key.correctOption]));
const violations: string[] = [];
const notices: string[] = [];

/**
 * بدهی شناخته‌شدهٔ کلید: شناسه‌هایی که همین حالا کلید سمت سرور ندارند و در
 * فایل مبنا ثبت شده‌اند. نقض تازه (شناسه‌ای که در مبنا نیست) همیشه CI را
 * می‌شکند؛ بدهی موجود گزارش می‌شود و در پایش رشد می‌کند، نه پنهان.
 * بازتولید مبنا فقط با پرچم صریح `--write-baseline` و پس از تأیید مالک.
 */
interface KeyDebtBaseline {
  version: number;
  generatedAt: string;
  policy: string;
  counts: Record<'ارشد' | 'دکتری', number>;
  missingServerKeys: Record<'ارشد' | 'دکتری', string[]>;
  sourceConfirmedOptionDefects: string[];
}

const debtBaselinePath = join(evidenceDir, 'key-debt-baseline.json');
const writeBaseline = process.argv.includes('--write-baseline');
const debtBaseline: KeyDebtBaseline | null =
  !writeBaseline && existsSync(debtBaselinePath)
    ? (JSON.parse(readFileSync(debtBaselinePath, 'utf8')) as KeyDebtBaseline)
    : null;
const baselineMissingKeyIds = new Set([
  ...(debtBaseline?.missingServerKeys['ارشد'] ?? []),
  ...(debtBaseline?.missingServerKeys['دکتری'] ?? []),
]);
if (!writeBaseline && !debtBaseline) {
  violations.push('فایل مبنای بدهی کلید وجود ندارد؛ ابتدا با --write-baseline ساخته و بازبینی شود.');
}

/** نرمال‌سازی متن برای تشخیص تکرار؛ فاصله و نیم‌فاصله یکسان می‌شوند. */
const normalize = (text: string): string => text.replace(/[\u200c\s]+/g, ' ').trim();

const idSeen = new Set<string>();
const questionSeenByBooklet = new Map<string, string>();
const stemScopes = new Map<string, Set<string>>();
const numberSeen = new Set<string>();
const bookletByYear = new Map(YEARLY_KONKOR_BOOKLETS.map((booklet) => [booklet.year, booklet]));
const phdBookletByIdentity = new Map(
  [...YEARLY_PHD_BOOKLETS, ...PHD_TOURISM_2170_BOOKLETS, ...PHD_2107_BOOKLETS].map((booklet) => [
    `${booklet.examSetCode}|${booklet.year}|${booklet.bookletControlCode}`,
    booklet,
  ]),
);
// دفترچه‌های زبان عمومی دکتری examSetCode ندارند؛ کلید هویت سال|کد کنترل است.
const phdEnglishBookletByIdentity = new Map(
  PHD_ENGLISH_BOOKLETS.map((booklet) => [`${booklet.year}|${booklet.bookletControlCode}`, booklet]),
);
const missingServerKeysByLevel = new Map<'ارشد' | 'دکتری', string[]>([
  ['ارشد', []],
  ['دکتری', []],
]);
let crossBookletStemReuseCount = 0;

/** هویت دفترچه از شناسهٔ منبع استخراج می‌شود، نه فقط از سال و مقطع. */
const bookletScopeFor = (question: (typeof YEARLY_KONKOR_QUESTIONS)[number]): string => {
  const phdEnglishMatch = /^q\.phdeng\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/.exec(question.id);
  if (phdEnglishMatch) {
    const [, yearText, controlCode, numberText] = phdEnglishMatch;
    const year = Number(yearText);
    const number = Number(numberText);
    const key = `${year}|${controlCode}`;
    const booklet = phdEnglishBookletByIdentity.get(key);
    if (!booklet) violations.push(`شناسهٔ زبان عمومی دکتری به دفترچهٔ ثبت‌شده متصل نیست: ${question.id}`);
    else {
      if (year !== question.examYear) violations.push(`سال شناسه و دادهٔ زبان عمومی دکتری ناسازگار است: ${question.id} / examYear=${question.examYear}`);
      if (number !== question.bookletQuestionNumber) violations.push(`شمارهٔ شناسه و دادهٔ زبان عمومی دکتری ناسازگار است: ${question.id} / bookletQuestionNumber=${question.bookletQuestionNumber}`);
    }
    return `phdeng|${year}|${controlCode}`;
  }

  const phdMatch = /^q\.phd(\d+)\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/.exec(question.id);
  if (phdMatch) {
    const [, examSetCode, yearText, controlCode, numberText] = phdMatch;
    const year = Number(yearText);
    const number = Number(numberText);
    const key = `${examSetCode}|${year}|${controlCode}`;
    const booklet = phdBookletByIdentity.get(key);
    if (!booklet) violations.push(`شناسهٔ دکتری به دفترچهٔ ثبت‌شده متصل نیست: ${question.id}`);
    else {
      if (year !== question.examYear) violations.push(`سال شناسه و دادهٔ دکتری ناسازگار است: ${question.id} / examYear=${question.examYear}`);
      if (number !== question.bookletQuestionNumber) violations.push(`شمارهٔ شناسه و دادهٔ دکتری ناسازگار است: ${question.id} / bookletQuestionNumber=${question.bookletQuestionNumber}`);
    }
    return `phd|${examSetCode}|${year}|${controlCode}`;
  }

  const masterMatch = /^q\.k(\d{4})\.(\d+)$/.exec(question.id);
  if (masterMatch) {
    const year = Number(masterMatch[1]);
    const number = Number(masterMatch[2]);
    const booklet = bookletByYear.get(year);
    if (!booklet) {
      violations.push(`شناسهٔ ارشد به دفترچهٔ ثبت‌شده متصل نیست: ${question.id}`);
      return `master-unregistered|${year}|${question.id}`;
    }
    if (year !== question.examYear) violations.push(`سال شناسه و دادهٔ ارشد ناسازگار است: ${question.id} / examYear=${question.examYear}`);
    if (number !== question.bookletQuestionNumber) violations.push(`شمارهٔ شناسه و دادهٔ ارشد ناسازگار است: ${question.id} / bookletQuestionNumber=${question.bookletQuestionNumber}`);
    return `master|1142|${year}|${booklet.bookletCode}`;
  }

  // شناسه‌های قدیمی دکتری: کد مجموعه و کد کنترل از sourceReference بازیابی می‌شود.
  if (isDoctorateQuestion(question)) {
    const reference = question.sourceReference ?? '';
    const setCode = /کد\s*(216\d|217\d|2143|2115)/.exec(reference)?.[1];
    const controlCode = /کد کنترل\s*([A-Za-z0-9]+)/.exec(reference)?.[1];
    if (setCode && controlCode) {
      const key = `${setCode}|${question.examYear}|${controlCode}`;
      if (!phdBookletByIdentity.has(key)) violations.push(`مرجع منبع به دفترچهٔ دکتری ثبت‌شده متصل نیست: ${question.id} (${key})`);
      return `phd|${setCode}|${question.examYear}|${controlCode}`;
    }
  }

  notices.push(`هویت دفترچه از شناسه/مرجع سؤال قابل تشخیص نیست: ${question.id}`);
  return `unresolved|${question.id}`;
};

/**
 * سال‌هایی که جدول بازهٔ درس‌هایشان در بانک ناقص است. بازه‌ها برای ۱۴۰۲ تا ۱۴۰۵
 * از جدول جلد همان دفترچه کامل شد؛ برای سال‌های قدیمی‌تر هنوز عکس جلد بازبینی نشده است.
 */
const RANGE_GAP_YEARS = new Set([1391, 1392, 1393, 1394, 1395, 1396, 1397, 1398, 1399, 1400, 1401]);
const rangeGapBooklets: number[] = [];

for (const booklet of YEARLY_KONKOR_BOOKLETS) {
  const declared = booklet.totalQuestionsInBooklet;
  const sum = booklet.subjectRanges.reduce((total, range) => total + range.count, 0);
  if (sum !== declared) {
    if (RANGE_GAP_YEARS.has(booklet.year)) rangeGapBooklets.push(booklet.year);
    else violations.push(`جمع بازهٔ درس‌های ${booklet.year} برابر ${sum} است، نه ${declared}`);
    continue;
  }
  let next = 1;
  for (const range of [...booklet.subjectRanges].sort((a, b) => a.fromQuestion - b.fromQuestion)) {
    if (range.fromQuestion !== next) violations.push(`بازهٔ پیوسته نیست در ${booklet.year} (شروع ${range.fromQuestion}، انتظار ${next})`);
    if (range.toQuestion - range.fromQuestion + 1 !== range.count) {
      violations.push(`شمارش بازهٔ ${range.sectionId} در ${booklet.year} با بازه نمی‌خواند`);
    }
    next = range.toQuestion + 1;
  }
}
if (rangeGapBooklets.length > 0) {
  notices.push(`جدول بازهٔ درس‌ها در ${rangeGapBooklets.length} دفترچه ناقص است: ${rangeGapBooklets.join('، ')}`);
}

for (const question of YEARLY_KONKOR_QUESTIONS) {
  if (idSeen.has(question.id)) violations.push(`شناسهٔ تکراری: ${question.id}`);
  idSeen.add(question.id);

  if (!question.text || question.text.trim().length < 5) violations.push(`متن خالی یا کوتاه: ${question.id}`);
  if (!Array.isArray(question.options) || question.options.length !== 4) {
    violations.push(`تعداد گزینه غیر از ۴: ${question.id}`);
  } else if (question.options.some((option) => !option || !option.trim())) {
    violations.push(`گزینهٔ خالی: ${question.id}`);
  } else {
    const optionGroups = new Map<string, number[]>();
    question.options.forEach((option, index) => {
      const normalized = normalize(option);
      optionGroups.set(normalized, [...(optionGroups.get(normalized) ?? []), index + 1]);
    });
    const duplicateGroups = [...optionGroups.entries()]
      .filter(([, indexes]) => indexes.length > 1)
      .map(([value, indexes]) => ({ value, indexes: indexes.sort((a, b) => a - b) }));
    if (duplicateGroups.length > 0) {
      const sourceReview = duplicateOptionReviewById.get(question.id);
      const matchesSingleReview =
        sourceReview?.status === 'source_docx_duplicate_confirmed' &&
        Array.isArray(sourceReview.duplicateOptions) &&
        typeof sourceReview.duplicateText === 'string' &&
        duplicateGroups.length === 1 &&
        JSON.stringify(duplicateGroups[0].indexes) === JSON.stringify([...sourceReview.duplicateOptions].sort((a, b) => a - b)) &&
        duplicateGroups[0].value === normalize(sourceReview.duplicateText);
      const matchesGroupedReview =
        (question.id.startsWith('q.phd2170.') || question.id.startsWith('q.phd2107.') || question.id.startsWith('q.phdeng.')) &&
        sourceReview?.status === 'source_docx_duplicate_confirmed' &&
        Array.isArray(sourceReview.duplicateGroups) &&
        duplicateGroups.length === sourceReview.duplicateGroups.length &&
        duplicateGroups.every((group, index) => {
          const expected = sourceReview.duplicateGroups![index];
          return (
            JSON.stringify(group.indexes) === JSON.stringify([...expected.indexes].sort((a, b) => a - b)) &&
            group.value === normalize(expected.text)
          );
        });
      const matchesSourceReview = matchesSingleReview || matchesGroupedReview;
      if (matchesSourceReview) sourceConfirmedOptionDefects.push(question.id);
      else violations.push(`گزینهٔ تکراری بدون تطبیق کامل با گزارش منبع: ${question.id}`);
    }
  }

  const level = isDoctorateQuestion(question) ? 'دکتری' : 'ارشد';
  const number = question.bookletQuestionNumber;
  const bookletScope = bookletScopeFor(question);
  if (typeof number === 'number') {
    const tuple = `${bookletScope}|${number}`;
    if (numberSeen.has(tuple)) violations.push(`شمارهٔ تکراری در همان دفترچه: ${tuple}`);
    numberSeen.add(tuple);

    if (level === 'ارشد') {
      const booklet = typeof question.examYear === 'number' ? bookletByYear.get(question.examYear) : undefined;
      if (booklet && (number < 1 || number > booklet.totalQuestionsInBooklet)) {
        violations.push(`شمارهٔ بیرون از بازهٔ دفترچهٔ ${question.examYear}: ${question.id} (#${number})`);
      }
    } else {
      const phdEnglish = /^q\.phdeng\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/.exec(question.id);
      if (phdEnglish) {
        const booklet = phdEnglishBookletByIdentity.get(`${Number(phdEnglish[1])}|${phdEnglish[2]}`);
        if (booklet && (number < 1 || (booklet.totalQuestionsInBooklet ?? 0) > 0 && number > (booklet.totalQuestionsInBooklet ?? 0))) {
          violations.push(`شمارهٔ بیرون از بازهٔ دفترچهٔ زبان عمومی دکتری ${booklet.year}/${booklet.bookletControlCode}: ${question.id} (#${number})`);
        }
      }
      const phd = /^q\.phd(\d+)\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/.exec(question.id);
      if (phd) {
        const booklet = phdBookletByIdentity.get(`${phd[1]}|${Number(phd[2])}|${phd[3]}`);
        if (booklet && (number < 1 || number > booklet.totalQuestionsInBooklet)) {
          violations.push(`شمارهٔ بیرون از بازهٔ دفترچهٔ دکتری ${booklet.examSetCode}/${booklet.year}/${booklet.bookletControlCode}: ${question.id} (#${number})`);
        }
      }
    }
  }

  const key = serverKeys.get(question.id);
  if (key === undefined) {
    missingServerKeysByLevel.get(level)!.push(question.id);
    // بدهی ثبت‌شده در مبنا CI را نمی‌شکند؛ کلید تازه‌مفقود، نقض است.
    if (!baselineMissingKeyIds.has(question.id)) {
      violations.push(`کلید سمت سرور تازه مفقود شده: ${question.id}`);
    }
  } else if (!Number.isInteger(key) || key < 0 || key > 3) {
    violations.push(`کلید نامعتبر (${key}): ${question.id}`);
  }

  const stem = normalize(question.text ?? '');
  const normalizedOptions = Array.isArray(question.options)
    ? question.options.map((option) => normalize(option ?? '')).join('\\u241f')
    : '';
  const questionSignature = `${stem}\\u241e${normalizedOptions}`;
  const scopedQuestion = `${bookletScope}|${questionSignature}`;
  const previousInBooklet = questionSeenByBooklet.get(scopedQuestion);
  if (previousInBooklet) violations.push(`متن و گزینه‌های سؤال عیناً تکراری در همان دفترچه: ${previousInBooklet} و ${question.id}`);
  else questionSeenByBooklet.set(scopedQuestion, question.id);

  const scopesForStem = stemScopes.get(stem) ?? new Set<string>();
  if (scopesForStem.size > 0 && !scopesForStem.has(bookletScope)) crossBookletStemReuseCount += 1;
  scopesForStem.add(bookletScope);
  stemScopes.set(stem, scopesForStem);
}

// مقایسهٔ کلید بانک با کلید رسمی بازیابی‌شده (فقط برای ارشد، چون شاهد رسمی موجود برای دکتری نیست)
let compared = 0;
let agreed = 0;
const acknowledged: string[] = [];
for (const question of YEARLY_KONKOR_QUESTIONS) {
  if (isDoctorateQuestion(question)) continue;
  const number = question.bookletQuestionNumber;
  if (typeof number !== 'number') continue;
  const evidenceYear = evidence.years[String(question.examYear)];
  const official = evidenceYear?.entries[String(number)];
  if (official === undefined) continue;
  const bankKey = serverKeys.get(question.id);
  if (bankKey === undefined) continue;

  compared += 1;
  const bankOption = bankKey + 1;
  if (bankOption === official) {
    agreed += 1;
    continue;
  }
  if (conflictIds.has(question.id)) acknowledged.push(`${question.id} (بانک ${bankOption} / رسمی ${official})`);
  else violations.push(`اختلاف ثبت‌نشده با کلید رسمی: ${question.id} بانک=${bankOption} رسمی=${official}`);
}

const unverified = conflicts.conflicts.filter((conflict) => conflict.verdict === 'needs_booklet_review');if (unverified.length > 0) {
  notices.push(`${unverified.length} اختلاف در انتظار مشاهدهٔ تصویر کلید رسمی است: ${unverified.map((c) => c.id).join('، ')}`);
}

// شمارش زبان دکتری با ساختار رسمی همان سال مقایسه می‌شود. مخرج رسمی در contracts است.
const doctorateEnglish = new Map<number, number>();
for (const question of YEARLY_KONKOR_QUESTIONS) {
  if (!isDoctorateQuestion(question) || question.courseSectionId !== 'english') continue;
  if (typeof question.examYear !== 'number') continue;
  doctorateEnglish.set(question.examYear, (doctorateEnglish.get(question.examYear) ?? 0) + 1);
}
for (const [year, count] of [...doctorateEnglish].sort((a, b) => a[0] - b[0])) {
  const official = DOCTORATE_EXAM_YEAR_STRUCTURES[year]?.languageQuestionCount;
  if (typeof official !== 'number') continue;
  if (count > official) {
    notices.push(`زبان دکتری ${year}: ${count} سؤال در بانک، سقف رسمی ${official}`);
  }
}

// مقابلهٔ سؤال‌های انگلیسی با OCR مستقل همان دفترچه. متن لاتین قابل مقابلهٔ دقیق است؛
// بخش فارسی به بازبینی دستی نیاز دارد و اینجا سنجیده نمی‌شود.
const docxCache = new Map<number, string | null>();
const bookletOcr = (year: number) => {
  if (!docxCache.has(year)) {
    docxCache.set(year, docxText(join(root, 'docs', 'exam-ocr', '1142', `1142-${year}.docx`)));
  }
  return docxCache.get(year) ?? null;
};

let englishChecked = 0;
const englishFailures: string[] = [];
const yearsWithoutOcr = new Set<number>();
for (const question of YEARLY_KONKOR_QUESTIONS) {
  if (isDoctorateQuestion(question) || question.courseSectionId !== 'english') continue;
  if (typeof question.examYear !== 'number') continue;
  const ocr = bookletOcr(question.examYear);
  if (!ocr) {
    yearsWithoutOcr.add(question.examYear);
    continue;
  }
  englishChecked += 1;
  if (!corroborates({ text: question.text, options: question.options }, ocr).ok) {
    englishFailures.push(question.id);
  }
}
if (englishFailures.length > 0) {
  notices.push(`مقابله با OCR دفترچه رد شد: ${englishFailures.join('، ')}`);
}
if (yearsWithoutOcr.size > 0) {
  notices.push(`OCR دفترچه برای این سال‌ها موجود نیست: ${[...yearsWithoutOcr].sort().join('، ')}`);
}

// وضعیت سند کلید هر سال: کلید اولیه قابل استناد نهایی نیست، پس اختلاف با آن
// «خطای قطعی بانک» معنا نمی‌دهد.
const statusByYear = new Map<number, string>();
for (const [year, record] of Object.entries(evidence.years)) statusByYear.set(Number(year), record.keyStatus);
const preliminaryYears = [...statusByYear].filter(([, status]) => status === 'preliminary').map(([year]) => year).sort((a, b) => a - b);
const unknownYears = [...statusByYear].filter(([, status]) => status === 'unknown').map(([year]) => year).sort((a, b) => a - b);
if (preliminaryYears.length > 0) notices.push(`سند کلید این سال‌ها اولیه است، نه نهایی: ${preliminaryYears.join('، ')}`);
if (unknownYears.length > 0) notices.push(`وضعیت سند کلید این سال‌ها نامشخص است: ${unknownYears.join('، ')}`);

const master = getArshadCoverage();
const doctorate = getDoctorateCoverage();
const missingYears = master.byYear.filter((row) => row.available === 0).map((row) => row.year);
if (missingYears.length > 0) violations.push(`سال بدون هیچ سؤال ارشد: ${missingYears.join('، ')}`);

console.log('== پوشش ارشد (۱۱۴۲) ==');
for (const row of master.byYear) {
  const verifiedMark = row.declaredVerified ? '' : ' [مخرج بی‌شاهد]';
  console.log(`  ${row.year}: ${row.available} از ${row.declared} (${row.percent}٪)${verifiedMark}`);
}
console.log(`  جمع: ${master.available} از ${master.declared} (${master.percent}٪) در ${master.bookletCount} دفترچه`);
const derivedSidecarFile = join(evidenceDir, '..', '..', 'apps', 'worker', 'src', 'data', 'exam-derived-keys.json');
const derivedInVerified = existsSync(derivedSidecarFile)
  ? Object.values(
      (JSON.parse(readFileSync(derivedSidecarFile, 'utf8')) as { keys: Record<string, { examYear: number }> }).keys,
    ).filter((k) => master.byYear.some((row) => row.declaredVerified && row.year === k.examYear)).length
  : 0;
console.log(
  `  کلید رسمی/تألیفی روی مخرج تأییدشده: ${master.verifiedAvailable - derivedInVerified} از ${master.verifiedDeclared} ` +
    `(${Math.round(((master.verifiedAvailable - derivedInVerified) / master.verifiedDeclared) * 1000) / 10}٪؛ سال‌های با مخرج بی‌شاهد در این کسر نیستند)`,
);
console.log(
  `  کلید استنباطی روی همان مخرج: ${derivedInVerified} (${Math.round((derivedInVerified / master.verifiedDeclared) * 1000) / 10}٪ افزوده)`,
);
console.log('== پوشش دکتری (۲۱۶۲) ==');
console.log(`  سؤال ثبت‌شده: ${doctorate.available} — دفترچهٔ رسمی ثبت‌شده: ${doctorate.bookletCount}`);
console.log('== کلید ==');
const realKeys = CLIENT_BANK_ANSWER_KEYS.filter((k) => !k.id.startsWith('sec.'));
const derivedKeyCount = realKeys.filter((k) => k.bank === 'examArchiveDerived').length;
const sourceVerifiedKeyCount = realKeys.filter((k) => k.bank === 'examArchiveSourceVerified').length;
const phdKeySidecarPath = join(root, 'apps', 'worker', 'src', 'data', 'exam-phd-docx-keys.json');
const phdKeySidecar = existsSync(phdKeySidecarPath)
  ? (JSON.parse(readFileSync(phdKeySidecarPath, 'utf8')) as { keys: Record<string, { source?: string }> }).keys
  : {};
const hostedPhdKeyCount = Object.values(phdKeySidecar).filter((key) => key.source?.startsWith('external-published-answer-key:')).length;
const archiveKeyCount = realKeys.filter((k) => k.bank === 'examArchiveImported' || k.bank === 'examArchivePersian' || k.bank === 'examArchiveConfirmed' || k.bank === 'examArchiveDocx' || k.bank === 'examArchivePhdDocx').length;
const directOfficialArchiveKeyCount = archiveKeyCount - hostedPhdKeyCount;
console.log(`  کلید سمت سرور: ${CLIENT_BANK_ANSWER_KEYS.length} — سؤال بانک سالی: ${YEARLY_KONKOR_QUESTIONS.length}`);
console.log(`  کلیدهای مستقیم DOCX/شاهد رسمی: ${directOfficialArchiveKeyCount}`);
console.log(`  پاسخ‌نامهٔ منتشرشدهٔ دکتری (نسخهٔ میزبانی‌شده): ${hostedPhdKeyCount}`);
console.log(`  کلید از منبع ثالثِ مدعی تطبیق با کلید رسمی: ${sourceVerifiedKeyCount}`);
console.log(`  کلید استنباطی فعال در رجیستری: ${derivedKeyCount}`);
const derivedEvidenceFile = join(evidenceDir, 'derived-keys.json');
const derivedEvidence = existsSync(derivedEvidenceFile)
  ? (JSON.parse(readFileSync(derivedEvidenceFile, 'utf8')) as { keys: Record<string, unknown> }).keys
  : {};
const derivedEvidenceCount = Object.keys(derivedEvidence).length;
const registeredById = new Map(realKeys.map((key) => [key.id, key]));
const supersededDerivedEvidenceIds = Object.keys(derivedEvidence).filter((id) => {
  const registered = registeredById.get(id);
  return registered !== undefined && registered.bank !== 'examArchiveDerived';
});
const missingDerivedEvidenceIds = Object.keys(derivedEvidence).filter((id) => !registeredById.has(id));
const confirmedEvidenceFile = join(evidenceDir, 'derived-confirmed.json');
const confirmedEvidenceCount = existsSync(confirmedEvidenceFile)
  ? Object.keys((JSON.parse(readFileSync(confirmedEvidenceFile, 'utf8')) as { keys: Record<string, unknown> }).keys).length
  : 0;
const confirmedRegistryCount = realKeys.filter((k) => k.bank === 'examArchiveConfirmed').length;
console.log(`  شواهد استنتاج: ${derivedEvidenceCount} کلید بدون پاسخنامه؛ ${derivedKeyCount} فعال و ${supersededDerivedEvidenceIds.length} جایگزین‌شده با منبع قوی‌تر`);
console.log(`  تأیید رسمی مستقل: ${confirmedEvidenceCount}`);
if (missingDerivedEvidenceIds.length > 0 || derivedEvidenceCount !== derivedKeyCount + supersededDerivedEvidenceIds.length) {
  violations.push(`ناهمخوانی شواهد استنتاج: ${derivedEvidenceCount} شاهد؛ ${derivedKeyCount} فعال، ${supersededDerivedEvidenceIds.length} جایگزین‌شده، ${missingDerivedEvidenceIds.length} شناسهٔ بدون رجیستری`);
}
if (confirmedEvidenceCount !== confirmedRegistryCount) {
  violations.push(`شمارش تأییدهای رسمی (${confirmedEvidenceCount}) با رجیستری (${confirmedRegistryCount}) نمی‌خواند`);
}
console.log(`  مقایسه با کلید رسمی بازیابی‌شده: ${compared} سؤال، ${agreed} همخوان، ${acknowledged.length} اختلاف ثبت‌شده`);
console.log(`  مقابلهٔ سؤال انگلیسی با OCR دفترچه: ${englishChecked - englishFailures.length} از ${englishChecked} تأیید شد`);
for (const line of acknowledged) console.log(`    - ${line}`);

for (const notice of notices) console.log(`\n[هشدار] ${notice}`);

if (crossBookletStemReuseCount > 0) {
  notices.push(`${crossBookletStemReuseCount} تکرار متن دقیق بین دفترچه‌های مستقل دیده شد؛ به‌عنوان سؤال تکرارشدهٔ تاریخی گزارش شد، نه تکرار رکورد داخل یک دفترچه.`);
}

for (const level of ['ارشد', 'دکتری'] as const) {
  const ids = missingServerKeysByLevel.get(level) ?? [];
  console.log(`  سؤال فاقد کلید سمت سرور — ${level}: ${ids.length}`);
  if (ids.length > 0) console.log(`    نمونه: ${ids.slice(0, 25).join('، ')}${ids.length > 25 ? '، ...' : ''}`);
}

const reviewedDuplicateIds = new Set(duplicateOptionReview.items.map((item) => item.id));
// گردشگری ۲۱۷۰، مدیریت ۲۱۰۷ و زبان عمومی دکتری ۱۳۹۸–۱۴۰۱ کلید رسمی ندارند؛ بنابراین
// سیاست امتیازدهی گزینهٔ تکراری برای آن‌ها فعلاً اعمال نمی‌شود و فقط شاهد تکرار در Word مالک ثبت است.
const keylessDuplicateIds = new Set(
  duplicateOptionReview.items
    .filter(
      (item) =>
        item.id.startsWith('q.phd2170.') ||
        item.id.startsWith('q.phd2107.') ||
        item.id.startsWith('q.phdeng.'),
    )
    .map((item) => item.id),
);
const missingDuplicateReviewIds = [...reviewedDuplicateIds].filter(
  (id) => !sourceConfirmedOptionDefects.includes(id) && !keylessDuplicateIds.has(id),
);
if (missingDuplicateReviewIds.length > 0) {
  violations.push(`گزارش تکرار گزینه با بانک هم‌خوان نیست یا سؤال پیدا نشد: ${missingDuplicateReviewIds.join('، ')}`);
}
const unresolvedSourceConfirmedOptionDefects = sourceConfirmedOptionDefects.filter(
  (id) => !hasDocumentedDuplicateScoring(id) && !keylessDuplicateIds.has(id),
);
const keylessDuplicateDefects = sourceConfirmedOptionDefects.filter((id) => keylessDuplicateIds.has(id));
if (keylessDuplicateDefects.length > 0) {
  notices.push(
    `${keylessDuplicateDefects.length} سؤال بی‌کلید ۲۱۷۰/۲۱۰۷/زبان عمومی دکتری گزینهٔ هم‌متن در Word مالک دارند (حفظ‌شده بدون ویرایش)؛ چون کلید رسمی ندارند، سیاست امتیازدهی تا تأمین کلید اعمال نمی‌شود: ${keylessDuplicateDefects.join('، ')}`,
  );
}
const resolvedDuplicateOptionCount = sourceConfirmedOptionDefects.length - unresolvedSourceConfirmedOptionDefects.length;
if (resolvedDuplicateOptionCount > 0) {
  notices.push(`${resolvedDuplicateOptionCount} سؤال دارای گزینه‌های تکراریِ مستند، کلید رسمی/معتبر و سیاست امتیازدهی صریح هستند؛ تا مشاهده PDF اصلی، همان سیاست ثبت‌شده اعمال می‌شود.`);
}
if (unresolvedSourceConfirmedOptionDefects.length > 0) {
  console.error(`\\n[نقص محتوایی تأییدشده و فاقد سیاست امتیازدهی در DOCX منبع] ${unresolvedSourceConfirmedOptionDefects.length} سؤال: ${unresolvedSourceConfirmedOptionDefects.join('، ')} — تصویر PDF اصلی هنوز بررسی نشده است.`);
}

const missingKeyIds = [
  ...(missingServerKeysByLevel.get('ارشد') ?? []),
  ...(missingServerKeysByLevel.get('دکتری') ?? []),
];
const arshadMissing = missingServerKeysByLevel.get('ارشد') ?? [];
const doctorateMissing = missingServerKeysByLevel.get('دکتری') ?? [];
const newMissingKeyIds = missingKeyIds.filter((id) => !baselineMissingKeyIds.has(id));
const resolvedMissingKeyIds = [...baselineMissingKeyIds].filter((id) => !missingKeyIds.includes(id));

if (writeBaseline) {
  const nonDebtViolations = violations.filter((item) => !item.startsWith('کلید سمت سرور تازه مفقود شده:'));
  if (nonDebtViolations.length > 0) {
    console.error(`امتناع از ثبت مبنا: ${nonDebtViolations.length} نقض ساختاری باز است.`);
    for (const item of nonDebtViolations.slice(0, 20)) console.error(`  - ${item}`);
    process.exit(1);
  }
  const payload: KeyDebtBaseline = {
    version: 1,
    generatedAt: new Date().toISOString(),
    policy:
      'این فایل بدهی کلید را ثبت می‌کند. هر شناسه‌ای که در این مبنا نیست و کلید ندارد، CI را می‌شکند. ' +
      'تأمین کلید بدهی را کم می‌کند و بازتولید مبنا فقط با --write-baseline و تأیید مالک انجام می‌شود.',
    counts: { 'ارشد': arshadMissing.length, 'دکتری': doctorateMissing.length },
    missingServerKeys: {
      'ارشد': [...arshadMissing].sort(),
      'دکتری': [...doctorateMissing].sort(),
    },
    sourceConfirmedOptionDefects: [...sourceConfirmedOptionDefects].sort(),
  };
  writeFileSync(debtBaselinePath, JSON.stringify(payload, null, 2) + String.fromCharCode(10));
  console.log(`KEY_DEBT_BASELINE_WRITTEN arshad=${arshadMissing.length} doctorate=${doctorateMissing.length} defects=${sourceConfirmedOptionDefects.length}`);
  process.exit(0);
}

console.log(
  `\nOPEN_KEY_DEBT arshad=${arshadMissing.length} doctorate=${doctorateMissing.length} new=${newMissingKeyIds.length} resolved=${resolvedMissingKeyIds.length}`,
);
if (resolvedMissingKeyIds.length > 0) {
  const sample = resolvedMissingKeyIds.slice(0, 20).join('، ');
  console.log(`[پیشرفت] کلید تازه تأمین شد: ${sample}${resolvedMissingKeyIds.length > 20 ? '، ...' : ''}`);
}

if (violations.length > 0 || unresolvedSourceConfirmedOptionDefects.length > 0) {
  const missingKeyViolations = violations.filter((item) => item.startsWith('کلید سمت سرور تازه مفقود شده:'));
  const structuralViolations = violations.filter((item) => !item.startsWith('کلید سمت سرور تازه مفقود شده:'));
  const totalFailures = violations.length + unresolvedSourceConfirmedOptionDefects.length;
  console.error(`\\n[خطا] ${totalFailures} مورد (${missingKeyViolations.length} کلید مفقود، ${sourceConfirmedOptionDefects.length} نقص مستندشده در سند منبع، ${structuralViolations.length} خطای ساختاری/محتوایی دیگر):`);
  for (const violation of structuralViolations) console.error(`  - ${violation}`);
  console.error('  شناسه‌های فاقد کلید فقط در خلاصهٔ مقطع و نمونه‌های بالا نمایش داده شدند.');
  process.exit(1);
}

console.log('\\nEXAM_BANK_AUDIT_PASS');
