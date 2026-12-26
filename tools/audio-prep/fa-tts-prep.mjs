/**
 * آماده‌سازی قطعی متن فارسی برای TTS از روی داستان‌های مرحلهٔ ۳.
 *
 * این ابزار هیچ فایل منبع یا وضعیت بازبینی/حقوقی را تغییر نمی‌دهد. همهٔ خروجی‌ها
 * را فقط زیر `.ael-work/audio-prep-20261225/tts-prep/` می‌نویسد و برای هر داستان
 * چهار فایل می‌سازد: مرجع دست‌نخورده، متن گفتاری، متن با اعراب هدفمند و دیکشنری
 * تلفظ PLS. متن گفتاری برای بازبینی انسانی و تولید آزمایشی است، نه انتشار.
 *
 * اجرا:
 *   node tools/audio-prep/fa-tts-prep.mjs
 *   node tools/audio-prep/fa-tts-prep.mjs --self-test
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outputRoot = join(root, '.ael-work', 'audio-prep-20261225', 'tts-prep');
const storySource = join(root, 'content', 'exam-import-staging', 'all-courses-20261224', 'stage3', 'stories.jsonl');
const WAVE_ONE_SIZE = 10;

const DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const PERSIAN_LETTER_CLASS = '\\u0621-\\u064A\\u064B-\\u065F\\u0670\\u067E\\u0686\\u0698\\u06AF\\u06A9\\u06CC\\u200C';
/** علامت‌های اعرابی که این ابزار اضافه می‌کند؛ اعراب اصلی متن پایه دست‌نخورده می‌ماند. */
const ADDED_DIACRITIC_RE = /[\u064B-\u0652\u0654]/g;
const HAS_EXISTING_MARK_RE = /[\u064B-\u0652\u0670\u0654]/;
const PERSIAN_WORD_RE = /^[\u0621-\u064A\u064B-\u065F\u0670\u067E\u0686\u0698\u06AF\u06A9\u06CC\u200C]+$/;
const KASRA = '\u0650';
const SHADDA = '\u0651';
const HAMZA_ABOVE = '\u0654';

/**
 * الگوهای مهم اعراب‌گذاری انتخابی به‌علاوهٔ کسرهٔ اضافه. هر الگو فقط روی
 * واژه‌های محدود و از پیش بررسی‌شده اعمال می‌شود تا اعراب‌گذاری سراسری رخ ندهد.
 */
const DIACRITIC_CATEGORIES = Object.freeze({
  ezafe_kasra: 'کسرهٔ اضافه پس از صامت یا ی',
  ezafe_after_silent_he: 'همزهٔ اضافه پس از ه غیرملفوظ (خانهٔ)',
  ezafe_after_ye_or_vowel: 'کسرهٔ اضافه پس از ی یا مصوت (دانشجویِ، دریایِ)',
  homographs: 'هم‌نویسه‌های با تلفظ متفاوت (کُشتی/کَشتی)',
  cvcc_clusters: 'خوشه‌های همخوانی CVCC و واکهٔ میانجی (کَفش، سَخت)',
  shadda: 'تشدید و صامت مضاعف (مُعَلِّم، حَدّ)',
  initial_alef_short: 'واکهٔ کوتاه آغاز واژه با الف (اَصل، اُصول)',
  scientific_loanwords: 'واژه‌های علمی و دخیل پربسامد (مُشتَق، اِنتِگرال)',
  tanvin_adverbs: 'تنوین در قیدهای رایج (مثلاً، واقعاً)',
  sukun_final_loanword: 'سکون صامت پایانی وام‌واژه (اَپْ)',
  diphthong_sukun: 'سکون روی ی در مصوت مرکب وام‌واژه (تِیْم)',
  phonetic_traps: 'تله‌های تلفظ و بازنویسی آوایی (حَتّا، بین‌المللی)',
});

/**
 * واژه‌هایی که املایشان با تلفظشان تفاوت دارد و مدل ممکن است آن‌ها را حرف‌به‌حرف
 * بخواند. پایهٔ این فهرست از `aligh98/tts-director/references/fa-traps.tsv` آمده
 * و صورت گفتاری هر واژه فقط در متن اعراب‌دار جایگزین می‌شود. تغییر حروف در
 * `removeAddedDiacritics` برگشت داده می‌شود تا متن پایه دست‌نخورده بماند.
 */
const PHONETIC_TRAPS = Object.freeze({
  'بالاخره': 'بِلَخَرِه',
  'بالفعل': 'بِلْفِعْلْ',
  'بالعکس': 'بِلْعَکْسْ',
  'بالکل': 'بِلْکُلْ',
  'بالقوه': 'بِلْقُوِّه',
  'علی‌الخصوص': 'عَلَلْخُصُوصْ',
  'علی‌الحساب': 'عَلَلْحِسابْ',
  'علی‌الظاهر': 'عَلَزّاهِرْ',
  'فی‌الواقع': 'فِلْواقِعْ',
  'فی‌المثل': 'فِلْمَثَلْ',
  'فوق‌العاده': 'فُوقُلْعادِه',
  'حتی‌الامکان': 'حَتَّلْاِمْکانْ',
  'بین‌المللی': 'بِیْنُلْمِلِلی',
  'حتی': 'حَتّا',
  'موسی': 'مُوسا',
  'عیسی': 'عیسا',
  'مصطفی': 'مُصْطَفا',
  'یحیی': 'یَحْیا',
});

