/**
 * همگام‌سازی کلید سؤال‌های واردشده از متن دفترچه با رجیستری سمت سرور.
 *
 * چرا جدا از مولد اصلی: `scripts/generate-answer-key-registry.mts` کل فایل را
 * بازنویسی می‌کند و توضیح‌های دست‌نویس داخل رجیستری را حذف می‌کند. این اسکریپت
 * فقط مدخل‌های تازه را پیش از `];` اضافه می‌کند، مدخل یتیمی که سؤالش از بانک
 * حذف شده را برمی‌دارد و manifest را به‌روزرسانی می‌کند. اجرای دوباره بی‌اثر است.
 *
 * اجرا: node --import tsx scripts/add-exam-archive-keys.mts
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const registryPath = join(root, 'apps', 'worker', 'src', 'data', 'client-bank-keys.server.ts');
const manifestPath = join(root, 'apps', 'worker', 'src', 'data', 'client-bank-keys.manifest.json');

interface SidecarEntry {
  correctOption: number;
  examYear: number;
  bookletQuestionNumber: number;
  source: string;
  /** نام بانکی که کلید در رجیستری به آن نسبت داده می‌شود. */
  bank?: string;
  /** توضیح آماده (کلیدهای استنباطی استدلال خودشان را دارند). */
  explanation?: string;
  /** دام طراح از رد گزینه‌ها. */
  trapNote?: string;
}

interface Sidecar {
  keys: Record<string, SidecarEntry>;
}

/** کلیدهای واردشده انگلیسی، فارسی بازبینی‌شده، استنباطی، docx مالک، دکتری docx و
 *  تأییدشدهٔ رسمی؛ ترتیب merge از ضعیف به قوی است: تأیید رسمیِ مستقل بر docx می‌چربد. */
const sidecarPaths = [
  join(root, 'apps', 'worker', 'src', 'data', 'exam-archive-keys.json'),
  join(root, 'apps', 'worker', 'src', 'data', 'exam-persian-keys.json'),
  join(root, 'apps', 'worker', 'src', 'data', 'exam-derived-keys.json'),
  join(root, 'apps', 'worker', 'src', 'data', 'exam-docx-keys.json'),
  join(root, 'apps', 'worker', 'src', 'data', 'exam-phd-docx-keys.json'),
  join(root, 'apps', 'worker', 'src', 'data', 'exam-source-verified-keys.json'),
  join(root, 'apps', 'worker', 'src', 'data', 'exam-confirmed-keys.json'),
];

const merged: Sidecar = { keys: {} };
for (const path of sidecarPaths) {
  if (!existsSync(path)) continue;
  const part = JSON.parse(readFileSync(path, 'utf8')) as Sidecar;
  Object.assign(merged.keys, part.keys);
}
if (Object.keys(merged.keys).length === 0) {
  throw new Error(`هیچ فایل کلیدی پیدا نشد: ${sidecarPaths.join('، ')}`);
}
const sidecar = merged;
const bankOf = (entry: SidecarEntry): string => entry.bank ?? 'examArchiveImported';

const ENTRY = /\{ id: "([^"]+)", bank: "([^"]+)", correctOption: (\d+)/g;
const derived = new Set([
  'examArchiveImported',
  'examArchivePersian',
  'examArchiveDerived',
  'examArchiveConfirmed',
  'examArchiveDocx',
  'examArchivePhdDocx',
  'examArchiveSourceVerified',
]);

const registry = readFileSync(registryPath, 'utf8');

/**
 * کلیدی که سؤالش از بانک حذف شده باید از رجیستری هم برود؛ وگرنه کلید یتیم
 * می‌ماند و شمارش رجیستری با بانک نمی‌خواند. توضیح و دامِ رکوردهای کهنه‌ای که
 * فقط بانکشان عوض شده (مثل انتقال به آرشیو docx) برای استفادهٔ دوباره نگه داشته می‌شود.
 */
const staleIds = new Set<string>();
const staleCurated = new Map<string, { explanation?: string; trapNote?: string }>();
// مدخل‌های بازنشستهٔ سند ورود دکتری: نسخهٔ docx کدآگاه جایگزین‌شان شده و مقدار کلید
// رسمی‌شان به مدخل جدید منتقل شده است؛ رکورد قدیمی از هر بانکی باید برود —
// اما فقط وقتی هنوز در رجیستری هست، تا اجرای دوباره شمارش manifest را نلغزد.
const registryIdsPresent = new Set([...registry.matchAll(ENTRY)].map((match) => match[1]));
const retiredPath = join(root, 'apps', 'worker', 'src', 'data', 'exam-phd-docx-retired.json');
if (existsSync(retiredPath)) {
  const retired = JSON.parse(readFileSync(retiredPath, 'utf8')) as { ids: string[] };
  for (const id of retired.ids) {
    if (registryIdsPresent.has(id)) staleIds.add(id);
  }
}
for (const match of registry.matchAll(ENTRY)) {
  const [, id, bank] = match;
  if (bank === 'security-canary') continue;
  const entry = sidecar.keys[id];
  if (!entry) {
    // نبود کلید سندیکا برای بانک‌های generated یعنی سؤال حذف شده است.
    if (derived.has(bank)) staleIds.add(id);
    continue;
  }
  // کلید سندیکا بر هر رکورد هم‌شناسهٔ بانک دیگر می‌چربد (مثلاً سؤالی که از
  // konkorData به آرشیو docx منتقل شده؛ کلید نسخهٔ قدیم با ترتیب گزینهٔ جدید
  // نمی‌خواند و باید با بانک docx جایگزین شود).
  if (bankOf(entry) !== bank) {
    staleIds.add(id);
    const line = registry.split('\n').find((candidate) => candidate.includes(`id: "${id}"`));
    if (line) {
      const explanation = /explanation: "((?:[^"\\]|\\.)*)"/.exec(line)?.[1];
      const trapNote = /trapNote: "((?:[^"\\]|\\.)*)"/.exec(line)?.[1];
      if (explanation || trapNote) {
        staleCurated.set(id, {
          explanation: explanation ? JSON.parse(`"${explanation}"`) : undefined,
          trapNote: trapNote ? JSON.parse(`"${trapNote}"`) : undefined,
        });
      }
    }
  }
}

