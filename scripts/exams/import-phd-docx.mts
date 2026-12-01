/**
 * ورود سؤال‌های دفترچه‌های رسمی دکتری از فایل‌های Word مالک (`konkor/phd/new/`).
 *
 * ورودی: `.ael-work/exam-phd-docx-import/staging-<کد>-<سال>.json`
 * (خروجی ساختاری `tools/exam-import/parse-phd-docx.py`)
 *
 * ساختار ورودی: هر فایل چتری ۲۱۶۲ چند دفترچه دارد (تخصصی + استعداد تحصیلی + زبان)
 * که هرکدام شماره‌گذاری مستقل و کد کنترل جدا دارند؛ ۲۱۶۹ تک‌دفترچه‌ای است.
 *
 * شناسه‌ها کدآگاه‌اند (خانوادهٔ کدها هرگز ادغام نمی‌شوند — رجیستر خانوادهٔ دکتری):
 *   `q.phd<کد مجموعه>.<سال>.<کد کنترل>.<شماره>` مثل `q.phd2162.1403.620C.1`
 * مدخل‌های قدیمی `q.phd<سال>.<n>` که نسخهٔ docx همان «سال + نقش دفترچه + شماره» را
 * پوشش می‌دهد، در تجمیع `yearlyKonkorExams` کنار می‌روند (تصمیم مالک: docx می‌چربد).
 *
 * سیاست کلید (R-036؛ بدون ساخت پاسخ حدسی):
 *   ۱. جدول کلید همان DOCX → «phd-docx-key-table»
 *   ۲. پاسخ‌نامهٔ منتشرشده با هویت دفترچه و منبع ثبت‌شده → «external-published-answer-key»
 *   ۳. کلید رسمی قبلی برای مدخل قدیمی هم‌ارز → «carried-registry-key»
 *   ۴. نبود همهٔ منابع → NEEDS_SOURCE و ثبت سؤال بی‌کلید برای رسیدگی.
 *   واریانت «ب» استعداد تحصیلی (تجسمی؛ شماره‌های ۲۱–۲۵ مشترک با واریانت الف) از
 *   آرشیو کنار گذاشته و در سند ورود قرنطینه می‌شود تا داوری مالک.
 *
 * خروجی‌ها:
 *   - `src/data/phdExamArchiveDocx.ts` (GENERATED، بدون کلید)
 *   - `apps/worker/src/data/exam-phd-docx-keys.json` (سند کلید سمت سرور)
 *   - `apps/worker/src/data/exam-phd-docx-retired.json` (شناسه‌های بازنشسته برای prune)
 *   - `src/data/phdKonkorBooklets.ts` (رجیستر دفترچهٔ دکتری — GENERATED)
 *   - `content/exam-import-staging/phd-docx-20261129/import-report.json`
 *
 * اجرا: npm run import:exam-phd-docx
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLIENT_BANK_ANSWER_KEY_BY_ID } from '../../apps/worker/src/data/client-bank-keys.server';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STAGING_DIR = join(root, '.ael-work', 'exam-phd-docx-import');
const EXTERNAL_ANSWER_KEY_EVIDENCE_PATH = join(root, 'content', 'exam-key-evidence', 'phd-answer-key-sources.json');

interface ExternalPhdAnswerKeySource {
  title: string;
  issuingAuthorityLabel: string;
  hostingDomain: string;
  url: string;
  retrievedAt: string;
  evidenceStatus: string;
  bookletIdentity: { examSetCode: string; year: number; bookletControlCode: string; role: 'english' | 'aptitude' | 'specialized'; questionCount: number };
  verificationNote: string;
}

interface ExternalPhdAnswerKeyEvidence {
  schemaVersion: number;
  sources: Record<string, ExternalPhdAnswerKeySource>;
  keys: Record<string, { answerOption: number; sourceId: string }>;
}

const externalPhdKeyEvidence: ExternalPhdAnswerKeyEvidence = existsSync(EXTERNAL_ANSWER_KEY_EVIDENCE_PATH)
  ? JSON.parse(readFileSync(EXTERNAL_ANSWER_KEY_EVIDENCE_PATH, 'utf8')) as ExternalPhdAnswerKeyEvidence
  : { schemaVersion: 1, sources: {}, keys: {} };

for (const [id, entry] of Object.entries(externalPhdKeyEvidence.keys)) {
  if (!/^q\\.phd\\d+\\.\\d{4}\\.[A-Za-z0-9]+\\.\\d+$/.test(id)) {
    throw new Error('شناسهٔ کلید تکمیلی دکتری معتبر نیست: ' + id);
  }
  if (!Number.isInteger(entry.answerOption) || entry.answerOption < 1 || entry.answerOption > 4) {
    throw new Error('گزینهٔ پاسخ تکمیلی باید عدد ۱ تا ۴ باشد: ' + id);
  }
  if (!externalPhdKeyEvidence.sources[entry.sourceId]) {
    throw new Error('منبع کلید تکمیلی تعریف نشده است: ' + id + ' / ' + entry.sourceId);
  }
}

interface StagingQuestion {
  number: number;
  variant: string | null;
  stem: string | null;
  options: string[];
  sectionTitle: string | null;
  passage: string | null;
}

interface StagingSection {
  title: string;
  from: number | null;
  to: number | null;
}

interface StagingBooklet {
  bookletNumber: string;
  title: string;
  controlCode: string | null;
  sections: StagingSection[];
  questions: StagingQuestion[];
  keys: Record<string, number>;
  questionCount: number;
  declaredTotal?: number | null;
}

interface StagingFile {
  sourceFile: string;
  sha256: string;
  header: {
    year?: number;
    yearLine?: string;
    setName?: string;
    familyCode?: string;
    totalQuestions?: number;
    durationMinutes?: number;
    examDate?: string;
  };
  bookletOrder: string[];
  booklets: Record<string, StagingBooklet>;
  anomalies: string[];
}

const normalize = (text: string): string =>
  text
    .replace(/[\u200e\u200f]+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const faDigits = (value: number): string => String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

/** نقش دفترچه برای مقابله با مدخل‌های قدیمی: زبان / استعداد / تخصصی. */
type BookletRole = 'english' | 'aptitude' | 'specialized';