/** واژه‌نامهٔ پایه: کلید واژهٔ بدون اعراب و مقدار، صورت اعراب‌دار و دستهٔ آن است. */
const BASE_DIACRITICS = Object.freeze({
  'مفاهیم': ['مَفاهیم', 'scientific_loanwords'],
  'مبحث': ['مَبحَث', 'scientific_loanwords'],
  'مبحثی': ['مَبحَثی', 'scientific_loanwords'],
  'سؤال': ['سُؤال', 'scientific_loanwords'],
  'سؤال‌ها': ['سُؤال‌ها', 'scientific_loanwords'],
  'سؤال‌های': ['سُؤال‌های', 'scientific_loanwords'],
  'سؤالات': ['سُؤالات', 'scientific_loanwords'],
  'سؤال‌هاست': ['سُؤال‌هاست', 'scientific_loanwords'],
  'اشتباه': ['اِشتِباه', 'scientific_loanwords'],
  'رایج': ['رایِج', 'scientific_loanwords'],
  'مشتق': ['مُشتَق', 'scientific_loanwords'],
  'مشتق‌ها': ['مُشتَق‌ها', 'scientific_loanwords'],
  'انتگرال': ['اِنتِگرال', 'scientific_loanwords'],
  'ماکزیمم': ['ماکزیمُم', 'scientific_loanwords'],
  'مینیمم': ['مینیمُم', 'scientific_loanwords'],
  'تابع': ['تابِع', 'scientific_loanwords'],
  'مطلق': ['مُطلَق', 'scientific_loanwords'],
  'دامنه': ['دامِنِه', 'scientific_loanwords'],
  'نمودار': ['نُمودار', 'scientific_loanwords'],
  'محاسبه': ['مَحاسِبه', 'scientific_loanwords'],
  'مساحت': ['مَساحَت', 'scientific_loanwords'],
  'برد': ['بُرد', 'homographs'],
  'علم': ['عِلم', 'homographs'],
  'عمل': ['عَمَل', 'homographs'],
  'خلق': ['خَلق', 'homographs'],
  'ملک': ['مُلک', 'homographs'],
  'گل': ['گُل', 'homographs'],
  'شکر': ['شُکر', 'homographs'],
  'کفش': ['کَفش', 'cvcc_clusters'],
  'چتر': ['چَتر', 'cvcc_clusters'],
  'سخت': ['سَخت', 'cvcc_clusters'],
  'متن': ['مَتن', 'cvcc_clusters'],
  'فهم': ['فَهم', 'cvcc_clusters'],
  'وقت': ['وَقت', 'cvcc_clusters'],
  'صبر': ['صَبر', 'cvcc_clusters'],
  'قلب': ['قَلب', 'cvcc_clusters'],
  'سطح': ['سَطح', 'cvcc_clusters'],
  'رسم': ['رَسم', 'cvcc_clusters'],
  'بحث': ['بَحث', 'cvcc_clusters'],
  'معلم': ['مُعَلِّم', 'shadda'],
  'بنا': ['بَنّا', 'shadda'],
  'محلی': ['مَحَلّی', 'shadda'],
  'حد': ['حَدّ', 'shadda'],
  'اثر': ['اَثر', 'initial_alef_short'],
  'اصل': ['اَصل', 'initial_alef_short'],
  'اصول': ['اُصول', 'initial_alef_short'],
  'امید': ['اُمید', 'initial_alef_short'],
  'اعمال': ['اِعمال', 'initial_alef_short'],
  'اسلام': ['اِسلام', 'initial_alef_short'],
  'افق': ['اُفق', 'initial_alef_short'],
  'امن': ['اَمن', 'initial_alef_short'],
  'اول': ['اَوَّل', 'initial_alef_short'],
  'اجرا': ['اِجرا', 'initial_alef_short'],
  'مثلا': ['مثلاً', 'tanvin_adverbs'],
  'واقعا': ['واقعاً', 'tanvin_adverbs'],
  'دقیقا': ['دقیقاً', 'tanvin_adverbs'],
  'تقریبا': ['تقریباً', 'tanvin_adverbs'],
  'معمولا': ['معمولاً', 'tanvin_adverbs'],
  'عمدتا': ['عمدتاً', 'tanvin_adverbs'],
  'مستقیما': ['مستقیماً', 'tanvin_adverbs'],
  'قطعا': ['قطعاً', 'tanvin_adverbs'],
  'حتما': ['حتماً', 'tanvin_adverbs'],
  'اصولا': ['اصولاً', 'tanvin_adverbs'],
  'اپ': ['اَپْ', 'sukun_final_loanword'],
  'تست': ['تِستْ', 'sukun_final_loanword'],
  'تیم': ['تِیْم', 'diphthong_sukun'],
  'فیل': ['فِیْل', 'diphthong_sukun'],
  'ریج': ['رِیْج', 'diphthong_sukun'],
});

/**
 * هم‌نویسه‌هایی که تلفظشان به بافت اطراف وابسته است. فقط با شرط زمینه
 * علامت می‌خورند تا در متن‌های دیگر دچار حدس نادرست نشوند.
 */
const CONTEXT_HOMOGRAPHS = Object.freeze([
  {
    word: 'کشتی',
    prev: null,
    next: ['می‌گیرد', 'می‌گرفت', 'می‌گیرند', 'گرفت'],
    marked: 'کُشتی',
  },
  {
    word: 'کشتی',
    prev: ['با', 'سوار', 'درون'],
    next: null,
    marked: 'کَشتی',
  },
  {
    word: 'مرد',
    prev: null,
    next: ['بود', 'دانا', 'بزرگ', 'خردمند'],
    marked: 'مَرد',
  },
  {
    word: 'مرد',
    prev: null,
    next: ['درگذشت', 'از', 'در'],
    marked: 'مُرد',
  },
]);

/** ه‌های غیرملفوظی که همزهٔ اضافه می‌گیرند. */
const EZAFE_SILENT_HE = new Set([
  'محاسبه', 'ترجمه', 'ایده', 'واژه', 'نتیجه', 'برنامه', 'مجموعه', 'مرحله',
  'شیوه', 'دامنه', 'مسئله', 'منطقه', 'معادله', 'رابطه', 'هزینه', 'اندازه',
  'فاصله', 'نشانه', 'سرمایه', 'بازده', 'آمیخته', 'چرخه', 'مالیه', 'نظریه',
  'ارزش', 'انگیزه', 'ارائه', 'ادامه', 'پایان‌نامه',
]);

/** واژه‌های مختوم به مصوت که کسرهٔ اضافه با ی میانجی نوشته می‌شوند. */
const EZAFE_VOWEL = Object.freeze({
  'دریا': 'دریایِ',
  'زیبا': 'زیبایِ',
  'دانا': 'دانایِ',
  'رها': 'رهایِ',
  'گویا': 'گویایِ',
});

