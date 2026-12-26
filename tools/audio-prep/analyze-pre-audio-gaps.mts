/**
 * تحلیل شکاف‌های پیش از تولید صدای فارسی (گروه‌های پ و ت بستهٔ تصمیم مالک).
 *
 * خروجی این ابزار فقط در `.ael-work/` نوشته می‌شود و هیچ کلید، وضعیت حقوقی یا
 * وضعیت بازبینی را تغییر نمی‌دهد. سه گزارش می‌سازد:
 *   ۱. تحلیل ۷۴ شاهد یتیم گروه پ و نگاشت آن‌ها به مدخل‌های کدآگاه جانشین.
 *   ۲. برنامهٔ سالانهٔ ۷۶۰ کلید گم‌شدهٔ دکتری با اولویت سال‌های ۱۴۰۲ تا ۱۴۰۵.
 *   ۳. تحلیل ۱۰۳ سؤال انگلیسی ردشده در مقابلهٔ OCR و برنامهٔ پنج سال بدون OCR.
 *
 * اجرا:
 *   node --import tsx tools/audio-prep/analyze-pre-audio-gaps.mts
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { YEARLY_KONKOR_QUESTIONS } from '../../src/data/yearlyKonkorExams';
import { corroborates, docxText, faKey, latinKey } from '../../scripts/lib/docx-text.mts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outDir = join(root, '.ael-work', 'audio-prep-20261225');
mkdirSync(outDir, { recursive: true });

const readJson = <T,>(rel: string): T => JSON.parse(readFileSync(join(root, rel), 'utf8')) as T;
const writeJson = (name: string, value: unknown): void => {
  writeFileSync(join(outDir, name), JSON.stringify(value, null, 2) + '\n', 'utf8');
};

interface BankQuestion {
  id: string;
  examYear?: number;
  examLevel?: string;
  bookletQuestionNumber?: number;
  courseSectionId?: string;
  courseSectionTitle?: string;
  text: string;
  options: string[];
}

const questions = YEARLY_KONKOR_QUESTIONS as unknown as BankQuestion[];
const bankById = new Map(questions.map((q) => [q.id, q]));
const TS_SOURCE = readFileSync(join(root, 'src', 'data', 'yearlyKonkorExams.ts'), 'utf8');

const deaccent = (token: string): string => token.toLowerCase();

function tokensFa(text: string): string[] {
  return [...new Set(faKey(text).split(' ').filter((w) => w.length >= 3))];
}
function tokensLatin(text: string): string[] {
  return [...new Set(latinKey(text).split(' ').filter((w) => w.length > 2))];
}
function overlapScore(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setB = new Set(b);
  const hits = a.filter((x) => setB.has(x)).length;
  return hits / Math.max(a.length, 1);
}

function oldBlockFromSource(id: string): { text: string | null; courseSectionId: string | null } {
  const marker = `id: '${id}'`;
  const start = TS_SOURCE.indexOf(marker);
  if (start < 0) return { text: null, courseSectionId: null };
  const nextEntry = TS_SOURCE.indexOf('\n  },', start + marker.length);
  const nextId = TS_SOURCE.indexOf('\n  {\n    id:', start + marker.length);
  const ends = [nextEntry, nextId].filter((n) => n > 0);
  const end = ends.length > 0 ? Math.min(...ends) : start + 2500;
  const block = TS_SOURCE.slice(start, end);
  const section = block.match(/courseSectionId:\s*'([^']+)'/)?.[1] ?? null;
  const backtick = block.match(/\btext:\s*`([\s\S]*?)`/);
  const single = block.match(/\btext:\s*'((?:[^'\\]|\\.)*)'/);
  const text = backtick?.[1] ?? single?.[1] ?? null;
  return { text: text ? text.replace(/\\'/g, "'").replace(/\\`/g, '`') : null, courseSectionId: section };
}

interface OrphanAnalysis {
  questionId: string;
  file: string;
  option: number;
  retiredLegacyId: boolean;
  oldCourseSectionId: string | null;
  replacementQuestionId: string | null;
  replacementKeyOption: number | null;
  keyMatchesCarried: boolean | null;
  classification: string;
  action: string;
  evidence: string[];
}

const reconciliation = readJson<{
  orphans: { questionId: string; file: string; option: number }[];
  missing: { questionId: string; examId: string; questionNumber: number; outcome: string }[];
  disputed: { outcome: string }[];
}>('content/exam-key-evidence/key-reconciliation-2026-12-06.json');
const retired = readJson<{ ids: string[] }>('apps/worker/src/data/exam-phd-docx-retired.json');
const retiredSet = new Set(retired.ids);
const phdDocxKeys = readJson<{ keys: Record<string, { correctOption: number }> }>('apps/worker/src/data/exam-phd-docx-keys.json');
const carried = readJson<{ keys: Record<string, { correctOption: number; fromOldId?: string }> }>(
  'apps/worker/src/data/exam-phd-docx-carried.json',
);
const packet = readJson<{
  groups: {
    group_t: { rejected_english_ocr: { count: number; checked: number; confirmed: number; ids: string[] }; years_without_ocr: string[] };
    group_p: { orphan_evidence: { count: number; ids: string[] } };
  };
}>('content/exam-key-evidence/owner-decision-packet-20261224.json');

const orphanRows: OrphanAnalysis[] = reconciliation.orphans.map((orphan) => {
  const oldBlock = oldBlockFromSource(orphan.questionId);
  const oldYearMatch = orphan.questionId.match(/^q\.phd(\d{4})\.(\d+)$/);
  const year = oldYearMatch ? Number(oldYearMatch[1]) : null;
  const number = oldYearMatch ? Number(oldYearMatch[2]) : null;
  const evidence: string[] = [];
  let replacements: BankQuestion[] = [];
  if (year !== null && number !== null) {
    replacements = questions.filter(
      (q) =>
        q.examLevel === 'دکتری' &&
        q.examYear === year &&
        q.bookletQuestionNumber === number &&
        !retiredSet.has(q.id),
    );
  }
  let best: BankQuestion | null = null;
  let bestScore = 0;
  if (oldBlock.text) {
    const oldTokens = tokensLatin(oldBlock.text).length > 2 ? tokensLatin(oldBlock.text) : tokensFa(oldBlock.text);
    for (const candidate of replacements) {
      if (oldBlock.courseSectionId && candidate.courseSectionId !== oldBlock.courseSectionId) continue;
      const candTokens = tokensLatin(candidate.text).length > 2 ? tokensLatin(candidate.text) : tokensFa(candidate.text);
      const score = overlapScore(oldTokens, candTokens);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }
    if (best) evidence.push(`متن سؤال قدیمی با مدخل کدآگاه هم‌پوشانی ${Math.round(bestScore * 100)}٪ دارد.`);
  }
  if (!best) {
    const sameSection = replacements.filter((q) => !oldBlock.courseSectionId || q.courseSectionId === oldBlock.courseSectionId);
    if (sameSection.length === 1) {
      best = sameSection[0];
      evidence.push('سال، شمارهٔ دفترچه و بخش درس فقط یک مدخل کدآگاه جانشین می‌دهند.');
    }
  }
  const replacementKey = best ? phdDocxKeys.keys[best.id]?.correctOption ?? null : null;
  const keyMatches = replacementKey === null ? null : replacementKey === orphan.option;
  let classification: string;
  let action: string;
  if (!retiredSet.has(orphan.questionId)) {
    classification = 'orphan_unexplained';
    action = 'بازبینی دستی و تصمیم مالک؛ حذف خودکار ممنوع است.';
  } else if (best && keyMatches === true) {
    classification = 'retired_legacy_id_superseded_key_matches';
    action = 'نیازی به اقدام داده‌ای نیست؛ کلید رسمی به مدخل کدآگاه منتقل شده است.';
  } else if (best && keyMatches === false) {
    classification = 'retired_legacy_id_superseded_key_mismatch';
    action = 'مغایرت کلید قدیمی و جدید برای بازبینی دستی مالک ثبت می‌شود.';
  } else if (best && keyMatches === null) {
    classification = 'retired_legacy_id_superseded_key_missing';
    action = 'مدخل جانشین شناسایی شد اما کلید docx ندارد؛ در صف شواهد کلید بماند.';
  } else {
    classification = 'retired_legacy_id_replacement_unmatched';
    action = 'مدخل بازنشسته است و جانشین قطعی یافت نشد؛ در فهرست بازبینی مالک بماند.';
  }
  if (retiredSet.has(orphan.questionId)) evidence.push('شناسه در فهرست رسمی مدخل‌های بازنشستهٔ دکتری ثبت شده است.');
  return {
    questionId: orphan.questionId,
    file: orphan.file,
    option: orphan.option,
    retiredLegacyId: retiredSet.has(orphan.questionId),
    oldCourseSectionId: oldBlock.courseSectionId,
    replacementQuestionId: best?.id ?? null,
    replacementKeyOption: replacementKey,
    keyMatchesCarried: keyMatches,
    classification,
    action,
    evidence,
  };
});

const orphanCounts = orphanRows.reduce<Record<string, number>>((acc, row) => {
  acc[row.classification] = (acc[row.classification] || 0) + 1;
  return acc;
}, {});
writeJson('orphan-analysis.json', {
  generated_at: new Date().toISOString(),
  source_reconciliation: 'content/exam-key-evidence/key-reconciliation-2026-12-06.json',
  total: orphanRows.length,
  classification_counts: orphanCounts,
  policy: 'هیچ شناسه‌ای حذف یا وضعیتش بدون تصمیم مالک تغییر داده نشود؛ این گزارش فقط نگاشت شاهد را مستند می‌کند.',
  items: orphanRows,
});

const priorityYears = [1402, 1403, 1404, 1405, 1396, 1397, 1398, 1399, 1400, 1401];
const evidenceDir = join(root, 'content', 'exam-key-evidence');
const evidenceFileNames = readdirSync(evidenceDir).filter((name) => name.endsWith('.json'));
const evidenceTexts = new Map(
  evidenceFileNames.map((name) => [name, readFileSync(join(evidenceDir, name), 'utf8')]),
);

const missingByExam = new Map<string, { examId: string; year: number | null; examLevel: string | null; items: typeof reconciliation.missing }>();
for (const item of reconciliation.missing) {
  const yearFromId = item.questionId.match(/^q\.phd\d{4}\.(\d{4})\./)?.[1];
  const year = yearFromId ? Number(yearFromId) : null;
  const key = item.examId;
  if (!missingByExam.has(key)) missingByExam.set(key, { examId: key, year, examLevel: 'دکتری', items: [] });
  missingByExam.get(key)!.items.push(item);
}
const missingGroups = [...missingByExam.values()]
  .map((group) => {
    const yearFromExam = Number(group.examId.match(/\d{4}/)?.[0] ?? 0);
    const year = group.year ?? (yearFromExam > 0 ? yearFromExam : null);
    const inBank = group.items.filter((item) => bankById.has(item.questionId)).length;
    const mentions = [...evidenceTexts.entries()]
      .filter(([, content]) => content.includes(group.examId))
      .map(([name]) => name)
      .filter((name) => !name.startsWith('owner-decision-packet') && !name.startsWith('key-reconciliation'));
    return {
      examId: group.examId,
      year,
      priorityYear: priorityYears.indexOf(year as number) + 1,
      examLevel: group.examLevel,
      count: group.items.length,
      inBankCount: inBank,
      outcome: [...new Set(group.items.map((item) => item.outcome))],
      questionNumbers: group.items.map((item) => item.questionNumber).sort((a, b) => a - b),
      questionIds: group.items.map((item) => item.questionId),
      evidenceFilesMentioningExamId: mentions,
      action: 'جست‌وجوی پاسخ‌نامه یا جدول کلید رسمی همین دفترچه؛ تا آن زمان وضعیت missing بدون کلید حدسی حفظ شود.',
    };
  })
  .sort((a, b) => (a.priorityYear || 99) - (b.priorityYear || 99) || (a.year ?? 0) - (b.year ?? 0));

writeJson('missing-phd-keys-plan.json', {
  generated_at: new Date().toISOString(),
  total: reconciliation.missing.length,
  missingInBank: reconciliation.missing.filter((item) => bankById.has(item.questionId)).length,
  priority_order_years: priorityYears,
  note: 'برای سال‌های ۱۴۰۲ تا ۱۴۰۵ هر سال ۷۰ مورد و برای سال‌های ۱۳۹۶ تا ۱۴۰۱ هر سال ۸۰ مورد است. هیچ کلیدی حدس زده نشده است.',
  groups: missingGroups,
});

const rejectedIds = packet.groups.group_t.rejected_english_ocr.ids;
const ocrCache = new Map<number, string | null>();
const ocrForYear = (year: number): string | null => {
  if (!ocrCache.has(year)) {
    ocrCache.set(year, docxText(join(root, 'docs', 'exam-ocr', '1142', `1142-${year}.docx`)));
  }
  return ocrCache.get(year) ?? null;
};
const round = (value: number): number => Math.round(value * 1000) / 1000;

const rejectedRows = rejectedIds.map((id) => {
  const question = bankById.get(id);
  if (!question) {
    return {
      id,
      inBank: false,
      year: null,
      classification: 'not_in_bank',
      wordRatio: 0,
      optionHits: 0,
      suggestedAction: 'شناسه در بانک نیست؛ نیازمند بازبینی مالک.',
    };
  }
  const ocr = ocrForYear(question.examYear as number);
  const result = corroborates({ text: question.text, options: question.options }, ocr);
  const hay = ocr ? latinKey(ocr) : '';
  const words = tokensLatin(question.text);
  const missingWords = words.filter((word) => !hay.includes(word));
  const missingOptions = question.options.filter((option) => {
    const key = latinKey(option);
    return key.length > 2 && !hay.includes(key);
  });
  let classification: string;
  let suggestedAction: string;
  if (!ocr) {
    classification = 'ocr_year_missing';
    suggestedAction = 'تهیهٔ OCR دفترچهٔ همین سال پیش از مقابلهٔ دوباره.';
  } else if (result.wordRatio >= 0.8 && result.optionHits === 0) {
    classification = 'stem_confirmed_no_options';
    suggestedAction = 'گزینه‌های OCR یا ترتیب گزینه‌ها در دفترچه بازبینی شود؛ متن سؤال تأیید شده است.';
  } else if (result.wordRatio >= 0.8 && result.optionHits < 3) {
    classification = 'stem_confirmed_options_partial';
    suggestedAction = 'گزینه‌های ناسازگار با تصویر دفترچه مقابله و در صورت لزوم اصلاح شوند.';
  } else if (result.wordRatio < 0.8 && result.optionHits >= 3) {
    classification = 'options_confirmed_stem_partial';
    suggestedAction = 'بخش صورت سؤال در OCR بریده یا مخدوش است؛ با تصویر دفترچه بازبینی شود.';
  } else if (result.wordRatio >= 0.5 || result.optionHits >= 1) {
    classification = 'partial_match_needs_manual_review';
    suggestedAction = 'ناسازگاری نسبی؛ با تصویر دفترچه در صف بازبینی دستی قرار گیرد.';
  } else {
    classification = 'absent_from_ocr';
    suggestedAction = 'احتمال ناقص بودن OCR یا اختلاف متن مبدأ؛ صفحهٔ دفترچه بررسی یا مورد قرنطینه شود.';
  }
  return {
    id,
    inBank: true,
    year: question.examYear,
    courseSectionId: question.courseSectionId,
    bookletQuestionNumber: question.bookletQuestionNumber,
    classification,
    ocrPresent: Boolean(ocr),
    wordRatio: round(result.wordRatio),
    optionHits: result.optionHits,
    totalWords: words.length,
    missingWordCount: missingWords.length,
    missingWordSample: missingWords.slice(0, 5),
    missingOptionCount: missingOptions.length,
    textSample: question.text.slice(0, 120),
    suggestedAction,
  };
});

const rejectedCounts = rejectedRows.reduce<Record<string, number>>((acc, row) => {
  acc[row.classification] = (acc[row.classification] || 0) + 1;
  return acc;
}, {});
const rejectedByYear = rejectedRows.reduce<Record<string, number>>((acc, row) => {
  const key = row.year === null ? 'unknown' : String(row.year);
  acc[key] = (acc[key] || 0) + 1;
  return acc;
}, {});

const yearsWithoutOcr = packet.groups.group_t.years_without_ocr.map((year) => {
  const numericYear = Number(year);
  const englishQuestions = questions.filter((q) => q.examYear === numericYear && q.courseSectionId === 'english');
  return {
    year: numericYear,
    englishQuestionCount: englishQuestions.length,
    ocrFileExists: existsSync(join(root, 'docs', 'exam-ocr', '1142', `1142-${numericYear}.docx`)),
    action: 'تهیهٔ دفترچهٔ رسمی و اجرای پایپ‌لاین OCR؛ سپس اجرای مقابلهٔ دوباره.',
  };
});

writeJson('ocr-english-rejected-analysis.json', {
  generated_at: new Date().toISOString(),
  source_packet: 'content/exam-key-evidence/owner-decision-packet-20261224.json',
  checked: packet.groups.group_t.rejected_english_ocr.checked,
  confirmed: packet.groups.group_t.rejected_english_ocr.confirmed,
  rejected: rejectedRows.length,
  classification_counts: rejectedCounts,
  by_year: rejectedByYear,
  years_without_ocr: yearsWithoutOcr,
  policy: 'این گزارش فقط دسته‌بندی تشخیصی است؛ هیچ متن سؤال یا گزینه‌ای را خودکار تغییر نمی‌دهد.',
  items: rejectedRows,
});

writeJson('pre-audio-gap-summary.json', {
  generated_at: new Date().toISOString(),
  disputed_in_reconciliation: {
    total: reconciliation.disputed.length,
    outcomes: reconciliation.disputed.reduce<Record<string, number>>((acc, item) => {
      acc[item.outcome] = (acc[item.outcome] || 0) + 1;
      return acc;
    }, {}),
  },
  group_p: {
    orphans: orphanRows.length,
    orphanClassifications: orphanCounts,
    missingPhdKeys: reconciliation.missing.length,
    missingGroups: missingGroups.length,
  },
  group_t: {
    rejectedEnglish: rejectedRows.length,
    rejectedClassifications: rejectedCounts,
    yearsWithoutOcr: yearsWithoutOcr,
  },
  owner_gates_unchanged: [
    'group_p: pending_owner_decision',
    'group_t: pending_owner_decision',
    'group_rights: pending_owner_decision',
    'group_phase4_audio: deferred_by_owner',
  ],
});

console.log(`OK pre-audio gaps: orphans ${orphanRows.length} ${JSON.stringify(orphanCounts)}; missing ${reconciliation.missing.length} در ${missingGroups.length} گروه; rejected English ${rejectedRows.length} ${JSON.stringify(rejectedCounts)}`);
console.log(`outputs written to ${outDir}`);
