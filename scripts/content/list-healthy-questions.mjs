#!/usr/bin/env node
// فهرست سؤال‌های کامل و سالم را از خروجی ممیزی آمادگی می‌سازد.
// اجرا: node scripts/content/list-healthy-questions.mjs
// خروجی: content/audit/healthy-questions.csv
import fs from "node:fs";

const audit = JSON.parse(fs.readFileSync("content/audit/question-readiness.json", "utf8"));
const outCsv = "content/audit/healthy-questions.csv";

const rows = audit.rows
  .filter((row) => row.primaryStatus === "complete")
  .map((row) => ({
    id: row.questionId,
    subject: row.subject ?? "-",
    degreeLevel: row.record?.examLevel ?? "-",
    examYear: row.record?.examYear ?? "-",
    correctOption: row.answer?.correctOption ?? "-",
    keyIndex: row.answer?.keyIndex ?? "-",
    explanationKind: row.explanation?.kind ?? "-",
    explanationScore: row.explanation?.score ?? "-",
    releaseStatus: row.releaseStatus ?? "-",
  }))
  .sort((a, b) => a.subject.localeCompare(b.subject) || a.id.localeCompare(b.id));

const csvEscape = (value) => `"${String(value).replace(/"/g, '""')}"`;
const header = [
  "id",
  "subject",
  "degreeLevel",
  "examYear",
  "correctOption",
  "keyIndex",
  "explanationKind",
  "explanationScore",
  "releaseStatus",
];
const lines = [header.join(","), ...rows.map((row) => header.map((k) => csvEscape(row[k])).join(","))];
fs.writeFileSync(outCsv, `\uFEFF${lines.join("\n")}\n`);

console.log(JSON.stringify({ total: rows.length, out: outCsv }));
