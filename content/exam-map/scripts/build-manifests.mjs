// Build per-exam question/flashcard manifests from the canonical registry.
// Deterministic: sorted keys, no timestamps inside data files.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const reg = JSON.parse(read('apps/worker/src/data/canonical-question-registry.json'));
const recs = reg.records || [];

function manifest(level, setCode) {
  const rows = recs.filter(
    (r) => r.examLevel === level && (!setCode || r.examSetCode === setCode),
  );
  const byYear = {};
  for (const r of rows) {
    const y = String(r.examYear || '—');
    byYear[y] = byYear[y] || { count: 0, questionIds: [] };
    byYear[y].count++;
    byYear[y].questionIds.push(r.questionId);
  }
  for (const y of Object.keys(byYear)) byYear[y].questionIds.sort();
  return {
    sourceRegistry: 'apps/worker/src/data/canonical-question-registry.json',
    note: 'شناسهٔ سؤال‌های canonical فقط فهرست می‌شوند؛ متن سؤال در فایل‌های بانک می‌ماند و تکثیر نمی‌شود.',
    total: rows.length,
    byYear,
  };
}

const write = (rel, data) => {
  const p = path.join(ROOT, rel);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 1) + '\n');
};

write('content/exam-map/exams/sanjesh/master/1142-management/question-manifest.json', manifest('master', null));
write('content/exam-map/exams/sanjesh/doctorate/2162-management/question-manifest.json', manifest('doctorate', '2162'));
write('content/exam-map/exams/sanjesh/doctorate/2169-entrepreneurship-tech/question-manifest.json', manifest('doctorate', '2169'));

const fc = read('src/data/flashcards.ts');
const ids = [...fc.matchAll(/id:\s*["']([^"']+)["']/g)].map((m) => m[1]);
write('content/exam-map/exams/sanjesh/master/1142-management/flashcard-manifest.json', {
  count: ids.length,
  note: 'شناسه‌های canonical فلش‌کارت در src/data/flashcards.ts زندگی می‌کنند؛ بین مسیر ارشد ۱۱۴۲ و دکتری ۲۱۶۲ مشترک‌اند و تکثیر نمی‌شوند.',
  ids,
});
console.log('manifests written; flashcard-like ids:', ids.length);
