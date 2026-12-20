/**
 * خروجی پایدار از دک مطالعهٔ داخلی برای ایمپورتر Rust.
 *
 * منبع: `BUILT_IN_STUDY_DECK` در `src/data/flashcardDeck.ts` (کارت‌های دست‌نویس
 * و کارت‌های متنی قابل‌استفادهٔ انکی؛ کارت‌های تصویری/ناقص همان‌جا قرنطینه شده‌اند).
 * نگاشت درس با `resolveFlashcardSubjectId` انجام می‌شود تا فیلتر سرور با فیلتر
 * کلاینت یکی باشد. هیچ کارتی `verified` علامت نمی‌خورد.
 *
 * اجرا:
 *   node --import tsx scripts/content/export-flashcards-bank.mts
 *   node --import tsx scripts/content/export-flashcards-bank.mts --out content/flashcards-bank.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { BUILT_IN_STUDY_DECK, DECK_STATS } from '../../src/data/flashcardDeck';
import { resolveFlashcardSubjectId } from '../../src/lib/subjectFilter';

const outArgIndex = process.argv.indexOf('--out');
const outPath =
  outArgIndex >= 0 && process.argv[outArgIndex + 1]
    ? path.resolve(process.argv[outArgIndex + 1])
    : path.resolve('content/flashcards-bank.json');

const seenIds = new Set<string>();
const bySubject: Record<string, number> = {};
const byOrigin: Record<string, number> = {};
const skipped = { duplicateId: 0, emptyText: 0 };
const cards: Array<Record<string, unknown>> = [];

for (const card of BUILT_IN_STUDY_DECK) {
  if (seenIds.has(card.id)) {
    skipped.duplicateId += 1;
    continue;
  }
  if (!card.front.trim() || !card.back.trim()) {
    skipped.emptyText += 1;
    continue;
  }
  seenIds.add(card.id);

  const subjectId = resolveFlashcardSubjectId(card);
  const subjectKey = subjectId ?? 'unmapped';
  bySubject[subjectKey] = (bySubject[subjectKey] ?? 0) + 1;
  byOrigin[card.origin] = (byOrigin[card.origin] ?? 0) + 1;

  cards.push({
    id: card.id,
    subjectId,
    courseId: card.courseId,
    chapter: card.tags[0] ?? '',
    topic: card.tags.slice(1).join('، ') || (card.nodeId ?? ''),
    cardType: card.type,
    layer: card.layer,
    difficulty: card.difficulty,
    front: card.front,
    back: card.back,
    sourceText: card.source,
    tags: card.tags,
    origin: card.origin,
    verified: false,
  });
}

const payload = {
  generatedAt: new Date().toISOString(),
  generator: 'scripts/content/export-flashcards-bank.mts',
  schema: 'flashcards-bank/1.0.0',
  note: 'خروجی خودکار از دک مطالعهٔ داخلی؛ کارت‌های تصویری و ناقص وارد نشده‌اند و هیچ کارتی verified نیست.',
  sourceStats: DECK_STATS,
  counts: {
    total: cards.length,
    verified: 0,
    bySubject,
    byOrigin,
    skipped,
  },
  cards,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
console.log(
  JSON.stringify({
    ok: true,
    out: path.relative(process.cwd(), outPath).replace(/\\/g, '/'),
    counts: payload.counts,
  }),
);
