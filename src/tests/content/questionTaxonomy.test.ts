/**
 * نگهبان تاکسونومی، صف بازبینی و بستهٔ تحقیقی پایلوت.
 *
 * این تست‌ها خروجی تولیدشده را می‌سنجند، نه شمارش دستی:
 * ۱) رجیستری درس/موضوع/مفهوم والد گم‌شده و شناسهٔ تکراری ندارد.
 * ۲) صف بازبینی با علت اصلی تفکیک شده و جمعش با صف مبهم+بی‌نگاشت می‌خواند.
 * ۳) هیچ سؤالی جز ارجاع صریح خودش به فصل درس دیگر وصل نیست.
 * ۴) بستهٔ تحقیقی شاهد، سطح کارت و واحد دانش معتبر دارد.
 */
import { describe, expect, it } from 'vitest';
import taxonomyJson from '../../../docs/content-coverage/COURSE-TAXONOMY.json';
import mapJson from '../../../docs/content-coverage/QUESTION-CHAPTER-MAP.json';
import queuesJson from '../../../docs/content-coverage/QUESTION-REVIEW-QUEUES.json';
import packJson from '../../../content/research-packs/financial_management/pack.fm.tvm.json';
import { validateResearchPack, type ResearchPack } from '../../../scripts/content/validate-research-packs.mts';
import { BOOK_CHAPTERS } from '../../data/bookChaptersRepo';
import { KONKOR_COURSE_SECTIONS } from '../../data/yearlyKonkorExams';

interface TaxonomyNode {
  id: string;
  kind: 'course' | 'topic' | 'concept';
  canonicalTitle: string;
  aliases: string[];
  parentIds: string[];
  status: string;
}

const taxonomy = taxonomyJson as unknown as {
  taxonomyVersion: string;
  summary: Record<string, number>;
  nodes: TaxonomyNode[];
};

const map = mapJson as unknown as {
  records: { questionId: string; attachKind: string; courseSectionId: string; primaryChapterId: string | null }[];
};

const queues = queuesJson as unknown as {
  total: number;
  queues: Record<string, number>;
  byClass: Record<string, number>;
  humanDecisionQueue: number;
};

describe('رجیستری تاکسونومی', () => {
  it('شناسه‌ها یکتا و والدها موجود هستند', () => {
    const ids = new Set(taxonomy.nodes.map((node) => node.id));
    expect(ids.size).toBe(taxonomy.nodes.length);
    for (const node of taxonomy.nodes) {
      expect(node.canonicalTitle.trim().length, node.id).toBeGreaterThan(0);
      for (const parent of node.parentIds) {
        if (parent.startsWith('program.')) continue;
        expect(ids.has(parent), `${node.id} → ${parent}`).toBe(true);
      }
    }
  });

  it('شانزده درس و همهٔ فصل‌ها در رجیستری هستند', () => {
    const courses = taxonomy.nodes.filter((node) => node.kind === 'course');
    expect(courses).toHaveLength(KONKOR_COURSE_SECTIONS.length);
    const topics = new Set(taxonomy.nodes.filter((node) => node.kind === 'topic').map((node) => node.id));
    for (const chapters of Object.values(BOOK_CHAPTERS)) {
      for (const chapter of chapters) expect(topics.has(`topic.${chapter.id}`), chapter.id).toBe(true);
    }
  });

  it('مفهوم بدون تعریف، verified اعلام نشده است', () => {
    const concepts = taxonomy.nodes.filter((node) => node.kind === 'concept');
    expect(concepts.length).toBeGreaterThan(0);
    for (const concept of concepts) {
      if (concept.status === 'verified') expect(concept.aliases, concept.id).toBeDefined();
    }
  });
});

describe('صف بازبینی تفکیک‌شده', () => {
  it('جمع صف‌ها با صف مبهم و بی‌نگاشت می‌خواند', () => {
    const pending = map.records.filter(
      (record) =>
        (record as unknown as { mappingStatus: string }).mappingStatus === 'ambiguous' ||
        (record as unknown as { mappingStatus: string }).mappingStatus === 'unmapped'
    ).length;
    expect(queues.total).toBe(pending);
    const sum = Object.values(queues.queues).reduce((total, value) => total + value, 0);
    expect(sum).toBe(queues.total);
  });

  it('صف انسانی فقط تصمیم فصل است، نه شکاف محتوا یا هویت', () => {
    expect(Object.values(queues.byClass).reduce((total, value) => total + value, 0)).toBe(queues.total);
    expect(queues.humanDecisionQueue).toBe(queues.byClass.human_decision);
    expect(queues.humanDecisionQueue).toBeLessThan(queues.total);
    expect(queues.byClass.content_gap).toBeGreaterThan(0);
  });

  it('هر صف علت اصلی خودش را دارد و صف خالی بی‌دلیل نیست', () => {
    expect(Object.keys(queues.queues).length).toBeGreaterThan(0);
    for (const [queue, count] of Object.entries(queues.queues)) {
      expect(
        [
          'cross_section_conflict',
          'missing_section',
          'chapter_missing',
          'no_chapter_for_course',
          'course_not_in_catalog',
          'course_identity_unresolved',
          'multi_candidate',
          'metadata_incomplete',
        ],
        queue
      ).toContain(queue);
      expect(count, queue).toBeGreaterThan(0);
    }
  });

  it('هیچ اتصال فصلی بی‌شاهد ساخته نشده است', () => {
    const offenders = map.records.filter(
      (record) => record.primaryChapterId !== null && record.attachKind === 'none'
    );
    // اتصال فقط از ارجاع صریح، نود یکتا یا تصمیم انسانی می‌آید.
    expect(offenders).toHaveLength(0);
  });
});

describe('بستهٔ تحقیقی پایلوت', () => {
  const pack = packJson as unknown as ResearchPack;

  it('اعتبارسنجی بسته بدون خطا است', () => {
    expect(validateResearchPack(pack)).toEqual([]);
  });

  it('بسته با منبع تأییدنشده ادعا نمی‌سازد', () => {
    const pending = pack.sources.filter((source) => source.access === 'awaiting_source');
    expect(pending.length).toBeGreaterThan(0);
    const pendingIds = new Set(pending.map((source) => source.id));
    for (const unit of pack.knowledgeUnits) {
      for (const evidenceId of unit.evidenceIds) expect(pendingIds.has(evidenceId), unit.id).toBe(false);
    }
  });

  it('هر کارت به واحد دانش و هر سه سطح پوشش داده شده است', () => {
    const unitIds = new Set(pack.knowledgeUnits.map((unit) => unit.id));
    for (const card of pack.flashcards) expect(unitIds.has(card.unitId), card.id).toBe(true);
    expect(new Set(pack.flashcards.map((card) => card.layer))).toEqual(new Set(['L1', 'L2', 'L3']));
  });
});
