#!/usr/bin/env node
/**
 * ساخت بستهٔ توضیحات (`bundle.json`) برای یک دستهٔ صف فاز ۳، فقط با ردیف‌های
 * باقی‌ماندهٔ واقعی.
 *
 * چرا لازم است: `prepare-batch-bundle.mjs` همهٔ ۲۵ شناسهٔ دسته را می‌برد و
 * شناسه‌های اعمال‌شده/ارجاع‌شده را کنار نمی‌گذارد. این ابزار همهٔ قالب‌های
 * شناخته‌شدهٔ `escalations.json` را می‌خواند (آرایهٔ خالص، escalations، items،
 * escalatedIds، escalated)، شناسه‌های اعمال‌شده را از `applied.json` کنار
 * می‌گذارد و استخر مراجع را فقط از draftهای تأییدشدهٔ همان درس می‌سازد.
 *
 * اجرا:
 *   node scripts/content/build-explanation-bundle.mjs \
 *     --subject accounting --batch accounting-05 \
 *     --out exp-2026-12-16-accounting-05b --start 0 --end 13
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BANK_FILES = [
  'content/questions/bank-official_traced_arshad.json',
  'content/questions/bank-official_traced_phd.json',
];

function getArg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
}

const subject = getArg('--subject');
const queueBatch = getArg('--batch');
const outArg = getArg('--out');
const start = Number(getArg('--start') ?? 0);
const end = Number(getArg('--end') ?? 13);

if (!subject || !queueBatch || !outArg) {
  console.error(
    'Usage: node scripts/content/build-explanation-bundle.mjs --subject <subject> --batch <queueBatch> --out <batchId> [--start 0] [--end 13]',
  );
  process.exit(1);
}
if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
  console.error('Invalid slice: --start and --end must be integers with 0 <= start < end.');
  process.exit(1);
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const queue = readJson(join(root, 'content/audit/explanation-work-queue.json'));
const applied = readJson(join(root, 'content/explanations/applied.json'));
const appliedSet = new Set();
for (const batch of Object.values(applied.batches ?? {})) {
  for (const id of batch.ids ?? []) appliedSet.add(id);
}

const expRoot = join(root, 'content/explanations');
const escalationSet = new Set();
const escalationFormats = new Set();

function addEscalatedId(value) {
  if (typeof value === 'string' && value.trim()) escalationSet.add(value.trim());
  else if (value && typeof value === 'object' && typeof value.id === 'string') escalationSet.add(value.id);
}

for (const entry of readdirSync(expRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = join(expRoot, entry.name, 'escalations.json');
  if (!existsSync(file)) continue;
  try {
    const doc = readJson(file);
    if (Array.isArray(doc)) {
      escalationFormats.add('array');
      doc.forEach(addEscalatedId);
      continue;
    }
    let found = false;
    for (const key of ['escalations', 'items', 'escalatedIds', 'escalated']) {
      if (Array.isArray(doc?.[key])) {
        escalationFormats.add(key);
        doc[key].forEach(addEscalatedId);
        found = true;
      }
    }
    if (!found) escalationFormats.add('unknown-shape');
  } catch {
    escalationFormats.add('invalid-json');
  }
}

const subjectBatches = queue.phase3_batches_by_subject?.[subject];
if (!Array.isArray(subjectBatches)) {
  console.error(`Subject not found in queue: ${subject}`);
  process.exit(1);
}
const spec = subjectBatches.find((batch) => batch.batch === queueBatch);
if (!spec) {
  console.error(`Batch not found: ${queueBatch}`);
  process.exit(1);
}

const bankById = new Map();
for (const rel of BANK_FILES) {
  const doc = readJson(join(root, rel));
  for (const row of doc.questions ?? []) bankById.set(row.id, { file: rel, row });
}

const serverKeyById = new Map();
const serverKeysSource = readFileSync(
  join(root, 'apps/worker/src/data/client-bank-keys.server.ts'),
  'utf8',
);
for (const match of serverKeysSource.matchAll(
  /\{ id: "([^"]+)", bank: "[^"]+", correctOption: (\d+)/g,
)) {
  serverKeyById.set(match[1], Number(match[2]));
}

// استخر مراجع فقط از draftهای تأییدشدهٔ شناسه‌های همین درس ساخته می‌شود تا
// لینک نامرتبط درس‌های دیگر وارد بسته نشود.
const subjectIds = new Set(subjectBatches.flatMap((batch) => batch.ids ?? []));
const refMap = new Map();
for (const entry of readdirSync(expRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const draftPath = join(expRoot, entry.name, 'draft.jsonl');
  if (!existsSync(draftPath)) continue;
  for (const line of readFileSync(draftPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const row = JSON.parse(trimmed);
      if (row.verified !== true || !subjectIds.has(row.id)) continue;
      for (const ref of row.sourceRefs ?? []) {
        const url = typeof ref === 'string' ? ref : ref?.url;
        const match = url && String(url).match(/https?:\/\/[^\s"'<>]+/i);
        if (!match) continue;
        if (!refMap.has(match[0])) {
          refMap.set(match[0], {
            url: match[0],
            sampleTopic: String(row.parts?.concept ?? '').slice(0, 110),
            usedCount: 0,
          });
        }
        refMap.get(match[0]).usedCount += 1;
      }
    } catch {
      // ردیف شکسته در گیت دسته گزارش می‌شود، نه اینجا.
    }
  }
}
const referencePool = [...refMap.values()].sort((a, b) => b.usedCount - a.usedCount).slice(0, 40);

const freshRemaining = spec.ids.filter((id) => !appliedSet.has(id) && !escalationSet.has(id));
const ids = freshRemaining.slice(start, end);
if (ids.length === 0) {
  console.log(`${outArg}: EMPTY (no fresh ids; applied=${appliedSet.size}, escalated=${escalationSet.size})`);
  process.exit(0);
}

const items = ids.map((id) => {
  const hit = bankById.get(id);
  const row = hit?.row;
  const bankKey = typeof row?.correctOption === 'number' ? row.correctOption : null;
  const serverKey = serverKeyById.has(id) ? serverKeyById.get(id) : null;
  const authoritative = bankKey ?? serverKey;
  return {
    id,
    subject,
    bankFile: hit?.file ?? null,
    examYear: row?.examYear ?? null,
    bookletQuestionNumber: row?.bookletQuestionNumber ?? null,
    questionText: row?.questionText ?? '',
    passage: row?.passage ?? row?.readingPassage ?? null,
    options: row?.options ?? [],
    bankCorrectOption: bankKey,
    serverCorrectOption: serverKey,
    authoritativeOption1Based: authoritative !== null ? authoritative + 1 : null,
    keyMatch: bankKey === null || serverKey === null ? true : bankKey === serverKey,
    verificationStatus: row?.verificationStatus ?? null,
    sourceReference: row?.sourceReference ?? '',
    currentExplanation: '',
  };
});

const batchId = basename(outArg);
const outDir = join(root, 'content/explanations', outArg);
mkdirSync(outDir, { recursive: true });
const bundle = {
  batchId,
  subject,
  queueBatch,
  phase: 3,
  remainingFresh: freshRemaining.length,
  slice: [start, end],
  count: items.length,
  items,
  referencePool,
};
writeFileSync(join(outDir, 'bundle.json'), `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');

const escalatedInBatch = spec.ids.filter(
  (id) => escalationSet.has(id) && !appliedSet.has(id),
);
writeFileSync(
  join(outDir, 'manifest.json'),
  `${JSON.stringify(
    { batchId, subject, queueBatch, ids: items.map((item) => item.id), escalatedIds: escalatedInBatch },
    null,
    2,
  )}\n`,
  'utf8',
);

console.log(
  `${outArg}: ${items.length} items (freshRemaining=${freshRemaining.length}, slice=${start}-${end}), refs=${referencePool.length}, escFormats=${[...escalationFormats].join('|')}`,
);