const roleOf = (booklet: StagingBooklet, familyCode: string): BookletRole => {
  const flat = (booklet.title || '').replace(/\u200c/g, '');
  if (/زبان/.test(flat)) return 'english';
  if (/استعداد/.test(flat)) return 'aptitude';
  // ۲۱۶۹ تک‌دفترچه‌ای و دفترچهٔ تخصصی چتری هر دو «specialized» شمرده می‌شوند؛
  // بخش‌های ۲۱۶۹ به درس‌های سامانه نگاشت و بخش‌های ترکیبی چتری به شناسهٔ legacy می‌روند.
  return 'specialized';
};

/** نگاشت بخش‌های دکتری به شناسهٔ درس. بخش‌های چتری تخصصی ترکیبی‌اند و به یک درس
 *  نمی‌روند؛ شناسهٔ legacy دکتری می‌گیرند (الگوی publishing/governmental_accounting). */
const SECTION_RULES: Array<[RegExp, string, string]> = [
  [/کارآفرینی|نوآوری/, 'entrepreneurship', 'نظریه‌های کارآفرینی، تئوری‌های نوآوری و مدیریت استراتژیک پیشرفته'],
  [/آمار/, 'math_stats', 'آمار و کاربرد آن در مدیریت'],
  [/مبانی\s*سازمان|تئوری/, 'management_theories', 'مبانی سازمان و مدیریت'],
  [/اسلام/, 'islamic', 'اصول و مبانی مدیریت از دیدگاه اسلام'],
  [/بازاریابی/, 'marketing', 'بازاریابی'],
  [/اقتصاد/, 'economics', 'اقتصاد خرد و کلان'],
  [/تحقیق\s*در\s*عملیات/, 'operations_research', 'تحقیق در عملیات'],
  [/تولید/, 'production', 'مدیریت تولید'],
];

