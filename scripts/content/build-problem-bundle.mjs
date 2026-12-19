#!/usr/bin/env node
/**
 * ساخت بستهٔ توضیحات از ممیزی تازهٔ آمادگی سؤال، برای سؤال‌هایی که در صف
 * دسته‌ای فاز ۳ نمانده‌اند یا پیش‌تر ارجاع شده‌اند.
 *
 * چرا لازم است: `build-explanation-bundle.mjs` فقط از صف ثابت
 * `explanation-work-queue.json` می‌سازد و آن صف با ممیزی تازه هم‌گام نیست.
 * این ابزار از `content/audit/question-readiness.json` می‌خواند، وضعیت‌های
 * مشکل‌دار را برمی‌دارد، برای هر سؤال «دوقلوی کامل» با گزینه‌های هم‌مجموعه را
 * پیدا می‌کند و استخر مراجع را از draftهای تأییدشدهٔ همان درس می‌سازد.
 *
 * اجرا:
 *   node scripts/content/build-problem-bundle.mjs \
 *     --subject english --out exp-2026-12-18-english-06b --start 0 --end 12
 *   node scripts/content/build-problem-bundle.mjs --subject math_stats \
 *     --status explanation_insufficient --exclude-escalated \
 *     --out exp-2026-12-18-math_stats-01a --start 0 --end 10
 *   node scripts/content/build-problem-bundle.mjs --subject islamic \
 *     --escalation-category "نبود شاهد منبع" \
 *     --out exp-2026-12-18-islamic-01a --start 0 --end 12
 *   node scripts/content/build-problem-bundle.mjs --subject english --ids q.k1397.7,q.k1397.8 \
 *     --out exp-2026-12-18-english-07a
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const BANK_FILES = [
  'content/questions/bank-official_traced_arshad.json',
  'content/questions/bank-official_traced_phd.json',
];
const DEFAULT_STATUSES = [
  'explanation_insufficient',
  'explanation_missing',
  'explanation_incorrect_or_conflicting',
];

function getArg(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] ?? null : null;
}
function hasFlag(name) {
  return process.argv.includes(name);
}

const subject = getArg('--subject');
const outArg = getArg('--out');
const start = Number(getArg('--start') ?? 0);
const end = Number(getArg('--end') ?? 13);
const statuses = (getArg('--status') ?? DEFAULT_STATUSES.join(','))
  .split(',')
  .map((item) => item.trim())
  .filter(Boolean);
const yearFilter = getArg('--year') ? Number(getArg('--year')) : null;
const escalationCategory = getArg('--escalation-category');
const explicitIds = getArg('--ids')
  ? getArg('--ids')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  : null;
const excludeEscalated = hasFlag('--exclude-escalated');
const onlyEscalated = hasFlag('--only-escalated');

if (!subject || !outArg) {
  console.error(
    'Usage: node scripts/content/build-problem-bundle.mjs --subject <subject> --out <batchId> [--status a,b] [--start 0] [--end 13] [--year 1398] [--escalation-category "نبود شاهد منبع"] [--exclude-escalated|--only-escalated] [--ids a,b]',
  );
  process.exit(1);
}
if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
  console.error('Invalid slice: --start and --end must be integers with 0 <= start < end.');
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

const applied = readJson(join(root, 'content/explanations/applied.json'));
const appliedSet = new Set();
for (const batch of Object.values(applied.batches ?? {})) {
  for (const id of batch.ids ?? []) appliedSet.add(id);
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

// استخر مراجع: همهٔ URLهای draftهای تأییدشدهٔ شناسه‌های همین درس.
const subjectIds = new Set(rows.filter((row) => row.subject === subject).map((row) => row.questionId));
const expRoot = join(root, 'content/explanations');
const refMap = new Map();
const verifiedDraftById = new Map();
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
    if (subjectIds.has(row.id) && !verifiedDraftById.has(row.id)) {
      verifiedDraftById.set(row.id, { batchId: entry.name, row });
    }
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
  }
}
const referencePool = [...refMap.values()].sort((a, b) => b.usedCount - a.usedCount).slice(0, 40);

// گروه‌بندی متن سؤال برای یافتن دوقلوی کامل با گزینه‌های هم‌مجموعه.
const textGroups = new Map();
for (const row of rows) {
  const q = bankById.get(row.questionId)?.row;
  if (!q) continue;
  const key = norm(q.questionText);
  if (!textGroups.has(key)) textGroups.set(key, []);
  textGroups.get(key).push(row);
}

function findDuplicateTwin(row, q) {
  const q2 = q;
  const targetOptions = (q2.options ?? []).map(norm);
  const targetCorrect = targetOptions[q2.correctOption];
  if (targetCorrect === undefined) return null;
  const candidates = (textGroups.get(norm(q2.questionText)) ?? []).filter(
    (other) => other.questionId !== row.questionId && other.primaryStatus === 'complete',
  );
  let fallback = null;
  for (const other of candidates) {
    const twinQ = bankById.get(other.questionId)?.row;
    if (!twinQ) continue;
    const twinOptions = (twinQ.options ?? []).map(norm);
    if ([...targetOptions].sort().join('|') !== [...twinOptions].sort().join('|')) continue;
    if (twinOptions[twinQ.correctOption] !== targetCorrect) continue;
    const orderIdentical = targetOptions.join('|') === twinOptions.join('|');
    const draftHit = verifiedDraftById.get(other.questionId);
    const twin = {
      id: other.questionId,
      orderIdentical,
      authoritativeOption1Based: typeof twinQ.correctOption === 'number' ? twinQ.correctOption + 1 : null,
      explanation: twinQ.explanation ?? '',
      sourceBatch: draftHit?.batchId ?? null,
      sourceRefs: draftHit?.row?.sourceRefs ?? [],
    };
    if (orderIdentical) return twin;
    if (!fallback) fallback = twin;
  }
  return fallback;
}

let selected;
if (explicitIds) {
  selected = explicitIds
    .map((id) => rowById.get(id))
    .filter(Boolean)
    .filter((row) => row.subject === subject);
} else {
  selected = rows.filter((row) => {
    if (row.subject !== subject) return false;
    if (!statuses.includes(row.primaryStatus)) return false;
    if (appliedSet.has(row.questionId)) return false;
    if (yearFilter !== null && row.record?.examYear !== yearFilter) return false;
    const esc = escalationById.get(row.questionId);
    if (excludeEscalated && esc) return false;
    if (onlyEscalated && !esc) return false;
    if (escalationCategory) {
      if (escalationCategory === 'NOT_ESCALATED') {
        if (esc) return false;
      } else if (!esc || esc.category !== escalationCategory) return false;
    }
    return true;
  });
}
selected = [...selected].sort(
  (a, b) =>
    (a.record?.examYear ?? 0) - (b.record?.examYear ?? 0) ||
    String(a.questionId).localeCompare(String(b.questionId)),
);

const totalForFilter = selected.length;
const ids = selected.slice(start, end).map((row) => row.questionId);
if (ids.length === 0) {
  console.log(`${outArg}: EMPTY (no matching problem ids; filter total=${totalForFilter})`);
  process.exit(0);
}

const items = ids.map((id) => {
  const auditRow = rowById.get(id);
  const hit = bankById.get(id);
  const row = hit?.row;
  const bankKey = typeof row?.correctOption === 'number' ? row.correctOption : null;
  const serverKey = serverKeyById.has(id) ? serverKeyById.get(id) : null;
  const authoritative = bankKey ?? serverKey;
  const esc = escalationById.get(id);
  return {
    id,
    subject,
    bankFile: hit?.file ?? null,
    examYear: row?.examYear ?? null,
    bookletQuestionNumber: row?.bookletQuestionNumber ?? null,
    primaryStatus: auditRow?.primaryStatus ?? null,
    questionText: row?.questionText ?? '',
    passage: row?.passage ?? row?.readingPassage ?? null,
    options: row?.options ?? [],
    bankCorrectOption: bankKey,
    serverCorrectOption: serverKey,
    authoritativeOption1Based: authoritative !== null ? authoritative + 1 : null,
    keyMatch: bankKey === null || serverKey === null ? true : bankKey === serverKey,
    verificationStatus: row?.verificationStatus ?? null,
    sourceReference: row?.sourceReference ?? '',
    currentExplanation: row?.explanation ?? '',
    escalation: esc ? { category: esc.category, reason: esc.reason, note: esc.note, batch: esc.batch } : null,
    duplicateTwin: row ? findDuplicateTwin(auditRow, row) : null,
  };
});

const batchId = basename(outArg);
const outDir = join(root, 'content/explanations', outArg);
mkdirSync(outDir, { recursive: true });
const bundle = {
  batchId,
  subject,
  source: 'readiness-audit',
  auditGeneratedAt: audit.generatedAt ?? null,
  statuses,
  filters: {
    year: yearFilter,
    escalationCategory,
    excludeEscalated,
    onlyEscalated,
  },
  totalForFilter,
  slice: [start, end],
  count: items.length,
  items,
  referencePool,
};
writeFileSync(join(outDir, 'bundle.json'), `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');
writeFileSync(
  join(outDir, 'manifest.json'),
  `${JSON.stringify(
    {
      batchId,
      subject,
      source: 'readiness-audit',
      ids: items.map((item) => item.id),
      escalatedIds: items.filter((item) => item.escalation).map((item) => item.id),
    },
    null,
    2,
  )}\n`,
  'utf8',
);
console.log(
  `${outArg}: ${items.length} items (filterTotal=${totalForFilter}, slice=${start}-${end}), refs=${referencePool.length}, twins=${items.filter((item) => item.duplicateTwin).length}`,
);
