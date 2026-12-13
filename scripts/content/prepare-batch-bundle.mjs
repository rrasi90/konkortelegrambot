#!/usr/bin/env node
/**
 * ساخت فایل ورودی کوچک `bundle.json` برای یک دستهٔ توضیح‌نگاری.
 *
 * هدف: نویسنده و بازبین دیگر مجبور نباشند فایل‌های بزرگ بانک (~13MB) و رجیستری
 * کلید سرور را هر بار اسکن کنند یا برای هر سؤال از صفر دنبال لینک‌های تکراری بگردند.
 *
 * اجرا:
 *   node scripts/content/prepare-batch-bundle.mjs --subject public_finance --batch public_finance-07 --out content/explanations/exp-2026-12-12-public-finance-07
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function getArg(name) {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : null;
}

const subject = getArg('--subject');
const batchName = getArg('--batch');
const outDirArg = getArg('--out');

if (!subject || !batchName || !outDirArg) {
  console.error('Usage: node scripts/content/prepare-batch-bundle.mjs --subject <subject> --batch <batch> --out <dir>');
  process.exit(1);
}

const outDir = join(root, outDirArg);
const queue = JSON.parse(readFileSync(join(root, 'content/audit/explanation-work-queue.json'), 'utf8'));
const subjectBatches = queue.phase3_batches_by_subject?.[subject];
if (!Array.isArray(subjectBatches)) {
  console.error(`Subject not found in queue: ${subject}`);
  process.exit(1);
}
const batchSpec = subjectBatches.find((b) => b.batch === batchName);
if (!batchSpec) {
  console.error(`Batch not found: ${batchName}`);
  process.exit(1);
}

// خواندن بانک‌ها (یک‌بار)
const bankById = new Map();
for (const rel of [
  'content/questions/bank-official_traced_arshad.json',
  'content/questions/bank-official_traced_phd.json',
]) {
  const doc = JSON.parse(readFileSync(join(root, rel), 'utf8'));
  for (const row of doc.questions ?? []) bankById.set(row.id, { file: rel, row });
}

// خواندن کلید سرور
const serverKeysSrc = readFileSync(join(root, 'apps/worker/src/data/client-bank-keys.server.ts'), 'utf8');
const serverKeyById = new Map();
for (const m of serverKeysSrc.matchAll(/\{ id: "([^"]+)", bank: "[^"]+", correctOption: (\d+)/g)) {
  serverKeyById.set(m[1], Number(m[2]));
}

// جمع‌آوری مخزن لینک‌های تأییدشدهٔ قبلی همین درس (از review.json + draft.jsonl)
const expRoot = join(root, 'content/explanations');
const subjectPrefixMap = {
  public_finance: 'public-finance',
  management_theories: 'mgmt-theory',
  math_stats: 'math-stats',
  islamic: 'islamic',
  english: 'english',
  marketing: 'marketing',
  entrepreneurship: 'entrepreneurship',
  investment_risk: 'investment_risk',
  accounting: 'accounting',
};
const dirNeedle = subjectPrefixMap[subject] ?? subject;
const refMap = new Map();

for (const entry of readdirSync(expRoot, { withFileTypes: true })) {
  if (!entry.isDirectory() || !entry.name.includes(dirNeedle)) continue;
  const dir = join(expRoot, entry.name);
  const draftPath = join(dir, 'draft.jsonl');
  const reviewPath = join(dir, 'review.json');
  const openedSet = new Set();
  if (existsSync(reviewPath)) {
    try {
      const rev = JSON.parse(readFileSync(reviewPath, 'utf8'));
      const list = Array.isArray(rev) ? rev : (rev.items ?? rev.reviews ?? []);
      for (const r of list) {
        if (String(r.verdict ?? '').toLowerCase() !== 'accept') continue;
        for (const s of r.checkedSources ?? []) {
          if (s?.url && s.opened !== false) openedSet.add(s.url);
        }
      }
    } catch { /* ignore malformed review */ }
  }
  if (!existsSync(draftPath)) continue;
  for (const line of readFileSync(draftPath, 'utf8').split(/\r?\n/)) {
    const t = line.trim();
    if (!t) continue;
    try {
      const row = JSON.parse(t);
      if (row.verified !== true) continue;
      for (const ref of row.sourceRefs ?? []) {
        const url = typeof ref === 'string' ? ref : ref?.url;
        if (!url || !/^https?:\/\//i.test(url)) continue;
        if (openedSet.size > 0 && !openedSet.has(url)) continue;
        if (!refMap.has(url)) {
          refMap.set(url, {
            url,
            sampleTopic: String(row.parts?.concept ?? '').slice(0, 110),
            usedCount: 0,
          });
        }
        refMap.get(url).usedCount += 1;
      }
    } catch { /* ignore */ }
  }
}

const referencePool = [...refMap.values()]
  .sort((a, b) => b.usedCount - a.usedCount)
  .slice(0, 25);

const items = batchSpec.ids.map((id) => {
  const hit = bankById.get(id);
  const row = hit?.row;
  const bankKey = typeof row?.correctOption === 'number' ? row.correctOption : null;
  const serverKey = serverKeyById.has(id) ? serverKeyById.get(id) : null;
  const authoritativeKey = bankKey ?? serverKey;
  return {
    id,
    bankFile: hit?.file ?? null,
    examYear: row?.examYear ?? null,
    bookletQuestionNumber: row?.bookletQuestionNumber ?? null,
    questionText: row?.questionText ?? '',
    passage: row?.passage ?? row?.readingPassage ?? null,
    options: row?.options ?? [],
    bankCorrectOption: bankKey,
    serverCorrectOption: serverKey,
    authoritativeOption1Based: authoritativeKey !== null ? authoritativeKey + 1 : null,
    keyMatch: bankKey === null || serverKey === null ? true : bankKey === serverKey,
    verificationStatus: row?.verificationStatus ?? null,
    sourceReference: row?.sourceReference ?? '',
  };
});

mkdirSync(outDir, { recursive: true });
const bundle = {
  batchId: basename(outDir),
  subject,
  queueBatch: batchName,
  count: items.length,
  items,
  referencePool,
};

const outPath = join(outDir, 'bundle.json');
writeFileSync(outPath, JSON.stringify(bundle, null, 2) + '\n', 'utf8');
const kb = (Buffer.byteLength(JSON.stringify(bundle)) / 1024).toFixed(1);
console.log(`Wrote ${outPath} (${items.length} items, ${referencePool.length} verified refs, ${kb} KB)`);