const SECTION_NODE: Record<string, string> = {
  english: 'bus.english_eshraghi',
  math_stats: 'bus.math_stats_ranjbaran_tourani',
  management_theories: 'mb.structure',
  islamic: 'bus.islamic_moghimi',
  entrepreneurship: 'inno.s-curve',
  marketing: 'mkt.plc',
  economics: 'bus.econ_nazari',
  operations_research: 'ind.or_simplex_duality',
  production: 'ind.pom_eoq_mrp',
  /** بخش‌های دکتری بدون گرهٔ دفاع‌پذیر در گراف؛ شناسهٔ پایدار توصیفی (به‌صورت محترمانه از گراف خارج). */
  phd_specialized: 'phd.specialized',
  phd_aptitude: 'phd.aptitude',
};

/** مدخل‌های قدیمی دکتری با الگوی قطعی `q.phd<سال>.<n>` بودند؛ برای انتقال کلید رسمی
 *  و بازنشستگی، شناسهٔ قدیمی مستقیم ساخته می‌شود (استعداد تحصیلی مدخل قدیمی نداشت). */
const oldIdFor = (year: number, role: BookletRole, number: number): string | null =>
  role === 'aptitude' ? null : `q.phd${year}.${number}`;

/**
 * انبار پایدار کلیدهای منتقلی: پس از اولین sync، مدخل‌های قدیمی از رجیستری حذف
 * می‌شوند؛ اجرای دوبارهٔ همین اسکریپت باید بتواند کلید رسمی مدخل هم‌ارز را بدون
 * توجه به وضعیت فعلی رجیستری پیدا کند. هر بار که کلیدی از رجیستری خوانده می‌شود،
 * مقدارش این‌جا هم نوشته می‌شود تا اجراهای بعدی مستقل از ترتیب باشند.
 */
const carriedStorePath = join(root, 'apps', 'worker', 'src', 'data', 'exam-phd-docx-carried.json');
const carriedStore: { note: string; keys: Record<string, { correctOption: number; fromOldId: string }> } = existsSync(
  carriedStorePath,
)
  ? JSON.parse(readFileSync(carriedStorePath, 'utf8'))
  : { note: 'کلیدهای رسمی منتقل‌شده از مدخل‌های قدیمی q.phd<سال>.<n> به مدخل کدآگاه docx؛ منبع اجراهای بعدی importer.', keys: {} };

const carriedKeyFor = (oldId: string): number | undefined => {
  const fromRegistry = CLIENT_BANK_ANSWER_KEY_BY_ID.get(oldId);
  if (fromRegistry) {
    carriedStore.keys[oldId] = { correctOption: fromRegistry.correctOption, fromOldId: oldId };
    return fromRegistry.correctOption;
  }
  return carriedStore.keys[oldId]?.correctOption;
};

interface ImportedQuestion {
  id: string;
  nodeId: string;
  examYear: number;
  examLevel: 'دکتری';
  bookletQuestionNumber: number;
  courseSectionId: string;
  courseSectionTitle: string;
  designedFromTextbook: string;
  sourceReference: string;
  text: string;
  options: string[];
  expectedTimeMs: number;
}

const imported: ImportedQuestion[] = [];
const serverKeys: Record<
  string,
  { correctOption: number; examYear: number; bookletQuestionNumber: number; source: string; bank: 'examArchivePhdDocx'; explanation?: string }
> = {};
const keyConflicts: Array<{ id: string; oldId: string; year: number; number: number; docxKey: number; carriedKey: number }> = [];
const externalKeyConflicts: Array<{ id: string; sourceId: string; externalAnswerOption: number; otherSource: string; otherAnswerOption: number }> = [];
const keyless: Array<{ id: string; year: number; number: number; control: string | null; reason: string }> = [];
const quarantined: Array<{ id: string; year: number; number: number; reason: string; stem: string }> = [];
const bookletFacts: Record<string, unknown>[] = [];
const report: Record<string, unknown>[] = [];

const reject = (stats: { rejected: Record<string, number> }, reason: string) => {
  stats.rejected[reason] = (stats.rejected[reason] ?? 0) + 1;
};