/** سرهای اضافه‌ای که در متن‌های داستانی و علمی پرتکرارند و برای بازبینی انسانی علامت‌گذاری شده‌اند. */
const EZAFE_HEADS = new Set([
  'اشتباه', 'مفاهیم', 'بخش‌های', 'تخصصی', 'ترکیبی', 'دروس', 'دکتری', 'درس',
  'تئوری‌های', 'مبانی', 'منابع', 'حسابداری', 'مدیریت', 'تولید', 'اقتصاد', 'دانش',
  'دیدگاه', 'تأمین', 'رفتار', 'تصور', 'مالی', 'دانشجوی', 'حمل', 'اصول', 'بازاریابی',
  'مالیه', 'نشر', 'سرمایه‌گذاری', 'ریاضی', 'زبان', 'ارزیابی', 'تقسیم', 'طرح', 'مدل',
  'مزیت', 'یادگیری', 'آزمون', 'استعداد', 'اوراق', 'تحصیلی', 'تحقیق', 'عدد', 'کالاهای',
  'کسری', 'مباحث', 'نهادهای', 'ارتباطات', 'ارزش', 'پوششی', 'تجارت', 'تحقیقات', 'تحلیل',
  'تصمیم‌گیری', 'صورت‌های', 'طراحی', 'عدم', 'فرهنگ', 'استراتژیک', 'دولتی', 'مسئولیت',
  'نرخ', 'فرضیه', 'آماده‌سازی', 'آمار', 'ابزارهای', 'اخلاق', 'ارزشی', 'انحراف', 'بازار',
  'بازده', 'برنامه‌ریزی', 'بودجه‌بندی', 'بهای', 'پوشش', 'حساب‌های', 'حق', 'دستگاه', 'روابط',
  'رویکرد', 'ساختارهای', 'سبد', 'سیاست', 'شرکت‌های', 'قابلیت', 'کسب‌وکار', 'مبنای', 'مجوز',
  'مقررات', 'آزادی‌های', 'آماری', 'استراتژی', 'امانت‌داری', 'انتقال', 'پویایی', 'تخصیص',
  'تصمیم', 'تصویر', 'تعادل', 'ثبت', 'جدول', 'جریان', 'خدمات', 'خط', 'درک', 'ساختار', 'شاخص',
  'شرح', 'عملکرد', 'فرصت', 'فرض', 'فروش', 'قرارداد', 'کارآفرینی', 'کسب‌وکارهای', 'کنترل',
  'مازاد', 'مالکیت', 'محیط', 'مدل‌های', 'معادلات', 'مفهوم', 'میانگین', 'نظریه‌های', 'نگهداری',
  'مفاهیم', 'کیفیت', 'مسائل', 'کاربردهای', 'عمر', 'کانال', 'روش‌های', 'سؤال‌های', 'صورت',
  'نرخ', 'بازار', 'سهم', 'نشر', 'کسب‌وکار', 'سود', 'زیان', 'مدیریت', 'سنجش', 'پیام',
  'مبنای', 'شاخص‌های', 'الزامات', 'ویژگی‌های', 'اجزای', 'انواع', 'مراحل', 'فرایند',
  'کلیدی', 'واژه‌های', 'اصلی', 'فرعی', 'مرکب', 'سؤالات', 'مفاهیم', 'نکات', 'نکته',
]);

/** واژه‌هایی که اگر بعد از سر اضافه بیایند، اضافه محسوب نمی‌شوند. */
const EZAFE_STOP_NEXT = new Set([
  'و', 'یا', 'در', 'از', 'به', 'با', 'تا', 'که', 'را', 'بر', 'برای', 'است', 'هست', 'نیست',
  'بود', 'شد', 'شده', 'شدند', 'می‌شود', 'می‌شوند', 'می‌کند', 'می‌کنند', 'می‌کنیم',
  'می‌پردازیم', 'می‌گیرد', 'می‌گرفت', 'می‌دهد', 'دارد', 'دارند', 'خواهد', 'باید', 'می‌توان',
  'خواندن', 'نوشتن', 'کردن', 'گرفتن', 'بررسی', 'صحبت', 'یک', 'دو', 'سه', 'چهار', 'پنج',
  'شش', 'هفت', 'هشت', 'نه', 'ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده',
  'هفده', 'هجده', 'نوزده', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود',
  'صد', 'هزار', 'میلیون', 'میلیارد',
]);

/**
 * تلفظ پیشنهادی سرواژه‌های علمی برای دیکشنری PLS. این تلفظ‌ها پیشنهاد
 * ماشینی‌اند و پیش از تولید نهایی باید با گوش فارسی‌زبان تأیید شوند.
 */
const ACRONYM_ALIASES = Object.freeze({
  ABC: 'اِی‌بی‌سی',
  AHP: 'اِی‌اِچ‌پی',
  BCC: 'بی‌سی‌سی',
  BCG: 'بی‌سی‌جی',
  CAPM: 'کَپم',
  CBBE: 'سی‌بی‌بی‌ای',
  CCR: 'سی‌سی‌آر',
  CML: 'سی‌اِم‌اِل',
  DEA: 'دی‌ای‌ای',
  EOQ: 'ای‌او‌کیو',
  FIFO: 'فایفو',
  IRR: 'آی‌آر‌آر',
  ISO: 'ایزو',
  LIFO: 'لایفو',
  MAD: 'اِم‌ای‌دی',
  MSE: 'اِم‌اِس‌ای',
  NPV: 'اِن‌پی‌وی',
  P: 'پی',
  PEST: 'پِست',
  S: 'اِس',
  SECI: 'سِکی',
  SML: 'اِس‌اِم‌اِل',
  SPC: 'اِس‌پی‌سی',
  SWOT: 'سوات',
  WACC: 'واک',
  YTM: 'وای‌تی‌اِم',
});

for (const [base, [marked]] of Object.entries(BASE_DIACRITICS)) {
  if (marked.replace(/[\u064B-\u0652\u0670\u0654]/g, '') !== base) {
    throw new Error(`ناسازگاری واژه‌نامهٔ اعراب برای «${base}»`);
  }
}
const REVERSE_PHONETIC_TRAPS = new Map(
  Object.entries(PHONETIC_TRAPS).map(([base, spoken]) => [spoken.replace(/[\u064B-\u0652\u0670\u0654]/g, ''), base]),
);
for (const [base, spoken] of Object.entries(PHONETIC_TRAPS)) {
  if (!PERSIAN_WORD_RE.test(base) || !PERSIAN_WORD_RE.test(spoken)) {
    throw new Error(`تلهٔ تلفظ باید فقط حرف فارسی باشد: «${base}»`);
  }
  if (REVERSE_PHONETIC_TRAPS.get(spoken.replace(/[\u064B-\u0652\u0670\u0654]/g, '')) !== base) {
    throw new Error(`برگشت تلهٔ تلفظ برای «${base}» یکتا نیست.`);
  }
}
const PERSIAN_WORD_GLOBAL_RE = /[\u0621-\u064A\u064B-\u065F\u0670\u067E\u0686\u0698\u06AF\u06A9\u06CC\u200C]+/g;
const INTERNAL_LATIN = new Set(['staged', 'staging']);
const HASH_RE = /^[a-f0-9]{64}$/;

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

function toPersianDigits(text) {
  return text.replace(/[0-9]/g, (d) => DIGITS[Number(d)]).replace(/[٠-٩]/g, (d) => DIGITS[ARABIC_DIGITS.indexOf(d)]);
}

function fromPersianDigits(text) {
  return text.replace(/[۰-۹]/g, (d) => String(DIGITS.indexOf(d))).replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

function normalizeCharacters(text) {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u0629/g, 'ه')
    .replace(/\u200F|\u200E|\u202A-\u202E|\u2066-\u2069/g, '')
    .replace(/\u00A0/g, ' ')
    .replace(/([\u0621-\u064A\u067E\u0686\u0698\u06AF\u06A9\u06CC])([A-Za-z])/g, '$1 $2')
    .replace(/([A-Za-z])([\u0621-\u064A\u067E\u0686\u0698\u06AF\u06A9\u06CC])/g, '$1 $2');
}