const pruned =
  staleIds.size === 0
    ? registry
    : registry
        .split('\n')
        .filter((line) => {
          const hit = /\{ id: "([^"]+)", bank: "([^"]+)", correctOption: \d+/.exec(line);
          // هر رکورد کهنه حذف می‌شود، از هر بانکی؛ سندیکای ادغام‌شده منبع حقیقت است.
          return !(hit && staleIds.has(hit[1]));
        })
        .join('\n');

const existingIds = new Set([...pruned.matchAll(ENTRY)].map((match) => match[1]));

const additions = Object.entries(sidecar.keys)
  .filter(([id]) => !existingIds.has(id))
  .sort(([a], [b]) => (a < b ? -1 : 1));

if (additions.length === 0 && staleIds.size === 0) {
  console.log('EXAM_ARCHIVE_KEYS_UP_TO_DATE');
  process.exit(0);
}

const bankComments: Record<string, string> = {
  examArchiveImported: 'شاهد کلید رسمی واردشده',
  examArchivePersian: 'شاهد کلید رسمی فارسی بازبینی‌شده',
  examArchiveDerived: 'کلید استنباطی بدون پاسخنامه',
  examArchiveConfirmed: 'کلید رسمی تأییدشده با استنتاج مستقل',
  examArchiveDocx: 'کلید فایل Word رسمی مالک و شاهد بازیابی‌شده (توافق یا تک‌منبع)',
  examArchivePhdDocx: 'کلید فایل Word رسمی دکتری مالک یا کلید رسمی منتقل‌شده از مدخل قدیمی هم‌ارز',
  examArchiveSourceVerified: 'کلید برگرفته از پاسخ تشریحی ثالث با ادعای تطبیق با کلید رسمی سنجش',
};

const block = [
  '',
  '  /* ------------------------------------------------------------------',
  '   * سؤال‌هایی که از دفترچه‌های رسمی وارد شده‌اند (`src/data/examArchiveImported.ts`',
  '   * و `src/data/examArchivePersian.ts`). کلید این سؤال‌ها از شاهد کلید رسمی',
  '   * بازیابی‌شده آمده است و متن سؤال هرگز کلید را در بانک کلاینت نگه نمی‌دارد (R-036).',
  '   * این بلوک با scripts/add-exam-archive-keys.mts اضافه شده است.',
  '   * ------------------------------------------------------------------ */',
  ...additions.map(([id, entry]) => {
    // توضیح کوری‌شدهٔ نسخهٔ قبلی همان سؤال حفظ می‌شود؛ سندیکای docx توضیح سفارشی ندارد.
    const curated = staleCurated.get(id);
    const explanation =
      entry.explanation ??
      curated?.explanation ??
      `کلید رسمی بازیابی‌شدهٔ آزمون ارشد ${entry.examYear}، سؤال ${entry.bookletQuestionNumber} (${entry.source}).`;
    const trapNote = entry.trapNote ?? curated?.trapNote ?? '';
    return `  { id: ${JSON.stringify(id)}, bank: ${JSON.stringify(bankOf(entry))}, correctOption: ${entry.correctOption}, explanation: ${JSON.stringify(explanation)}, trapNote: ${JSON.stringify(trapNote)} },`;
  }),
  '',
].join('\n');

const closingIndex = pruned.lastIndexOf('];');
if (closingIndex < 0) throw new Error('انتهای آرایهٔ رجیستری پیدا نشد.');
const updated = `${pruned.slice(0, closingIndex).trimEnd()}\n${block}${pruned.slice(closingIndex)}`;
writeFileSync(registryPath, updated, 'utf8');

const sha = createHash('sha256').update(updated).digest('hex');
if (existsSync(manifestPath)) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
  const perBank = { ...(manifest.perBank as Record<string, number>) };
  if (staleIds.size > 0) {
    for (const match of registry.matchAll(ENTRY)) {
      const [, id, bank] = match;
      if (!staleIds.has(id)) continue;
      perBank[bank] = (perBank[bank] ?? 0) - 1;
    }
  }
  for (const [, entry] of additions) {
    const bank = bankOf(entry);
    perBank[bank] = (perBank[bank] ?? 0) + 1;
  }
  manifest.registrySha256 = sha;
  manifest.totalKeys = (manifest.totalKeys as number) + additions.length - staleIds.size;
  manifest.perBank = perBank;
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
}

console.log(
  `EXAM_ARCHIVE_KEYS_SYNCED +${additions.length} −${staleIds.size} — sha256 ${sha}`,
);