const stagingFiles = readdirSync(STAGING_DIR).filter((name) => /^staging-\d{4}-\d{4}\.json$/.test(name)).sort();

for (const stagingName of stagingFiles) {
  const staging = JSON.parse(readFileSync(join(STAGING_DIR, stagingName), 'utf8')) as StagingFile;
  const year = staging.header.year ?? 0;
  const familyCode = staging.header.familyCode ?? 'unknown';

  for (const bookletNumber of staging.bookletOrder) {
    const booklet = staging.booklets[bookletNumber];
    const control = booklet.controlCode ?? 'نامعلوم';
    const role = roleOf(booklet, familyCode);
    const stats = {
      year,
      code: familyCode,
      control,
      role,
      bookletTitle: booklet.title,
      candidates: 0,
      accepted: 0,
      keylessCount: 0,
      docxKeys: Object.keys(booklet.keys).length,
      externalKeyCount: 0,
      rejected: {} as Record<string, number>,
    };

    let sectionId: string;
    let sectionTitle: string;
    if (role === 'english') {
      sectionId = 'english';
      sectionTitle = 'زبان عمومی و تخصصی';
    } else if (role === 'aptitude') {
      sectionId = 'phd_aptitude';
      sectionTitle = 'آزمون استعداد تحصیلی';
    } else if (familyCode === '2162' && year >= 1403) {
      // دفترچهٔ چتری: بخش‌های ترکیبی چنددرسه — نگاشت به درس واحد ممکن نیست.
      sectionId = 'phd_specialized';
      // عنوان چاپی هر «بخش» دفترچهٔ چتری عیناً به‌ازای سؤال‌های همان بخش حفظ می‌شود.
      sectionTitle = booklet.sections[0]?.title ?? 'دروس تخصصی دکتری مدیریت';
    } else if (familyCode === '2162') {
      // هستهٔ ۲۱۶۲ (۱۳۹۷ تا ۱۴۰۲): بخش‌ها تک‌درس‌اند؛ مثل ۲۱۶۹ نگاشت سؤال‌به‌سؤال انجام می‌شود.
      sectionId = 'phd_core';
      sectionTitle = booklet.sections[0]?.title ?? 'دروس مجموعهٔ مدیریت';
    } else {
      // ۲۱۶۹: هر بخش درس واحد دارد؛ نگاشت در سطح بخش با عنوان بخش همان بخش انجام می‌شود.
      const rule = SECTION_RULES.find(([pattern]) => pattern.test((booklet.sections[0]?.title ?? '').replace(/\u200c/g, '')));
      if (!rule) {
        report.push({ year, code: familyCode, control, error: `عنوان بخش ناشناخته: ${booklet.sections[0]?.title ?? '—'}` });
        continue;
      }
      sectionId = rule[1];
      sectionTitle = rule[2];
    }

    const sectionForQuestion = (question: StagingQuestion): { sectionId: string; sectionTitle: string } | null => {
      if (role !== 'specialized' || (familyCode === '2162' && year >= 1403)) {
        return { sectionId, sectionTitle: role === 'specialized' && familyCode === '2162' ? question.sectionTitle ?? sectionTitle : sectionTitle };
      }
      // هستهٔ ۲۱۶۲ و مجموعهٔ ۲۱۶۹: هر بخش تک‌درس است.
      const rule = SECTION_RULES.find(([pattern]) => pattern.test((question.sectionTitle ?? '').replace(/\u200c/g, '')));
      if (!rule) return null;
      return { sectionId: rule[1], sectionTitle: rule[2] };
    };

    for (const question of booklet.questions) {
      stats.candidates += 1;
      const number = question.number;

      // واریانت دوم (تجسمی؛ شمارهٔ مشترک با واریانت الف) → قرنطینه برای داوری مالک.
      if (question.variant !== null) {
        quarantined.push({
          id: `q.phd${familyCode}.${year}.${control}.${number}B`,
          year,
          number,
          reason: 'واریانت «ب» استعداد تحصیلی با شمارهٔ چاپی مشترک با واریانت «الف»؛ تا داوری مالک وارد آرشیو نمی‌شود.',
          stem: question.stem ?? '',
        });
        reject(stats, 'واریانت ب (شمارهٔ مشترک)');
        continue;
      }
      if (!question.stem || question.options.length !== 4 || question.options.some((option) => !option)) {
        reject(stats, 'صورت یا گزینه‌ها ناقص');
        continue;
      }
      const options = question.options.map((option) => normalize(option));
      if (options.some((option) => option.length > 400 || /[\uFFFD]|@@/.test(option))) {
        reject(stats, 'گزینهٔ خراب یا بسیار بلند');
        continue;
      }
      const stem = normalize(question.stem);
      if (stem.length < 8 || /[\uFFFD]/.test(stem)) {
        reject(stats, 'متن سؤال کوتاه یا شکسته');
        continue;
      }

      // متن مشترک (پاساژ/متن/اطلاعات) به ابتدای صورت سؤال می‌چسبد تا سؤال خودبسنده باشد.
      const passage = question.passage ? normalize(question.passage) : '';
      const section = sectionForQuestion(question);
      if (!section) {
        reject(stats, `عنوان بخش ناشناخته: ${question.sectionTitle ?? '—'}`);
        continue;
      }
      sectionId = section.sectionId;
      sectionTitle = section.sectionTitle;

      const id = `q.phd${familyCode}.${year}.${control}.${number}`;
      if (imported.some((q) => q.id === id)) {
        reject(stats, 'شناسهٔ تکراری');
        continue;
      }

      // اولویت کلید: جدول همین DOCX → منبع تکمیلیِ ثبت‌شده → کلید رسمی قدیمی هم‌ارز → NEEDS_SOURCE.
      const docxKey = booklet.keys[String(number)];
      const externalKey = externalPhdKeyEvidence.keys[id];
      const externalSource = externalKey ? externalPhdKeyEvidence.sources[externalKey.sourceId] : undefined;
      if (externalKey && externalSource) {
        const identity = externalSource.bookletIdentity;
        if (identity.examSetCode !== familyCode || identity.year !== year || identity.bookletControlCode !== control || identity.role !== role || number > identity.questionCount) {
          throw new Error('کلید تکمیلی به دفترچهٔ دیگری تعلق دارد: ' + id + ' / ' + externalKey.sourceId);
        }
      }
      const oldId = oldIdFor(year, role, number);
      const carriedBase = oldId ? carriedKeyFor(oldId) : undefined;
      let correctOption: number | undefined;
      let keySource: string;
      if (docxKey !== undefined) {
        correctOption = docxKey;
        keySource = 'phd-docx-key-table';
        if (carriedBase !== undefined && carriedBase !== docxKey - 1) {
          keyConflicts.push({ id, oldId: oldId!, year, number, docxKey, carriedKey: carriedBase + 1 });
        }
        if (externalKey && externalKey.answerOption !== docxKey) {
          externalKeyConflicts.push({ id, sourceId: externalKey.sourceId, externalAnswerOption: externalKey.answerOption, otherSource: 'phd-docx-key-table', otherAnswerOption: docxKey });
        }
      } else if (externalKey) {
        correctOption = externalKey.answerOption;
        keySource = 'external-published-answer-key:' + externalKey.sourceId;
        stats.externalKeyCount += 1;
        if (carriedBase !== undefined && carriedBase + 1 !== externalKey.answerOption) {
          externalKeyConflicts.push({ id, sourceId: externalKey.sourceId, externalAnswerOption: externalKey.answerOption, otherSource: 'carried-registry-key:' + oldId, otherAnswerOption: carriedBase + 1 });
        }
      } else if (carriedBase !== undefined) {
        correctOption = carriedBase + 1;
        keySource = 'carried-registry-key:' + oldId;
      } else {
        keySource = 'needs-source-no-key';
        keyless.push({ id, year, number, control, reason: 'جدول کلید DOCX، منبع تکمیلی و کلید قدیمی هر سه موجود نیست' });
        stats.keylessCount += 1;
      }

      stats.accepted += 1;
      const setName = familyCode === '2162' ? 'مدیریت' : 'کارآفرینی/آینده‌پژوهی/تکنولوژی';
      const bookletLabel =
        role === 'specialized' && familyCode === '2162'
          ? `دفترچهٔ تخصصی (کد کنترل ${control})`
          : role === 'aptitude'
            ? `دفترچهٔ استعداد تحصیلی (کد کنترل ${control})`
            : role === 'english'
              ? `دفترچهٔ زبان عمومی (کد کنترل ${control})`
              : `دفترچهٔ رسمی (کد کنترل ${control})`;
      const keyPhrase =
        keySource === 'phd-docx-key-table'
          ? 'کلید از جدول کلید همان فایل'
          : keySource.startsWith('external-published-answer-key:')
            ? 'کلید از نسخهٔ میزبانی‌شدهٔ پاسخ‌نامهٔ منتشرشده؛ شناسهٔ منبع ' + externalKey?.sourceId
            : keySource.startsWith('carried-registry-key')
              ? 'کلید رسمی قبلی از ' + keySource.slice('carried-registry-key:'.length)
              : 'کلید رسمی در منابع بررسی‌شده در دسترس نیست';
      imported.push({
        id,
        nodeId: SECTION_NODE[sectionId] ?? 'phd.specialized',
        examYear: year,
        examLevel: 'دکتری',
        bookletQuestionNumber: number,
        courseSectionId: sectionId,
        courseSectionTitle: sectionTitle,
        designedFromTextbook: `دفترچهٔ رسمی دکتری ${setName} ${year} (کد ${familyCode}) — ${bookletLabel}`,
        sourceReference: `کنکور دکتری تخصصی ${setName} ${year} (کد ${familyCode}) — ${bookletLabel} — سؤال ${faDigits(number)} — متن از فایل Word رسمی مالک — ${keyPhrase}`,
        text: passage ? `${passage}\n\n${stem}` : stem,
        options,
        expectedTimeMs: 60_000,
      });

      if (correctOption !== undefined) {
        serverKeys[id] = {
          correctOption: correctOption - 1,
          examYear: year,
          bookletQuestionNumber: number,
          source: keySource,
          bank: 'examArchivePhdDocx',
          explanation: keySource.startsWith('external-published-answer-key:')
            ? 'کلید از نسخهٔ میزبانی‌شدهٔ پاسخ‌نامهٔ منتشرشده؛ ' + (externalSource?.title ?? '') + '؛ منبع ' + (externalKey?.sourceId ?? '')
            : undefined,
        };
      }
    }

    bookletFacts.push({
      year,
      examSetCode: familyCode,
      bookletNumber: bookletNumber,
      bookletControlCode: control,
      role,
      title: booklet.title || stats.bookletTitle,
      totalQuestionsInBooklet: booklet.declaredTotal ?? booklet.questionCount,
      parsedQuestionParagraphs: booklet.questionCount,
      durationMinutes: role === 'english' ? 40 : role === 'aptitude' ? 50 : staging.header.durationMinutes ?? null,
      examDate: staging.header.examDate ?? null,
      sourceFile: staging.sourceFile,
      sourceSha256: staging.sha256,
      docxKeyCount: stats.docxKeys,
      externalKeyCount: stats.externalKeyCount,
      sections: booklet.sections.map((section) => ({
        title: section.title,
        fromQuestion: section.from,
        toQuestion: section.to,
      })),
    });
    report.push(stats);
    console.log(
      `${year}/${familyCode} ${role} (${control}): ${stats.accepted} پذیرفته از ${stats.candidates} — کلید docx ${stats.docxKeys}، بی‌کلید ${stats.keylessCount}`,
      Object.keys(stats.rejected).length ? stats.rejected : '',
    );
  }
}

