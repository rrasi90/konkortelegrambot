/**
 * اعمال کلیدهای بازداوری‌شدهٔ ۲۰۲۶-۱۲-۰۱ روی بانک محتوایی.
 *
 * چرا این اسکریپت لازم است: گزارش `adjudicated-docx-conflicts-2026-12-01.json`
 * ۹۹ کلید را با استدلال بازداوری کرد و ۳۸ مورد را برای اجرا علامت زد
 * (`runtimeKeysToUpdate: 38`). آن مقدارها فقط در رجیستری سرو‌شده اعمال شدند و
 * بانک محتوایی (`content/questions/bank-*.json`) دست‌نخورده ماند؛ نتیجه این شد
 * که ابزار ممیزی همان ۳۸ سؤال را «کلید کلاینت با شاهد بانک نمی‌خواند» گزارش کند.
 * این اسکریپت همان تصمیم ثبت‌شده را روی بانک اجرا می‌کند.
 *
 * قواعد سخت:
 *   - فقط `disposition === 'adjudicated'` اعمال می‌شود.
 *   - `question_defective` و `needs_manual_source` با کلید حدسی پر نمی‌شوند.
 *   - شمارهٔ گزینه در گزارش یک‌مبنا و `correctOption` بانک صفرمبناست.
 *   - متن توضیح، تصمیم، منبع جدول Word و کلید پیشین را برای audit trail نگه می‌دارد.
 *   - اجرای دوباره بی‌اثر است (idempotent) و `--check` فقط drift را گزارش می‌کند.
 *
 * اجرا:
 *   node --import tsx scripts/exams/apply-adjudicated-keys.mts          # اعمال
 *   node --import tsx scripts/exams/apply-adjudicated-keys.mts --check  # فقط بررسی
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** دفترهای داوری به ترتیب زمان؛ دفتر تازه‌تر همان شناسه را بازنویسی می‌کند. */
const ledgerPaths = [
  join(root, 'content', 'exam-key-evidence', 'adjudicated-docx-conflicts-2026-12-01.json'),
  join(root, 'content', 'exam-key-evidence', 'adjudicated-keys-2026-12-07.json'),
  join(root, 'content', 'exam-key-evidence', 'adjudication-ledger-20261212.json'),
];

/** شناسه‌هایی که توضیح هفت‌بخشی آن‌ها عامدانه جای یادداشت داوری را گرفته است. */
const rewrittenExplanationIds = (() => {
  const path = join(root, 'content', 'explanations', 'applied.json');
  try {
    const doc = JSON.parse(readFileSync(path, 'utf8')) as {
      batches?: Record<string, { ids?: string[] }>;
    };
    return new Set(Object.values(doc.batches ?? {}).flatMap((batch) => batch.ids ?? []));
  } catch {
    return new Set<string>();
  }
})();

interface LedgerItem {
  id: string;
  questionNumber?: number;
  docxKey?: number | null;
  previousKey?: number | null;
  reviewedCorrectOption?: number | null;
  ownerDecision?: boolean;
  disposition: 'adjudicated' | 'question_defective' | 'needs_manual_source' | string;
  rationale?: string;
  /** متن آموزشی آماده؛ اگر نباشد از rationale ساخته می‌شود. */
  explanation?: string;
}

interface BankRow {
  id: string;
  options?: string[];
  correctOption?: number;
  explanation?: string;
}

interface BankFile {
  questions?: BankRow[];
}

const banks = ['arshad', 'phd'] as const;
const explainMarker = 'کلید بازداوری ۲۰۲۶-۱۲-۰۱';

/** متن توضیح با provenance کامل و بدون حذف سابقهٔ کلید. */
function adjudicatedExplanation(item: LedgerItem): string {
  if (item.explanation && item.explanation.trim().length > 0) return item.explanation.trim();
  const parts = [`${explainMarker} (docx-key-table-vs-evidence-registered): ${item.rationale ?? 'بدون استدلال ثبت‌شده'}`];
  if (item.docxKey) parts.push(`کلید جدول Word: گزینهٔ ${item.docxKey}`);
  if (item.previousKey) parts.push(`کلید پیشین بانک: گزینهٔ ${item.previousKey}`);
  parts.push(`این پاسخ کلید رسمی نیست و از بازداوری مستقل با استدلال آمده است.`);
  return `${parts.join('؛ ')}.`;
}

