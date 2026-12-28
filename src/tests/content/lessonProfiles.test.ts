import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StudyCard } from '../../data/flashcardDeck';
import {
  LESSON_LEVEL_LABELS_FA,
  lessonLevelFromDifficulty,
  lessonLevelFromNodeLayer,
  sortByLessonLevel,
} from '../../data/lessonLevel';
import {
  LESSON_PROFILES,
  buildLessonLevelRows,
  getLessonProfile,
  resolveQuestionLessonLevel,
  summarizeFlashcardLevels,
  summarizeQuestionLevels,
} from '../../data/lessonProfiles';
import { KONKOR_COURSE_SECTIONS } from '../../data/yearlyKonkorExams';
import { EMPTY_BUILDER_DRAFT, buildSessionCandidates, type BuilderCandidate } from '../../lib/examBuilder';
import { buildFlashcardQueue } from '../../utils/flashcardQueue';
import { DEFAULT_SCHEDULE } from '../../utils/flashcardSchedule';

function card(overrides: Partial<StudyCard> & Pick<StudyCard, 'id' | 'difficulty'>): StudyCard {
  return {
    courseId: 'mkt',
    courseTitle: 'بازاریابی',
    front: 'پرسش',
    back: 'پاسخ کوتاه برای مرور.',
    source: 'دستی',
    layer: 'L1',
    type: 'term',
    origin: 'authored',
    tags: [],
    ...overrides,
  };
}