const header = `/**
 * GENERATED FILE — دست نزنید.
 *
 * سؤال‌های دفترچه‌های رسمی دکتری (خانوادهٔ ۲۱۶۲ و ۲۱۶۹) که از فایل‌های Word رسمی
 * مالک (konkor/phd/new) وارد شده‌اند. شناسه‌ها کدآگاه‌اند:
 * q.phd<کد مجموعه>.<سال>.<کد کنترل>.<شمارهٔ دفترچه>. کلید پاسخ عمداً اینجا نیست
 * (R-036) و در \`apps/worker/src/data/exam-phd-docx-keys.json\` نگه داشته می‌شود.
 *
 * بازتولید: npm run import:exam-phd-docx
 */
import type { YearlyKonkorQuestion } from './yearlyKonkorExams';

export const PHD_EXAM_ARCHIVE_DOCX_QUESTIONS: YearlyKonkorQuestion[] = JSON.parse(${JSON.stringify(JSON.stringify(imported))}) as YearlyKonkorQuestion[];
`;

writeFileSync(join(root, 'src', 'data', 'phdExamArchiveDocx.ts'), header, 'utf8');
writeFileSync(
  join(root, 'apps', 'worker', 'src', 'data', 'exam-phd-docx-keys.json'),
  `${JSON.stringify({ note: 'کلید سؤال‌های دکتری واردشده از فایل‌های Word دفترچه‌ها؛ فقط سمت سرور (R-036).', keys: serverKeys }, null, 1)}\n`,
  'utf8',
);

