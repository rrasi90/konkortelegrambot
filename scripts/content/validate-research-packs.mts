/**
 * اعتبارسنجی بستهٔ محتوایی تحقیقی (Research-Based Course Pack).
 *
 * قواعد سخت:
 *  - هر واحد دانش دست‌کم یک منبع با locator واقعی دارد.
 *  - هر کارت به یک واحد دانش موجود وصل است و سطح L1/L2/L3 دارد.
 *  - منبعی که دسترسی‌اش تأیید نشده نمی‌تواند شاهد ادعا باشد.
 *  - متن خام سؤال کنکور، کلید پاسخ یا ادعای صفحه در بسته نمی‌آید.
 *
 * اجرا: node --import tsx scripts/content/validate-research-packs.mts
 */
import fs from 'node:fs';
import path from 'node:path';

export interface ResearchSource {
  id: string;
  type: string;
  title: string;
  authors: string[];
  publisher?: string;
  year: number | null;
  locator: { kind: string; value: string | null; section?: string };
  topics: string[];
  access: string;
  rights: string;
  claimScope: string;
  isbn?: string;
  edition?: string;
  translators?: string[];
}

export interface KnowledgeUnit {
  id: string;
  type: string;
  title: string;
  statement: string;
  formula?: string;
  variables?: string[];
  evidenceIds: string[];
  skill: string;
  level: string;
  validity: { kind: string };
  status: string;
}

export interface ResearchCard {
  id: string;
  unitId: string;
  layer: 'L1' | 'L2' | 'L3';
  front: string;
  back: string;
  tags: string[];
  evidenceIds: string[];
}

export interface ResearchPack {
  schemaVersion: number;
  packId: string;
  title: string;
  courseSectionId: string;
  contentOrigin: string;
  rightsStatus: string;
  status: string;
  sources: ResearchSource[];
  knowledgeUnits: KnowledgeUnit[];
  flashcards: ResearchCard[];
}

const VERIFIED_ACCESS = new Set(['verified_table_of_contents', 'verified_table_of_contents_and_excerpt', 'verified_full_text']);
const RIGHTS_ALLOWED_FOR_EVIDENCE = new Set(['citation_only', 'public_domain', 'licensed']);

/** منبعی که شاهد است باید دسترسی و حقوقش تأیید شده باشد. */
export const isEvidenceSource = (source: ResearchSource): boolean =>
  VERIFIED_ACCESS.has(source.access) &&
  RIGHTS_ALLOWED_FOR_EVIDENCE.has(source.rights) &&
  typeof source.locator?.value === 'string' &&
  source.locator.value.length > 0;

