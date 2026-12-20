// @vitest-environment jsdom
/**
 * کتابخانهٔ مطالعه: نمای پیش‌فرض درس‌نامه‌های نقشهٔ ملی و تب دوم آموزش صوتی.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudyLibraryView } from '../../components/StudyLibraryView';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('StudyLibraryView', () => {
  it('برای دکتری گردشگری، درس‌نامه‌ها را از مجموعهٔ ۲۱۷۰ نشان می‌دهد', () => {
    render(<StudyLibraryView track="phd_tourism_management" level="phd" />);

    expect(screen.getByText('نقشهٔ درس‌های آزمون')).toBeTruthy();
    const scopeTrigger = screen.getByRole('combobox', { name: 'انتخاب مجموعهٔ آزمون' });
    expect(scopeTrigger.textContent).toContain('گردشگری');
    expect(scopeTrigger.textContent).toContain('۲۱۷۰');
    expect(screen.getByText(/هنوز سؤال canonical در مخزن ثبت نشده است/)).toBeTruthy();
  });

  it('تب آموزش صوتی را در همان مقصد نگه می‌دارد', async () => {
    const user = userEvent.setup();
    render(<StudyLibraryView selectedSubjectIds={[]} />);

    await user.click(screen.getByRole('tab', { name: /آموزش صوتی/ }));
    expect(screen.getByText('هنوز درسی انتخاب نشده است')).toBeTruthy();
  });
});