function cleanSpacing(text) {
  return text
    .split('\n')
    .map((line) =>
      line
        .replace(/[ \t]+/g, ' ')
        .replace(/ +([،؛؟!.])/g, '$1')
        .replace(/([،؛؟!:]) +/g, '$1 ')
        .replace(/ +$/g, '')
        .replace(/^ +/g, ''),
    )
    .join('\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{4,}/g, '\n\n\n')
    .trim();
}

const ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
const TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
const TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const HUNDREDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
const SCALES = ['', 'هزار', 'میلیون', 'میلیارد', 'تریلیون'];

function underThousandToWords(value) {
  if (value === 0) return '';
  const parts = [];
  const hundreds = Math.floor(value / 100);
  const rest = value % 100;
  if (hundreds > 0) parts.push(HUNDREDS[hundreds]);
  if (rest > 0) {
    if (rest < 10) parts.push(ONES[rest]);
    else if (rest < 20) parts.push(TEENS[rest - 10]);
    else {
      const ten = Math.floor(rest / 10);
      const one = rest % 10;
      parts.push(one > 0 ? `${TENS[ten]} و ${ONES[one]}` : TENS[ten]);
    }
  }
  return parts.join(' و ');
}

export function numberToPersianWords(number) {
  if (!Number.isSafeInteger(number) || number < 0) throw new Error(`عدد نامعتبر برای تبدیل: ${number}`);
  if (number === 0) return 'صفر';
  const groups = [];
  let remaining = number;
  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }
  if (groups.length > SCALES.length) throw new Error(`عدد بزرگ‌تر از پشتیبانی: ${number}`);
  const parts = [];
  for (let index = groups.length - 1; index >= 0; index -= 1) {
    const chunk = groups[index];
    if (chunk === 0) continue;
    const words = underThousandToWords(chunk);
    if (index > 0 && chunk === 1) parts.push(SCALES[index]);
    else parts.push(index === 0 ? words : `${words} ${SCALES[index]}`);
  }
  return parts.join(' و ');
}

function numberTokenToWords(token) {
  const hasPercent = /[٪%]\s*$/.test(token);
  const numeric = token.replace(/[٪%]/g, '').trim().replace(/[٬,]/g, '');
  const [integerPart, fractionalPart] = numeric.split(/[٫.]/);
  const integerValue = Number(fromPersianDigits(integerPart));
  if (!Number.isFinite(integerValue)) return token;
  let words = numberToPersianWords(integerValue);
  if (fractionalPart) {
    const fractionWords = [...fromPersianDigits(fractionalPart)].map((digit) => ONES[Number(digit)] || 'صفر');
    words += ` ممیز ${fractionWords.join(' و ')}`;
  }
  if (hasPercent) words += ' درصد';
  return words;
}

function convertNumbersToWords(text) {
  const persian = toPersianDigits(text);
  return persian.replace(/[۰-۹]+(?:[٬,][۰-۹]{3})*(?:[٫.][۰-۹]+)?(?:\s*[٪%])?/g, (token) => numberTokenToWords(token));
}

function stripDiacritics(text) {
  return text.replace(/[\u064B-\u0652\u0670\u0654]/g, '');
}

function extractPersianWords(text) {
  return text.match(PERSIAN_WORD_GLOBAL_RE) ?? [];
}

function matchContextHomograph(word, prev, next) {
  for (const rule of CONTEXT_HOMOGRAPHS) {
    if (rule.word !== word) continue;
    if (rule.prev && !rule.prev.includes(prev)) continue;
    if (rule.next && !rule.next.includes(next)) continue;
    return rule.marked;
  }
  return null;
}

function diacritizeLine(line, stats) {
  if (!line) return line;
  const segments = line.split(/(\s+|[،؛؟!:.,()«»\[\]{}]+)/);
  const wordPositions = [];
  for (let index = 0; index < segments.length; index += 1) {
    if (PERSIAN_WORD_RE.test(segments[index])) wordPositions.push(index);
  }

  for (let order = 0; order < wordPositions.length; order += 1) {
    const index = wordPositions[order];
    const word = segments[index];
    if (HAS_EXISTING_MARK_RE.test(word)) continue;

    const prevIndex = order > 0 ? wordPositions[order - 1] : null;
    const nextIndex = order + 1 < wordPositions.length ? wordPositions[order + 1] : null;
    const prev = prevIndex === null ? '' : segments[prevIndex];
    const next = nextIndex === null ? '' : segments[nextIndex];
    const separatorToNext = nextIndex === null ? '' : segments.slice(index + 1, nextIndex).join('');
    const spaceOnlyToNext = nextIndex !== null && /^\s+$/.test(separatorToNext);

    let marked = word;
    let category = null;

    const contextMarked = matchContextHomograph(word, prev, next);
    if (contextMarked) {
      marked = contextMarked;
      category = 'homographs';
    } else if (PHONETIC_TRAPS[word]) {
      marked = PHONETIC_TRAPS[word];
      category = 'phonetic_traps';
    } else if (BASE_DIACRITICS[word]) {
      [marked, category] = BASE_DIACRITICS[word];
    }

    const ezafeEligible =
      EZAFE_HEADS.has(word) ||
      EZAFE_SILENT_HE.has(word) ||
      Object.prototype.hasOwnProperty.call(EZAFE_VOWEL, word);
    const canTakeEzafe =
      ezafeEligible &&
      next &&
      spaceOnlyToNext &&
      PERSIAN_WORD_RE.test(next) &&
      !EZAFE_STOP_NEXT.has(next) &&
      !HAS_EXISTING_MARK_RE.test(next);

    if (canTakeEzafe) {
      if (word.endsWith('ه')) {
        if (EZAFE_SILENT_HE.has(word)) {
          marked = `${marked}${HAMZA_ABOVE}`;
          category = 'ezafe_after_silent_he';
        }
      } else if (Object.prototype.hasOwnProperty.call(EZAFE_VOWEL, word)) {
        marked = EZAFE_VOWEL[word];
        category = 'ezafe_after_ye_or_vowel';
      } else if (word.endsWith('ی')) {
        marked = `${marked}${KASRA}`;
        category = 'ezafe_after_ye_or_vowel';
      } else if (!/[اآو]$/.test(word)) {
        marked = `${marked}${KASRA}`;
        category = 'ezafe_kasra';
      }
    }

    if (marked !== word) {
      if (stats) stats[category ?? 'unknown'] = (stats[category ?? 'unknown'] ?? 0) + 1;
      segments[index] = marked;
    }
  }
  return segments.join('');
}

function applySelectiveDiacritics(text, stats = null) {
  return text
    .split('\n')
    .map((line) => diacritizeLine(line, stats))
    .join('\n');
}

/**
 * هشدار آهنگ‌گفتار: در پژوهش گفتار فارسی، جمله‌های بسیار بلند آهنگ را تخت و
 * خسته‌کننده می‌کنند. این تابع فقط هشدار می‌دهد و متن را بازنویسی نمی‌کند تا
 * تصمیم ویرایش محتوایی با بازبین انسانی بماند.
 */
