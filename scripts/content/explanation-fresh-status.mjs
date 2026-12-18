#!/usr/bin/env node
/**
 * گزارش «باقی‌ماندهٔ واقعی» صف فاز ۳ با خواندن همهٔ قالب‌های escalations.json.
 *
 * اجرا:
 *   node scripts/content/explanation-fresh-status.mjs            # خلاصهٔ درس‌ها و دسته‌ها
 *   node scripts/content/explanation-fresh-status.mjs --json     # خروجی JSON
 *   node scripts/content/explanation-fresh-status.mjs --ids      # نمایش شناسه‌های باقی‌مانده
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const args = new Set(process.argv.slice(2));

const queue = readJson(join(root, 'content/audit/explanation-work-queue.json'));
const applied = readJson(join(root, 'content/explanations/applied.json'));
const appliedSet = new Set();
for (const batch of Object.values(applied.batches ?? {})) {
  for (const id of batch.ids ?? []) appliedSet.add(id);
}

const expRoot = join(root, 'content/explanations');
const escalationSet = new Set();
const addId = (value) => {
  if (typeof value === 'string' && value.trim()) escalationSet.add(value.trim());
  else if (value && typeof value === 'object' && typeof value.id === 'string') escalationSet.add(value.id);
};
for (const entry of readdirSync(expRoot, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = join(expRoot, entry.name, 'escalations.json');
  if (!existsSync(file)) continue;
  try {
    const doc = readJson(file);
    if (Array.isArray(doc)) doc.forEach(addId);
    else {
      for (const key of ['escalations', 'items', 'escalatedIds', 'escalated']) {
        if (Array.isArray(doc?.[key])) doc[key].forEach(addId);
      }
    }
  } catch {
    // فایل شکسته در گیت دسته دیده می‌شود؛ اینجا نادیده گرفته می‌شود.
  }
}

const closuresFile = join(root, 'content/audit/explanation-escalation-closures.json');
if (existsSync(closuresFile)) {
  try {
    const closures = JSON.parse(readFileSync(closuresFile, 'utf8'));
    for (const row of closures.entries ?? []) if (row?.id) escalationSet.delete(row.id);
  } catch {
    // دفتر بستن شکسته نادیده گرفته می‌شود.
  }
}

const subjects = [];
let totalRemaining = 0;
for (const [subject, batches] of Object.entries(queue.phase3_batches_by_subject ?? {})) {
  const batchRows = [];
  let subjectRemaining = 0;
  for (const spec of batches) {
    const fresh = spec.ids.filter((id) => !appliedSet.has(id) && !escalationSet.has(id));
    subjectRemaining += fresh.length;
    if (fresh.length > 0) {
      batchRows.push({ batch: spec.batch, total: spec.ids.length, remaining: fresh.length, ids: fresh });
    }
  }
  totalRemaining += subjectRemaining;
  subjects.push({ subject, remaining: subjectRemaining, batches: batchRows });
}

if (args.has('--json')) {
  console.log(JSON.stringify({ totalRemaining, appliedIds: appliedSet.size, escalatedIds: escalationSet.size, subjects }, null, 2));
  process.exit(0);
}

console.log(`applied=${appliedSet.size} escalated=${escalationSet.size} remainingFresh=${totalRemaining}`);
for (const row of subjects) {
  if (row.remaining === 0) continue;
  console.log(`${row.subject}: ${row.remaining}`);
  for (const batch of row.batches) {
    const ids = args.has('--ids') ? `\t${batch.ids.join(',')}` : '';
    console.log(`  ${batch.batch}: ${batch.remaining}/${batch.total}${ids}`);
  }
}
