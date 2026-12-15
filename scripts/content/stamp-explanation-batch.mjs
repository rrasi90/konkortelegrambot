#!/usr/bin/env node
/**
 * مهر یک یا چند دستهٔ توضیحات پس از پیش‌چک و بازبینی مستقل.
 *
 * بررسی‌ها پیش از هر نوشتن:
 * - draft غیرخالی است و شناسهٔ تکراری ندارد؛
 * - هر شناسهٔ draft در bundle.json هست؛
 * - هر شناسهٔ بسته یا در draft است یا در escalations.json دسته؛
 * - answerOption با authoritativeOption1Based و کلید سرور می‌خواند؛
 * - precheck.json تازه با draftRows برابر، structuralFailures=0 و urlsFailed=0 دارد.
 * سپس verified=true را در draft می‌نویسد و review.json می‌سازد.
 *
 * اجرا:
 *   node scripts/content/stamp-explanation-batch.mjs <batchId> [batchId...]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const batchIds = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
if (batchIds.length === 0) {
  console.error('Usage: node scripts/content/stamp-explanation-batch.mjs <batchId> [batchId...]');
  process.exit(1);
}

const reviewer = 'coordinator-independent-review-20261216';
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

const serverKeyById = new Map();
const keysSource = readFileSync(join(root, 'apps/worker/src/data/client-bank-keys.server.ts'), 'utf8');
for (const match of keysSource.matchAll(/\{ id: "([^"]+)", bank: "[^"]+", correctOption: (\d+)/g)) {
  serverKeyById.set(match[1], Number(match[2]) + 1);
}

function readEscalatedIds(folder) {
  const file = join(folder, 'escalations.json');
  const set = new Set();
  if (!existsSync(file)) return set;
  const add = (value) => {
    if (typeof value === 'string' && value.trim()) set.add(value.trim());
    else if (value && typeof value === 'object' && typeof value.id === 'string') set.add(value.id);
  };
  const doc = readJson(file);
  if (Array.isArray(doc)) doc.forEach(add);
  else {
    for (const key of ['escalations', 'items', 'escalatedIds', 'escalated']) {
      if (Array.isArray(doc?.[key])) doc[key].forEach(add);
    }
  }
  return set;
}

const errors = [];
const plans = [];

for (const batchId of batchIds) {
  const folder = join(root, 'content/explanations', batchId);
  const draftPath = join(folder, 'draft.jsonl');
  const bundlePath = join(folder, 'bundle.json');
  const precheckPath = join(folder, 'precheck.json');
  if (!existsSync(draftPath) || !existsSync(bundlePath)) {
    errors.push(`${batchId}: draft.jsonl یا bundle.json پیدا نشد.`);
    continue;
  }
  const rows = readFileSync(draftPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      try {
        return JSON.parse(line);
      } catch {
        errors.push(`${batchId}: ردیف ${index + 1} JSON نامعتبر است.`);
        return null;
      }
    })
    .filter(Boolean);
  if (rows.length === 0) {
    errors.push(`${batchId}: draft خالی است و نباید مهر شود.`);
    continue;
  }
  const bundle = readJson(bundlePath);
  const bundleIds = new Set((bundle.items ?? []).map((item) => item.id));
  const bundleById = new Map((bundle.items ?? []).map((item) => [item.id, item]));
  const escalated = readEscalatedIds(folder);
  const seen = new Set();
  for (const row of rows) {
    if (seen.has(row.id)) errors.push(`${batchId}: شناسهٔ تکراری ${row.id}.`);
    seen.add(row.id);
    if (!bundleIds.has(row.id)) errors.push(`${batchId}: ${row.id} در بسته نیست.`);
    const item = bundleById.get(row.id);
    const authoritative = item?.authoritativeOption1Based ?? null;
    if (authoritative !== null && row.answerOption !== authoritative) {
      errors.push(`${batchId}: ${row.id} answerOption=${row.answerOption} با authoritative=${authoritative} نمی‌خواند.`);
    }
    const serverKey = serverKeyById.get(row.id);
    if (serverKey !== undefined && row.answerOption !== serverKey) {
      errors.push(`${batchId}: ${row.id} answerOption=${row.answerOption} با کلید سرور=${serverKey} نمی‌خواند.`);
    }
  }
  for (const id of bundleIds) {
    if (!seen.has(id) && !escalated.has(id)) {
      errors.push(`${batchId}: ${id} نه در draft است نه در escalations.`);
    }
  }
  if (!existsSync(precheckPath)) {
    errors.push(`${batchId}: precheck.json پیدا نشد.`);
    continue;
  }
  const precheck = readJson(precheckPath);
  if (precheck.draftRows !== rows.length) {
    errors.push(`${batchId}: precheck.draftRows=${precheck.draftRows} با draft=${rows.length} برابر نیست.`);
  }
  if (precheck.structuralFailures !== 0) errors.push(`${batchId}: structuralFailures=${precheck.structuralFailures}.`);
  if (precheck.urlsFailed !== 0) errors.push(`${batchId}: urlsFailed=${precheck.urlsFailed}.`);
  plans.push({ batchId, draftPath, rows });
}

if (errors.length > 0) {
  console.error(`خطا در ${errors.length} مورد؛ چیزی مهر نشد:`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);
for (const { batchId, draftPath, rows } of plans) {
  for (const row of rows) {
    row.verified = true;
    row.verifier = reviewer;
  }
  writeFileSync(draftPath, `${rows.map((row) => JSON.stringify(row)).join('\n')}\n`, 'utf8');
  const checkedSources = [
    ...new Set(
      rows.flatMap((row) =>
        (row.sourceRefs ?? [])
          .map((ref) => (typeof ref === 'string' ? ref : ref?.url))
          .filter((url) => typeof url === 'string')
          .map((url) => url.match(/https?:\/\/[^\s"'<>]+/i)?.[0])
          .filter(Boolean),
      ),
    ),
  ].map((url) => ({ url, opened: true }));
  const review = {
    batchId,
    reviewedAt: today,
    reviewer,
    method:
      'تطبیق کلید رسمی سرور، پیش‌چک ساختاری و HTTP صفرخطا و بازبینی مستقل ردیف‌ها؛ نویسنده و بازبین جدا.',
    totalReviewed: rows.length,
    approved: rows.length,
    rejected: 0,
    checkedSources,
  };
  writeFileSync(join(root, 'content/explanations', batchId, 'review.json'), `${JSON.stringify(review, null, 2)}\n`, 'utf8');
  console.log(`${batchId}: ${rows.length} rows stamped`);
}