function auditProsody(text) {
  const sentences = text
    .split(/\n+|(?<=[.!؟?!])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
  const counts = sentences.map((sentence) => sentence.split(/\s+/).filter((token) => /[\u0621-\u064AA-Za-z]/.test(token)).length);
  const longSentences = sentences
    .map((sentence, index) => ({ words: counts[index], preview: sentence.slice(0, 80) }))
    .filter((item) => item.words > 22);
  return {
    sentence_count: sentences.length,
    max_sentence_words: counts.length ? Math.max(...counts) : 0,
    recommended_max_words: 22,
    long_sentences: longSentences,
  };
}

function removeAddedDiacritics(marked, base) {
  const baseWords = extractPersianWords(base);
  const markedWords = extractPersianWords(marked);
  if (baseWords.length !== markedWords.length) return marked;
  let index = 0;
  return marked.replace(PERSIAN_WORD_GLOBAL_RE, (word) => {
    const original = baseWords[index];
    index += 1;
    if (word === original) return word;
    const stripped = word.replace(ADDED_DIACRITIC_RE, '');
    if (stripped === original) return original;
    if (REVERSE_PHONETIC_TRAPS.has(stripped)) return REVERSE_PHONETIC_TRAPS.get(stripped);
    return word;
  });
}

function collectDiacriticsAdded(base, marked) {
  const baseWords = extractPersianWords(base);
  const markedWords = extractPersianWords(marked);
  if (baseWords.length !== markedWords.length) {
    throw new Error('شمار واژه‌های متن پایه و اعراب‌دار برابر نیست.');
  }
  const added = new Set();
  for (let index = 0; index < baseWords.length; index += 1) {
    if (baseWords[index] !== markedWords[index]) added.add(markedWords[index]);
  }
  return [...added];
}

function extractLatinTokens(text) {
  return [...new Set(text.match(/[A-Za-z][A-Za-z0-9]*/g) ?? [])];
}

function splitTitle(title) {
  const parts = title.split(/\s+—\s+/);
  if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) {
    throw new Error(`عنوان با قالب «موضوع — درس» تطبیق ندارد: ${title}`);
  }
  return { topic: parts[0].trim(), course: parts[1].trim() };
}

function stripListPrefix(line, expectedMarker) {
  const match = line.match(/^([۰-۹]+)\.\s*(.+)$/s);
  if (!match) throw new Error(`نشانگر فهرست پیدا نشد: ${line.slice(0, 60)}`);
  if (match[1] !== expectedMarker) {
    throw new Error(`نشانگر فهرست ناگهانی «${match[1]}» به‌جای «${expectedMarker}»`);
  }
  return match[2].trim();
}

/**
 * تبدیل یک رکورد داستان به متن گفتاری پایه (بدون اعراب) و ابرمتن‌های وابسته.
 * خطا در هر قالب ناشناخته باعث توقف می‌شود تا خروجی ناقص تولید نشود.
 */
export function prepareStory(story) {
  if (typeof story.reference_text !== 'string' || typeof story.tts_text !== 'string' || typeof story.title !== 'string') {
    throw new Error(`فیلدهای متنی ناقص در ${story.story_id ?? 'رکورد ناشناخته'}`);
  }
  if (sha256(story.reference_text) !== story.reference_text_sha256) {
    throw new Error(`هش reference_text با منبع نمی‌خواند: ${story.story_id}`);
  }
  if (HASH_RE.test(story.tts_text_sha256 ?? '') && sha256(story.tts_text) !== story.tts_text_sha256) {
    throw new Error(`هش tts_text منبع با منبع نمی‌خواند: ${story.story_id}`);
  }

  const { topic, course } = splitTitle(story.title);
  const lines = story.tts_text.split(/\r?\n/);
  if (lines.length !== 5) throw new Error(`تعداد خطوط tts_text برای ${story.story_id} برابر ${lines.length} است، نه ۵.`);

  const synopsisTts = `در این اپیزود دربارهٔ ${topic} از درس ${course} صحبت می‌کنیم و به سؤال‌های همین مبحث می‌پردازیم.`;
  const itemOne = stripListPrefix(lines[2], '۱');
  const itemThree = stripListPrefix(lines[4], '۳');
  let itemTwo = stripListPrefix(lines[3], '۲');
  const stagingRe = /در staging، ([۰-۹]+) سؤال از ([۰-۹]+) صورت سؤال برای این مبحث ثبت شده است\./g;
  const stagingMatches = [...itemTwo.matchAll(stagingRe)];
  if (stagingMatches.length !== 1) {
    throw new Error(`جملهٔ staging در ${story.story_id} به‌طور یکتا پیدا نشد.`);
  }
  const questionCount = Number(fromPersianDigits(stagingMatches[0][1]));
  const totalCount = Number(fromPersianDigits(stagingMatches[0][2]));
  itemTwo = itemTwo.replace(
    stagingRe,
    `در این مبحث، ${numberToPersianWords(questionCount)} سؤال از ${numberToPersianWords(totalCount)} صورت سؤال بررسی شده است.`,
  );

  const rawBase = [
    `${topic}، ${course}`,
    synopsisTts,
    `نخست، ${itemOne}`,
    `دوم، ${itemTwo}`,
    `سوم، ${itemThree}`,
  ].join('\n');

  const baseTts = cleanSpacing(normalizeCharacters(convertNumbersToWords(rawBase)));
  const diacriticsByCategory = {};
  const diacritizedTts = applySelectiveDiacritics(baseTts, diacriticsByCategory);

  return {
    storyId: story.story_id,
    episodeId: story.episode_id,
    courseId: story.course_id,
    topic,
    course,
    questionCount,
    totalCount,
    titleTts: cleanSpacing(normalizeCharacters(convertNumbersToWords(`${topic}، ${course}`))),
    synopsisTts: cleanSpacing(normalizeCharacters(convertNumbersToWords(synopsisTts))),
    baseTts,
    diacritizedTts,
    diacriticsByCategory,
    referenceText: story.reference_text,
    sourceTtsText: story.tts_text,
    referenceSha256: story.reference_text_sha256,
    sourceTtsSha256: story.tts_text_sha256,
  };
}

function xmlEscape(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildPls(acronyms) {
  const entries = acronyms
    .filter((acronym) => ACRONYM_ALIASES[acronym])
    .map(
      (acronym) =>
        `  <lexeme>\n    <grapheme>${xmlEscape(acronym)}</grapheme>\n    <alias>${xmlEscape(ACRONYM_ALIASES[acronym])}</alias>\n  </lexeme>`,
    );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<lexicon version="1.0" xmlns="http://www.w3.org/2005/01/pronunciation-lexicon" alphabet="unicode" xml:lang="fa">',
    ...entries,
    '</lexicon>',
    '',
  ].join('\n');
}

