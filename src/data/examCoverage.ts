/**
 * پوشش واقعی بانک سؤال
 * ------------------------------------------------------------------
 * هدف این ماژول این است که هیچ‌جای محصول درصد پوشش را از تعداد کتاب،
 * تعداد فصل یا تعداد درس‌نامه استنتاج نکند. پوشش فقط از دو عدد واقعی
 * محاسبه می‌شود:
 *
 *   ۱. تعداد سؤالی که دفترچهٔ رسمی اعلام کرده است  (declared)
 *   ۲. تعداد سؤالی که واقعاً در بانک سؤال ثبت شده است (available)
 *
 * دو سطح آزمون جدا شمرده می‌شوند و هرگز جمع نمی‌شوند: ارشد روی دفترچه‌های کد ۱۱۴۲
 * و دکتری روی رجیستر جداگانهٔ دفترچه‌های دکتری (`YEARLY_PHD_BOOKLETS` — موجودی جزئی).
 */

import { YEARLY_KONKOR_BOOKLETS, YEARLY_KONKOR_QUESTIONS } from './yearlyKonkorExams';
import { YEARLY_PHD_BOOKLETS } from './phdKonkorBooklets';
import { PHD_TOURISM_2170_BOOKLETS } from './phdTourism2170Docx';
import { PHD_2107_BOOKLETS } from './phd2107Docx';
import { PHD_ENGLISH_BOOKLETS } from './phdEnglishDocx';
import { INITIAL_QUESTION_BANK, mergeQuestionsUnique } from './konkorData';

export type ExamLevel = 'ارشد' | 'دکتری';

export interface CoverageYearRow {
  year: number;
  /** مجموع سؤال اعلام‌شده در دفترچهٔ همان سال */
  declared: number;
  /** سؤال ثبت‌شده در بانک برای همان سال */
  available: number;
  /** درصد پوشش، گردشده تا یک رقم اعشار */
  percent: number;
  /** آیا مخرج این سال با شاهد دوم تأیید شده است؟ */
  declaredVerified: boolean;
  level: ExamLevel;
}

