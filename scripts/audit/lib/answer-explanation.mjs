/**
 * AEL — طبقه‌بندی پاسخ و کیفیت توضیح آموزشی.
 *
 * این ماژول منطق خالص و قابل‌تست است تا هم ابزار ممیزی
 * (`scripts/audit/question-readiness.mjs`) و هم تست‌ها یک منبع حقیقت داشته باشند.
 *
 * قواعد ثابت:
 *   - وضعیت اصلی هر سؤال دقیقاً یکی از هشت مقدار `PRIMARY_STATUSES` است.
 *   - issueهای فرعی جدا ثبت می‌شوند؛ یک سؤال با چند issue فقط یک بار شمرده می‌شود.
 *   - این ماژول هیچ متنی تولید یا بازنویسی نمی‌کند؛ فقط اندازه می‌گیرد.
 *   - امتیاز توضیح یک «صفحهٔ ساختاری» است، نه داوری علمی: امتیاز ۴ عمداً هرگز
 *     به‌صورت خودکار داده نمی‌شود و امتیاز ۳ یعنی «ساختار کافی، بازبینی معنایی
 *     لازم»؛ گزارش این تفاوت را صریح اعلام می‌کند. هیچ امتیازی از روی طول متن
 *     تنها تعیین نمی‌شود.
 */

/** هشت وضعیت اصلی؛ تقدم داوری در `classifyQuestion` پیاده شده است. */
export const PRIMARY_STATUSES = [
  'missing_answer',
  'answer_conflict',
  'answer_incorrect_or_invalid',
  'answer_unverified',
  'explanation_incorrect_or_conflicting',
  'explanation_missing',
  'explanation_insufficient',
  'complete',
];

export const RUBRIC_VERSION = 'explanation-screen/1.0.0';

/** حداقل طول متن برای این‌که «توضیح» شمرده شود. */
const MIN_EXPLANATION_CHARS = 20;
/** آستانهٔ «سطحی»: کمتر از این، بدون نشانگر استدلال، امتیاز ۱ می‌گیرد. */
const SHALLOW_CHARS = 120;
/** آستانهٔ ساختار کافی. */
const STRUCTURED_CHARS = 200;

const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const FA_DIGIT_TABLE = new Map(
  [...FA_DIGITS + AR_DIGITS].map((digit, index) => [digit, String(index % 10)]),
);

/** ارقام فارسی/عربی را به لاتین تبدیل می‌کند تا الگوهای عددی یکسان بمانند. */
export function normalizeDigits(text) {
  let out = '';
  for (const char of String(text ?? '')) out += FA_DIGIT_TABLE.get(char) ?? char;
  return out;
}