function charOffsetsToNewlines(text, positions) {
  const set = new Set(positions);
  let output = '';
  for (let index = 0; index < text.length; index += 1) output += set.has(index) ? '\n' : text[index];
  return output;
}

function validatePrepared(prepared, story) {
  const errors = [];
  const base = prepared.baseTts;
  const dia = prepared.diacritizedTts;

  if (prepared.referenceText !== story.reference_text) errors.push('reference_text تغییر کرده است.');
  if (sha256(prepared.referenceText) !== story.reference_text_sha256) errors.push('هش reference_text تغییر کرده است.');
  if (sha256(prepared.sourceTtsText) !== story.tts_text_sha256) errors.push('هش tts_text منبع تغییر کرده است.');
  if (/\b(staged|staging)\b/i.test(base)) errors.push('واژهٔ داخلی staged/staging در متن گفتاری مانده است.');
  if (/[—–]/.test(base)) errors.push('خط‌تیرهٔ دراز در متن گفتاری مانده است.');
  if (/[0-9۰-۹٠-٩]/.test(base)) errors.push('رقم در متن گفتاری مانده است.');
  if (/[يكة]/.test(base)) errors.push('نویسهٔ عربی ي/ك/ة در متن گفتاری مانده است.');
  if (/ {2,}/.test(base)) errors.push('فاصلهٔ تکراری در متن گفتاری مانده است.');
  if (/[ \t]+\n/.test(base) || /^\s|\s$/.test(base)) errors.push('فاصلهٔ ابتدا یا انتهای خط/متن مانده است.');
  if (base !== dia && !/[\u064B-\u0652\u0654]/.test(dia)) {
    errors.push('متن اعراب‌دار هیچ علامت افزوده‌ای ندارد.');
  }
  if (dia.length > base.length) {
    const addedMarks = dia.match(/[\u064B-\u0652\u0654]/g)?.length ?? 0;
    const baseMarks = base.match(/[\u064B-\u0652\u0654]/g)?.length ?? 0;
    if (addedMarks < baseMarks) errors.push('شمار نشانه‌های اعراب از متن پایه کمتر شده است.');
  }
  if (removeAddedDiacritics(dia, base) !== base) errors.push('حذف اعراب افزوده از متن اعراب‌دار به متن پایه برنمی‌گردد.');

  for (const line of base.split('\n')) {
    if (/^[A-Za-z]/.test(line)) errors.push(`خط با حرف لاتین آغاز می‌شود: ${line.slice(0, 40)}`);
  }

  if (/[\u0621-\u064A\u067E\u0686\u0698\u06AF\u06A9\u06CC][A-Za-z]|[A-Za-z][\u0621-\u064A\u067E\u0686\u0698\u06AF\u06A9\u06CC]/.test(base)) {
    errors.push('حرف فارسی و لاتین بدون فاصله چسبیده‌اند.');
  }
  const latin = extractLatinTokens(base);
  const unknownLatin = latin.filter((token) => !ACRONYM_ALIASES[token] && !INTERNAL_LATIN.has(token.toLowerCase()));
  if (unknownLatin.length > 0) errors.push(`واژهٔ لاتین بدون تلفظ ثبت‌شده: ${unknownLatin.join('، ')}`);
  const missingAlias = latin.filter((token) => ACRONYM_ALIASES[token] === undefined && !INTERNAL_LATIN.has(token.toLowerCase()));
  if (missingAlias.length > 0) errors.push(`سرواژهٔ بدون alias در PLS: ${missingAlias.join('، ')}`);
  const pluralMarkers = [...base.matchAll(/^(نخست|دوم|سوم)، /gm)].map((match) => match[1]);
  if (pluralMarkers.join('|') !== 'نخست|دوم|سوم') errors.push(`نشانگرهای فهرست ناقص‌اند: ${pluralMarkers.join('، ')}`);
  if (!base.includes('در این مبحث،')) errors.push('جملهٔ بازنویسی‌شدهٔ شمارش سؤال‌ها در متن پایه نیست.');
  if (!base.includes('سؤال‌های همین مبحث می‌پردازیم.')) errors.push('جملهٔ معرفی اپیزود در متن پایه نیست.');
  if (base.includes('صورت سؤال بررسی شده است.') && !/سؤال از .+ صورت سؤال بررسی شده است\./.test(base)) {
    errors.push('ساختار جملهٔ شمارش سؤال‌ها کامل نیست.');
  }
  const expectedQuestions = numberToPersianWords(prepared.questionCount);
  if (!base.includes(`${expectedQuestions} سؤال از`)) errors.push('شمار سؤال‌ها در متن گفتاری با staging منبع نمی‌خواند.');

  return errors;
}

function writeStoryArtifacts(prepared, story) {
  const dir = join(outputRoot, 'stories', prepared.storyId);
  mkdirSync(dir, { recursive: true });
  const acronyms = extractLatinTokens(prepared.baseTts).sort();
  const pls = buildPls(acronyms);
  const errors = validatePrepared(prepared, story);

  const baseSha = sha256(prepared.baseTts);
  const diacritizedSha = sha256(prepared.diacritizedTts);
  const plsSha = sha256(pls);

  writeFileSync(join(dir, 'reference_text.txt'), prepared.referenceText, 'utf8');
  writeFileSync(join(dir, 'tts_text.txt'), `${prepared.baseTts}\n`, 'utf8');
  writeFileSync(join(dir, 'tts_text_diacritics.txt'), `${prepared.diacritizedTts}\n`, 'utf8');
  writeFileSync(join(dir, 'pronunciation.pls'), pls, 'utf8');

  const metadata = {
    schema: 'ael.pre-audio.tts-prep.item.v1',
    generated_at: '2026-12-25T00:00:00.000Z',
    generator: 'tools/audio-prep/fa-tts-prep.mjs',
    story_id: prepared.storyId,
    episode_id: prepared.episodeId,
    course_id: prepared.courseId,
    question_count: prepared.questionCount,
    total_question_count: prepared.totalCount,
    publication_status: 'CANDIDATE_ONLY_NOT_PUBLISHED',
    story_review_status_unchanged: story.review_status ?? null,
    story_rights_status_unchanged: story.rights_status ?? null,
    source_story_status_unchanged: story.status ?? null,
    preflight: 'BLOCKED_RIGHTS',
    blocked_by: ['group_rights: pending_owner_decision', 'story review status: DRAFT', 'group_phase4_audio: deferred_by_owner'],
    human_review_required: [
      'تأیید تلفظ و آهنگ جمله‌های بازنویسی‌شده برای گوش',
      'تأیید تلفظ سرواژه‌های علمی در دیکشنری PLS',
      'بازبینی کسرهٔ اضافه و الگوهای اعراب انتخابی روی واژه‌های علامت‌خورده',
      'تأیید شنیداری تله‌های تلفظ بازنویسی‌شده مانند «حتی» و «بین‌المللی»',
      'بازنویسی کوتاه‌تر جمله‌های بلندتر از ۲۲ واژه در صورت نیاز',
    ],
    reference_text_sha256: prepared.referenceSha256,
    source_tts_text_sha256: prepared.sourceTtsSha256,
    tts_text_sha256: baseSha,
    tts_text_diacritics_sha256: diacritizedSha,
    pronunciation_pls_sha256: plsSha,
    acronyms,
    acronym_aliases: Object.fromEntries(acronyms.map((acronym) => [acronym, ACRONYM_ALIASES[acronym] ?? null])),
    diacritics_added: collectDiacriticsAdded(prepared.baseTts, prepared.diacritizedTts),
    diacritics_by_category: prepared.diacriticsByCategory,
    diacritics_categories: DIACRITIC_CATEGORIES,
    phonetic_traps_lexicon: PHONETIC_TRAPS,
    prosody: auditProsody(prepared.baseTts),
    validation: {
      ok: errors.length === 0,
      errors,
      reference_unchanged: prepared.referenceText === story.reference_text,
      no_internal_latin: !/(staged|staging)/i.test(prepared.baseTts),
      no_em_dash: !/[—–]/.test(prepared.baseTts),
      no_digits: !/[0-9۰-۹٠-٩]/.test(prepared.baseTts),
      diacritics_strip_roundtrip: removeAddedDiacritics(prepared.diacritizedTts, prepared.baseTts) === prepared.baseTts,
      line_count: prepared.baseTts.split('\n').length,
    },
  };
  writeFileSync(join(dir, 'prep-metadata.json'), `${JSON.stringify(metadata, null, 2)}\n`, 'utf8');
  return { dir, metadata, errors };
}