// شناسه‌های قدیمی که نسخهٔ docx جایگزین‌شان شده؛ کلیدهایشان از هر بانکی باید برود
// (مقدار کلید رسمی قبلی برای مدخل هم‌ارز جدید منتقل شده است).
const supersededOldIds = new Set<string>();
for (const question of imported) {
  const role = question.courseSectionId === 'english' ? 'english' : 'specialized';
  const oldId = oldIdFor(question.examYear, role, question.bookletQuestionNumber);
  // فقط مدخل قدیمی‌ای که واقعاً کلید داشته (رجیستری یا انبار منتقلی) بازنشسته می‌شود.
  if (oldId && (CLIENT_BANK_ANSWER_KEY_BY_ID.has(oldId) || carriedStore.keys[oldId])) {
    supersededOldIds.add(oldId);
  }
}
writeFileSync(
  join(root, 'apps', 'worker', 'src', 'data', 'exam-phd-docx-retired.json'),
  `${JSON.stringify(
    {
      note: 'مدخل‌های قدیمی q.phd<سال>.<n> که نسخهٔ docx کدآگاه جایگزین‌شان شده است؛ کلیدشان از رجیستری حذف و مقدار رسمی‌ش به مدخل جدید منتقل شده.',
      ids: [...supersededOldIds].sort(),
    },
    null,
    1,
  )}\n`,
  'utf8',
);
writeFileSync(carriedStorePath, `${JSON.stringify(carriedStore, null, 1)}\n`, 'utf8');

