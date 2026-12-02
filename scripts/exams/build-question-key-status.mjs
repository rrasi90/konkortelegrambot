#!/usr/bin/env node
/**
 * ساخت نگاشت وضعیت کلید پاسخ از شواهد موجود.
 *
 * منبع حقیقت، همان شواهدی است که `audit:exam-bank` بر آن ratchet دارد:
 *   - content/exam-key-evidence/key-debt-baseline.json (کلید مفقود ثبت‌شده)
 *   - content/exam-key-evidence/known-key-conflicts.json (تعارض داوری‌شده)
 * هیچ وضعیتی از روی نام فایل یا حدس ساخته نمی‌شود؛ هر رکورد یا از این دو
 * شاهد می‌آید یا از ستون canonical `questions.verification_status`.
 *
 * اجرا: node scripts/exams/build-question-key-status.mjs [--check]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const evidenceDir = path.join(root, 'content', 'exam-key-evidence');
const outputPath = path.join(root, 'apps', 'worker', 'src', 'data', 'question-key-status.json');

const debt = JSON.parse(readFileSync(path.join(evidenceDir, 'key-debt-baseline.json'), 'utf8'));
const conflicts = JSON.parse(readFileSync(path.join(evidenceDir, 'known-key-conflicts.json'), 'utf8'));

const missing = [...new Set([...(debt.missingServerKeys?.['ارشد'] ?? []), ...(debt.missingServerKeys?.['دکتری'] ?? [])])].sort();
const disputed = [
  ...new Set(
    (conflicts.conflicts ?? [])
      .filter((row) => row.verdict !== 'bank_correct')
      .map((row) => row.id),
  ),
].sort();
const overlap = disputed.filter((id) => missing.includes(id));

const payload = {
  generatedAt: debt.generatedAt ?? null,
  policy:
    'این فایل وضعیت کلید را فقط از شواهد موجود می‌سازد: کلید مفقود از ratchet بدهی کلید، تعارض از دفتر تعارض‌های داوری‌شده. «داشتن correctOption» کلید تأییدشده نیست؛ کلید تأییدشده فقط از ستون verification_status=verified پایگاه داده می‌آید.',
  sources: [
    'content/exam-key-evidence/key-debt-baseline.json',
    'content/exam-key-evidence/known-key-conflicts.json',
  ],
  counts: { missing: missing.length, disputed: disputed.length, overlap: overlap.length },
  missing,
  disputed,
  sourceConfirmedOptionDefects: debt.sourceConfirmedOptionDefects ?? [],
};

const serialized = `${JSON.stringify(payload, null, 2)}\n`;
if (process.argv.includes('--check')) {
  const current = readFileSync(outputPath, 'utf8');
  if (current !== serialized) {
    console.error('وضعیت کلید با شواهد همگام نیست؛ build-question-key-status.mjs را بدون --check اجرا کنید.');
    process.exit(1);
  }
  console.log(`وضعیت کلید همگام است: ${missing.length} مفقود، ${disputed.length} متعارض.`);
} else {
  writeFileSync(outputPath, serialized);
  console.log(`نوشته شد: ${path.relative(root, outputPath)} (${missing.length} مفقود، ${disputed.length} متعارض)`);
}
