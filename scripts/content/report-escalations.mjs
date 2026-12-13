#!/usr/bin/env node
// گزارش تجمیعی ردیف‌های ارجاع‌شده (escalations) در همهٔ باندل‌های توضیح.
// خروجی: content/audit/explanation-escalations-aggregate.json و docs/audit/EXPLANATION_ESCALATIONS_FA.md
import fs from "node:fs";
import path from "node:path";

const root = "content/explanations";
const outJson = "content/audit/explanation-escalations-aggregate.json";
const outMd = "docs/audit/EXPLANATION_ESCALATIONS_FA.md";

const buckets = new Map();
let batchCount = 0;
let total = 0;

for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const file = path.join(root, entry.name, "escalations.json");
  if (!fs.existsSync(file)) continue;
  batchCount += 1;
  let doc;
  try {
    doc = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    continue;
  }
  const rows = Array.isArray(doc) ? doc : Array.isArray(doc.escalations) ? doc.escalations : [];
  for (const row of rows) {
    const reason = String(row.reason ?? row.code ?? "unspecified").trim() || "unspecified";
    const item = buckets.get(reason) ?? { reason, count: 0, questions: [] };
    item.count += 1;
    item.questions.push({
      id: row.id ?? row.questionId ?? null,
      batch: entry.name,
      note: row.note ?? row.detail ?? null,
    });
    buckets.set(reason, item);
    total += 1;
  }
}

const CATEGORIES = [
  ["شکل یا جدول", /شکل|نمودار|جدول|تصویر|figure|table/i],
  ["متن یا گزینهٔ بریده", /بریده|شکسته|ناقص|افتاد|کوتاه|truncat|missing_option/i],
  ["ناسازگاری کلید", /key_disagg?reement|کلید رسمی|با کلید|ناسازگار|key_mismatch|key_?conflict/i],
  ["نبود شاهد منبع", /منبع|شاهد|source|تصریح نشد|پشتیبانی نشد|نیافتیم|بازشده|no_exact_source|doi/i],
  ["ابهام صورت سؤال", /ابهام|ambiguous|یکتا ندارد|مبهم|دو پهلو/i],
  ["ناسازگاری عددی", /محاسب|فراوانی|عدد|ریال|درصد|به دست|نمی‌رسد|calc/i],
];

function categorize(reason) {
  for (const [name, pattern] of CATEGORIES) if (pattern.test(reason)) return name;
  return "سایر";
}

const categoryCounts = new Map();
for (const bucket of buckets.values()) {
  const name = categorize(bucket.reason);
  categoryCounts.set(name, (categoryCounts.get(name) ?? 0) + bucket.count);
}
const byCategory = [...categoryCounts.entries()]
  .map(([category, count]) => ({ category, count }))
  .sort((a, b) => b.count - a.count);

const reasons = [...buckets.values()].sort((a, b) => b.count - a.count || a.reason.localeCompare(b.reason));
const payload = {
  generatedAt: new Date().toISOString(),
  batchesScanned: batchCount,
  totalEscalated: total,
  byCategory,
  byReason: reasons.map((r) => ({ reason: r.reason, count: r.count, category: categorize(r.reason) })),
  rows: reasons.flatMap((r) =>
    r.questions.map((q) => ({ ...q, reason: r.reason, category: categorize(r.reason) })),
  ),
};

fs.mkdirSync(path.dirname(outJson), { recursive: true });
fs.writeFileSync(outJson, `${JSON.stringify(payload, null, 2)}\n`);

const lines = [
  "# گزارش تجمیعی ردیف‌های ارجاع‌شده",
  "",
  `تاریخ ساخت: ${payload.generatedAt}`,
  "",
  `- باندل‌های اسکن‌شده: ${batchCount}`,
  `- ردیف‌های ارجاع‌شده: ${total}`,
  "",
  "## دسته‌بندی کلی",
  "",
  "| دسته | تعداد |",
  "| --- | --- |",
  ...byCategory.map((r) => `| ${r.category} | ${r.count} |`),
  "",
  "## پرتکرارترین دلیل‌های خام",
  "",
  "| دلیل | دسته | تعداد |",
  "| --- | --- | --- |",
  ...reasons
    .slice(0, 20)
    .map((r) => `| ${r.reason.replace(/\|/g, "/").slice(0, 160)} | ${categorize(r.reason)} | ${r.count} |`),
  "",
  "## ردیف‌ها",
  "",
  "| شناسه | باندل | دسته | دلیل | یادداشت |",
  "| --- | --- | --- | --- | --- |",
  ...payload.rows.map(
    (r) =>
      `| ${r.id ?? "-"} | ${r.batch} | ${r.category} | ${String(r.reason).replace(/\|/g, "/").slice(0, 120)} | ${String(r.note ?? "-").replace(/\|/g, "/")} |`,
  ),
  "",
];

fs.mkdirSync(path.dirname(outMd), { recursive: true });
fs.writeFileSync(outMd, `${lines.join("\n")}\n`);

console.log(`باندل: ${batchCount} | ارجاع: ${total} | دسته: ${reasons.length}`);
console.log(`نوشته شد: ${outJson} و ${outMd}`);
