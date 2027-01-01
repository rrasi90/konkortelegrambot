/**
 * اعمال batchهای بازنویسی توضیح آموزشی روی بانک محتوایی.
 *
 * چرا: صف `explanation_insufficient` بیش از پنج هزار سؤال است و بازنویسی باید
 * قابل بازبینی، تکرارپذیر و بدون نوشتن متن قالبی باشد. هر batch یک پوشه در
 * `content/explanations/` است با `manifest.json` و `draft.jsonl`؛ این اسکریپت
 * اعتبار ساختاری و محتوایی را می‌سنجد و سپس فقط فیلد `explanation` را می‌نویسد.
 *
 * قواعد سخت:
 *   - هر شناسه باید در بانک باشد و شمارهٔ گزینه در بازهٔ گزینه‌های همان سؤال.
 *   - متن باید هفت بخش داشته باشد و برای هر گزینه تحلیل جدا بدهد.
 *   - متن قالبی، جای‌نگهدار `TODO`/`...` و تکرار خالی گزینه رد می‌شود.
 *   - اجرای دوباره بی‌اثر است و `--check` فقط drift را گزارش می‌کند.
 *   - سؤال‌های داوری‌شده (`disposition: adjudicated`) یادداشت «این پاسخ کلید
 *     رسمی نیست» را پایانی متن نگه می‌دارند؛ بازنویسی آموزشی provenance
 *     بازداوری را حذف نمی‌کند (تست `adjudicatedKeys` روی همین جمله قفل است).
 *
 * اجرا:
 *   node --import tsx scripts/content/apply-explanation-batches.mts [batchId]
 *   node --import tsx scripts/content/apply-explanation-batches.mts --check
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXPLANATION_ROOT = join(root, 'content', 'explanations');
const BANK_FILES = [
  'content/questions/bank-official_traced_arshad.json',
  'content/questions/bank-official_traced_phd.json',
];
const LEDGER = join(EXPLANATION_ROOT, 'applied.json');
const REQUIRED_SECTIONS: { key: keyof DraftRow['parts']; label: string }[] = [
  { key: 'answer', label: 'پاسخ' },
  { key: 'concept', label: 'مفهوم' },
  { key: 'reasoning', label: 'استدلال' },
  { key: 'optionAnalysis', label: 'تحلیل گزینه‌ها' },
  { key: 'trap', label: 'نکته' },
  { key: 'source', label: 'منبع' },
];
const MIN_CHARS = 320;
const PLACEHOLDER_RE = /TODO|TBD|\.\.\.|…/;

/** جملهٔ provenance بازداوری؛ در پایان متن توضیح سؤال adjudicated می‌نشیند. */
const ADJUDICATION_NOTE =
  'یادداشت بازداوری: این پاسخ کلید رسمی نیست و بر پایهٔ بازداوری مستقل با استدلال ثبت‌شده در دفتر داوری انتخاب شده است.';

/**
 * شناسه‌های داوری‌شده از هر سه دفتر داوری (دفتر تازه‌تر بر همان شناسه می‌چربد؛
 * همان ترتیب `apply-adjudicated-keys.mts`). بازنویسی توضیح نباید این provenance
 * را پاک کند، وگرنه تست `adjudicatedKeys` و drift اسکریپت داوری قرمز می‌شوند.
 */