export function validateResearchPack(pack: ResearchPack): string[] {
  const errors: string[] = [];

  if (pack.contentOrigin !== 'research_based' && pack.contentOrigin !== 'book_aligned') {
    errors.push(`contentOrigin نامعتبر: ${pack.contentOrigin}`);
  }
  if (pack.contentOrigin === 'research_based' && pack.rightsStatus === 'book_derived') {
    errors.push('بستهٔ تحقیقی نباید منشأ کتابی داشته باشد.');
  }

  const sourceById = new Map(pack.sources.map((source) => [source.id, source]));
  if (sourceById.size !== pack.sources.length) errors.push('شناسهٔ منبع تکراری است.');
  for (const source of pack.sources) {
    if (!source.locator || typeof source.locator !== 'object') errors.push(`منبع ${source.id} بدون locator است.`);
    if (isEvidenceSource(source) && (source.year === null || !source.publisher)) {
      errors.push(`منبع شاهد ${source.id} سال یا ناشر ندارد.`);
    }
  }

  const unitIds = new Set<string>();
  for (const unit of pack.knowledgeUnits) {
    if (unitIds.has(unit.id)) errors.push(`واحد دانش تکراری: ${unit.id}`);
    unitIds.add(unit.id);
    if (!unit.statement || unit.statement.trim().length < 30) {
      errors.push(`واحد ${unit.id} گزارهٔ کافی ندارد.`);
    }
    if (unit.evidenceIds.length === 0) errors.push(`واحد ${unit.id} بدون شاهد است.`);
    for (const evidenceId of unit.evidenceIds) {
      const source = sourceById.get(evidenceId);
      if (!source) errors.push(`واحد ${unit.id} به منبع ناموجود ${evidenceId} ارجاع می‌دهد.`);
      else if (!isEvidenceSource(source)) errors.push(`واحد ${unit.id} به منبع تأییدنشده ${evidenceId} ارجاع می‌دهد.`);
    }
    if (unit.formula && (!unit.variables || unit.variables.length === 0)) {
      errors.push(`واحد فرمولی ${unit.id} متغیرها را تعریف نکرده است.`);
    }
  }

  const cardIds = new Set<string>();
  const frontSeen = new Set<string>();
  for (const card of pack.flashcards) {
    if (cardIds.has(card.id)) errors.push(`کارت تکراری: ${card.id}`);
    cardIds.add(card.id);
    if (!unitIds.has(card.unitId)) errors.push(`کارت ${card.id} به واحد ناموجود ${card.unitId} وصل است.`);
    if (!['L1', 'L2', 'L3'].includes(card.layer)) errors.push(`کارت ${card.id} سطح نامعتبر دارد.`);
    if (!card.front.trim() || !card.back.trim()) errors.push(`کارت ${card.id} صورت یا پاسخ خالی دارد.`);
    if (card.front.length > 240) errors.push(`کارت ${card.id} صورت بلندتر از ۲۴۰ نویسه دارد.`);
    if (card.layer === 'L1' && card.back.length > 220) errors.push(`کارت ${card.id} پاسخ L1 بلندتر از حد است.`);
    if (['L2', 'L3'].includes(card.layer) && card.back.length > 320) errors.push(`کارت ${card.id} پاسخ L2/L3 بلندتر از حد است.`);
    const frontKey = card.front.replace(/\s+/g, ' ').trim();
    if (frontSeen.has(frontKey)) errors.push(`کارت ${card.id} صورت تکراری دارد.`);
    frontSeen.add(frontKey);
    if (card.evidenceIds.length === 0) errors.push(`کارت ${card.id} بدون شاهد است.`);
    for (const evidenceId of card.evidenceIds) {
      const source = sourceById.get(evidenceId);
      if (!source) errors.push(`کارت ${card.id} به منبع ناموجود ${evidenceId} ارجاع می‌دهد.`);
      else if (!isEvidenceSource(source)) errors.push(`کارت ${card.id} به منبع تأییدنشده ${evidenceId} ارجاع می‌دهد.`);
    }
    if (/گزینهٔ? ?[۱1]/.test(card.front + card.back)) errors.push(`کارت ${card.id} متن گزینه‌های آزمون را حمل می‌کند.`);
  }

  const layers = new Set(pack.flashcards.map((card) => card.layer));
  if (!layers.has('L1') || !layers.has('L2') || !layers.has('L3')) {
    errors.push('بستهٔ پایلوت باید هر سه سطح L1، L2 و L3 را داشته باشد.');
  }

  return errors;
}

const PACK_DIR = 'content/research-packs';

const main = (): void => {
  const files = fs.existsSync(PACK_DIR)
    ? fs.readdirSync(PACK_DIR, { recursive: true })
        .map((entry) => String(entry))
        .filter((entry) => entry.endsWith('.json'))
    : [];
  let failed = 0;
  for (const relative of files) {
    const fullPath = path.join(PACK_DIR, relative);
    const pack = JSON.parse(fs.readFileSync(fullPath, 'utf8')) as ResearchPack;
    const errors = validateResearchPack(pack);
    if (errors.length > 0) {
      failed += 1;
      console.error(`✗ ${relative}`);
      for (const error of errors) console.error(`  - ${error}`);
    } else {
      console.log(
        `✓ ${relative} | units: ${pack.knowledgeUnits.length} | cards: ${pack.flashcards.length} | status: ${pack.status}`
      );
    }
  }
  if (files.length === 0) console.log('هیچ بستهٔ تحقیقی یافت نشد.');
  if (failed > 0) process.exit(1);
};

if (process.argv[1]?.includes('validate-research-packs')) main();