function loadStories() {
  const lines = readFileSync(storySource, 'utf8').trim().split(/\r?\n/).filter(Boolean);
  return lines.map((line) => JSON.parse(line));
}

export function selfTest() {
  const cases = [
    [0, 'صفر'],
    [1, 'یک'],
    [10, 'ده'],
    [19, 'نوزده'],
    [20, 'بیست'],
    [21, 'بیست و یک'],
    [100, 'صد'],
    [101, 'صد و یک'],
    [255, 'دویست و پنجاه و پنج'],
    [1000, 'هزار'],
    [1402, 'هزار و چهارصد و دو'],
    [6319, 'شش هزار و سیصد و نوزده'],
  ];
  for (const [value, expected] of cases) {
    const actual = numberToPersianWords(value);
    if (actual !== expected) throw new Error(`آزمون عدد ${value}: «${actual}» به‌جای «${expected}»`);
  }
  const sample = 'در staging، ۲۵۵ سؤال از ۲۵۵ صورت سؤال ثبت شده است.';
  const converted = convertNumbersToWords(sample);
  if (!converted.includes('دویست و پنجاه و پنج سؤال')) throw new Error(`آزمون تبدیل عدد: ${converted}`);
  if (fromPersianDigits(toPersianDigits('1405')) !== '1405') throw new Error('آزمون رفت‌وبرگشت رقم');
  for (const [base, [marked]] of Object.entries(BASE_DIACRITICS)) {
    if (stripDiacritics(marked) !== base) throw new Error(`آزمون حذف اعراب: ${base}`);
  }
  const existing = 'رابطهٔ علّی و مفاهیم سؤال';
  const existingMarked = applySelectiveDiacritics(existing);
  if (existingMarked !== 'رابطهٔ علّی و مَفاهیمِ سُؤال') throw new Error(`آزمون حفظ اعراب اصلی: ${existingMarked}`);
  if (removeAddedDiacritics(existingMarked, existing) !== existing) throw new Error('آزمون رفت‌وبرگشت اعراب افزوده');

  const selective = 'در این اپیزود، مفاهیم کلیدی مبحث و محاسبه مساحت را دقیقا با اصول سخت و اثر آن با معلم بررسی می‌کنیم؛ پدربزرگ در جوانی کشتی می‌گرفت و با کشتی رفت و این اپ را در تیم دید.';
  const selectiveMarked = applySelectiveDiacritics(selective);
  const expectedParts = [
    'مَفاهیمِ کلیدیِ مَبحَث',
    'مَحاسِبهٔ مَساحَت',
    'دقیقاً',
    'اُصول',
    'اَثر',
    'سَخت',
    'مُعَلِّم',
    'کُشتی',
    'کَشتی',
    'اَپْ',
    'تِیْم',
  ];
  for (const part of expectedParts) {
    if (!selectiveMarked.includes(part)) throw new Error(`آزمون اعراب انتخابی «${part}» در «${selectiveMarked}» پیدا نشد.`);
  }
  if (removeAddedDiacritics(selectiveMarked, selective) !== selective) {
    throw new Error('آزمون رفت‌وبرگشت اعراب انتخابی');
  }
  const trapSample = 'حتی بین‌المللی بالاخره موسی';
  const trapMarked = applySelectiveDiacritics(trapSample);
  for (const part of ['حَتّا', 'بِیْنُلْمِلِلی', 'بِلَخَرِه', 'مُوسا']) {
    if (!trapMarked.includes(part)) throw new Error(`آزمون تلهٔ تلفظ «${part}» در «${trapMarked}» پیدا نشد.`);
  }
  if (removeAddedDiacritics(trapMarked, trapSample) !== trapSample) throw new Error('آزمون رفت‌وبرگشت تله‌های تلفظ');
  const prosodyProbe = auditProsody('نخست، این یک جملهٔ کوتاه است. دوم، ' + Array.from({ length: 25 }, () => 'واژه').join(' '));
  if (prosodyProbe.long_sentences.length !== 1 || prosodyProbe.max_sentence_words < 25) {
    throw new Error(`آزمون سنجش طول جمله: ${JSON.stringify(prosodyProbe)}`);
  }
  const selectiveStats = {};
  applySelectiveDiacritics(selective, selectiveStats);
  const selectiveStatsTrap = {};
  applySelectiveDiacritics(trapSample, selectiveStatsTrap);
  Object.assign(selectiveStats, selectiveStatsTrap);
  for (const category of ['ezafe_kasra', 'ezafe_after_silent_he', 'ezafe_after_ye_or_vowel', 'homographs', 'cvcc_clusters', 'shadda', 'initial_alef_short', 'scientific_loanwords', 'tanvin_adverbs', 'sukun_final_loanword', 'diphthong_sukun', 'phonetic_traps']) {
    if (!selectiveStats[category]) throw new Error(`آزمون دستهٔ اعراب «${category}» پوشش داده نشد.`);
  }
  console.log(`OK self-test: ${cases.length} عدد، تبدیل متن، رفت‌وبرگشت رقم، حفظ اعراب اصلی، ${Object.keys(BASE_DIACRITICS).length} واژهٔ واژه‌نامه، ${Object.keys(PHONETIC_TRAPS).length} تلهٔ تلفظ، ${EZAFE_HEADS.size} سر اضافه، سنجش طول جمله و ${Object.keys(DIACRITIC_CATEGORIES).length} دستهٔ اعراب انتخابی.`);
}