export interface CoverageReport {
  level: ExamLevel;
  declared: number;
  available: number;
  percent: number;
  /** جمع مخرج فقط سال‌های با مخرج تأییدشده. */
  verifiedDeclared: number;
  /** سؤال موجود فقط در سال‌های با مخرج تأییدشده. */
  verifiedAvailable: number;
  /** درصد پوشش فقط نسبت به مخرج تأییدشده؛ سال بی‌شاهد درصد نمی‌گیرد. */
  percentVsVerified: number;
  bookletCount: number;
  byYear: CoverageYearRow[];
  /** آیا برای این سطح، اصلاً دفترچه‌ای ثبت شده است؟ */
  hasBooklets: boolean;
  note: string;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

const percentOf = (available: number, declared: number): number =>
  declared <= 0 ? 0 : round1((available / declared) * 100);

/** سؤال‌هایی که سطحشان صریحاً «دکتری» است یا در منبعشان کنکور دکتری قید شده است. */
export const isDoctorateQuestion = (q: object): boolean => {
  const item = q as { examLevel?: string; sourceReference?: string };
  return (
    item.examLevel === 'دکتری' ||
    (typeof item.sourceReference === 'string' && item.sourceReference.includes('دکتری'))
  );
};

/**
 * پوشش آزمون کارشناسی ارشد (کد ۱۱۴۲).
 * مبنای «اعلام‌شده»، مجموع سؤال دفترچه‌های رسمی ثبت‌شده است.
 */
export function getArshadCoverage(): CoverageReport {
  const booklets = YEARLY_KONKOR_BOOKLETS;
  const questions = YEARLY_KONKOR_QUESTIONS.filter((q) => !isDoctorateQuestion(q));

  const byYear: CoverageYearRow[] = booklets
    .map((booklet) => {
      const available = questions.filter((q) => q.examYear === booklet.year).length;
      return {
        year: booklet.year,
        declared: booklet.totalQuestionsInBooklet,
        available,
        percent: percentOf(available, booklet.totalQuestionsInBooklet),
        declaredVerified: booklet.declaredVerified === true,
        level: 'ارشد' as ExamLevel,
      };
    })
    .sort((a, b) => a.year - b.year);

  const declared = byYear.reduce((sum, r) => sum + r.declared, 0);
  const available = byYear.reduce((sum, r) => sum + r.available, 0);
  const verifiedDeclared = byYear.reduce((sum, r) => sum + (r.declaredVerified ? r.declared : 0), 0);
  const verifiedAvailable = byYear.reduce((sum, r) => sum + (r.declaredVerified ? r.available : 0), 0);

  return {
    level: 'ارشد',
    declared,
    available,
    percent: percentOf(available, declared),
    verifiedDeclared,
    verifiedAvailable,
    percentVsVerified: percentOf(verifiedAvailable, verifiedDeclared),
    bookletCount: booklets.length,
    byYear,
    hasBooklets: booklets.length > 0,
    note:
      'همهٔ دفترچه‌های ثبت‌شده در سامانه مربوط به آزمون کارشناسی ارشد (کد ۱۱۴۲) هستند. ' +
      'درصد پوشش نسبت به مجموع سؤال اعلام‌شدهٔ همین دفترچه‌ها محاسبه شده است.',
  };
}

/**
 * پوشش آزمون دکتری.
 * از ۱۴۰۵/۰۹ رجیستر دفترچهٔ دکتری (`YEARLY_PHD_BOOKLETS`) موجود است ولی **موجودی
 * جزئی** است: ۲۱۶۹ (۱۳۹۶–۱۴۰۲)، چتری ۲۱۶۲ (۱۴۰۳–۱۴۰۴)، گردشگری ۲۱۷۰ (۱۳۹۶–۱۴۰۵) و
 * کارنامهٔ تاریخی ۲۱۰۷ (۱۳۹۵) ثبت شده‌اند؛ هستهٔ ۲۱۶۲
 * (۱۳۹۶–۱۴۰۲)، کدهای ۲۱۶۳ تا ۲۱۶۸ و ۲۱۷۱، ۲۱۴۳ و ۲۱۱۵ هنوز ثبت نشده‌اند.
 * مخرج فقط دفترچه‌های ثبت‌شده است و هرگز به‌عنوان پوشش کامل ده‌سالهٔ دکتری تفسیر
 * نمی‌شود (سند پوشش §۸). چند دفترچه در یک سال (چتری) جمع مخرج همان سال می‌شوند.
 */
export function getDoctorateCoverage(): CoverageReport {
  // R-026: YEARLY ⊂ INITIAL — ادغام فقط با یکتاسازی id مجاز است
  const doctorateQuestions = mergeQuestionsUnique(
    INITIAL_QUESTION_BANK.filter(isDoctorateQuestion),
    YEARLY_KONKOR_QUESTIONS.filter(isDoctorateQuestion),
  );
  // مخرج فقط مدخل‌های رسمی دفترچه است؛ سؤال‌های تألییدی/منتخب بدون شمارهٔ دفترچه در این کسر نمی‌آیند.
  const bookletQuestions = doctorateQuestions.filter((q) => typeof q.bookletQuestionNumber === 'number');

  const allPhdBooklets = [
    ...YEARLY_PHD_BOOKLETS,
    ...PHD_TOURISM_2170_BOOKLETS,
    ...PHD_2107_BOOKLETS,
    ...PHD_ENGLISH_BOOKLETS,
  ];
  const byYearMap = new Map<number, { declared: number; available: number; declaredVerified: boolean }>();
  const registeredSetsByYear = new Map<number, Set<string>>();
  for (const booklet of allPhdBooklets) {
    const row = byYearMap.get(booklet.year) ?? { declared: 0, available: 0, declaredVerified: true };
    row.declared += booklet.totalQuestionsInBooklet ?? 0;
    row.declaredVerified = row.declaredVerified && booklet.declaredVerified === true;
    byYearMap.set(booklet.year, row);
    const sets = registeredSetsByYear.get(booklet.year) ?? new Set<string>();
    // دفترچه‌های زبان عمومی دکتری examSetCode ندارند؛ با برچسب داخلی ENG ثبت می‌شوند.
    sets.add(booklet.examSetCode == null ? 'ENG' : String(booklet.examSetCode));
    registeredSetsByYear.set(booklet.year, sets);
  }
  const byYear: CoverageYearRow[] = [...byYearMap.entries()]
    .map(([year, row]) => {
      // صورت کسر هر سال: فقط سؤال‌های شماره‌دارِ متعلق به دفترچه‌های ثبت‌شدهٔ همان سال؛
      // سؤال‌های تألییدی/منتخب یا مجموعه‌های ثبت‌نشده (مثل ۱۴۰۵ خارج از ۲۱۷۰) این‌جا شمرده نمی‌شوند.
      const registeredSets = registeredSetsByYear.get(year) ?? new Set<string>();
      const available = bookletQuestions.filter((q) => {
        const n = q.bookletQuestionNumber ?? 0;
        const id = String(q.id);
        const englishMatch = /^q\.phdeng\.(\d{4})\.([A-Za-z0-9]+)\.(\d+)$/.exec(id);
        if (englishMatch) {
          return (
            q.examYear === year &&
            n >= 1 &&
            n <= row.declared &&
            registeredSets.has('ENG')
          );
        }
        const setMatch = /^q\.phd(\d{4})\./.exec(id);
        const setCode = setMatch?.[1] ?? null;
        return (
          q.examYear === year &&
          n >= 1 &&
          n <= row.declared &&
          setCode !== null &&
          registeredSets.has(setCode)
        );
      }).length;
      return {
        year,
        declared: row.declared,
        available,
        percent: percentOf(available, row.declared),
        declaredVerified: row.declaredVerified,
        level: 'دکتری' as ExamLevel,
      };
    })
    .sort((a, b) => a.year - b.year);

  const declared = byYear.reduce((sum, r) => sum + r.declared, 0);
  const available = byYear.reduce((sum, r) => sum + r.available, 0);
  const verifiedDeclared = byYear.reduce((sum, r) => sum + (r.declaredVerified ? r.declared : 0), 0);
  const verifiedAvailable = byYear.reduce((sum, r) => sum + (r.declaredVerified ? r.available : 0), 0);

  const bookletAttached = byYear.reduce((sum, r) => sum + r.available, 0);

  return {
    level: 'دکتری',
    declared,
    // available کل سؤال‌های دکتری بانک است (قرارداد R-026)؛ درصد فقط روی
    // سؤال‌های چسبیده به دفترچه‌های ثبت‌شده محاسبه می‌شود و مأخذش bookletAttached است.
    available: doctorateQuestions.length,
    percent: percentOf(bookletAttached, declared),
    verifiedDeclared,
    verifiedAvailable,
    percentVsVerified: percentOf(verifiedAvailable, verifiedDeclared),
    bookletCount: allPhdBooklets.length,
    byYear,
    hasBooklets: allPhdBooklets.length > 0,
    note:
      'مخرج دکتری فقط دفترچه‌های ثبت‌شدهٔ رجیستر است (۲۱۶۹ سال‌های ۱۳۹۶ تا ۱۴۰۲، چتری ۲۱۶۲ سال‌های ۱۴۰۳ و ۱۴۰۴، گردشگری ۲۱۷۰ سال‌های ۱۳۹۶ تا ۱۴۰۵، کارنامهٔ تاریخی ۲۱۰۷ سال ۱۳۹۵ و زبان عمومی دکتری ۱۳۹۸، ۱۴۰۰ و ۱۴۰۱) ' +
      'و شامل هستهٔ ۲۱۶۲ سال‌های ۱۳۹۶ تا ۱۴۰۲، کدهای ۲۱۶۳ تا ۲۱۶۸ و ۲۱۷۱، ۲۱۴۳ و ۲۱۱۵ نیست؛ ' +
      `بنابراین درصد (${percentOf(bookletAttached, declared)}٪) پوششِ همین موجودی جزئی است، نه پوشش کامل ده‌سالهٔ دکتری (سند پوشش §۸). ` +
      `عدد available کل سؤال‌های دکتری بانک (شامل ۱۴۰۵ و تألییدی‌ها) است و در این کسر نیست.`,
  };
}

export function getCoverageReports(): CoverageReport[] {
  return [getArshadCoverage(), getDoctorateCoverage()];
}

/** تعداد سؤال موجود به تفکیک بخش درسی (برای دیدن ضعف بخش زبان و کمی). */
export function getCoverageBySection(): {
  sectionTitle: string;
  available: number;
}[] {
  const map = new Map<string, number>();
  for (const q of YEARLY_KONKOR_QUESTIONS) {
    const key = q.courseSectionTitle;
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return [...map.entries()]
    .map(([sectionTitle, available]) => ({ sectionTitle, available }))
    .sort((a, b) => b.available - a.available);
}

/**
 * جمع‌بندی صادقانه برای نمایش به کاربر.
 * عدد پوشش هرگز به‌صورت «کامل» یا «۱۰۰٪» گرد نمی‌شود.
 */
export function getCoverageVerdicts(): string[] {
  const arshad = getArshadCoverage();
  const doctorate = getDoctorateCoverage();
  const sections = getCoverageBySection();
  const englishCount = YEARLY_KONKOR_QUESTIONS.filter((q) =>
    q.courseSectionId === 'english'
  ).length;

  const verdicts: string[] = [];

  verdicts.push(
    `بانک آرشیو سؤالات: ${arshad.available} سؤال از ${arshad.declared} سؤال اعلام‌شده در ` +
      `${arshad.bookletCount} دفترچهٔ ارشد (${arshad.percent}٪).`
  );

  verdicts.push(
    `پوشش تأییدشده: ${arshad.verifiedAvailable} از ${arshad.verifiedDeclared} در سال‌هایی که ` +
      `مخرجشان با شاهد دوم خوانده (${arshad.percentVsVerified}٪). سال‌های بی‌شاهد در این کسر نیستند.`
  );

  verdicts.push(
    `آزمون دکتری: ${doctorate.available} سؤال در بانک؛ مخرج رجیستر، ${doctorate.declared} سؤال اعلام‌شدهٔ ` +
      `${doctorate.bookletCount} دفترچهٔ ثبت‌شده (${doctorate.percent}٪). این موجودی جزئی است ` +
      'و افزودن دفترچه‌های دکتریِ باقی‌مانده پوشش آزمون را افزایش نمی‌دهد.'
  );

  if (englishCount <= 5) {
    verdicts.push(
      `بخش زبان با ${englishCount} سؤال، عملاً پوشش ندارد؛ درک مطلب، کلوز تست و گرامر باید ` +
        'جداگانه ساخته شوند.'
    );
  }

  const weakest = sections[sections.length - 1];
  if (weakest) {
    verdicts.push(
      `کم‌پوشش‌ترین بخش درسی «${weakest.sectionTitle}» با ${weakest.available} سؤال است.`
    );
  }

  verdicts.push(
    'افزودن کتاب و فصل، پوشش آزمون را افزایش نمی‌دهد؛ پوشش فقط با ثبت سؤال رسمی همراه با ' +
      'سال، شمارهٔ سؤال و منبع بالا می‌رود.'
  );

  return verdicts;
}
