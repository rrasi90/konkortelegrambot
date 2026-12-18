#!/usr/bin/env node
// ساخت دفتر بستن ارجاع‌های حل‌شده و صف واحد ارجاع‌های باز.
// ورودی‌ها: content/explanations/*/escalations.json، applied.json، question-readiness.json
// خروجی‌ها:
//   content/audit/explanation-escalation-closures.json
//   content/audit/explanation-open-escalation-queue.json
import fs from 'node:fs';
import path from 'node:path';
import { categorizeEscalation } from './escalation-category.mjs';

const root = process.cwd();
const expRoot = path.join(root, 'content/explanations');
const closuresOut = path.join(root, 'content/audit/explanation-escalation-closures.json');
const queueOut = path.join(root, 'content/audit/explanation-open-escalation-queue.json');

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

// دلیل‌های آسیب‌دیدهٔ encoding که متن سالم آن‌ها در هیچ دسته‌ای نیامده است.
const REASON_OVERRIDES = {
  'q.k1395.64':
    'ناسازگاری عددی: دترمینان ماتریس ضرایب برابر ۷a + ۳۵ است و دستگاه برای a = −۵ جواب غیرصفر دارد، اما −۵ در گزینه‌ها نیست و کلید گزینهٔ «−۸» با این محاسبه هم‌خوان نیست.',
  'q.k1395.65':
    'ناسازگاری عددی: حاصل ضرب ماتریسی به ۱۶x = −۶ می‌رسد، پس x = −۳/۸ است که در گزینه‌ها نیست و کلید گزینهٔ دوم (۲) با این محاسبه هم‌خوان نیست.',
};

function escalationRows(doc) {
  if (Array.isArray(doc)) return doc;
  for (const key of ['escalations', 'items', 'escalated']) {
    if (Array.isArray(doc?.[key])) return doc[key];
  }
  return [];
}

function rowReason(row) {
  if (typeof row === 'string') return 'unspecified';
  return String(row?.reason ?? row?.reasonFa ?? row?.code ?? 'unspecified').trim() || 'unspecified';
}

const isBrokenReason = (reason) => !reason || reason === 'unspecified' || /\?\?/.test(reason);

// دلیل‌های کدگذاری‌شدهٔ قدیمی با متن یادداشت به دلیل فارسی روشن تبدیل می‌شوند.
const GENERIC_REASON_PREFIXES = {
  no_topically_fitting_source: 'نبود شاهد منبع:',
  source_not_sufficiently_specific: 'نبود شاهد منبع:',
  needs_manual_source: 'نبود شاهد منبع:',
  key_disagreement: 'ناسازگاری کلید رسمی:',
};
function resolveGenericReason(reason, note) {
  const prefix = GENERIC_REASON_PREFIXES[reason];
  if (!prefix) return reason;
  const detail = String(note ?? '').trim();
  return detail && detail !== '-' ? `${prefix} ${detail}` : `${prefix} شرح دقیق در بستهٔ اصلی ثبت نشده است.`;
}

const appliedBatches = readJson(path.join(root, 'content/explanations/applied.json')).batches ?? {};
const appliedBy = new Map();
for (const [batchId, batch] of Object.entries(appliedBatches)) {
  for (const id of batch.ids ?? []) if (!appliedBy.has(id)) appliedBy.set(id, batchId);
}

const audit = readJson(path.join(root, 'content/audit/question-readiness.json'));
const auditById = new Map((audit.rows ?? []).map((row) => [row.questionId, row]));