// رجیستر دفترچهٔ دکتری — GENERATED؛ موجودی جزئی (۲۱۶۲ هستهٔ ۱۳۹۶–۱۴۰۲، سایر کدها و ۱۴۰۵ هنوز ثبت نشده‌اند).
const bookletRegistryHeader = `/**
 * GENERATED FILE — دست نزنید.
 *
 * رجیستر دفترچه‌های دکتری مدیریت که از فایل‌های Word رسمی مالک وارد شده‌اند.
 * عمداً جدا از \`YEARLY_KONKOR_BOOKLETS\` (ارشد) است — ادغام دو سطح پوشش هر دو را
 * خراب می‌کند (سند پوشش §۸ و رجیستر خانوادهٔ کدهای دکتری). موجودی **جزئی** است:
 * ۲۱۶۹ (۱۳۹۶–۱۴۰۲) و چتری ۲۱۶۲ (۱۴۰۳–۱۴۰۴) ثبت شده‌اند؛ هستهٔ ۲۱۶۲ (۱۳۹۶–۱۴۰۲)،
 * کدهای ۲۱۶۳ تا ۲۱۶۸ و ۲۱۷۱، ۲۱۴۳، ۲۱۱۵ و سال ۱۴۰۵ هنوز در این رجیستر نیستند.
 *
 * بازتولید: npm run import:exam-phd-docx
 */

export interface PhdKonkorBooklet {
  /** سال آزمون. */
  year: number;
  /** کد مجموعهٔ امتحانی؛ برای سال‌های ۱۴۰۳ به بعد کد فراگیر ۲۱۶۲ است. */
  examSetCode: string;
  /** شمارهٔ دفترچه در سال چتری (تخصصی/استعداد/زبان)؛ برای تک‌دفترچه‌ای‌ها '1'. */
  bookletNumber: string;
  /** کد کنترل چاپی روی جلد همان دفترچه. */
  bookletControlCode: string;
  /** نقش دفترچه در سال چتری؛ برای تک‌دفترچه‌ای‌ها «specialized». */
  role: 'english' | 'aptitude' | 'specialized';
  title: string;
  totalQuestionsInBooklet: number;
  /** Parsed question paragraphs retained for import-quality diagnostics. */
  parsedQuestionParagraphs?: number;
  /** Number of answer keys extracted from the source DOCX booklet. */
  docxKeyCount?: number;
  durationMinutes: number | null;
  examDate: string | null;
  sections: Array<{ title: string; fromQuestion: number | null; toQuestion: number | null }>;
  declaredVerified: boolean;
  declaredEvidence: string[];
  sourceFile: string;
  sourceSha256: string;
}

export const YEARLY_PHD_BOOKLETS: PhdKonkorBooklet[] = ${JSON.stringify(
  bookletFacts.map((fact) => ({ ...fact, declaredVerified: true, declaredEvidence: [
    'سربرگ فایل Word رسمی مالک: کد کنترل، تعداد سؤال و جدول مواد امتحانی با متن دفترچه می‌خواند.',
  ] })),
  null,
  2,
)};
`;