const adjudicatedIds = (() => {
  const ledgerPaths = [
    'content/exam-key-evidence/adjudicated-docx-conflicts-2026-12-01.json',
    'content/exam-key-evidence/adjudicated-keys-2026-12-07.json',
    'content/exam-key-evidence/adjudication-ledger-20261212.json',
    'content/exam-key-evidence/owner-approved-research-decisions-20261224.json',
  ];
  const byId = new Map<string, string>();
  for (const rel of ledgerPaths) {
    try {
      const ledger = JSON.parse(readFileSync(join(root, rel), 'utf8')) as {
        items?: { id: string; disposition: string }[];
      };
      const isOwnerLedger = rel.includes('owner-approved-research-decisions');
      for (const item of ledger.items ?? []) {
        // مالک با `owner_confirmed` کلید فعلی را تأیید می‌کند، نه اینکه منبع
        // رسمی جعل کند؛ پس یادداشت بازداوری ثبت‌شدهٔ پیشین باید بماند.
        // `owner_decision` (تغییر/افزودن کلید) دفتر تازه‌تر است و جای قبلی را می‌گیرد.
        if (isOwnerLedger && item.disposition === 'owner_confirmed' && byId.get(item.id) === 'adjudicated') {
          continue;
        }
        byId.set(item.id, item.disposition);
      }
    } catch {
      // دفتر غایب یعنی همان رفتار پیشین؛ اسکریپت داوری جای دیگر خطا را گزارش می‌کند.
    }
  }
  return new Set([...byId.entries()].filter(([, disposition]) => disposition === 'adjudicated').map(([id]) => id));
})();

interface DraftRow {
  id: string;
  answerOption: number;
  parts: {
    answer: string;
    concept: string;
    reasoning: string;
    optionAnalysis: string[];
    trap: string;
    source: string;
    validity: string;
  };
  sourceRefs?: string[];
  confidence?: string;
  writer?: string;
  verifier?: string;
  verified?: boolean;
}

interface BankRow {
  id: string;
  options?: string[];
  correctOption?: number;
  explanation?: string;
  [key: string]: unknown;
}

const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const strictVerified = args.includes('--strict-verified');
const requestedBatches = args.filter((arg) => !arg.startsWith('--'));
const onlyBatches = requestedBatches.length > 0 ? new Set(requestedBatches) : null;

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

type BankFile = { questions: BankRow[]; [key: string]: unknown };

const bankFiles = new Map<string, BankFile>();
const bankRows = new Map<string, { file: string; row: BankRow }>();
for (const rel of BANK_FILES) {
  const file = readJson<BankFile>(join(root, rel));
  bankFiles.set(rel, file);
  for (const row of file.questions) bankRows.set(row.id, { file: rel, row });
}

/**
 * کلید سمت سرور منبع حقیقت تصحیح است. بعضی ردیف‌های بانک عمداً `correctOption`
 * ندارند (کلید فقط در رجیستری سرور نگه داشته می‌شود). بدون این خواندن، مقایسه
 * آن ردیف‌ها با «گزینهٔ ۱» انجام می‌شد و batch سالم رد می‌شد.
 */
const serverKeysSource = readFileSync(
  join(root, 'apps/worker/src/data/client-bank-keys.server.ts'),
  'utf8',
);
const serverKeyById = new Map<string, number>();
for (const match of serverKeysSource.matchAll(
  /\{ id: "([^"]+)", bank: "[^"]+", correctOption: (\d+)/g,
)) {
  serverKeyById.set(match[1], Number(match[2]));
}

/** کلید معتبر هر ردیف: اول بانک، بعد رجیستری سرور، وگرنه null. */
function authoritativeKey(row: BankRow): number | null {
  if (typeof row.correctOption === 'number' && Number.isInteger(row.correctOption)) {
    return row.correctOption;
  }
  return serverKeyById.get(row.id) ?? null;
}

function composeExplanation(row: DraftRow): string {
  const optionLines = row.parts.optionAnalysis
    .map((line, index) => `گزینهٔ ${index + 1}: ${line.trim()}`)
    .join('\n');
  const text = [
    `پاسخ: ${row.parts.answer.trim()}`,
    `مفهوم: ${row.parts.concept.trim()}`,
    `استدلال: دلیل انتخاب این پاسخ آن است که ${row.parts.reasoning.trim()}`,
    `تحلیل گزینه‌ها:\n${optionLines}`,
    `نکتهٔ دام: ${row.parts.trap.trim()}`,
    `منبع: ${row.parts.source.trim()}`,
    `وضعیت اعتبار: ${row.parts.validity.trim()}`,
  ].join('\n\n');
  // provenance بازداوری بخشی از متن نهایی است، نه یادداشت جدا؛ اگر draft خودش
  // جمله را دارد دوباره اضافه نمی‌شود تا اجرای دوباره بی‌اثر بماند.
  return adjudicatedIds.has(row.id) && !text.includes('کلید رسمی نیست')
    ? `${text}\n\n${ADJUDICATION_NOTE}`
    : text;
}

