/**
 * ممیزی کامل کیفیت فلش‌کارت‌های فعال و تولید گزارش قابل‌ماشین‌خوانی.
 *
 * خروجی: content/audit/flashcard-quality-report.json
 * اجرا: node --import tsx scripts/audit/flashcard-quality.mts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BUILT_IN_STUDY_DECK, DECK_STATS } from '../../src/data/flashcardDeck';
import { resolveFlashcardSubjectId } from '../../src/lib/subjectFilter';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

const byCourse: Record<string, number> = {};
const byResolvedSubject: Record<string, number> = {};
const byType: Record<string, number> = {};
const items = BUILT_IN_STUDY_DECK.map((card) => {
  byCourse[card.courseId] = (byCourse[card.courseId] ?? 0) + 1;
  const resolvedSubject = resolveFlashcardSubjectId(card);
  const subjectKey = resolvedSubject ?? 'unmapped';
  byResolvedSubject[subjectKey] = (byResolvedSubject[subjectKey] ?? 0) + 1;
  byType[card.type] = (byType[card.type] ?? 0) + 1;

  const frontWords = card.front.trim().split(/\s+/).filter(Boolean).length;
  const issues: string[] = [];
  if (!resolvedSubject) issues.push('unmapped_subject');
  if (card.courseId.toLowerCase() === 'bus') issues.push('ambiguous_course_id_bus');
  if (frontWords <= 2 && card.type === 'term') issues.push('short_term_front');
  if (card.back.length > 260) issues.push('long_back_split_candidate');
  if (/(^|\s)و(\s|$)/.test(card.front) && card.back.length > 160) issues.push('multi_concept_candidate');
  if (/\?{3,}/.test(card.front) || /\?{3,}/.test(card.back)) issues.push('ocr_corruption');
  if (!card.source || !card.source.trim()) issues.push('missing_source');

  return {
    id: card.id,
    courseId: card.courseId,
    resolvedSubject,
    type: card.type,
    frontWords,
    backLength: card.back.length,
    source: card.source,
    issues,
    needsRewrite: issues.some((i) =>
      i === 'short_term_front' || i === 'long_back_split_candidate' || i === 'multi_concept_candidate' || i === 'ocr_corruption',
    ),
  };
});

const report = {
  schema: 'ael.flashcard-quality-report.v1',
  generatedAt: new Date().toISOString(),
  deckStats: DECK_STATS,
  totals: {
    builtInActive: BUILT_IN_STUDY_DECK.length,
    unmappedSubject: items.filter((i) => i.issues.includes('unmapped_subject')).length,
    ambiguousBus: items.filter((i) => i.issues.includes('ambiguous_course_id_bus')).length,
    shortTermFront: items.filter((i) => i.issues.includes('short_term_front')).length,
    longBackSplitCandidate: items.filter((i) => i.issues.includes('long_back_split_candidate')).length,
    multiConceptCandidate: items.filter((i) => i.issues.includes('multi_concept_candidate')).length,
    ocrCorruption: items.filter((i) => i.issues.includes('ocr_corruption')).length,
    needsRewrite: items.filter((i) => i.needsRewrite).length,
    byCourse,
    byResolvedSubject,
    byType,
  },
  items,
};

const outPath = join(root, 'content/audit/flashcard-quality-report.json');
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(report.totals, null, 2));