describe('سطح درس و پروفایل درس', () => {
  it('سه سطح پایه، متوسط و پیشرفته را با برچسب فارسی می‌شناسد', () => {
    expect(LESSON_LEVEL_LABELS_FA).toEqual({
      foundation: 'پایه',
      intermediate: 'متوسط',
      advanced: 'پیشرفته',
    });
    expect(lessonLevelFromDifficulty('basic')).toBe('foundation');
    expect(lessonLevelFromDifficulty('intermediate')).toBe('intermediate');
    expect(lessonLevelFromDifficulty('advanced')).toBe('advanced');
    expect(lessonLevelFromNodeLayer(0)).toBe('foundation');
    expect(lessonLevelFromNodeLayer(1)).toBe('intermediate');
    expect(lessonLevelFromNodeLayer(2)).toBe('advanced');
    expect(lessonLevelFromNodeLayer(3)).toBe('advanced');
  });

  it('پروفایل هر بخش رسمی آزمون وجود دارد و عنوانش با بخش رسمی یکی است', () => {
    for (const section of KONKOR_COURSE_SECTIONS) {
      const profile = getLessonProfile(section.id);
      expect(profile, section.id).toBeTruthy();
      expect(profile?.titleFa).toBe(section.title);
    }
    const ids = LESSON_PROFILES.map((profile) => profile.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(getLessonProfile('math_stats')?.scope).toBe('master');
    expect(getLessonProfile('tourism_policy')?.scope).toBe('tourism');
  });

  it('شمار کارت‌های هر سطح را از دادهٔ واقعی می‌شمارد', () => {
    const cards = [
      card({ id: 'a', difficulty: 'basic' }),
      card({ id: 'b', difficulty: 'basic' }),
      card({ id: 'c', difficulty: 'intermediate' }),
      card({ id: 'd', difficulty: 'advanced' }),
    ];
    expect(summarizeFlashcardLevels(cards)).toEqual({
      foundation: 2,
      intermediate: 1,
      advanced: 1,
      total: 4,
    });
    expect(buildLessonLevelRows(cards).map((row) => row.count)).toEqual([2, 1, 1]);
  });

  it('مرتب‌سازی سطح پایدار است و محتوای بدون سطح را در پایان نگه می‌دارد', () => {
    const items = [
      { id: 'u1', level: null },
      { id: 'a1', level: 'advanced' as const },
      { id: 'f1', level: 'foundation' as const },
      { id: 'f2', level: 'foundation' as const },
      { id: 'i1', level: 'intermediate' as const },
      { id: 'u2', level: null },
    ];
    expect(sortByLessonLevel(items, (item) => item.level).map((item) => item.id)).toEqual([
      'f1',
      'f2',
      'i1',
      'a1',
      'u1',
      'u2',
    ]);
  });

  it('سؤال فقط با سطح صریح سطح می‌گیرد و سؤال بدون شاهد بدون سطح می‌ماند', () => {
    expect(resolveQuestionLessonLevel({})).toBeNull();
    expect(resolveQuestionLessonLevel({ lessonLevel: null })).toBeNull();
    expect(resolveQuestionLessonLevel({ lessonLevel: 'foundation' })).toBe('foundation');
    expect(
      summarizeQuestionLevels([
        { lessonLevel: 'foundation' },
        { lessonLevel: 'advanced' },
        {},
        {},
      ]),
    ).toEqual({
      foundation: 1,
      intermediate: 0,
      advanced: 1,
      unclassified: 2,
      total: 4,
    });
  });
});

describe('ترتیب سطح در صف فلش‌کارت', () => {
  const schedules = {};

  it('کارت‌های پایه را پیش از متوسط و پیشرفته می‌آورد', () => {
    const deck = [
      card({ id: 'adv', difficulty: 'advanced' }),
      card({ id: 'mid', difficulty: 'intermediate' }),
      card({ id: 'base', difficulty: 'basic' }),
    ];
    const queue = buildFlashcardQueue(deck, schedules, {
      courseId: 'all',
      layer: 'all',
      mode: 'reveal',
      cap: 20,
    });
    expect(queue.cards.map((item) => item.id)).toEqual(['base', 'mid', 'adv']);
  });

  it('درون یک سطح، کارت جدید را پیش از کارت مرورشده می‌آورد', () => {
    const reviewed = card({ id: 'base-reviewed', difficulty: 'basic' });
    const fresh = card({ id: 'base-new', difficulty: 'basic' });
    const advanced = card({ id: 'adv', difficulty: 'advanced' });
    const queue = buildFlashcardQueue(
      [advanced, reviewed, fresh],
      {
        'base-reviewed': { ...DEFAULT_SCHEDULE, reps: 2, due: 1 },
      },
      { courseId: 'all', layer: 'all', mode: 'reveal', cap: 20 },
    );
    expect(queue.cards.map((item) => item.id)).toEqual(['base-new', 'base-reviewed', 'adv']);
  });

  it('فیلتر سطح فقط کارت‌های همان سطح را برمی‌گرداند', () => {
    const deck = [
      card({ id: 'base', difficulty: 'basic' }),
      card({ id: 'mid', difficulty: 'intermediate' }),
      card({ id: 'adv', difficulty: 'advanced' }),
    ];
    const queue = buildFlashcardQueue(deck, schedules, {
      courseId: 'all',
      layer: 'all',
      level: 'intermediate',
      mode: 'reveal',
      cap: 20,
    });
    expect(queue.cards.map((item) => item.id)).toEqual(['mid']);
    expect(queue.total).toBe(1);
  });
});

describe('پوشش رجیستری پروفایل و دفتر شواهد سطح', () => {
  it('رجیستری همهٔ درس‌های تاکسونومی و گردشگری را یک بار پوشش می‌دهد', () => {
    const registry = JSON.parse(
      readFileSync(join(process.cwd(), 'content/lesson-profiles/lesson-profiles.json'), 'utf8'),
    );
    expect(registry.schema_version).toBe('ael.lesson-profiles.v2');
    expect(registry.total_profiles).toBe(registry.profiles.length);

    const mapped: string[] = registry.profiles.flatMap((p: any) => p.pipeline_course_ids);
    expect(new Set(mapped).size).toBe(mapped.length);

    const allTaxonomy = JSON.parse(
      readFileSync(
        join(process.cwd(), 'content/exam-import-staging/all-courses-20261224/stage1/taxonomy.json'),
        'utf8',
      ),
    );
    const tourismTaxonomy = JSON.parse(
      readFileSync(
        join(process.cwd(), 'content/exam-import-staging/phd-tourism-2170-20261220/stage1/taxonomy.json'),
        'utf8',
      ),
    );
    const expected = [
      ...allTaxonomy.courses.map((c: any) => c.course_id),
      ...tourismTaxonomy.courses.map((c: any) => c.course_id),
    ];
    expect(expected.length).toBe(23);
    expect([...mapped].sort()).toEqual([...expected].sort());

    const publishing = registry.profiles.find((p: any) => p.profile_id === 'publishing');
    expect(publishing.status).toBe('excluded_with_reason');
    expect(publishing.exclusion_reason).toBeTruthy();
    const governmental = registry.profiles.find((p: any) => p.profile_id === 'governmental_accounting');
    expect(governmental.status).toBe('needs_owner_decision');
    expect(governmental.exclusion_reason).toBeTruthy();
    expect(getLessonProfile('phd_aptitude')?.scope).toBe('doctorate');
  });

  it('دفتر شواهد سطح حداقل یک ردیف تأییدشده و یک ردیف در انتظار بازبینی دارد', () => {
    const rows = readFileSync(join(process.cwd(), 'content/lesson-profiles/lesson-level-evidence.jsonl'), 'utf8')
      .trim()
      .split(/\r?\n/)
      .map((line) => JSON.parse(line));
    expect(rows.length).toBeGreaterThanOrEqual(2);
    expect(rows.some((row) => row.review_status === 'approved')).toBe(true);
    expect(rows.some((row) => row.review_status === 'pending_review')).toBe(true);
    const allowedLevels = ['foundation', 'intermediate', 'advanced'];
    for (const row of rows) {
      expect(allowedLevels).toContain(row.lesson_level);
      expect(['topic', 'question', 'flashcard']).toContain(row.target_type);
      expect(['pending_review', 'approved', 'rejected']).toContain(row.review_status);
      expect(row.evidence_ref.length).toBeGreaterThan(0);
    }
  });
});

describe('ترتیب سطح در آزمون‌ساز', () => {
  it('سؤال‌های پایه، متوسط، پیشرفته و سپس بدون سطح را مرتب می‌کند', () => {
    const candidates: BuilderCandidate[] = [
      { id: 'u1', nodeId: 'n1', courseSectionId: 'marketing' },
      { id: 'adv', nodeId: 'n1', courseSectionId: 'marketing', lessonLevel: 'advanced' },
      { id: 'mid', nodeId: 'n1', courseSectionId: 'marketing', lessonLevel: 'intermediate' },
      { id: 'base1', nodeId: 'n1', courseSectionId: 'marketing', lessonLevel: 'foundation' },
      { id: 'base2', nodeId: 'n1', courseSectionId: 'marketing', lessonLevel: 'foundation' },
      { id: 'u2', nodeId: 'n1', courseSectionId: 'marketing' },
    ];
    const chosen = buildSessionCandidates(candidates, {
      ...EMPTY_BUILDER_DRAFT,
      courseSectionIds: ['marketing'],
      size: 10,
    });
    expect(chosen.map((item) => item.id)).toEqual(['base1', 'base2', 'mid', 'adv', 'u1', 'u2']);
  });
});