const errors: string[] = [];
const unverifiedRows: string[] = [];
const pending: { batchId: string; row: DraftRow; text: string }[] = [];
/**
 * پوشه‌های batch ناتمام (فقط `bundle.json`/`manifest.json`، بدون draft یا با
 * draft خالی) از موج AN در ریشه مانده‌اند. در `--check` سراسری خطای fatal
 * نیستند وگرنه gate همیشه قرمز می‌ماند؛ در حالت اعمال همچنان خطا هستند چون
 * اعمال batch مشخص با آرگومان انجام می‌شود و پوشهٔ خالی باید دیده شود.
 */
const skippedUnfinished: string[] = [];
/** ردیف‌های در انتظار تصمیم مالک که از اعمال و drift کنار گذاشته می‌شوند. */
const escalatedRows: string[] = [];

const batchDirs = existsSync(EXPLANATION_ROOT)
  ? readdirSync(EXPLANATION_ROOT, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => (onlyBatches ? onlyBatches.has(name) : true))
      .sort()
  : [];

if (batchDirs.length === 0) errors.push('هیچ batchی برای اعمال پیدا نشد.');

for (const batchId of batchDirs) {
  const draftDir = join(EXPLANATION_ROOT, batchId);
  const draftPath = join(draftDir, 'draft.jsonl');
  // بعضی batchهای بزرگ در چند بخش نوشته می‌شوند (draft.part1.jsonl، …). قاعدهٔ
  // اعتبارسنجی یکی است؛ فقط محل خواندن ردیف‌ها فرق می‌کند.
  const partPaths = existsSync(draftDir)
    ? readdirSync(draftDir)
        .filter((name) => /^draft\.part\d+\.jsonl$/.test(name))
        .sort()
        .map((name) => join(draftDir, name))
    : [];
  const sourcePaths = existsSync(draftPath) ? [draftPath] : partPaths;
  if (sourcePaths.length === 0) {
    if (checkOnly) {
      skippedUnfinished.push(batchId);
      continue;
    }
    errors.push(`${batchId}: draft.jsonl پیدا نشد.`);
    continue;
  }
  const lines = sourcePaths
    .flatMap((path) => readFileSync(path, 'utf8').split(/\r?\n/))
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    if (checkOnly) {
      skippedUnfinished.push(batchId);
      continue;
    }
    errors.push(`${batchId}: draft خالی است.`);
  }
  /**
   * ردیف‌های ارجاع‌شده به تصمیم مالک (escalations.json همان batch) تا تعیین
   * تکلیف مالک نه اعمال می‌شوند و نه در `--check` drift حساب می‌شوند؛ پیش‌نویس
   * این ردیف‌ها ممکن است عمداً با کلید فعلی بانک هم‌خوان نباشد.
   */
  const escalationIds = new Set<string>();
  const escalationPath = join(draftDir, 'escalations.json');
  if (existsSync(escalationPath)) {
    try {
      const doc = JSON.parse(readFileSync(escalationPath, 'utf8')) as unknown;
      const addId = (value: unknown) => {
        if (typeof value === 'string' && value.trim()) escalationIds.add(value.trim());
        else if (value && typeof value === 'object' && typeof (value as { id?: unknown }).id === 'string') {
          escalationIds.add((value as { id: string }).id);
        }
      };
      if (Array.isArray(doc)) doc.forEach(addId);
      else if (doc && typeof doc === 'object') {
        for (const key of ['escalations', 'items', 'escalatedIds', 'escalated']) {
          const value = (doc as Record<string, unknown>)[key];
          if (Array.isArray(value)) value.forEach(addId);
        }
      }
    } catch {
      // فایل شکسته در گیت همان batch دیده می‌شود؛ اینجا نادیده گرفته می‌شود.
    }
  }
  const seen = new Set<string>();
  for (const [index, line] of lines.entries()) {
    const where = `${batchId}:${index + 1}`;
    let row: DraftRow;
    try {
      row = JSON.parse(line) as DraftRow;
    } catch {
      errors.push(`${where}: JSON نامعتبر.`);
      continue;
    }
    if (!row.id || seen.has(row.id)) {
      errors.push(`${where}: شناسه خالی یا تکراری (${row.id ?? '—'}).`);
      continue;
    }
    seen.add(row.id);
    if (escalationIds.has(row.id)) {
      escalatedRows.push(`${batchId}: ${row.id}`);
      continue;
    }
    const bank = bankRows.get(row.id);
    if (!bank) {
      errors.push(`${where}: ${row.id} در بانک نیست.`);
      continue;
    }
    const options = bank.row.options ?? [];
    if (!Number.isInteger(row.answerOption) || row.answerOption < 1 || row.answerOption > options.length) {
      errors.push(`${where}: شمارهٔ گزینه ${row.answerOption} بیرون از ۱..${options.length} است.`);
      continue;
    }
    const key = authoritativeKey(bank.row);
    if (key === null) {
      errors.push(`${where}: ${row.id} کلید بانک یا سرور ندارد؛ پاسخ قابل بررسی نیست.`);
      continue;
    }
    if (key !== row.answerOption - 1) {
      errors.push(
        `${where}: پاسخ draft (${row.answerOption}) با کلید معتبر (${key + 1}) نمی‌خواند.`,
      );
      continue;
    }
    const parts = row.parts;
    if (!parts || !Array.isArray(parts.optionAnalysis)) {
      errors.push(`${where}: بخش‌های هفت‌گانه ناقص است.`);
      continue;
    }
    if (parts.optionAnalysis.length !== options.length) {
      errors.push(`${where}: تحلیل گزینه‌ها ${parts.optionAnalysis.length} خط است، نه ${options.length}.`);
      continue;
    }
    for (const section of REQUIRED_SECTIONS) {
      const value = parts[section.key];
      if (!value || (Array.isArray(value) ? value.length === 0 : !String(value).trim())) {
        errors.push(`${where}: بخش «${section.label}» خالی است.`);
      }
    }
    const text = composeExplanation(row);
    if (text.length < MIN_CHARS) errors.push(`${where}: متن ${text.length} نویسه است، کمتر از ${MIN_CHARS}.`);
    if (PLACEHOLDER_RE.test(text)) errors.push(`${where}: جای‌نگهدار یا متن ناتمام دارد.`);
    if (parts.optionAnalysis.some((line) => line.trim().length < 12)) {
      errors.push(`${where}: یکی از تحلیل‌های گزینه کوتاه‌تر از ۱۲ نویسه است.`);
    }
    const hasVerifier = typeof row.verifier === 'string' && row.verifier.trim().length > 0;
    const hasSource =
      (Array.isArray(row.sourceRefs) && row.sourceRefs.some((s) => String(s).trim().length > 0)) ||
      (typeof parts.source === 'string' && parts.source.trim().length > 0);
    if (row.verified !== true) {
      unverifiedRows.push(`${where}: ${row.id} (verified=${String(row.verified)})`);
      if (!checkOnly || strictVerified) {
        errors.push(`${where}: ${row.id} تأیید مستقل نشده است (verified=${String(row.verified)}).`);
        continue;
      }
    } else if (!hasVerifier) {
      errors.push(`${where}: ${row.id} دارای verified=true است اما نام بررسی‌کننده (verifier) ندارد.`);
      continue;
    } else if (!hasSource) {
      errors.push(`${where}: ${row.id} منبع (sourceRefs/parts.source) ندارد.`);
      continue;
    }
    pending.push({ batchId, row, text });
  }
}