function main() {
  const checkOnly = process.argv.includes('--check');
  const byId = new Map<string, LedgerItem>();
  for (const path of ledgerPaths) {
    const ledger = JSON.parse(readFileSync(path, 'utf8')) as { items: LedgerItem[] };
    for (const item of ledger.items) byId.set(item.id, item);
  }
  // Owner-approved research (2026-12-24) is the newest layer and overrides older
  // dispositions for the same id. Explanations are owned by explanation batches.
  const ownerLedgerPath = join(root, 'content', 'exam-key-evidence', 'owner-approved-research-decisions-20261224.json');
  const ownerLedger = JSON.parse(readFileSync(ownerLedgerPath, 'utf8')) as {
    items: Array<{ id: string; target_correct_option: number; target_option_number?: number }>;
  };
  for (const item of ownerLedger.items) {
    byId.set(item.id, {
      id: item.id,
      reviewedCorrectOption:
        typeof item.target_option_number === 'number' ? item.target_option_number : item.target_correct_option + 1,
      disposition: 'adjudicated',
      ownerDecision: true,
    });
  }
  const adjudicated = [...byId.values()].filter((item) => item.disposition === 'adjudicated');

  let changed = 0;
  let alreadyApplied = 0;
  const problems: string[] = [];
  const drift: string[] = [];

  for (const bank of banks) {
    const path = join(root, 'content', 'questions', `bank-official_traced_${bank}.json`);
    const raw = readFileSync(path, 'utf8');
    const doc = JSON.parse(raw) as BankFile;
    const rows = doc.questions ?? [];
    const byId = new Map(rows.map((row) => [row.id, row]));
    let bankChanged = 0;

    for (const item of adjudicated) {
      const row = byId.get(item.id);
      if (!row) continue;
      const options = row.options ?? [];
      const reviewed = item.reviewedCorrectOption;
      if (typeof reviewed !== 'number' || reviewed < 1 || reviewed > options.length) {
        problems.push(`${item.id}: reviewedCorrectOption خارج از بازه (${String(reviewed)} / ${options.length})`);
        continue;
      }
      const target = reviewed - 1;
      if (item.ownerDecision) {
        if (row.correctOption === target) {
          alreadyApplied += 1;
          continue;
        }
        drift.push(`${item.id}: bank ${String(row.correctOption)} -> owner ${target}`);
        if (checkOnly) continue;
        row.correctOption = target;
        bankChanged += 1;
        continue;
      }
      const expectedExplanation = adjudicatedExplanation(item);

      // توضیح آموزشی کاملِ batchها جای یادداشت داوری را می‌گیرد؛ معیار: طول
      // دست‌کم ۳۲۰ نویسه و نشانگر صریح بازداوری/«کلید رسمی نیست» در متن.
      const explanationText = row.explanation ?? '';
      const hasMarker = /کلید بازداوری|یادداشت بازداوری|کلید رسمی نیست/.test(explanationText);
      const hasFullRewrite =
        hasMarker && (explanationText.length >= 320 || explanationText.includes('کلید رسمی نیست'));
      const supersededByRewrite =
        row.correctOption === target && (rewrittenExplanationIds.has(item.id) || hasFullRewrite);
      if ((row.correctOption === target && row.explanation === expectedExplanation) || supersededByRewrite) {
        alreadyApplied += 1;
        continue;
      }
      drift.push(`${item.id}: بانک ${String(row.correctOption)} → بازداوری ${target}`);
      if (checkOnly) continue;
      row.correctOption = target;
      row.explanation = expectedExplanation;
      bankChanged += 1;
    }

    if (bankChanged > 0) {
      const next = `${JSON.stringify(doc, null, 2)}\n`;
      writeFileSync(path, next, 'utf8');
      console.log(`updated content/questions/bank-official_traced_${bank}.json (+${bankChanged} key)`);
    }
    changed += bankChanged;
  }

  console.log(
    `adjudicated items: ${adjudicated.length} | applied now: ${changed} | already matching: ${alreadyApplied} | invalid: ${problems.length}`,
  );
  for (const problem of problems) console.log(`PROBLEM ${problem}`);

  if (checkOnly && drift.length > 0) {
    console.error(`DRIFT: ${drift.length} کلید بانک با گزارش بازداوری یکی نیست`);
    for (const line of drift.slice(0, 10)) console.error(`  ${line}`);
    process.exitCode = 1;
  }
  if (problems.length > 0) process.exitCode = 1;
}

main();
