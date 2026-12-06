#!/usr/bin/env node
// تولید docs/status/METRICS_FA.md از دادهٔ واقعی مخزن.
//   node scripts/qa/collect-metrics.mjs --write   # نوشتن سند
//   node scripts/qa/collect-metrics.mjs --check   # مقایسه بدون نوشتن (CI)
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const outPath = join(root, 'docs', 'status', 'METRICS_FA.md');
const mode = process.argv.includes('--write') ? 'write' : process.argv.includes('--check') ? 'check' : 'print';

async function readJson(path) {
  return JSON.parse(await readFile(path, 'utf8'));
}

async function countFiles(dir, predicate) {
  let count = 0;
  async function walk(current) {
    let entries;
    try { entries = await readdir(current, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const full = join(current, e.name);
      if (e.isDirectory()) await walk(full);
      else if (predicate(full)) count++;
    }
  }
  await walk(dir);
  return count;
}

const registry = await readJson(join(root, 'apps', 'worker', 'src', 'data', 'canonical-question-registry.json'));
const records = registry.records ?? [];
const byLevel = { master: 0, doctorate: 0, authored: 0 };
for (const r of records) {
  if (r.examLevel === 'master') byLevel.master++;
  else if (r.examLevel === 'doctorate') byLevel.doctorate++;
  else byLevel.authored++;
}

const migrationDir = join(root, 'supabase', 'migrations');
const migrations = existsSync(migrationDir)
  ? (await readdir(migrationDir)).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort()
  : [];

const testFileCount = await countFiles(join(root, 'src', 'tests'), (p) => /\.test\.tsx?$/.test(p))
  + await countFiles(join(root, 'apps'), (p) => /\.test\.tsx?$/.test(p) && /tests/.test(p))
  + await countFiles(join(root, 'packages'), (p) => /\.test\.tsx?$/.test(p) && /tests/.test(p));

/**
 * Key-debt metrics are MEASURED, never asserted.
 *
 * The previous version hard-coded `open: 0`; the document therefore claimed zero open
 * debt while hundreds of baseline ids had no server key. The value is now derived by
 * comparing the baseline list with the keys actually present in the server key files.
 */
let keyDebt = { baseline: 'n/a', open: 'n/a', resolved: 'n/a' };
try {
  const baseline = await readJson(join(root, 'content', 'exam-key-evidence', 'key-debt-baseline.json'));
  const baselineIds = Object.values(baseline.missingServerKeys ?? {}).flat();
  const dataDir = join(root, 'apps', 'worker', 'src', 'data');
  const keyIds = new Set();
  if (existsSync(dataDir)) {
    for (const name of await readdir(dataDir)) {
      if (!/^exam-.*\.json$/.test(name)) continue;
      const file = await readJson(join(dataDir, name));
      for (const id of Object.keys(file.keys ?? {})) keyIds.add(id);
    }
  }
  const open = baselineIds.filter((id) => !keyIds.has(id)).length;
  keyDebt = {
    baseline: baselineIds.length,
    open,
    resolved: baselineIds.length - open,
  };
} catch { /* ignore */ }

const today = 'متریک زندهٔ مخزن (بدون timestamp برای مقایسهٔ پایدار CI)';
/** Persian digits, per docs/AGENTS.md: Persian prose uses ۰-۹ even when generated. */
const fa = (value) => String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
const lines = [
  '# متریک‌های زندهٔ پروژه AEL',
  '',
  '> این سند خودکار تولید می‌شود. با `npm run metrics:write` بازتولید و با `npm run metrics:check` در CI مقایسه می‌شود.',
  '> ' + today,
  '',
  '## منبع حقیقت',
  '',
  '- **رجیستری canonical:** `apps/worker/src/data/canonical-question-registry.json`',
  '- **مهاجرت‌ها:** `supabase/migrations/`',
  '- **تست‌ها:** شمار فایل‌های `*.test.ts`/`*.test.tsx` در `src/tests`، `apps/*/tests`، `packages/*/tests`',
  '- **بدهی کلید:** `content/exam-key-evidence/key-debt-baseline.json` + خروجی `npm run audit:exam-bank`',
  '',
  '## اعداد',
  '',
  '| متریک | مقدار | تعریف |',
  '|---|---:|---|',
  `| سؤال ارشد (master) | ${fa(byLevel.master)} | رکورد با examLevel=master در رجیستری |`,
  `| سؤال دکتری (doctorate) | ${fa(byLevel.doctorate)} | رکورد با examLevel=doctorate در رجیستری |`,
  `| رکورد تألیفی | ${fa(byLevel.authored)} | رکورد بدون examLevel |`,
  `| کل رجیستری | ${fa(records.length)} | مجموع سه ردیف بالا |`,
  `| مهاجرت‌ها | ${fa(migrations.length)} | فایل‌های SQL با الگوی ۴ رقم + زیرخط؛ آخرین: ${migrations[migrations.length - 1] ?? '—'} |`,
  `| فایل‌های تست | ${fa(testFileCount)} | شمار فایل‌های تست، نه تعداد assertionها |`,
  `| بدهی کلید مبنا | ${fa(keyDebt.baseline)} | شمار شناسه‌های ثبت‌شده در \`key-debt-baseline.json\` |`,
  `| بدهی کلید باز | ${fa(keyDebt.open)} | شناسه‌های مبنا که هنوز هیچ کلیدی در فایل‌های سرور ندارند |`,
  `| بدهی کلید حل‌شده | ${fa(keyDebt.resolved)} | شناسه‌های مبنا که اکنون کلید دارند |`,
  '',
  '## پوشش ارشد (ارشد ۱۱۴۲)',
  '',
  'عدد دقیق پوشش در هر اجرا از `npm run audit:exam-bank` گرفته می‌شود (بخش «پوشش ارشد»).',
  'بانک اجرایی و رجیستری canonical تعریف‌های متفاوتی دارند و هر دو گزارش می‌شوند.',
  '',
];
const output = lines.join('\n');

if (mode === 'print') {
  process.stdout.write(output);
} else if (mode === 'write') {
  await writeFile(outPath, output + '\n', 'utf8');
  console.log(`wrote ${outPath}`);
} else {
  let current = '';
  try { current = await readFile(outPath, 'utf8'); } catch { /* missing */ }
  if (current.trim() !== (output + '\n').trim()) {
    console.error('METRICS_DRIFT: docs/status/METRICS_FA.md is out of date. Run `npm run metrics:write`.');
    process.exit(1);
  }
  console.log('metrics:check passed');
}
