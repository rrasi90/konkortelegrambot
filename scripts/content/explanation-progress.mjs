/**
 * وضعیت صف توضیحات و انتخاب دستهٔ بعدی.
 *
 * چرا لازم است: صف ۲۰۴ دسته‌ای است و در یک جلسه تمام نمی‌شود. این ابزار
 * از روی دفتر applied.json و پوشه‌های content/explanations می‌گوید کدام
 * دسته انجام شده، کدام نیمه‌کاره است و بعدی چیست؛ تا هیچ شناسه‌ای دوبار
 * نوشته نشود و کار در جلسهٔ بعد از همان‌جا ادامه پیدا کند.
 *
 * اجرا:
 *   node scripts/content/explanation-progress.mjs            # گزارش
 *   node scripts/content/explanation-progress.mjs --next 3   # سه دستهٔ بعدی
 *   node scripts/content/explanation-progress.mjs --write    # ثبت snapshot
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readJson = (rel) => JSON.parse(readFileSync(join(root, rel), 'utf8'));

const queue = readJson('content/audit/explanation-work-queue.json');
const applied = readJson('content/explanations/applied.json');
const auditSummary = readJson('content/audit/unanswered-and-explanation-summary.json');

const appliedIds = new Set(Object.values(applied.batches ?? {}).flatMap((batch) => batch.ids ?? []));

/** شناسه‌هایی که دستهٔ نوشته‌شده اما هنوز اعمال‌نشده دارند. */
const draftIds = new Map();
for (const entry of readdirSync(join(root, 'content', 'explanations'), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const draftPath = join(root, 'content', 'explanations', entry.name, 'draft.jsonl');
  if (!existsSync(draftPath)) continue;
  const lines = readFileSync(draftPath, 'utf8').trim().split(/\r?\n/).filter(Boolean);
  for (const line of lines) {
    try {
      const row = JSON.parse(line);
      draftIds.set(row.id, entry.name);
    } catch {
      // ردیف شکسته در draft، در گیت batch گزارش می‌شود نه اینجا.
    }
  }
}

const batches = [];
for (const [subject, list] of Object.entries(queue.phase3_batches_by_subject ?? {})) {
  for (const batch of list) {
    const done = batch.ids.filter((id) => appliedIds.has(id)).length;
    const drafted = batch.ids.filter((id) => draftIds.has(id) && !appliedIds.has(id)).length;
    batches.push({
      batch: batch.batch,
      subject,
      size: batch.count,
      applied: done,
      draftedOnly: drafted,
      state: done === batch.count ? 'applied' : drafted >= batch.count ? 'drafted' : done + drafted > 0 ? 'partial' : 'pending',
    });
  }
}
const byState = {};
for (const b of batches) byState[b.state] = (byState[b.state] ?? 0) + 1;

const phase2 = (queue.phase2_missing ?? []).map((row) => ({
  id: row.id,
  applied: appliedIds.has(row.id),
  drafted: draftIds.has(row.id) && !appliedIds.has(row.id),
}));

const report = {
  schema: 'explanation-progress-v1',
  generatedAt: new Date().toISOString(),
  audit: {
    problemQuestions: auditSummary.scope.problemQuestions,
    explanationMissing: auditSummary.statusCounts.explanation_missing,
    explanationInsufficient: auditSummary.statusCounts.explanation_insufficient,
    complete: auditSummary.statusCounts.complete,
    rubricCounts: auditSummary.rubricCounts,
  },
  phase2: {
    total: phase2.length,
    applied: phase2.filter((r) => r.applied).length,
    draftedOnly: phase2.filter((r) => r.drafted).length,
  },
  phase3: {
    batches: batches.length,
    byState,
    rowsTotal: batches.reduce((sum, b) => sum + b.size, 0),
    rowsApplied: batches.reduce((sum, b) => sum + b.applied, 0),
    rowsDraftedOnly: batches.reduce((sum, b) => sum + b.draftedOnly, 0),
  },
  batches,
};

const args = process.argv.slice(2);
if (args.includes('--write')) {
  writeFileSync(join(root, 'content', 'audit', 'explanation-progress.json'), `${JSON.stringify(report, null, 1)}\n`, 'utf8');
  console.log('wrote content/audit/explanation-progress.json');
}

const nextArgIndex = args.indexOf('--next');
if (nextArgIndex !== -1) {
  const count = Number(args[nextArgIndex + 1] ?? 1);
  const next = batches.filter((b) => b.state === 'pending').slice(0, count);
  for (const item of next) {
    const batch = queue.phase3_batches_by_subject[item.subject].find((b) => b.batch === item.batch);
    console.log(`${item.batch}\t${item.size} rows\t${batch.ids.join(',')}`);
  }
} else {
  console.log(JSON.stringify({
    audit: report.audit,
    phase2: report.phase2,
    phase3: { batches: report.phase3.batches, ...report.phase3.byState, rowsApplied: report.phase3.rowsApplied, rowsDraftedOnly: report.phase3.rowsDraftedOnly },
  }, null, 1));
}
