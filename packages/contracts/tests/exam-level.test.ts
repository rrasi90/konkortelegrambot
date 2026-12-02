import { describe, expect, it } from 'vitest';
import { examLevelLabel, normalizeExamLevel } from '../src/exam-level';

describe('normalizeExamLevel — تنها مرجع تبدیل واژگان سطح', () => {
  it.each(['master', 'masters', 'arshad', 'ارشد', 'کارشناسی ارشد', ' ARSHAD '])('%s را ارشد می‌خواند', (value) => {
    expect(normalizeExamLevel(value)).toBe('master');
  });

  it.each(['doctorate', 'phd', 'دکتری', 'دکترا', 'پی اچ دی', 'Ph.D'])('%s را دکتری می‌خواند', (value) => {
    expect(normalizeExamLevel(value)).toBe('doctorate');
  });

  it('نیم‌فاصله و فاصلهٔ اضافی را کنار می‌گذارد', () => {
    expect(normalizeExamLevel('پی\u200c اچ\u200c دی')).toBe('doctorate');
    expect(normalizeExamLevel('  دکتری  ')).toBe('doctorate');
  });

  it.each([null, undefined, 42, '', '   ', 'mba', 'کارشناسی'])('مقدار نامعلوم %s را null می‌گرداند', (value) => {
    expect(normalizeExamLevel(value)).toBeNull();
  });

  it('برچسب فارسی هر سطح را برای پیام‌ها برمی‌گرداند', () => {
    expect(examLevelLabel('master')).toBe('ارشد');
    expect(examLevelLabel('doctorate')).toBe('دکتری');
    expect(examLevelLabel(null)).toBe('نامعلوم');
  });
});