/** برای مقایسهٔ متنی: حذف نویسه‌های جهت‌دار، فاصله‌های تکراری و علائم. */
export function normalizeText(text) {
  return normalizeDigits(text)
    .replace(/[\u200c\u200e\u200f]/g, ' ')
    .replace(/[«»"'’“”]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * نرمال‌سازی گزینه فقط برای تشخیص «تکرار واقعی». نقطهٔ اعشار، پریم (A′)،
 * پرانتز و عملگرهایی مثل ∪ و ∩ معنادارند و نباید حذف شوند؛ وگرنه A و A′ یا
 * 0.95 و 9.5 به‌غلط یکسان شمرده می‌شوند و «نقص گزینه» جعلی ساخته می‌شود.
 * فقط فاصله، ویرگول هزارگان و نویسه‌های جهت‌دار حذف می‌شوند و ارقام یکی می‌شوند.
 */
export function normalizeOptionForDuplicate(text) {
  return normalizeDigits(String(text ?? '').normalize('NFKC'))
    .replace(/[\u200c\u200f\u200e]/g, '')
    .replace(/[،,٬]/g, '')
    .replace(/[\s«»"؛;:!?]/g, '')
    .replace(/[–—]/g, '-')
    .trim();
}

/** فقط برای مقایسهٔ برابری گزینه با متن توضیح. */
function squash(text) {
  return normalizeText(text).replace(/[\s.،,؛;:!?()\-–—_/]/g, '');
}

const REASONING_MARKERS = [
  'چون',
  'زیرا',
  'بنابراین',
  'در نتیجه',
  'به این دلیل',
  'چرا که',
  'از این رو',
  'پس ',
  'علت',
  'دلیل',
  'نتیجه می‌شود',
  'نتیجه می‌شود',
  'به عبارت دیگر',
  'به این معنا',
  'مقایسه',
  'تعریف',
  'قاعده',
  'فرمول',
  'رابطه',
  'با جای‌گذاری',
  'جای‌گذاری',
  'محاسبه',
  'داریم',
  'می‌توان گفت',
  'اشتباه است',
  'نادرست است',
  'صحیح نیست',
  'because',
  'therefore',
  'hence',
  'since',
  'thus',
  'means',
  'implies',
];

const CALCULATION_HINT_RE = /[=×÷+*^%٪]|\b\d+(?:[./]\d+)?\s*(?:درصد|٪|%)/;
const OPTION_REFERENCE_RE = /گزینه(?:ٔ)?\s*[1-4]|option\s*[1-4]|\((?:[1-4])\)/gi;

/** «کلید رسمی…»، «کلید استنباطی…»، «کلید پاسخنامهٔ رسمی…» = یادداشت provenance، نه آموزش. */
const KEY_PROVENANCE_RE = /^کلید\s*(?:رسمی|استنباطی|پاسخنامه|بازیابی)/;
const PROVENANCE_DETAIL_RE =
  /docx-key-table|official-evidence|carried-registry|external-published|پاسخنامهٔ رسمی|کلید رسمی قبلی|سؤال\s*[0-9۰-۹]+/i;

/** ادعای «گزینهٔ N صحیح است» برای تشخیص تناقض با کلید. */
const CLAIMED_OPTION_RE =
  /(?:گزینه(?:ٔ|\s)*|option\s*)([1-4۱-۴])\s*(?:صحیح|درست|پاسخ|correct|right)|(?:پاسخ|جواب)\s*(?:صحیح|درست)?\s*(?:گزینه(?:ٔ|\s)*)?([1-4۱-۴])/gi;

/** عبارت‌های توخالی که فقط پاسخ را تکرار می‌کنند. */
const EMPTY_TEMPLATES = [
  /^گزینه\s*(?:ٔ\s*)?[1-4۱-۴]\s*(?:صحیح|درست)?\s*است\.?$/,
  /^(?:پاسخ|جواب)\s*(?:صحیح|درست)\s*(?:گزینه\s*)?[1-4۱-۴]?\s*است\.?$/,
  /^طبق\s*متن\s*(?:سؤال)?\.?$/,
  /^(?:صحیح|درست)\.?$/,
];

/**
 * امتیاز ساختاری توضیح (۰ تا ۳؛ ۴ عمداً خودکار داده نمی‌شود).
 *
 * @param {{text?: unknown, correctOption?: number|null, options?: string[]|null}} input
 * @returns {{score: number|null, kind: string, defects: string[], chars: number,
 *   hasReasoning: boolean, hasCalculation: boolean, claimedOption: number|null}}
 */
export function scoreExplanation({ text, correctOption = null, options = null }) {
  const raw = typeof text === 'string' ? text.trim() : '';
  const chars = raw.length;
  const normalized = normalizeText(raw);

  const base = {
    score: null,
    kind: 'unscored',
    defects: [],
    chars,
    hasReasoning: false,
    hasCalculation: false,
    claimedOption: null,
  };

  // ۱) نبود متن
  if (!raw) {
    return { ...base, score: 0, kind: 'absent', defects: ['explanation_empty'] };
  }

  // ۲) تکرار خالی پاسخ یا گزینه (پیش از آستانهٔ طول، چون الگوی «گزینه N صحیح است»
  //    دقیقاً همان امتیاز ۰ است و نباید به بهانهٔ کوتاهی، too_short نام بگیرد)
  if (EMPTY_TEMPLATES.some((pattern) => pattern.test(normalized))) {
    return { ...base, score: 0, kind: 'answer_repeat', defects: ['explanation_repeats_answer'] };
  }
  if (chars < MIN_EXPLANATION_CHARS) {
    return { ...base, score: 0, kind: 'too_short', defects: ['explanation_too_short'] };
  }
  if (correctOption !== null && Array.isArray(options) && options[correctOption]) {
    const optionText = squash(options[correctOption]);
    const only = squash(normalized).replace(/^گزینه[1-4]/, '');
    if (optionText.length >= 4 && (only === optionText || squash(normalized) === optionText)) {
      return { ...base, score: 0, kind: 'answer_repeat', defects: ['explanation_repeats_option'] };
    }
  }

  // ۳) تناقض با کلید: «گزینهٔ N صحیح است» با N متفاوت
  let claimedOption = null;
  for (const match of normalizeDigits(normalized).matchAll(CLAIMED_OPTION_RE)) {
    const value = Number(match[1] ?? match[2]);
    if (Number.isInteger(value) && value >= 1 && value <= 4) {
      claimedOption = value;
      break;
    }
  }
  const contradicts =
    claimedOption !== null && correctOption !== null && claimedOption - 1 !== correctOption;

  // ۴) یادداشت provenance کلید، بدون استدلال آموزشی
  const provenanceOnly =
    KEY_PROVENANCE_RE.test(normalized) &&
    (PROVENANCE_DETAIL_RE.test(normalized) || chars < STRUCTURED_CHARS);

  const hasReasoning =
    REASONING_MARKERS.some((marker) => normalized.includes(marker)) ||
    CALCULATION_HINT_RE.test(normalized);
  const hasCalculation = CALCULATION_HINT_RE.test(normalized) && /\d/.test(normalized);
  const optionMentions = new Set(
    [...normalizeDigits(normalized).matchAll(OPTION_REFERENCE_RE)].map((match) =>
      match[0].replace(/[^1-4]/g, ''),
    ),
  ).size;

  const defects = [];
  if (contradicts) defects.push('explanation_contradicts_answer');
  if (provenanceOnly) defects.push('explanation_is_key_provenance');
  if (!hasReasoning) defects.push('explanation_no_reasoning');
  if (optionMentions === 0) defects.push('explanation_no_option_analysis');

  // تناقض با کلید، مستقل از کیفیت متن، وضعیت G می‌سازد.
  if (contradicts) {
    return {
      ...base,
      score: 1,
      kind: 'contradicts_answer',
      defects,
      hasReasoning,
      hasCalculation,
      claimedOption,
    };
  }
  if (provenanceOnly && !hasReasoning) {
    return {
      ...base,
      score: 1,
      kind: 'key_provenance',
      defects,
      hasReasoning,
      hasCalculation,
      claimedOption,
    };
  }
  if (provenanceOnly) {
    return {
      ...base,
      score: 1,
      kind: 'key_provenance',
      defects,
      hasReasoning,
      hasCalculation,
      claimedOption,
    };
  }

  // ۵) سطحی: کوتاه و بدون نشانگر استدلال
  if (chars < SHALLOW_CHARS || !hasReasoning) {
    return { ...base, score: 1, kind: 'shallow', defects, hasReasoning, hasCalculation };
  }

  // ۶) بخشی از استدلال، اما حلقهٔ محاسبه/تحلیل گزینه‌ها ناقص
  const partial = chars < STRUCTURED_CHARS || (!hasCalculation && optionMentions < 2);
  if (partial) {
    return { ...base, score: 2, kind: 'partial', defects, hasReasoning, hasCalculation };
  }

  // ۷) ساختار کافی در صفحهٔ ساختاری (بازبینی معنایی همچنان لازم است)
  return {
    ...base,
    score: 3,
    kind: 'structured',
    defects: defects.filter((defect) => defect === 'explanation_no_option_analysis'),
    hasReasoning,
    hasCalculation,
  };
}

/**
 * وضعیت اصلی سؤال با تقدم مشخص.
 *
 * ترتیب: نبود پاسخ → تعارض → نقص گزینه/کلید → پاسخ تأییدنشده → تناقض توضیح →
 * نبود توضیح → توضیح ناکافی → کامل.
 *
 * @param {{answerConcept: string, correctOption: number|null, keyIndexStatus: string,
 *   answerIssues?: string[], answerDisposition?: string|null, contentOrigin?: string|null,
 *   explanation: {score: number|null, kind?: string, defects: string[], chars?: number,
 *     hasReasoning?: boolean, hasCalculation?: boolean, claimedOption?: number|null}}} input
 */
export function classifyQuestion({
  answerConcept,
  correctOption,
  keyIndexStatus,
  answerIssues = [],
  answerDisposition = null,
  contentOrigin = null,
  explanation,
}) {
  // سؤال تألیفی تمرینی کلید رسمی آزمون ندارد و با معیار آمادگی آزمون سنجیده نمی‌شود.
  if (contentOrigin === 'authored') {
    return {
      primaryStatus: PRACTICE_AUTHORED_STATUS,
      statusIssues: [...answerIssues, 'authored_practice_question'],
      recommendedAction: 'review_practice_content_separately',
    };
  }
  const issues = [...answerIssues];

  // داوری صریح تحلیل‌های مستقل را از «نبود پاسخ» جدا نگه می‌داریم.
  // این statusها در بانک سؤال و دفتر derivation ثبت شده‌اند؛ نبود correctOption
  // در این سه حالت به معنی انجام‌نشدن تحقیق نیست.
  if (answerDisposition === 'no_correct_option') {
    return {
      primaryStatus: 'answer_incorrect_or_invalid',
      statusIssues: [...issues, 'answer_disposition:no_correct_option'],
      recommendedAction: 'repair_source_question',
    };
  }
  if (answerDisposition === 'multi_answer') {
    return {
      primaryStatus: 'answer_incorrect_or_invalid',
      statusIssues: [...issues, 'answer_disposition:multi_answer'],
      recommendedAction: 'repair_source_question',
    };
  }
  if (answerDisposition === 'unresolved_after_research') {
    return {
      primaryStatus: 'answer_unverified',
      statusIssues: [...issues, 'answer_disposition:unresolved_after_research'],
      recommendedAction: 'obtain_primary_source_or_manual_review',
    };
  }

  const conflicts = new Set([
    'official_key_conflict',
    'official_vs_bank_conflict',
    'key_disputed',
    'client_key_differs_from_evidence',
    'derived_overridden_by_official',
    'derived_key_conflict',
    'adjudicated_needs_manual_source',
  ]);
  const defects = new Set([
    'source_confirmed_option_defect',
    'duplicate_options',
    'empty_option_text',
    'adjudicated_question_defective',
  ]);
  const optionCountDefect = issues.some((issue) => /^option_count_\d+$/.test(issue));
  const contradictory = explanation?.defects?.includes('explanation_contradicts_answer') ?? false;

  const hasUsableAnswer =
    (answerConcept === 'official' || answerConcept === 'derived') &&
    correctOption !== null &&
    keyIndexStatus === 'valid';

  if (answerConcept === 'unknown' || (correctOption === null && !issues.some((issue) => conflicts.has(issue)))) {
    return { primaryStatus: 'missing_answer', statusIssues: issues, recommendedAction: 'research_answer_from_primary_source' };
  }
  // متن سؤال در بانک محتوایی نیست: پاسخ قابل داوری است اما کیفیت توضیح نه.
  if (explanation?.kind === 'not_in_bank') {
    return {
      primaryStatus: UNMEASURABLE_STATUS,
      statusIssues: [...issues, 'explanation_not_measurable'],
      recommendedAction: 'import_question_text_into_bank',
    };
  }
  if (keyIndexStatus === 'out_of_range' || issues.includes('key_out_of_range')) {
    return { primaryStatus: 'missing_answer', statusIssues: issues, recommendedAction: 'repair_key_index' };
  }
  // حکم «سؤال نقص‌دار» بیش از تعارض کلید خاص است: دادهٔ سؤال برای داوری کافی نیست.
  if (issues.includes('adjudicated_question_defective')) {
    return {
      primaryStatus: 'answer_incorrect_or_invalid',
      statusIssues: issues,
      recommendedAction: 'repair_source_question',
    };
  }
  if (issues.some((issue) => conflicts.has(issue))) {
    return { primaryStatus: 'answer_conflict', statusIssues: issues, recommendedAction: 'adjudicate_conflicting_keys' };
  }
  if (issues.some((issue) => defects.has(issue)) || optionCountDefect) {
    return {
      primaryStatus: 'answer_incorrect_or_invalid',
      statusIssues: issues,
      recommendedAction: 'repair_options_or_key',
    };
  }
  if (answerConcept === 'unverified' || issues.includes('official_answer_non_primary_source')) {
    return {
      primaryStatus: 'answer_unverified',
      statusIssues: issues,
      recommendedAction: 'attach_key_evidence_or_verify',
    };
  }
  if (contradictory) {
    return {
      primaryStatus: 'explanation_incorrect_or_conflicting',
      statusIssues: issues,
      recommendedAction: 'rewrite_explanation_to_match_answer',
    };
  }
  if (!hasUsableAnswer) {
    // پاسخ «قابل استفاده» نیست ولی در دسته‌های بالا نگنجیده است؛ با شکست بسته.
    return { primaryStatus: 'answer_unverified', statusIssues: issues, recommendedAction: 'attach_key_evidence_or_verify' };
  }
  if (explanation?.score === null || explanation?.defects?.includes('explanation_empty')) {
    return { primaryStatus: 'explanation_missing', statusIssues: issues, recommendedAction: 'write_explanation' };
  }
  if ((explanation?.score ?? 0) < 3) {
    return { primaryStatus: 'explanation_insufficient', statusIssues: issues, recommendedAction: 'expand_explanation' };
  }
  return { primaryStatus: 'complete', statusIssues: issues, recommendedAction: 'none' };
}

/** وضعیت‌هایی که در فهرست مسئله‌دار می‌آیند (همه به‌جز complete). */
export const PROBLEM_STATUSES = PRIMARY_STATUSES.filter((status) => status !== 'complete');

/**
 * سؤالی که متن/گزینه‌هایش در بانک محتوایی نیست، دربارهٔ توضیح قابل داوری نیست.
 * این مقدار عمداً بیرون از هشت وضعیت است تا شمارش A–H با ادعای بی‌شاهد آلوده نشود.
 */
export const UNMEASURABLE_STATUS = 'not_measurable';

/**
 * سؤال تألیفی `practice_only`: نه کلید رسمی دارد و نه در دامنهٔ آمادگی آزمون است.
 * بیرون از هشت وضعیت نگه داشته می‌شود تا صف پاسخ آزمون با محتوای تمرینی اشتباه نشود.
 */
export const PRACTICE_AUTHORED_STATUS = 'practice_authored';