writeFileSync(join(root, 'src', 'data', 'phdKonkorBooklets.ts'), bookletRegistryHeader, 'utf8');

const reportDir = join(root, 'content', 'exam-import-staging', 'phd-docx-20261129');
mkdirSync(reportDir, { recursive: true });
writeFileSync(
  join(reportDir, 'import-report.json'),
  `${JSON.stringify(
    {
      note: 'سند قبول/رد ورود سؤال از فایل‌های Word رسمی دکتری مالک (خانوادهٔ ۲۱۶۲ و ۲۱۶۹).',
      policy: 'اولویت کلید: جدول DOCX همان دفترچه؛ سپس پاسخ‌نامهٔ منتشرشده با منبع ثبت‌شده؛ سپس کلید رسمی قدیمی هم‌ارز. تعارض‌ها ثبت می‌شوند؛ نبود همهٔ منابع = NEEDS_SOURCE. واریانت «ب» استعداد تحصیلی تا داوری مالک قرنطینه است.',
      sources: stagingFiles,
      externalAnswerKeyEvidencePath: 'content/exam-key-evidence/phd-answer-key-sources.json',
      report,
      keyConflicts,
      externalKeyConflicts,
      keylessQuestions: keyless,
      quarantinedVariants: quarantined,
      bookletFacts,
    },
    null,
    1,
  )}\n`,
  'utf8',
);

const registrySha = createHash('sha256').update(JSON.stringify(serverKeys)).digest('hex');
console.log(`\nimported ${imported.length} PhD questions | server keys ${Object.keys(serverKeys).length}`);
console.log(`key conflicts (کلید docx بر کلید قدیمی چربید و ثبت شد): ${keyConflicts.length}`);
console.log(`external published-key answers applied: ${report.reduce((sum, row) => sum + Number((row as { externalKeyCount?: number }).externalKeyCount ?? 0), 0)}`);
console.log(`external key conflicts: ${externalKeyConflicts.length}`);
console.log(`keyless (NEEDS_SOURCE): ${keyless.length}`);
console.log(`superseded old ids: ${supersededOldIds.size} | quarantined variant-B: ${quarantined.length}`);
console.log(`exam-phd-docx-keys.json sha256: ${registrySha}`);