function main() {
  if (process.argv.includes('--self-test')) {
    selfTest();
    return;
  }
  const stories = loadStories();
  if (stories.length === 0) throw new Error('هیچ داستانی در منبع مرحلهٔ ۳ پیدا نشد.');

  if (existsSync(outputRoot)) {
    const expected = join(root, '.ael-work', 'audio-prep-20261225', 'tts-prep');
    if (outputRoot !== expected) throw new Error('مسیر خروجی خارج از محدودهٔ مجاز است.');
    rmSync(outputRoot, { recursive: true, force: true });
  }
  mkdirSync(outputRoot, { recursive: true });

  const items = [];
  const allErrors = [];
  for (const story of stories) {
    const prepared = prepareStory(story);
    const { metadata, errors } = writeStoryArtifacts(prepared, story);
    if (errors.length > 0) allErrors.push({ story_id: story.story_id, errors });
    items.push({
      story_id: prepared.storyId,
      episode_id: prepared.episodeId,
      course_id: prepared.courseId,
      question_count: prepared.questionCount,
      total_question_count: prepared.totalCount,
      preflight: metadata.preflight,
      validation_ok: metadata.validation.ok,
      tts_text_sha256: metadata.tts_text_sha256,
      tts_text_diacritics_sha256: metadata.tts_text_diacritics_sha256,
      pronunciation_pls_sha256: metadata.pronunciation_pls_sha256,
      acronyms: metadata.acronyms,
      diacritics_by_category: metadata.diacritics_by_category,
      long_sentence_count: metadata.prosody.long_sentences.length,
      max_sentence_words: metadata.prosody.max_sentence_words,
      story_path: `stories/${prepared.storyId}`,
    });
  }

  const ranked = [...items].sort((a, b) => b.question_count - a.question_count || a.story_id.localeCompare(b.story_id));
  const waveOne = ranked.slice(0, WAVE_ONE_SIZE).map((item, index) => ({
    rank: index + 1,
    ...item,
    preflight: 'BLOCKED_RIGHTS',
    note: 'متن آماده است، اما تولید و انتشار تا تصمیم حقوقی مالک مسدود است.',
  }));

  const summary = {
    schema: 'ael.pre-audio.tts-prep.summary.v1',
    generated_at: '2026-12-25T00:00:00.000Z',
    source: 'content/exam-import-staging/all-courses-20261224/stage3/stories.jsonl',
    output_root: '.ael-work/audio-prep-20261225/tts-prep',
    total_stories: items.length,
    validation_failures: allErrors.length,
    validation_errors: allErrors,
    reference_text_modified: false,
    tracked_story_status_modified: false,
    audio_generated: false,
    publication_claimed: false,
    preflight_default: 'BLOCKED_RIGHTS',
    wave_one_size: waveOne.length,
    wave_one: waveOne,
    acronyms_seen: [...new Set(items.flatMap((item) => item.acronyms))].sort(),
    acronyms_without_alias: [...new Set(items.flatMap((item) => item.acronyms))].filter((a) => !ACRONYM_ALIASES[a]).sort(),
    diacritics_lexicon_size: Object.keys(BASE_DIACRITICS).length,
    phonetic_traps_lexicon_size: Object.keys(PHONETIC_TRAPS).length,
    diacritics_ezafe_heads: EZAFE_HEADS.size,
    diacritics_categories: DIACRITIC_CATEGORIES,
    prosody_long_sentences_total: items.reduce((sum, item) => sum + item.long_sentence_count, 0),
    prosody_recommended_max_words: 22,
    diacritics_by_category_total: Object.fromEntries(
      Object.keys(DIACRITIC_CATEGORIES).map((category) => [
        category,
        items.reduce((sum, item) => sum + (item.diacritics_by_category[category] ?? 0), 0),
      ]),
    ),
    acronym_alias_count: Object.keys(ACRONYM_ALIASES).length,
    human_review_required: [
      'تلفظ سرواژه‌ها و صورت‌های اعراب‌دار',
      'طبیعی‌بودن جمله‌های بازنویسی‌شده برای گوش',
      'بازبینی کسرهٔ اضافه و الگوهای اعراب انتخابی',
      'تأیید شنیداری تله‌های تلفظ بازنویسی‌شده مانند «حتی» و «بین‌المللی»',
      'بازنویسی کوتاه‌تر جمله‌های بلندتر از ۲۲ واژه در صورت نیاز',
      'تأیید مستقل خروجی پیش از تولید صدا',
    ],
    items,
  };
  writeFileSync(join(outputRoot, 'summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
  writeFileSync(join(outputRoot, 'wave1-manifest.json'), `${JSON.stringify({ schema: 'ael.pre-audio.wave1.v1', generated_at: summary.generated_at, wave_one: waveOne }, null, 2)}\n`, 'utf8');
  writeFileSync(
    join(outputRoot, 'all-stories.jsonl'),
    items.map((item) => JSON.stringify({ ...item, path: `stories/${item.story_id}` })).join('\n') + '\n',
    'utf8',
  );

  if (allErrors.length > 0) {
    console.error(`FAIL pre-audio TTS prep: ${allErrors.length} داستان خطای اعتبارسنجی دارند.`);
    console.error(JSON.stringify(allErrors.slice(0, 5), null, 1));
    process.exitCode = 1;
    return;
  }
  const totalQuestions = items.reduce((sum, item) => sum + item.question_count, 0);
  console.log(`OK TTS prep: ${items.length} داستان، ${totalQuestions} سؤال پوشش‌داده‌شده، ${summary.acronyms_seen.length} سرواژه، ${summary.acronym_alias_count} alias، ${summary.diacritics_lexicon_size} واژهٔ واژه‌نامه، ${summary.phonetic_traps_lexicon_size} تلهٔ تلفظ، ${summary.diacritics_ezafe_heads} سر اضافه، ${summary.prosody_long_sentences_total} جملهٔ بلندتر از ۲۲ واژه.`);
  console.log(`diacritics by category: ${Object.entries(summary.diacritics_by_category_total).map(([key, value]) => `${key}=${value}`).join(', ')}`);
  console.log(`wave1: ${waveOne.map((item) => `${item.rank}. ${item.story_id} (${item.question_count})`).join('; ')}`);
  console.log(`outputs written to ${outputRoot}`);
}

export { applySelectiveDiacritics, removeAddedDiacritics };

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
