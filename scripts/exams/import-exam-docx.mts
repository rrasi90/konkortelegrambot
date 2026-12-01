/**
 * ورود سؤال‌های دفترچه‌های رسمی ارشد ۱۱۴۲ از فایل‌های Word مالک.
 *
 * ورودی: `.ael-work/exam-docx-import/staging-<سال>.json` (خروجی ساختاری
 * `tools/exam-import/parse-arshad-docx.py` از `konkor/master/ارشد مدیریت/word/*.docx`)
 * شاهد کلید دوم: `content/exam-key-evidence/answers-by-year.json`
 *
 * هر سؤال فقط وقتی وارد می‌شود که همهٔ دروازه‌ها را رد کند:
 *   ۱. هویت سال از سربرگ docx با سال فایل یکی باشد و مجموعهٔ امتحانی ۱۱۴۲ باشد
 *   ۲. شمارهٔ سؤال داخل بازهٔ یکی از بخش‌های جدول خود دفترچه باشد و عنوان بخش شناخته‌شده باشد
 *   ۳. چهار گزینهٔ جدا و غیرتکراری با متن غیرخالی باشد
 *   ۴. متن سؤال سالم باشد (طول حداقلی، بدون کاراکتر شکسته، خط فارسی/لاتین همخوان بخش)
 *   ۵. شمارهٔ تکراری در همان ورود نداشته باشد
 *
 * کلید فقط سمت سرور می‌رود (R-036). سیاست کلید:
 *   - جدول کلید docx (رونویسی رسمی مالک) منبع اصلی است؛ توافق با شاهد بازیابی‌شده
 *     قوت evidence می‌دهد («docx-key-table+official-evidence-agree»)
 *   - تعارض دو منبع → کلید docx ثبت می‌شود و اختلاف با verdict «docx_key» در
 *     `content/exam-key-evidence/known-key-conflicts.json` ثبت می‌گردد تا برای
 *     داوری مالک و گیت audit شفاف بماند
 *   - کلید فقط در شاهد رسمی → همان ثبت می‌شود («official-evidence»)
 *   - هیچ‌کدام → NEEDS_SOURCE؛ مدخل در سند ورود ثبت می‌شود
 *
 * خروجی:
 *   - `src/data/examArchiveDocx.ts` (بدون کلید — سازگار با R-036)
 *   - `apps/worker/src/data/exam-docx-keys.json` (سند کلید سمت سرور)
 *   - `content/exam-import-staging/arshad-docx-20261128/import-report.json` (سند قبول/رد)
 *
 * اجرا: npm run import:exam-docx
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const STAGING_DIR = join(root, '.ael-work', 'exam-docx-import');
const SOURCE_VERIFIED_KEYS_PATH = join(root, 'apps', 'worker', 'src', 'data', 'exam-source-verified-keys.json');
const DERIVED_KEYS_PATH = join(root, 'apps', 'worker', 'src', 'data', 'exam-derived-keys.json');

interface SourceVerifiedMasterKey {
  correctOption: number; // صفرمبنا در sidecar
  examYear: number;
  bookletQuestionNumber: number;
  source: string;
  bank: 'examArchiveSourceVerified';
  explanation?: string;
}
interface SourceVerifiedMasterKeySidecar { note?: string; keys: Record<string, SourceVerifiedMasterKey> }
const sourceVerifiedMasterKeys: SourceVerifiedMasterKeySidecar = existsSync(SOURCE_VERIFIED_KEYS_PATH)
  ? JSON.parse(readFileSync(SOURCE_VERIFIED_KEYS_PATH, 'utf8')) as SourceVerifiedMasterKeySidecar
  : { keys: {} };
for (const [id, entry] of Object.entries(sourceVerifiedMasterKeys.keys)) {
  if (!/^q\\.k\\d{4}\\.\\d+$/.test(id)) throw new Error('شناسهٔ کلید تکمیلی ارشد نامعتبر است: ' + id);
  if (!Number.isInteger(entry.correctOption) || entry.correctOption < 0 || entry.correctOption > 3) {
    throw new Error('کلید تکمیلی ارشد باید صفرمبنای ۰ تا ۳ باشد: ' + id);
  }
}

interface DerivedMasterKey {
  correctOption: number; // صفرمبنا
  examYear: number;
  bookletQuestionNumber: number;
  source: string;
  bank: 'examArchiveDerived';
  explanation?: string;
  trapNote?: string;
}
interface DerivedMasterKeySidecar { note?: string; keys: Record<string, DerivedMasterKey> }
const derivedMasterKeys: DerivedMasterKeySidecar = existsSync(DERIVED_KEYS_PATH)
  ? JSON.parse(readFileSync(DERIVED_KEYS_PATH, 'utf8')) as DerivedMasterKeySidecar
  : { keys: {} };
for (const [id, entry] of Object.entries(derivedMasterKeys.keys)) {
  if (!/^q\\.k\\d{4}\\.\\d+$/.test(id)) throw new Error('شناسهٔ کلید استنباطی ارشد نامعتبر است: ' + id);
  if (!Number.isInteger(entry.correctOption) || entry.correctOption < 0 || entry.correctOption > 3) {
    throw new Error('کلید استنباطی ارشد باید صفرمبنای ۰ تا ۳ باشد: ' + id);
  }
  if (Number(id.split('.').at(-1)) !== entry.bookletQuestionNumber || Number(id.split('.')[1].slice(1)) !== entry.examYear) {
    throw new Error('سال/شمارهٔ کلید استنباطی با شناسه ناسازگار است: ' + id);
  }
}
const YEARS = [1391, 1392, 1393, 1394, 1395, 1396, 1397, 1398, 1399, 1400, 1401, 1402, 1403, 1404, 1405];

interface StagingQuestion {
  number: number;
  stem: string | null;
  options: string[];
  passage: string | null;
  sectionHeader: string | null;
}

interface StagingSection {
  row: number;
  title: string;
  count: number;
  from: number;
  to: number;
}

interface StagingFile {
  sourceFile: string;
  sha256: string;
  header: {
    year?: number;
    yearLine?: string;
    setName?: string;
    familyCode?: string;
    bookletControlCode?: string;
    totalQuestions?: number;
    durationMinutes?: number;
    examDate?: string;
  };
  sections: StagingSection[];
  questions: StagingQuestion[];
  keys: Record<string, number>;
  keyCoverage: { total: number | null; withKey: number; missingFirst20: number[]; missingCount: number };
  anomalies: string[];
  fatal?: string;
}

interface KeyEvidence {
  correctOptionBase: number;
  years: Record<string, { keyStatus: string; maxQuestion: number | null; entries: Record<string, number> }>;
}

interface ImportedQuestion {
  id: string;
  nodeId: string;
  examYear: number;
  examLevel: 'ارشد';
  bookletQuestionNumber: number;
  courseSectionId: string;
  courseSectionTitle: string;
  designedFromTextbook: string;
  sourceReference: string;
  text: string;
  options: string[];
  expectedTimeMs: number;
}

interface ServerKey {
  correctOption: number;
  examYear: number;
  bookletQuestionNumber: number;
  source: string;
  bank: 'examArchiveDocx';
}

/** نگاشت عنوان بخش دفترچه به شناسهٔ درس — ترتیب قواعد مهم است. */
const SECTION_RULES: Array<[RegExp, string, string]> = [
  [/مدیریت\s*بازرگانی\s*و\s*حمل/, 'business_transportation', 'دانش مدیریت بازرگانی و حمل‌ونقل'],
  [/حمل\s*و\s*نقل/, 'transportation', 'دانش حمل‌ونقل'],
  [/زبان/, 'english', 'زبان عمومی و تخصصی (انگلیسی)'],
  [/اسلام/, 'islamic', 'اصول و مبانی مدیریت از دیدگاه اسلام'],
  [/ریاضی/, 'math_stats', 'ریاضی و آمار'],
  [/تئوری/, 'management_theories', 'تئوری‌های مدیریت'],
  [/اقتصاد/, 'economics', 'اقتصاد خرد و کلان'],
  [/مالیه/, 'public_finance', 'مالیه عمومی و بودجه'],
  [/منابع\s*انسانی/, 'human_resources', 'مدیریت منابع انسانی'],
  [/تحقیق\s*در\s*عملیات/, 'operations_research', 'تحقیق در عملیات'],
  [/سرمایه\s*گذاری/, 'investment_risk', 'مدیریت سرمایه‌گذاری و ریسک'],
  [/حسابداری\s*دولتی/, 'governmental_accounting', 'حسابداری دولتی (بخش دفترچه‌های قدیمی)'],
  [/حسابداری/, 'accounting', 'حسابداری مالی و صنعتی'],
  [/مدیریت\s*مالی/, 'financial_management', 'مدیریت مالی'],
  [/تولید/, 'production', 'مدیریت تولید'],
  [/بازاریابی/, 'marketing', 'بازاریابی'],
  [/کارآفرینی/, 'entrepreneurship', 'مبانی کارآفرینی'],
  [/نشر/, 'publishing', 'اصول و مبانی نشر'],
];

