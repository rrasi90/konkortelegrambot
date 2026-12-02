import { describe, expect, it } from 'vitest';
import { examYearFromDate, levelToExamLevel } from '../../lib/examSelection';

describe('پل انتخاب سطح آزمون', () => {
  it('سال آزمون را از تاریخ میلادی به شمسی تبدیل می‌کند', () => {
    expect(examYearFromDate('2026-03-21')).toBe(1405);
  });

  it('تاریخ تهی یا خارج از بازهٔ مجاز را رد می‌کند', () => {
    expect(examYearFromDate(null)).toBeNull();
    expect(examYearFromDate(undefined)).toBeNull();
    expect(examYearFromDate('1900-01-01')).toBeNull();
  });

  it('مقطع محلی را به واژگان قرارداد تبدیل می‌کند', () => {
    expect(levelToExamLevel('phd')).toBe('doctorate');
    expect(levelToExamLevel('arshad')).toBe('master');
  });
});
