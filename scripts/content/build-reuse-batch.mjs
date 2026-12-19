#!/usr/bin/env node
/**
 * ساخت بستهٔ «بازاستفاده از توضیح دوقلو» برای سؤال‌های مشکل‌داری که یک دوقلوی
 * کامل با همان متن و همان مجموعهٔ گزینه‌ها (و همان گزینهٔ درست) دارند.
 *
 * خروجی:
 *   - bundle.json      مثل بستهٔ عادی تا precheck و stamp کار کنند
 *   - reuse-plan.json  نقشهٔ هر شناسه به دوقلو، ترتیب گزینه‌ها، منبع و وضعیت
 *   - draft.jsonl      فقط برای دوقلوهای هم‌ترتیب که draft تأییدشده دارند
 *
 * اجرا:
 *   node scripts/content/build-reuse-batch.mjs --out exp-2026-12-18-reuse-01a
 *   node scripts/content/build-reuse-batch.mjs --out exp-2026-12-18-reuse-01b \
 *     --only-reordered --start 0 --end 10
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
function hasFlag(name) {
  return process.argv.includes(name);
}

const outArg = getArg('--out');
const subjectFilter = getArg('--subject');
const start = Number(getArg('--start') ?? 0);
const end = Number(getArg('--end') ?? 100);
const onlyReordered = hasFlag('--only-reordered');
const onlySameOrder = hasFlag('--only-same-order');
const noDraft = hasFlag('--no-draft');

if (!outArg) {
  console.error(
    'Usage: node scripts/content/build-reuse-batch.mjs --out <batchId> [--subject <subject>] [--start 0] [--end 100] [--only-reordered|--only-same-order] [--no-draft]',
  );
  process.exit(1);
}

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const norm = (value) =>
  String(value ?? '')
    .replace(/[\s\u200c\u200f\u200e\u202a-\u202e]/g, '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[؟?]/g, '?')
    .toLowerCase();

const audit = readJson(join(root, 'content/audit/question-readiness.json'));
const rows = audit.rows ?? [];
const rowById = new Map(rows.map((row) => [row.questionId, row]));

const escalationById = new Map();
const aggregatePath = join(root, 'content/audit/explanation-escalations-aggregate.json');
if (existsSync(aggregatePath)) {
  for (const item of readJson(aggregatePath).rows ?? []) {
    const id = item.id ?? item.questionId;
    if (id) escalationById.set(id, item);
  }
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

const applied = readJson(join(root, 'content/explanations/applied.json'));
const appliedBatchById = new Map();
for (const [batchId, batch] of Object.entries(applied.batches ?? {})) {
  for (const id of batch.ids ?? []) appliedBatchById.set(id, batchId);
}

const expRoot = join(root, 'content/explanations');
const verifiedDraftById = new Map();
const draftById = new Map();
for (const entry of readdirSync(expRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const draftPath = join(expRoot, entry.name, 'draft.jsonl');
  if (!existsSync(draftPath)) continue;
  for (const line of readFileSync(draftPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    let row;
    try {
      row = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (row.verified !== true) continue;
    if (!draftById.has(row.id)) draftById.set(row.id, { batchId: entry.name, row });
    if (appliedBatchById.get(row.id) === entry.name) verifiedDraftById.set(row.id, { batchId: entry.name, row });
  }
}
for (const [id, value] of draftById) if (!verifiedDraftById.has(id)) verifiedDraftById.set(id, value);

const textGroups = new Map();
for (const row of rows) {
  const q = bankById.get(row.questionId)?.row;
  if (!q) continue;
  const key = norm(q.questionText);
  if (!textGroups.has(key)) textGroups.set(key, []);
  textGroups.get(key).push(row);
}

const candidates = [];
for (const row of rows) {
  if (['complete', 'practice_authored'].includes(row.primaryStatus)) continue;
  if (subjectFilter && row.subject !== subjectFilter) continue;
  if (appliedBatchById.has(row.questionId)) continue;
  const q = bankById.get(row.questionId)?.row;
  if (!q) continue;
  const targetOptions = (q.options ?? []).map(norm);
  const targetCorrect = targetOptions[q.correctOption];
  if (targetCorrect === undefined) continue;
  const twins = (textGroups.get(norm(q.questionText)) ?? []).filter(
    (other) => other.questionId !== row.questionId && other.primaryStatus === 'complete',
  );
  let chosen = null;
  for (const other of twins) {
    const twinQ = bankById.get(other.questionId)?.row;
    if (!twinQ) continue;
    const twinOptions = (twinQ.options ?? []).map(norm);
    if ([...targetOptions].sort().join('|') !== [...twinOptions].sort().join('|')) continue;
    if (twinOptions[twinQ.correctOption] !== targetCorrect) continue;
    const orderIdentical = targetOptions.join('|') === twinOptions.join('|');
    if (onlyReordered && orderIdentical) continue;
    if (onlySameOrder && !orderIdentical) continue;
    chosen = { other, twinQ, orderIdentical };
    if (orderIdentical) break;
  }
  if (!chosen) continue;
  candidates.push({
    row,
    q,
    twin: chosen.other,
    twinQ: chosen.twinQ,
    orderIdentical: chosen.orderIdentical,
  });
}

const sorted = candidates.sort(
  (a, b) =>
    (a.row.record?.examYear ?? 0) - (b.row.record?.examYear ?? 0) ||
    String(a.row.questionId).localeCompare(String(b.row.questionId)),
);
const picked = sorted.slice(start, end);
if (picked.length === 0) {
  console.log(`${outArg}: EMPTY (candidates=${sorted.length}, slice=${start}-${end})`);
  process.exit(0);
}

const items = [];
const plan = [];
const draftRows = [];
for (const entry of picked) {
  const { row, q, twin, twinQ, orderIdentical } = entry;
  const bankKey = typeof q.correctOption === 'number' ? q.correctOption : null;
  const serverKey = serverKeyById.has(row.questionId) ? serverKeyById.get(row.questionId) : null;
  const authoritative = bankKey ?? serverKey;
  const twinDraft = verifiedDraftById.get(twin.questionId);
  const esc = escalationById.get(row.questionId);
  items.push({
    id: row.questionId,
    subject: row.subject,
    bankFile: bankById.get(row.questionId)?.file ?? null,
    examYear: q.examYear ?? null,
    bookletQuestionNumber: q.bookletQuestionNumber ?? null,
    primaryStatus: row.primaryStatus,
    questionText: q.questionText ?? '',
    passage: q.passage ?? q.readingPassage ?? null,
    options: q.options ?? [],
    bankCorrectOption: bankKey,
    serverCorrectOption: serverKey,
    authoritativeOption1Based: authoritative !== null ? authoritative + 1 : null,
    keyMatch: bankKey === null || serverKey === null ? true : bankKey === serverKey,
    verificationStatus: q.verificationStatus ?? null,
    sourceReference: q.sourceReference ?? '',
    currentExplanation: q.explanation ?? '',
    escalation: esc ? { category: esc.category, reason: esc.reason, note: esc.note, batch: esc.batch } : null,
    duplicateTwin: {
      id: twin.questionId,
      orderIdentical,
      authoritativeOption1Based: typeof twinQ.correctOption === 'number' ? twinQ.correctOption + 1 : null,
      explanation: twinQ.explanation ?? '',
      sourceBatch: twinDraft?.batchId ?? null,
      sourceRefs: twinDraft?.row?.sourceRefs ?? [],
      twinDraftAvailable: Boolean(twinDraft?.row?.parts),
    },
  });
  const canAutoDraft =
    !noDraft &&
    orderIdentical &&
    twinDraft?.row?.parts &&
    Array.isArray(twinDraft.row.sourceRefs) &&
    twinDraft.row.sourceRefs.length > 0 &&
    authoritative !== null &&
    twinQ.correctOption === authoritative;
  plan.push({
    id: row.questionId,
    subject: row.subject,
    status: row.primaryStatus,
    twinId: twin.questionId,
    orderIdentical,
    authoritativeOption1Based: authoritative !== null ? authoritative + 1 : null,
    twinSourceBatch: twinDraft?.batchId ?? null,
    twinDraftAvailable: Boolean(twinDraft?.row?.parts),
    autoDraft: canAutoDraft,
    targetSourceReference: q.sourceReference ?? '',
  });
  if (canAutoDraft) {
    draftRows.push({
      id: row.questionId,
      answerOption: authoritative + 1,
      parts: JSON.parse(JSON.stringify(twinDraft.row.parts)),
      sourceRefs: JSON.parse(JSON.stringify(twinDraft.row.sourceRefs)),
      confidence: 'high',
      writer: 'duplicate-reuse-builder-20261218',
      verifier: '',
      verified: false,
    });
  }
}

const batchId = basename(outArg);
const outDir = join(root, 'content/explanations', outArg);
mkdirSync(outDir, { recursive: true });
writeFileSync(
  join(outDir, 'bundle.json'),
  `${JSON.stringify(
    {
      batchId,
      subject: subjectFilter ?? 'mixed-reuse',
      source: 'duplicate-reuse',
      auditGeneratedAt: audit.generatedAt ?? null,
      slice: [start, end],
      count: items.length,
      items,
      referencePool: [],
    },
    null,
    2,
  )}\n`,
  'utf8',
);
writeFileSync(join(outDir, 'reuse-plan.json'), `${JSON.stringify({ batchId, rows: plan }, null, 2)}\n`, 'utf8');
if (draftRows.length > 0) {
  writeFileSync(
    join(outDir, 'draft.jsonl'),
    `${draftRows.map((row) => JSON.stringify(row)).join('\n')}\n`,
    'utf8',
  );
}
writeFileSync(
  join(outDir, 'manifest.json'),
  `${JSON.stringify(
    {
      batchId,
      subject: subjectFilter ?? 'mixed-reuse',
      source: 'duplicate-reuse',
      ids: items.map((item) => item.id),
      autoDraftIds: draftRows.map((row) => row.id),
      manualIds: plan.filter((item) => !item.autoDraft).map((item) => item.id),
      note: 'بازاستفاده از توضیح دوقلوی کامل با همان متن و همان مجموعهٔ گزینه‌ها؛ ترتیب گزینه‌های غیرهمسان باید دستی بازنویسی شود و متن منبع باید با منبع خود سؤال هدف هم‌خوان شود.',
    },
    null,
    2,
  )}\n`,
  'utf8',
);
console.log(
  `${outArg}: ${items.length} reuse items (candidates=${sorted.length}, autoDraft=${draftRows.length}, manual=${plan.length - draftRows.length})`,
);
