import { describe, expect, it } from 'vitest';
import { isTypedAnswerCorrect } from '../../data/flashcardDeck';
import {
  getAllowedSectionIds,
  isFlashcardAllowedBySubjects,
  isFlashcardCourseAllowedBySubjects,
  isSectionAllowedBySubjects,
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

  it('درس‌های گردشگری در فیلتر بخش و فلش‌کارت نگاشت می‌شوند و کارت مبهم fail-closed است', () => {
    expect(getAllowedSectionIds(['tourism_policy'])?.has('phd_specialized')).toBe(true);
    expect(getAllowedSectionIds(['tourism_planning_management'])?.has('phd_specialized')).toBe(true);
    expect(isSectionAllowedBySubjects('phd_specialized', ['tourism_policy'])).toBe(true);

    expect(isFlashcardCourseAllowedBySubjects('tourism_policy', ['tourism_policy'])).toBe(true);
    expect(
      isFlashcardCourseAllowedBySubjects(
        'tourism_planning_management',
        ['tourism_planning_management'],
      ),
    ).toBe(true);
    expect(
      isFlashcardCourseAllowedBySubjects('tourism_policy', ['tourism_planning_management']),
    ).toBe(false);

    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'tourism', courseTitle: 'گردشگری', tags: ['خط‌مشی گردشگری'] },
        ['tourism_policy'],
      ),
    ).toBe(true);
    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'tourism', courseTitle: 'گردشگری', tags: ['برنامه‌ریزی گردشگری'] },
        ['tourism_planning_management'],
      ),
    ).toBe(true);
    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'tourism', courseTitle: 'گردشگری', tags: ['برنامه‌ریزی گردشگری'] },
        ['tourism_policy'],
      ),
    ).toBe(false);
    expect(
      isFlashcardAllowedBySubjects(
        { courseId: 'tourism', courseTitle: 'گردشگری', tags: [] },
        ['tourism_policy'],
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