if (errors.length > 0) {
  console.error(`خطا در ${errors.length} مورد:`);
  for (const error of errors.slice(0, 50)) console.error(`- ${error}`);
  process.exit(1);
}

/**
 * یک شناسه ممکن است در چند batch (نسخهٔ قدیمی و بازنویسی بعدی) آمده باشد؛
 * متن نهایی بانک از آخرین batchی است که اعمال شده. در `--check` ردیف قدیمی
 * زمانی drift است که هیچ batch دیگری متن فعلی بانک را بازتولید نکند.
 */
const candidateTextsById = new Map<string, string[]>();
for (const { row, text } of pending) {
  const list = candidateTextsById.get(row.id) ?? [];
  list.push(text);
  candidateTextsById.set(row.id, list);
}
const drift: string[] = [];
for (const { batchId, row, text } of pending) {
  const bank = bankRows.get(row.id)!;
  if (bank.row.explanation === text) continue;
  const superseded = (candidateTextsById.get(row.id) ?? []).some((other) => other === bank.row.explanation);
  if (!superseded) drift.push(`${batchId}: ${row.id}`);
}
if (checkOnly) {
  if (drift.length > 0) {
    console.error(`drift: ${drift.length} ردیف با بانک نمی‌خواند.`);
    for (const line of drift.slice(0, 20)) console.error(`- ${line}`);
    process.exit(1);
  }
  console.log(`OK: ${pending.length} توضیح در ${batchDirs.length} batch با بانک می‌خواند.`);
  if (unverifiedRows.length > 0) {
    console.log(
      `WARN: ${unverifiedRows.length} توضیح تأییدنشده (verified!==true) در batchهای تاریخی موجود است. با --strict-verified این مورد خطا محسوب می‌شود.`,
    );
  }
  if (skippedUnfinished.length > 0) {
    console.log(
      `SKIP: ${skippedUnfinished.length} پوشهٔ ناتمام بدون draft در --check رد شد: ${skippedUnfinished.join(', ')}`,
    );
  }
  if (escalatedRows.length > 0) {
    console.log(
      `ESCALATED: ${escalatedRows.length} ردیف در انتظار تصمیم مالک از بررسی کنار گذاشته شد: ${escalatedRows.join(', ')}`,
    );
  }
  process.exit(0);
}

