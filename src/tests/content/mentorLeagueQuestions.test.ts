import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  addUserQuestion,
  loadUserFlashcards,
  userCardToStudyCard,
} from '../../utils/userFlashcards';
import {
  computeLeagueSummary,
  monthStartKey,
  pointsForReview,
  tehranDayKey,
  tierForPoints,
  weekStartKey,
} from '../../utils/league';
import {
  getMentor,
  loadMentorId,
  nextMentorId,
  normalizeMentorId,
  pickMentorLine,
  saveMentorId,
} from '../../utils/mentor';
import { MENTORS } from '../../data/mentors';
import type { ReviewLogEntry } from '../../utils/reviewLog';

function createStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

function logEntry(overrides: Partial<ReviewLogEntry> & Pick<ReviewLogEntry, 'id' | 'at'>): ReviewLogEntry {
  return {
    cardId: 'card.1',
    source: 'flashcard',
    ...overrides,
  };
}

describe('personal question cards', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('stores a four-option question and turns it into a study question card', () => {
    const result = addUserQuestion({
      question: 'کدام مفهوم به خواستهٔ بیان‌نشدهٔ مشتری اشاره دارد؟',
      options: ['نیاز پنهان', 'تقاضا', 'عرضه', 'بازار'],
      correctOption: 0,
      explanation: 'نیاز پنهان بیان نمی‌شود اما مشتری را به خرید سوق می‌دهد.',
      courseId: 'mkt',
    });
    expect(result.errors).toHaveLength(0);
    expect(result.card?.kind).toBe('question');
    expect(loadUserFlashcards()).toHaveLength(1);
    const studyCard = userCardToStudyCard(result.card!, 'بازاریابی');
    expect(studyCard.type).toBe('question');
    expect(studyCard.tags).toContain('سؤال شخصی');
  });

  it('rejects wrong option count, duplicate options and missing correct option', () => {
    const missing = addUserQuestion({
      question: 'سؤال نمونه',
      options: ['الف', 'ب', 'ج', 'د'],
      correctOption: 7,
    });
    expect(missing.errors.join(' ')).toContain('گزینهٔ درست');

    const duplicate = addUserQuestion({
      question: 'سؤال نمونه',
      options: ['الف', 'الف', 'ج', 'د'],
      correctOption: 1,
    });
    expect(duplicate.errors.join(' ')).toContain('تکراری');

    const short = addUserQuestion({
      question: 'سؤال نمونه',
      options: ['الف', 'ب', 'ج'],
      correctOption: 0,
    });
    expect(short.errors.join(' ')).toContain('چهار گزینه');
  });
});

describe('study league points', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('awards more points for correct reviews and handles skipped ones', () => {
    expect(pointsForReview({ result: 'correct' })).toBe(10);
    expect(pointsForReview({ result: 'wrong' })).toBe(4);
    expect(pointsForReview({ result: 'skipped' })).toBe(1);
  });

  it('computes Saturday-based weekly and monthly totals in Tehran time', () => {
    // ۲۰۲۶-۱۱-۲۰ جمعه است به وقت تهران.
    const now = new Date('2026-11-20T12:00:00Z');
    expect(tehranDayKey(now)).toBe('2026-11-20');
    expect(weekStartKey('2026-11-20')).toBe('2026-11-14');
    expect(monthStartKey('2026-11-20')).toBe('2026-11-01');

    const entries: ReviewLogEntry[] = [
      logEntry({ id: '1', at: '2026-11-20T09:00:00Z', result: 'correct' }),
      logEntry({ id: '2', at: '2026-11-14T09:00:00Z', result: 'wrong' }),
      logEntry({ id: '3', at: '2026-11-13T09:00:00Z', result: 'skipped' }),
      logEntry({ id: '4', at: '2026-10-31T09:00:00Z', result: 'correct' }),
    ];
    const summary = computeLeagueSummary(entries, now);
    expect(summary.todayPoints).toBe(10);
    expect(summary.weekPoints).toBe(14);
    expect(summary.monthPoints).toBe(15);
    expect(summary.weekReviews).toBe(2);
    expect(summary.monthReviews).toBe(3);
    expect(summary.tier.id).toBe('starter');
  });

  it('maps points to tiers', () => {
    expect(tierForPoints(0).id).toBe('starter');
    expect(tierForPoints(100).id).toBe('bronze');
    expect(tierForPoints(250).next).toBe(500);
    expect(tierForPoints(900).id).toBe('diamond');
    expect(tierForPoints(900).next).toBeNull();
  });
});

describe('mentor selection', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorage());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('falls back to the owl for unknown or empty values', () => {
    expect(normalizeMentorId('dragon')).toBe('owl');
    expect(normalizeMentorId(null)).toBe('owl');
    expect(loadMentorId()).toBe('owl');
    expect(getMentor('fox').name).toBe(MENTORS.fox.name);
  });

  it('saves and cycles mentors and picks a line from the requested mood', () => {
    saveMentorId('fox');
    expect(loadMentorId()).toBe('fox');
    expect(nextMentorId('fox')).toBe('robot');
    const line = pickMentorLine('fox', 'correct', { seed: 0, day: 0 });
    expect(MENTORS.fox.lines.correct).toContain(line);
    expect(pickMentorLine('fox', 'correct', { seed: 0, day: 0 })).toBe(line);
  });
});
