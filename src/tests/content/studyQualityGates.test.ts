import { describe, expect, it } from 'vitest';
import { isTypedAnswerCorrect } from '../../data/flashcardDeck';
import {
  getAllowedSectionIds,
  isFlashcardAllowedBySubjects,
  isFlashcardCourseAllowedBySubjects,
  isSectionAllowedBySubjects,
  resolveFlashcardSubjectId,
} from '../../lib/subjectFilter';
import { buildChoiceOptions } from '../../utils/studyModes';
import type { StudyCard } from '../../data/flashcardDeck';

describe('فیلتر درس‌ها — fail-closed', () => {
  it('وقتی هیچ شناسه‌ای در selectedSubjectIds معتبر نباشد، مجموعهٔ خالی برمی‌گرداند نه null', () => {
    const allowed = getAllowedSectionIds(['unknown_subject']);
    expect(allowed).not.toBeNull();
    expect(allowed?.size).toBe(0);
    expect(isSectionAllowedBySubjects('marketing', ['unknown_subject'])).toBe(false);
  });

  it('شناسه‌های مبهم یا ناشناختهٔ فلش‌کارت (bus, inno, mis) در فیلتر سطح درس fail-closed هستند', () => {
    expect(isFlashcardCourseAllowedBySubjects('bus', ['economics'])).toBe(false);
    expect(isFlashcardCourseAllowedBySubjects('inno', ['management_theories'])).toBe(false);
    expect(isFlashcardCourseAllowedBySubjects('mis', ['management_theories'])).toBe(false);
    expect(isFlashcardCourseAllowedBySubjects('mkt', ['marketing'])).toBe(true);
    expect(isFlashcardCourseAllowedBySubjects('mkt', ['economics'])).toBe(false);
  });

  it('کارت‌های تئوری مدیریت و مدیریت اسلامی شناسهٔ درس درست می‌گیرند', () => {
    expect(
      resolveFlashcardSubjectId({
        courseId: 'sm',
        source: 'ورودی انکی: management_theory',
        courseTitle: 'تئوری‌های مدیریت و استراتژیک پیشرفته',
      }),
    ).toBe('management_theories');
    expect(
      resolveFlashcardSubjectId({
        courseId: 'bus',
        source: 'ورودی انکی: islam',
        courseTitle: 'اقتصاد، اسلام، زبان',
      }),
    ).toBe('islamic');
    expect(
      resolveFlashcardSubjectId({
        courseId: 'bus',
        source: 'ورودی انکی: management_theory',
        courseTitle: 'اقتصاد، اسلام، زبان',
      }),
    ).toBe('islamic');
  });

  it('کارت‌های bus با متادیتای منبع به درس واقعی خودشان تفکیک می‌شوند', () => {
    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'bus', source: 'ورودی انکی: economics', courseTitle: 'اقتصاد' },
        ['economics'],
      ),
    ).toBe(true);
    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'bus', source: 'ورودی انکی: economics', courseTitle: 'اقتصاد' },
        ['islamic'],
      ),
    ).toBe(false);
    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'bus', source: 'ورودی انکی: islam', courseTitle: 'مدیریت اسلامی' },
        ['islamic'],
      ),
    ).toBe(true);
    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'bus', source: 'ورودی انکی: islam', courseTitle: 'مدیریت اسلامی' },
        ['economics'],
      ),
    ).toBe(false);
  });
});

describe('ارزیابی پاسخ تایپی — حذف False Positive مبتنی بر طول', () => {
  it('پاسخ ناقص را رد می‌کند و فقط برابری نرمال‌شده را می‌پذیرد', () => {
    expect(isTypedAnswerCorrect('مدیریت علمی', 'مدیریت')).toBe(false);
    expect(isTypedAnswerCorrect('مدیریت علمی', 'مدیریت علمی')).toBe(true);
    expect(isTypedAnswerCorrect('مدیریت علمی', 'مدیریت‌علمی')).toBe(true);
    expect(isTypedAnswerCorrect('مزیت رقابتی پایدار', 'مزیت رقابتی')).toBe(false);
    expect(isTypedAnswerCorrect('هزینه فرصت', 'هزینه فرصت')).toBe(true);
    expect(isTypedAnswerCorrect('هزینه فرصت', 'هزینه')).toBe(false);
  });
});

describe('تولید گزینه‌های انحرافی — محدودیت به همان درس', () => {
  it('در کمبود کارت هم‌درس، از درس دیگر گزینه قرض نمی‌گیرد', () => {
    const target: StudyCard = {
      id: 'c1',
      front: 'اصطلاح بازاریابی ۱',
      back: 'پاسخ بازاریابی ۱',
      courseId: 'mkt',
      courseTitle: 'بازاریابی',
      type: 'term',
      layer: 'L1',
      difficulty: 'basic',
      origin: 'authored',
      tags: [],
      source: 'test',
    };
    const sameCourse: StudyCard = {
      id: 'c2',
      front: 'اصطلاح بازاریابی ۲',
      back: 'پاسخ بازاریابی ۲',
      courseId: 'mkt',
      courseTitle: 'بازاریابی',
      type: 'term',
      layer: 'L1',
      difficulty: 'basic',
      origin: 'authored',
      tags: [],
      source: 'test',
    };
    const otherCourse: StudyCard = {
      id: 'c3',
      front: 'اصطلاح اقتصاد ۱',
      back: 'پاسخ اقتصاد ۱',
      courseId: 'economics',
      courseTitle: 'اقتصاد',
      type: 'term',
      layer: 'L1',
      difficulty: 'basic',
      origin: 'authored',
      tags: [],
      source: 'test',
    };
    const options = buildChoiceOptions(target, [target, sameCourse, otherCourse], 'front');
    expect(options).toContain('اصطلاح بازاریابی ۱');
    expect(options).toContain('اصطلاح بازاریابی ۲');
    expect(options).not.toContain('اصطلاح اقتصاد ۱');
  });
});
