/**
 * ممیزی دفتر توضیحات: هر پوشهٔ `content/explanations/` را نسبت به `applied.json`
 * و `escalations.json` دسته‌بندی می‌کند تا «۱۲۱ پوشهٔ ثبت‌نشده» یک عدد مبهم نماند.
 *
 * دسته‌ها:
 *  - applied: در دفتر applied.json ثبت شده است.
 *  - owner_escalated: ردیف‌های draft در escalations.json همان batch هستند و تا
 *    تصمیم مالک اعمال نمی‌شوند.
 *  - superseded: ردیف‌های draft قبلاً در batch دیگری اعمال شده‌اند.
 *  - partial_superseded: بخشی اعمال شده و بخشی نه.
 *  - bundle_only: فقط bundle/manifest/escalations دارد و draft ندارد.
 *  - empty_draft: draft.jsonl خالی است و ردیفی ندارد.
 *  - pending_draft: ردیف اعمال‌نشده و غیرارجاعی دارد و باید اعمال یا تکمیل شود.
 *
 * اجرا:
 *   node scripts/content/audit-explanation-ledger.mjs          # خلاصه
 *   node scripts/content/audit-explanation-ledger.mjs --json   # خروجی ماشین‌خوان
 *   node scripts/content/audit-explanation-ledger.mjs --check  # خطا اگر pending_draft باشد
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const expRoot = join(root, 'content', 'explanations');
const args = new Set(process.argv.slice(2));
const asJson = args.has('--json');
const check = args.has('--check');

const ledger = JSON.parse(readFileSync(join(expRoot, 'applied.json'), 'utf8'));
const appliedBatches = ledger.batches ?? {};
const appliedIds = new Map();
for (const [batch, entry] of Object.entries(appliedBatches)) {
  for (const id of entry?.ids ?? []) appliedIds.set(id, batch);
}

function readJsonIfExists(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

function escalationIdsOf(dir) {
  const doc = readJsonIfExists(join(dir, 'escalations.json'));
  const ids = new Set();
  const addId = (value) => {
    if (typeof value === 'string' && value.trim()) ids.add(value.trim());
    else if (value && typeof value === 'object' && typeof value.id === 'string') ids.add(value.id);
  };
  if (Array.isArray(doc)) doc.forEach(addId);
  else if (doc && typeof doc === 'object') {
    for (const key of ['escalations', 'items', 'escalatedIds', 'escalated']) {
      if (Array.isArray(doc[key])) doc[key].forEach(addId);
    }
  }
  return ids;
}

function draftInfo(dir) {
  const files = readdirSync(dir);
  const draftFiles = files.filter((name) => name === 'draft.jsonl' || /^draft\.part\d+\.jsonl$/.test(name));
  const rows = [];
  for (const file of draftFiles) {
    for (const line of readFileSync(join(dir, file), 'utf8').split(/\r?\n/)) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row?.id) rows.push(row);
      } catch {
        // ردیف شکسته در گیت apply-explanation-batches گزارش می‌شود.
      }
    }
  }
  return { draftFiles, rows };
}

const report = {
  generatedAt: new Date().toISOString(),
  totalDirectories: 0,
  appliedBatches: Object.keys(appliedBatches).length,
  appliedIds: appliedIds.size,
  counts: {},
  directories: [],
};

const dirs = readdirSync(expRoot, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

for (const name of dirs) {
  report.totalDirectories += 1;
  const dir = join(expRoot, name);
  if (appliedBatches[name]) {
    report.directories.push({ name, category: 'applied' });
    continue;
  }
  const escalated = escalationIdsOf(dir);
  const { draftFiles, rows } = draftInfo(dir);
  const ids = rows.map((row) => row.id);
  const covered = ids.filter((id) => appliedIds.has(id));
  const unapplied = ids.filter((id) => !appliedIds.has(id));
  const nonEscalatedUnapplied = unapplied.filter((id) => !escalated.has(id));
  let category;
  if (draftFiles.length === 0) {
    category = 'bundle_only';
  } else if (ids.length === 0) {
    category = 'empty_draft';
  } else if (nonEscalatedUnapplied.length === 0 && unapplied.length > 0) {
    category = 'owner_escalated';
  } else if (nonEscalatedUnapplied.length === 0 && covered.length === ids.length) {
    category = 'superseded';
  } else if (covered.length > 0) {
    category = 'partial_superseded';
  } else {
    category = 'pending_draft';
  }
  report.directories.push({
    name,
    category,
    draftFiles,
    draftRows: ids.length,
    coveredByOtherBatch: covered.length,
    escalated: ids.filter((id) => escalated.has(id)).length,
    pending: nonEscalatedUnapplied.length,
    supersedingBatches: [...new Set(covered.map((id) => appliedIds.get(id)))].slice(0, 5),
  });
}

for (const entry of report.directories) {
  if (entry.category === 'applied') continue;
  report.counts[entry.category] = (report.counts[entry.category] ?? 0) + 1;
}
const pendingDrafts = report.directories.filter((entry) => entry.category === 'pending_draft');

if (asJson) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log(`پوشه‌ها: ${report.totalDirectories} | batch اعمال‌شده: ${report.appliedBatches} | شناسهٔ اعمال‌شده: ${report.appliedIds}`);
  console.log(`ثبت‌نشده‌ها: ${JSON.stringify(report.counts)}`);
  for (const entry of report.directories.filter((row) => ['owner_escalated', 'pending_draft', 'partial_superseded'].includes(row.category))) {
    console.log(`- ${entry.category}: ${entry.name} (draft=${entry.draftRows}, escalated=${entry.escalated}, pending=${entry.pending})`);
  }
  if (pendingDrafts.length === 0) console.log('OK: هیچ draft اعمال‌نشدهٔ غیرارجاعی وجود ندارد.');
}

if (check && pendingDrafts.length > 0) process.exit(1);
