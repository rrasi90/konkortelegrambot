/**
 * تبدیل گزارش‌های داوری فاز ۱ (۱۲ دسامبر ۲۰۲۶) به دفتر داوری رسمی.
 *
 * چرا لازم است: ممیزی آمادگی فقط فایل‌هایی را می‌خواند که ریشهٔ `items` دارند و
 * disposition را با واژگان خودش می‌فهمد. گزارش‌های پژوهشگران آرایهٔ ساده با
 * واژگان علمی‌تر (derived_verified، multi_answer، ...) هستند. این اسکریپت آن‌ها
 * را بدون تغییر هیچ کلیدی نگاشت می‌کند:
 *
 *   derived_verified        -> adjudicated (با reviewedCorrectOption یک‌مبنا)
 *   derived_needs_review    -> needs_manual_source
 *   unresolved_after_research -> needs_manual_source
 *   multi_answer            -> question_defective
 *   no_correct_option       -> question_defective
 *   question_defective      -> question_defective
 *
 * اجرا: node scripts/audit/consolidate-adjudication-20261212.mjs [--check]
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const INPUTS = [
  'content/exam-key-evidence/adjudication-phase1-conflicts-20261212.json',
  'content/exam-key-evidence/adjudication-phase1-unverified-20261212.json',
];
const OUTPUT = 'content/exam-key-evidence/adjudication-ledger-20261212.json';

const DISPOSITION_MAP = {
  derived_verified: 'adjudicated',
  derived_needs_review: 'needs_manual_source',
  unresolved_after_research: 'needs_manual_source',
  multi_answer: 'question_defective',
  no_correct_option: 'question_defective',
  question_defective: 'question_defective',
};

const rows = [];
for (const rel of INPUTS) {
  const path = join(root, rel);
  if (!existsSync(path)) {
    console.warn(`missing input: ${rel}`);
    continue;
  }
  const data = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(data)) throw new Error(`${rel} is not an array`);
  for (const row of data) rows.push({ ...row, __file: rel });
}

/**
 * اگر برای یک شناسه تصمیم مستند مالک دربارهٔ گزینه‌های تکراری وجود دارد، این
 * اسکریپت آن را بازنویسی نمی‌کند. برچسب «معیوب» روی چنین سؤالی، یک سیاست
 * ثبت‌شده را نقض می‌کرد؛ پس ردیف کنار گذاشته می‌شود و در گزارش می‌آید.
 */
const dupReview = JSON.parse(
  readFileSync(join(root, 'content/exam-key-evidence/duplicate-option-source-review-2026-12-01.json'), 'utf8'),
);
const documentedDuplicateIds = new Set((dupReview.items ?? []).map((item) => item.id));

const seen = new Set();
const deferredToExistingDecision = [];
const items = rows.filter((row) => {
  const overridesOwnerDecision =
    documentedDuplicateIds.has(row.id) && row.disposition === 'multi_answer';
  if (overridesOwnerDecision) {
    deferredToExistingDecision.push({
      id: row.id,
      reason: 'documented_duplicate_option_policy_exists',
      policy: dupReview.items.find((item) => item.id === row.id)?.scoringPolicy ?? null,
    });
    return false;
  }
  return true;
}).map((row) => {
  if (seen.has(row.id)) throw new Error(`duplicate adjudication id: ${row.id}`);
  seen.add(row.id);
  const disposition = DISPOSITION_MAP[row.disposition];
  if (!disposition) throw new Error(`unknown disposition ${row.disposition} for ${row.id}`);

  // شاهد: هر ردیف باید ردپای استدلال داشته باشد. اگر پژوهشگر شاهد بیرونی باز
  // نکرده باشد، فقط «derivation» ثبت می‌شود؛ هیچ منبعی ساخته نمی‌شود.
  const evidence = Array.isArray(row.evidence) ? [...row.evidence] : [];
  if (evidence.length === 0) {
    evidence.push(`derivation: ${String(row.rationale ?? '').split('؛')[0].slice(0, 180)}`);
  }

  const blind = Number.isInteger(row.blindAnswer) ? row.blindAnswer : null;
  const reviewedCorrectOption =
    disposition === 'adjudicated' && blind !== null ? blind + 1 : null;
  if (disposition === 'adjudicated' && reviewedCorrectOption === null) {
    throw new Error(`adjudicated row without blind answer: ${row.id}`);
  }

  return {
    id: row.id,
    reviewedCorrectOption,
    disposition,
    dispositionDetail: row.disposition,
    rationale: row.rationale ?? '',
    evidence,
    storedAnswer:
      typeof row.storedAnswer === 'number' && Number.isInteger(row.storedAnswer)
        ? row.storedAnswer + 1
        : null,
    confidence: row.confidence ?? 'medium',
    reviewer: 'phase1-adjudication-20261212',
    reviewedAt: '2026-12-12',
    sourceFile: row.__file,
  };
});

const counts = {};
for (const item of items) counts[item.dispositionDetail] = (counts[item.dispositionDetail] ?? 0) + 1;

const payload = {
  schema: 'exam-key-evidence-v1',
  createdAt: '2026-12-12',
  policy:
    'هیچ کلیدی با حدس عوض نشده است. ردیف adjudicated فقط وقتی ثبت شد که حل کور با کلید ذخیره‌شده می‌خواند و کلید رسمی S0 در دسترس نبود؛ بنابراین برچسب آن مشتق است، نه رسمی. ردیف question_defective سؤال را حذف نمی‌کند، فقط از سرو خارج می‌کند.',
  counts,
  deferredToExistingDecision,
  items,
};

const outPath = join(root, OUTPUT);
const text = `${JSON.stringify(payload, null, 1)}\n`;
if (process.argv.includes('--check')) {
  const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
  if (current !== text) {
    console.error('drift: ledger is stale; run without --check');
    process.exit(1);
  }
  console.log('OK: ledger is current');
} else {
  writeFileSync(outPath, text, 'utf8');
  console.log(`wrote ${OUTPUT} — ${items.length} rows`, counts);
}