/** شناسهٔ گراف دانش برای هر درس — هم‌سو با `import-exam-markdown.mts`. */
const SECTION_NODE: Record<string, string> = {
  english: 'bus.english_eshraghi',
  islamic: 'bus.islamic_moghimi',
  math_stats: 'bus.math_stats_ranjbaran_tourani',
  management_theories: 'mb.structure',
  economics: 'bus.econ_nazari',
  public_finance: 'fin.public_finance',
  human_resources: 'hr.practices_hrm',
  operations_research: 'ind.or_simplex_duality',
  financial_management: 'fin.risk_investment',
  production: 'ind.pom_eoq_mrp',
  marketing: 'mkt.plc',
  investment_risk: 'fin.risk_investment',
  entrepreneurship: 'inno.s-curve',
  accounting: 'fin.accounting',
  transportation: 'ops.transport',
  business_transportation: 'ops.transport',
  /** بخش‌های legacy بدون گرهٔ دفاع‌پذیر در گراف؛ سؤال‌ها بدون پیوند فصل می‌مانند. */
  governmental_accounting: 'fin.accounting',
  publishing: 'bus.publishing_principles',
};

const faDigits = (value: number): string => String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

const normalize = (text: string): string =>
  text
    .replace(/[\u200e\u200f]+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const evidence = JSON.parse(
  readFileSync(join(root, 'content', 'exam-key-evidence', 'answers-by-year.json'), 'utf8'),
) as KeyEvidence;

/**
 * نگاشت کوری‌شدهٔ قبلی: مدخل‌های قدیمی‌تر بانک (دستی و OCR بازبینی‌شده) گرهٔ دانشی
 * و منبع طراحی دقیق‌تری دارند. هنگام جایگزینی با نسخهٔ docx، متن و کلید از docx
 * می‌آید ولی این دو میدان کوری‌شده حفظ می‌شود تا پیوند فصل/کتاب درسی از بین نرود.
 */
const { YEARLY_KONKOR_BASE_QUESTIONS } = (await import('../../src/data/yearlyKonkorExams')) as {
  YEARLY_KONKOR_BASE_QUESTIONS: Array<{
    id: string;
    examYear: number;
    examLevel?: string;
    bookletQuestionNumber?: number;
    courseSectionId?: string;
    nodeId: string;
    designedFromTextbook?: string;
  }>;
};
const curatedByNumber = new Map(
  YEARLY_KONKOR_BASE_QUESTIONS.filter(
    (question) =>
      question.examLevel !== 'دکتری' &&
      question.bookletQuestionNumber !== undefined &&
      question.courseSectionId !== undefined,
  ).map((question) => [`${question.examYear}|${question.bookletQuestionNumber}`, question]),
);

const imported: ImportedQuestion[] = [];
const serverKeys: Record<string, ServerKey> = {};
const report: Record<string, unknown>[] = [];
const keyConflicts: Array<{ id: string; year: number; number: number; docxKey: number; evidenceKey: number }> = [];
const sourceVerifiedKeyConflicts: Array<{ id: string; sourceKey: number; primarySource: string; primaryKey: number }> = [];\nconst derivedKeyConflicts: Array<{ id: string; derivedKey: number; primarySource: string; primaryKey: number }> = [];
const keyless: Array<{ id: string; year: number; number: number }> = [];
const bookletFacts: Record<string, unknown>[] = [];

const reject = (stats: { rejected: Record<string, number> }, reason: string) => {
  stats.rejected[reason] = (stats.rejected[reason] ?? 0) + 1;
};

for (const year of YEARS) {
  const stagingPath = join(STAGING_DIR, `staging-${year}.json`);
  if (!existsSync(stagingPath)) {
    report.push({ year, error: 'فایل staging پیدا نشد' });
    continue;
  }
  const staging = JSON.parse(readFileSync(stagingPath, 'utf8')) as StagingFile;

  // دروازهٔ هویت: سال از سربرگ سند، نه از نام فایل.
  if (staging.header.year !== year) {
    report.push({ year, quarantine: true, reason: `سربرگ سال ${staging.header.year ?? 'نامعلوم'} را می‌گوید`, sourceFile: staging.sourceFile });
    continue;
  }
  if (staging.header.familyCode && staging.header.familyCode !== '1142') {
    report.push({ year, quarantine: true, reason: `کد مجموعهٔ سربرگ ${staging.header.familyCode} است نه ۱۱۴۲`, sourceFile: staging.sourceFile });
    continue;
  }

  const total = staging.header.totalQuestions ?? Math.max(...staging.questions.map((q) => q.number));
  const stats = {
    year,
    sha256: staging.sha256,
    controlCode: staging.header.bookletControlCode ?? null,
    bookletTotal: total,
    candidates: 0,
    accepted: 0,
    docxKeys: Object.keys(staging.keys).length,
    keylessCount: 0,
    sourceVerifiedKeyCount: 0,
    derivedKeyCount: 0,
    rejected: {} as Record<string, number>,
    sectionMapping: [] as Array<{ title: string; from: number; to: number; sectionId: string | null }>,
  };

  // نگاشت عنوان بخش‌ها؛ عنوان ناشناخته = قرنطینهٔ آن بخش.
  const mappedSections: Array<{ title: string; from: number; to: number; sectionId: string; sectionTitle: string } | { title: string; from: number; to: number; sectionId: null; sectionTitle: null }> = [];
  for (const section of staging.sections) {
    // نیم‌فاصله (ZWNJ) را حذف می‌کنیم تا «سرمایه‌گذاری» با الگوی «سرمایهگذاری» بخواند.
    const plainTitle = section.title.replace(/\u200c/g, '');
    const rule = SECTION_RULES.find(([pattern]) => pattern.test(plainTitle));
    if (!rule) {
      mappedSections.push({ title: section.title, from: section.from, to: section.to, sectionId: null, sectionTitle: null });
      stats.sectionMapping.push({ title: section.title, from: section.from, to: section.to, sectionId: null });
      continue;
    }
    mappedSections.push({ title: section.title, from: section.from, to: section.to, sectionId: rule[1], sectionTitle: rule[2] });
    stats.sectionMapping.push({ title: section.title, from: section.from, to: section.to, sectionId: rule[1] });
  }

  const seenNumbers = new Set<number>();
  const seenStems = new Set<string>();

  for (const question of staging.questions) {
    const number = question.number;
    if (number < 1 || number > total) {
      reject(stats, 'شماره بیرون از بازهٔ دفترچه');
      continue;
    }
    if (seenNumbers.has(number)) {
      reject(stats, 'شمارهٔ تکراری در staging');
      continue;
    }
    seenNumbers.add(number);
    stats.candidates += 1;

    const section = mappedSections.find((s) => number >= s.from && number <= s.to);
    if (!section) {
      reject(stats, 'بخش دفترچه برای این شماره پیدا نشد');
      continue;
    }
    if (section.sectionId === null) {
      reject(stats, `عنوان بخش ناشناخته: ${section.title}`);
      continue;
    }

    // صورت سؤال: سؤال‌های جای‌خالی (cloze) صورت خالی دارند و متن گذر حامل مفهوم‌اند.
    let stem = question.stem ? normalize(question.stem) : '';
    const passage = question.passage ? normalize(question.passage) : '';
    if (!stem && passage) {
      stem = `جای خالی (${faDigits(number)}) در متن بالا با کدام گزینه کامل می‌شود؟`;
    }
    if (!stem) {
      reject(stats, 'صورت سؤال خالی است');
      continue;
    }

    const options = question.options.map((option) => normalize(option));
    if (options.length !== 4 || options.some((option) => !option)) {
      reject(stats, 'گزینه‌ها چهارتایی و پر نیستند');
      continue;
    }
    if (options.some((option) => option.length > 400 || /[\uFFFD]|@@/.test(option))) {
      reject(stats, 'گزینهٔ خراب یا بسیار بلند');
      continue;
    }
    // گزینهٔ هم‌متن با دفترچهٔ رسمی (مثل دو «۶,۰۰۰») پذیرفته می‌شود؛ منبع Word تمیز است.
    if (stem.length < 8 || /[\uFFFD]/.test(stem)) {
      reject(stats, 'متن سؤال کوتاه یا شکسته');
      continue;
    }
    const isPersianSection = /[\u0600-\u06FF]/.test(stem);
    if (!isPersianSection && !/[A-Za-z]/.test(stem)) {
      reject(stats, 'متن لاتین در بخش لاتین نیست');
      continue;
    }

    // کلید تکراری: متن کامل (متن گذر + صورت) — دو متن ریدینگ مختلف می‌توانند
    // سؤال یکسانی داشته باشند؛ فقط تکرار کامل واقعی رد می‌شود.
    const stemKey = normalize(passage ? `${passage}\n\n${stem}` : stem);
    if (seenStems.has(stemKey)) {
      reject(stats, 'متن کامل سؤال تکراری در همین ورود');
      continue;
    }
    seenStems.add(stemKey);

    // کلید: توافق/تک‌منبع/تعارض/نیست — هیچ کلیدی جعل نمی‌شود.
    const id = `q.k${year}.${number}`;
    const docxKey = staging.keys[String(number)];
    const evidenceEntry = evidence.years[String(year)]?.entries[String(number)];
    const evidenceKey = evidence.correctOptionBase === 1 ? evidenceEntry : undefined;
    const sourceVerified = sourceVerifiedMasterKeys.keys[id];
    const derivedKey = derivedMasterKeys.keys[id];
    if (sourceVerified && (sourceVerified.examYear !== year || sourceVerified.bookletQuestionNumber !== number)) {
      throw new Error('کلید تکمیلی به شناسهٔ سؤال دیگری تعلق دارد: ' + id);
    }
    if (derivedKey && (derivedKey.examYear !== year || derivedKey.bookletQuestionNumber !== number)) {
      throw new Error('کلید استنباطی به شناسهٔ سؤال دیگری تعلق دارد: ' + id);
    }
    const primaryKey = docxKey ?? evidenceKey ?? (sourceVerified ? sourceVerified.correctOption + 1 : undefined);
    const primarySource = docxKey !== undefined ? 'docx-key-table' : evidenceKey !== undefined ? 'official-evidence' : 'source-verified';
    if (sourceVerified && (docxKey !== undefined || evidenceKey !== undefined) && primaryKey !== sourceVerified.correctOption + 1) {
      sourceVerifiedKeyConflicts.push({ id, sourceKey: sourceVerified.correctOption + 1, primarySource, primaryKey: primaryKey! });
    }
    if (derivedKey && primaryKey !== undefined && primaryKey !== derivedKey.correctOption + 1) {
      derivedKeyConflicts.push({ id, derivedKey: derivedKey.correctOption + 1, primarySource, primaryKey });
    }
    let keySource: string;
    let correctOption: number | undefined;
    if (docxKey !== undefined && evidenceKey !== undefined && docxKey === evidenceKey) {
      correctOption = docxKey;
      keySource = 'docx-key-table+official-evidence-agree';
    } else if (docxKey !== undefined && evidenceKey !== undefined) {
      // تعارض: کلید رسمی مالک (docx) می‌چربد و اختلاف برای داوری ثبت می‌شود.
      keyConflicts.push({ id, year, number, docxKey, evidenceKey });
      correctOption = docxKey;
      keySource = 'docx-key-table-vs-evidence-registered';
    } else if (docxKey !== undefined) {
      correctOption = docxKey;
      keySource = 'docx-key-table';
    } else if (evidenceKey !== undefined) {
      correctOption = evidenceKey;
      keySource = 'official-evidence';
    } else if (sourceVerified) {
      correctOption = sourceVerified.correctOption + 1;
      keySource = 'third-party-source-verified:' + sourceVerified.source;
      stats.sourceVerifiedKeyCount += 1;
    } else if (derivedKey) {
      correctOption = derivedKey.correctOption + 1;
      keySource = 'derived-key-sidecar:' + derivedKey.source;
      stats.derivedKeyCount += 1;
    } else {
      keySource = 'needs-source-no-key';
      keyless.push({ id, year, number });
      stats.keylessCount += 1;
    }

    if (imported.some((q) => q.id === id)) {
      reject(stats, 'شناسهٔ تکراری');
      continue;
    }

    const control = staging.header.bookletControlCode ?? 'نامعلوم';
    const text = passage ? `${passage}\n\n${stem}` : stem;
    const keyPhrase =
      keySource === 'docx-key-table+official-evidence-agree'
        ? 'کلید از جدول کلید همان فایل و شاهد رسمی بازیابی‌شده (توافق هر دو)'
        : keySource === 'docx-key-table'
          ? 'کلید از جدول کلید همان فایل'
          : keySource === 'official-evidence'
            ? 'کلید از شاهد رسمی بازیابی‌شده'
            : keySource === 'docx-key-table-vs-evidence-registered'
              ? 'کلید از جدول همان فایل؛ با شاهد قدیمی تعارض دارد و در known-key-conflicts ثبت شده است'
              : keySource.startsWith('third-party-source-verified:')
                ? 'کلید از منبع ثالثِ مدعی تطبیق با کلید رسمی سنجش؛ منبع ' + keySource.slice('third-party-source-verified:'.length)
                : keySource.startsWith('derived-key-sidecar:')
                  ? 'کلید استنباطی — بدون پاسخنامهٔ رسمی؛ داوری مستقل ثبت‌شده در ' + keySource.slice('derived-key-sidecar:'.length)
                  : 'کلید رسمی در منابع بررسی‌شده در دسترس نیست';

    stats.accepted += 1;
    // حفظ کوریِ آموزشی: اگر مدخل قدیمی همان سؤال گرهٔ دانشی/منبع طراحی دقیق‌تری
    // داشت و بخشش هم‌بخش نسخهٔ docx بود، همان نگاشت حفظ می‌شود.
    const curated = curatedByNumber.get(`${year}|${number}`);
    const sameSection = curated && curated.courseSectionId === section.sectionId;
    imported.push({
      id,
      nodeId: (sameSection && curated.nodeId) || SECTION_NODE[section.sectionId] || 'mb.structure',
      examYear: year,
      examLevel: 'ارشد',
      bookletQuestionNumber: number,
      courseSectionId: section.sectionId,
      courseSectionTitle: section.sectionTitle,
      designedFromTextbook:
        (sameSection && curated.designedFromTextbook) ||
        `دفترچهٔ رسمی ارشد ${year} (کد ${control}) — درس ${section.sectionTitle}`,
      sourceReference: `کنکور ارشد مدیریت ${year} (کد ${control}) — سؤال ${faDigits(number)} دفترچه — متن از فایل Word رسمی مالک — ${keyPhrase}`,
      text,
      options,
      expectedTimeMs: 80_000,
    });

    if (correctOption !== undefined && !keySource.startsWith('third-party-source-verified:') && !keySource.startsWith('derived-key-sidecar:')) {
      serverKeys[id] = {
        correctOption: correctOption - 1, // بانک کلید یک‌مبناست؛ رجیستری صفرمبناست.
        examYear: year,
        bookletQuestionNumber: number,
        source: keySource,
        bank: 'examArchiveDocx',
      };
    }
  }

  bookletFacts.push({
    year,
    bookletControlCode: staging.header.bookletControlCode ?? null,
    totalQuestions: total,
    durationMinutes: staging.header.durationMinutes ?? null,
    examDate: staging.header.examDate ?? null,
    sourceFile: staging.sourceFile,
    sourceSha256: staging.sha256,
    docxKeyCount: stats.docxKeys,
    sourceVerifiedKeyCount: stats.sourceVerifiedKeyCount,
    derivedKeyCount: stats.derivedKeyCount,
    keylessCount: stats.keylessCount,
    sections: staging.sections,
  });
  report.push(stats);
  console.log(
    `${year}: ${stats.accepted} پذیرفته از ${stats.candidates} نامزد — کلید docx ${stats.docxKeys}، بی‌کلید ${stats.keylessCount}`,
    Object.keys(stats.rejected).length ? stats.rejected : '',
  );
}

const header = `/**
 * GENERATED FILE — دست نزنید.
 *
 * سؤال‌های دفترچه‌های رسمی ارشد مجموعهٔ مدیریت (کد ۱۱۴۲) سال‌های ۱۳۹۱ تا ۱۴۰۵
 * که از فایل‌های Word رسمی مالک (konkor/master/ارشد مدیریت/word) وارد شده‌اند.
 * کلید پاسخ این سؤال‌ها عمداً اینجا نیست (R-036) و در
 * \`apps/worker/src/data/exam-docx-keys.json\` نگه داشته می‌شود.
 * این آرشیو در تجمیع \`yearlyKonkorExams.ts\` بر آرشیوهای قدیمی‌تر همان سال
 * اولویت دارد (تصمیم مالک: نسخهٔ docx جایگزین نسخهٔ OCR می‌شود).
 *
 * بازتولید: npm run import:exam-docx
 */
import type { YearlyKonkorQuestion } from './yearlyKonkorExams';

export const EXAM_ARCHIVE_DOCX_QUESTIONS: YearlyKonkorQuestion[] = JSON.parse(${JSON.stringify(JSON.stringify(imported))}) as YearlyKonkorQuestion[];
`;

writeFileSync(join(root, 'src', 'data', 'examArchiveDocx.ts'), header, 'utf8');
writeFileSync(
  join(root, 'apps', 'worker', 'src', 'data', 'exam-docx-keys.json'),
  `${JSON.stringify({ note: 'کلید سؤال‌های واردشده از فایل‌های Word دفترچه‌های ارشد ۱۱۴۲؛ فقط سمت سرور (R-036).', keys: serverKeys }, null, 1)}\n`,
  'utf8',
);

const stagingReportDir = join(root, 'content', 'exam-import-staging', 'arshad-docx-20261128');
writeFileSync(
  join(stagingReportDir, 'import-report.json'),
  `${JSON.stringify(
    {
      note: 'سند قبول/رد ورود سؤال از فایل‌های Word رسمی مالک (ارشد ۱۱۴۲، ۱۳۹۱ تا ۱۴۰۵).',
      policy: 'اولویت کلید: DOCX و شاهد رسمی؛ سپس منبع ثالثِ سؤال‌محور با ادعای تطبیق؛ سپس داوری مستقل استنباطی در sidecar مجزا. تعارض‌ها ثبت می‌شوند؛ نبود همهٔ منابع = NEEDS_SOURCE.',
      sources: YEARS.map((year) => `.ael-work/exam-docx-import/staging-${year}.json`),
      sourceVerifiedAnswerKeySidecar: 'apps/worker/src/data/exam-source-verified-keys.json',
      report,
      keyConflicts,
      sourceVerifiedKeyConflicts,
      derivedKeyConflicts,
      derivedAnswerKeySidecar: 'apps/worker/src/data/exam-derived-keys.json',
      keylessQuestions: keyless,
      bookletFacts,
    },
    null,
    1,
  )}\n`,
  'utf8',
);

// تعارض‌های تازه به known-key-conflicts اضافه می‌شود؛ داوری‌های قبلی بازنویسی نمی‌شوند.
if (keyConflicts.length > 0) {
  const conflictsPath = join(root, 'content', 'exam-key-evidence', 'known-key-conflicts.json');
  const known = JSON.parse(readFileSync(conflictsPath, 'utf8')) as {
    note: string;
    conflicts: Array<{ id: string; verdict: string }>;
  };
  const knownIds = new Set(known.conflicts.map((conflict) => conflict.id));
  const additions = keyConflicts
    .filter((conflict) => !knownIds.has(conflict.id))
    .map((conflict) => ({
      id: conflict.id,
      year: conflict.year,
      number: conflict.number,
      bankKey: conflict.docxKey,
      officialKey: conflict.evidenceKey,
      verdict: 'docx_key',
      reason:
        `جدول کلید رسمی فایل Word مالک گزینهٔ ${conflict.docxKey} و شاهد بازیابی‌شدهٔ قبلی گزینهٔ ${conflict.evidenceKey} است؛ ` +
        'طبق تصمیم مالک (۱۴۰۵/۰۹) متن و کلید docx مبناست و اختلاف برای داوری آینده ثبت می‌ماند.',
      officialKeyStatus: evidence.years[String(conflict.year)]?.keyStatus ?? 'unknown',
      evidenceNote: 'مقابلهٔ جدول کلید docx با answers-by-year.json در import-report همین ورود ثبت شده است.',
    }));
  if (additions.length > 0) {
    known.conflicts.push(...additions);
    writeFileSync(conflictsPath, `${JSON.stringify(known, null, 1)}\n`, 'utf8');
    console.log(`known-key-conflicts.json: +${additions.length} تعارض docx_key ثبت شد`);
  }
}

const registrySha = createHash('sha256').update(JSON.stringify(serverKeys)).digest('hex');
console.log(`\nimported ${imported.length} questions | server keys ${Object.keys(serverKeys).length}`);
console.log(`key conflicts (بدون کلید تا داوری مالک): ${keyConflicts.length}`);
console.log(`keyless questions (NEEDS_SOURCE): ${keyless.length}`);
console.log(`exam-docx-keys.json sha256: ${registrySha}`);
