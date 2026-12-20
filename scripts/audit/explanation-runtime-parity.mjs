/**
 * ممیزی هم‌ترازی توضیحات تشریحی میان بانک رسمی و رجیستری Runtime سمت سرور.
 *
 * خروجی: content/audit/explanation-runtime-parity.json
 * اجرا: node scripts/audit/explanation-runtime-parity.mjs [--write]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const writeMode = process.argv.includes('--write');

const bankArshad = JSON.parse(readFileSync(join(root, 'content/questions/bank-official_traced_arshad.json'), 'utf8'));
const bankPhd = JSON.parse(readFileSync(join(root, 'content/questions/bank-official_traced_phd.json'), 'utf8'));

const bankRows = new Map();
for (const q of [...bankArshad.questions, ...bankPhd.questions]) {
  bankRows.set(q.id, q);
}

const serverSrc = readFileSync(join(root, 'apps/worker/src/data/client-bank-keys.server.ts'), 'utf8');
const serverRows = new Map();
for (const rawLine of serverSrc.split(/\r?\n/)) {
  const line = rawLine.trim();
  if (!line.startsWith('{ id: ') || !line.endsWith('},')) continue;
  const asJson = line
    .slice(0, -1)
    .replace(/([,\{]\s*)(id|bank|correctOption|explanation|trapNote): /g, '$1"$2": ');
  const entry = JSON.parse(asJson);
  serverRows.set(entry.id, entry);
}

let exactMatch = 0;
let bankOnly = 0;
let serverOnly = 0;
let keyConflicts = [];
let corruptSkipped = [];
let otherMismatches = [];

for (const [id, bank] of bankRows.entries()) {
  const server = serverRows.get(id);
  if (!server) {
    bankOnly++;
    continue;
  }
  if (typeof bank.correctOption === 'number' && bank.correctOption !== server.correctOption) {
    keyConflicts.push({ id, bankKey: bank.correctOption, serverKey: server.correctOption });
  }
  const be = (bank.explanation ?? '').trim();
  const se = (server.explanation ?? '').trim();
  if (be === se) {
    exactMatch++;
  } else if (/\?{4,}/.test(be)) {
    corruptSkipped.push({ id, bankLen: be.length, serverLen: se.length, reason: 'ocr_corruption_question_marks' });
  } else {
    otherMismatches.push({ id, bankLen: be.length, serverLen: se.length });
  }
}

for (const id of serverRows.keys()) {
  if (!bankRows.has(id) && !id.startsWith('sec.canary.')) serverOnly++;
}

const report = {
  schema: 'ael.explanation-runtime-parity.v1',
  generatedAt: new Date().toISOString(),
  totals: {
    bankArshad: bankArshad.questions.length,
    bankPhd: bankPhd.questions.length,
    bankTotal: bankRows.size,
    serverKeys: serverRows.size,
    exactMatch,
    bankOnly,
    serverOnly,
    keyConflicts: keyConflicts.length,
    corruptSkipped: corruptSkipped.length,
    otherMismatches: otherMismatches.length,
  },
  keyConflicts: keyConflicts.slice(0, 50),
  corruptSkipped,
  otherMismatches: otherMismatches.slice(0, 50),
};

if (writeMode) {
  const outPath = join(root, 'content/audit/explanation-runtime-parity.json');
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
}

console.log(JSON.stringify(report.totals, null, 2));
if (keyConflicts.length > 0) {
  console.error(`ERROR: ${keyConflicts.length} key conflicts detected.`);
  process.exit(1);
}