const records = new Map();
let scannedBatches = 0;
for (const entry of fs.readdirSync(expRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = path.join(expRoot, entry.name, 'escalations.json');
  if (!fs.existsSync(file)) continue;
  scannedBatches += 1;
  let doc;
  try {
    doc = readJson(file);
  } catch {
    continue;
  }
  const add = (id, reason, note) => {
    if (!id) return;
    const list = records.get(id) ?? [];
    list.push({ batch: entry.name, reason: reason ?? 'unspecified', note: note ?? null });
    records.set(id, list);
  };
  for (const row of escalationRows(doc)) {
    const id = typeof row === 'string' ? row : row?.id ?? row?.questionId;
    add(id, rowReason(row), typeof row === 'object' ? row?.note ?? row?.detail ?? null : null);
  }
  if (!Array.isArray(doc) && Array.isArray(doc.escalatedIds)) {
    for (const id of doc.escalatedIds) add(typeof id === 'string' ? id : id?.id, 'unspecified', null);
  }
}

const closed = [];
const open = [];
let resolvedByAuditOnly = 0;

for (const [id, list] of records) {
  const auditRow = auditById.get(id);
  const subject = auditRow?.subject ?? 'unknown';
  const auditStatus = auditRow?.primaryStatus ?? 'not_in_audit';
  const appliedBatch = appliedBy.get(id) ?? null;
  const batches = [...new Set(list.map((item) => item.batch))].sort();
  const withReason = [...list]
    .filter((item) => !isBrokenReason(item.reason))
    .sort((a, b) => b.batch.localeCompare(a.batch))[0];
  const best = withReason ?? [...list].sort((a, b) => b.batch.localeCompare(a.batch))[0];
  let reason = REASON_OVERRIDES[id] ?? best?.reason ?? 'unspecified';
  const note = list.find((item) => item.note)?.note ?? null;
  reason = resolveGenericReason(reason, note);

  if (appliedBatch || auditStatus === 'complete') {
    if (!appliedBatch) resolvedByAuditOnly += 1;
    if (isBrokenReason(reason)) reason = 'بدون متن دلیل؛ این شناسه در فهرست escalatedIds بود و توضیح آن اعمال شده است.';
    closed.push({
      id,
      subject,
      auditStatus,
      closedBy: appliedBatch ? 'applied_explanation' : 'audit_complete',
      appliedBatch,
      escalationBatches: batches,
      reason,
    });
    continue;
  }

  const answer = auditRow?.answer ?? {};
  open.push({
    id,
    subject,
    auditStatus,
    category: categorizeEscalation(reason),
    reason,
    note,
    latestBatch: best?.batch ?? batches[batches.length - 1] ?? null,
    escalationCount: list.length,
    sourceBatches: batches,
    history: list.map((item) => ({ batch: item.batch, reason: item.reason })),
    bankCorrectOption: Number.isInteger(answer.correctOption) ? answer.correctOption + 1 : null,
    answerIssues: Array.isArray(answer.issues) ? answer.issues : [],
    answerReason: answer.reason ?? null,
  });
}

closed.sort((a, b) => a.id.localeCompare(b.id));
open.sort((a, b) => a.subject.localeCompare(b.subject) || a.id.localeCompare(b.id));

const countBy = (rows, key) => {
  const out = {};
  for (const row of rows) out[row[key]] = (out[row[key]] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
};

const generatedAt = new Date().toISOString();

const closures = {
  schema: 'explanation-escalation-closures-v1',
  generatedAt,
  criteria:
    'ارجاع قدیمی بسته می‌شود اگر توضیح آن در applied.json اعمال شده باشد یا ممیزی readiness وضعیت سؤال را complete ثبت کرده باشد.',
  totals: {
    uniqueClosed: closed.length,
    closedByApplied: closed.filter((row) => row.closedBy === 'applied_explanation').length,
    closedByAuditComplete: resolvedByAuditOnly,
    escalationBatches: scannedBatches,
  },
  entries: closed,
};

const queue = {
  schema: 'explanation-open-escalation-queue-v1',
  generatedAt,
  criteria:
    'ارجاع‌های یکتای باز: در هیچ دستهٔ اعمال‌شده نیستند و وضعیت ممیزی آن‌ها complete نیست. هر شناسه فقط یک ردیف دارد.',
  totals: {
    openUnique: open.length,
    escalationBatches: scannedBatches,
    byCategory: countBy(open, 'category'),
    bySubject: countBy(open, 'subject'),
    byAuditStatus: countBy(open, 'auditStatus'),
    missingReason: open.filter((row) => !row.reason || row.reason === 'unspecified').length,
    brokenReason: open.filter((row) => /\?\?/.test(row.reason)).length,
  },
  items: open,
};

fs.writeFileSync(closuresOut, `${JSON.stringify(closures, null, 2)}\n`, 'utf8');
fs.writeFileSync(queueOut, `${JSON.stringify(queue, null, 2)}\n`, 'utf8');

console.log(
  `دفتر بستن: ${closed.length} شناسه (اعمال‌شده: ${closures.totals.closedByApplied}، کامل در ممیزی: ${resolvedByAuditOnly})`,
);
console.log(
  `صف باز: ${open.length} شناسه | دسته‌ها: ${Object.entries(queue.totals.byCategory)
    .map(([k, v]) => `${k} ${v}`)
    .join('، ')}`,
);
console.log(`نوشته شد: ${path.relative(root, closuresOut)} و ${path.relative(root, queueOut)}`);
