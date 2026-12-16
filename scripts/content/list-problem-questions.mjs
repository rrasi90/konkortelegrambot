#!/usr/bin/env node
// فهرست سؤال‌های مشکل‌دار را از خروجی ممیزی آمادگی می‌سازد.
// اجرا: node scripts/content/list-problem-questions.mjs
// خروجی: content/audit/problem-questions.md و content/audit/problem-questions.csv
import fs from "node:fs";

const audit = JSON.parse(fs.readFileSync("content/audit/question-readiness.json", "utf8"));
const outMd = "content/audit/problem-questions.md";
const outCsv = "content/audit/problem-questions.csv";

const LABELS = {
  answer_incorrect_or_invalid: "پاسخ نادرست یا نامعتبر",
  answer_conflict: "تعارض در پاسخ",
  answer_unverified: "پاسخ تأییدنشده",
  explanation_incorrect_or_conflicting: "توضیح نادرست یا متعارض",
  explanation_missing: "توضیح نبود",
  explanation_insufficient: "توضیح ناکافی",
};
const ORDER = Object.keys(LABELS);

const problems = audit.rows
  .filter((row) => ORDER.includes(row.primaryStatus))
  .map((row) => ({
    id: row.questionId,
    subject: row.subject ?? "-",
    status: row.primaryStatus,
    label: LABELS[row.primaryStatus] ?? row.primaryStatus,
    answerReason: row.answer?.reason ?? "-",
    keyIndex: row.answer?.keyIndex ?? "-",
    correctOption: row.answer?.correctOption ?? "-",
    explanationKind: row.explanation?.kind ?? "-",
    explanationScore: row.explanation?.score ?? "-",
    defects: (row.explanation?.defects ?? []).join(" "),
    action: row.recommendedAction ?? "-",
  }))
  .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.subject.localeCompare(b.subject) || a.id.localeCompare(b.id));

const byStatus = new Map(ORDER.map((s) => [s, 0]));
const bySubject = new Map();
for (const row of problems) {
  byStatus.set(row.status, byStatus.get(row.status) + 1);
  const key = row.subject;
  const bucket = bySubject.get(key) ?? { total: 0, hard: 0 };
  bucket.total += 1;
  if (row.status.startsWith("answer_") || row.status.startsWith("explanation_incorrect")) bucket.hard += 1;
  bySubject.set(key, bucket);
}

const csvEscape = (value) => `"${String(value).replace(/"/g, '""')}"`;
const csvHeader = ["id", "subject", "status", "label", "answerReason", "keyIndex", "correctOption", "explanationKind", "explanationScore", "defects", "action"];
const csvLines = [csvHeader.join(","), ...problems.map((row) => csvHeader.map((k) => csvEscape(row[k])).join(","))];
fs.writeFileSync(outCsv, `\uFEFF${csvLines.join("\n")}\n`);

const md = [
  "# فهرست سؤال‌های مشکل‌دار",
  "",
  `- کل سؤال‌های مشکل‌دار: ${problems.length}`,
  `- از این میان مشکل پاسخ یا توضیح نادرست: ${problems.filter((r) => r.status.startsWith("answer_") || r.status.startsWith("explanation_incorrect")).length}`,
  "",
  "## شمار بر پایهٔ وضعیت",
  "",
  "| وضعیت | برچسب | تعداد |",
  "| --- | --- | --- |",
  ...ORDER.map((s) => `| ${s} | ${LABELS[s]} | ${byStatus.get(s)} |`),
  "",
  "## شمار بر پایهٔ درس",
  "",
  "| درس | کل مشکل‌دار | مشکل پاسخ یا توضیح نادرست |",
  "| --- | --- | --- |",
  ...[...bySubject.entries()]
    .sort((a, b) => b[1].total - a[1].total)
    .map(([subject, c]) => `| ${subject} | ${c.total} | ${c.hard} |`),
  "",
  "## ردیف‌ها",
  "",
  "| شناسه | درس | وضعیت | دلیل پاسخ | کلید | گزینهٔ کلید | نوع توضیح | نمره |",
  "| --- | --- | --- | --- | --- | --- | --- | --- |",
  ...problems.map((r) => `| ${r.id} | ${r.subject} | ${r.label} | ${r.answerReason} | ${r.keyIndex} | ${r.correctOption} | ${r.explanationKind} | ${r.explanationScore} |`),
  "",
];
fs.writeFileSync(outMd, md.join("\n"));

console.log(JSON.stringify({ total: problems.length, byStatus: Object.fromEntries(byStatus), subjects: Object.fromEntries(bySubject) }, null, 1));
console.log(`نوشته شد: ${outMd} و ${outCsv}`);