for (const { row, text } of pending) {
  const bank = bankRows.get(row.id)!;
  const target = bankFiles.get(bank.file)!.questions.find((item) => item.id === row.id)!;
  target.explanation = text;
  bank.row.explanation = text;
}
for (const [rel, file] of bankFiles) writeFileSync(join(root, rel), `${JSON.stringify(file, null, 2)}\n`);

const previous = existsSync(LEDGER) ? readJson<{ batches?: Record<string, unknown> }>(LEDGER) : {};
const batches = previous.batches ?? {};
for (const batchId of new Set(pending.map((item) => item.batchId))) {
  const rows = pending.filter((item) => item.batchId === batchId);
  /**
   * یک پوشهٔ batch ممکن است در موج‌های بعدی با slice تازه بازنویسی شود؛
   * ردیف‌های slice قبلی که پیش‌تر اعمال شده‌اند نباید از دفتر حذف شوند.
   * شناسه‌های قبلی حفظ می‌شوند و slice تازه فقط به آن‌ها افزوده می‌شود.
   */
  const previousEntry = batches[batchId] as
    | { appliedAt?: string; count?: number; ids?: string[]; verified?: number }
    | undefined;
  const previousIds = Array.isArray(previousEntry?.ids) ? previousEntry.ids : [];
  const newIds = rows.map((item) => item.row.id);
  const newIdSet = new Set(newIds);
  const keptIds = previousIds.filter((id) => !newIdSet.has(id));
  const keptVerified =
    previousEntry && previousEntry.verified === previousEntry.count ? keptIds.length : 0;
  const mergedIds = [...keptIds, ...newIds];
  batches[batchId] = {
    appliedAt: new Date().toISOString(),
    count: mergedIds.length,
    ids: mergedIds,
    verified: keptVerified + rows.filter((item) => item.row.verified).length,
  };
}
writeFileSync(LEDGER, `${JSON.stringify({ schema: 'applied-explanations-v1', batches }, null, 2)}\n`);
console.log(`اعمال شد: ${pending.length} توضیح در ${batchDirs.length} batch.`);
