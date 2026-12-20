// @vitest-environment jsdom
/**
 * کتابخانهٔ مطالعه: نمای پیش‌فرض درس‌نامه‌های نقشهٔ ملی و تب دوم آموزش صوتی.
 * سؤال‌های گردشگری ۲۱۷۰ باید از محتوای واقعی واردشده نمایش داده شوند، با
 * سال/شمارهٔ دفترچه، و وضعیت صریح کلید مفقود (بدون حدس یا افشای پاسخ).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudyLibraryView } from '../../components/StudyLibraryView';
import { __setExamContentApiModeForTesting } from '../../lib/examContentApi';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  __setExamContentApiModeForTesting(null);
});

describe('StudyLibraryView', () => {
  it('برای دکتری گردشگری، درس‌نامه‌ها و سؤال‌های واقعی ۲۱۷۰ را نشان می‌دهد', async () => {
    const user = userEvent.setup();
    render(<StudyLibraryView track="phd_tourism_management" level="phd" />);

    expect(screen.getByText('نقشهٔ درس‌های آزمون')).toBeTruthy();
    const scopeTrigger = screen.getByRole('combobox', { name: 'انتخاب مجموعهٔ آزمون' });
    expect(scopeTrigger.textContent).toContain('گردشگری');
    expect(scopeTrigger.textContent).toContain('۲۱۷۰');
    expect(scopeTrigger.textContent).toContain('۷۶۰');
    expect(screen.queryByText(/هنوز سؤال canonical در مخزن ثبت نشده است/)).toBeNull();

    await user.click(screen.getByRole('button', { name: /روش تحقیق و آمار/ }));

    expect(await screen.findByText(/از ۵۰ نفر ثبت‌نام‌کننده برای بازدید/)).toBeTruthy();
    expect(screen.getAllByText(/سال ۱۳۹۶/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/شمارهٔ دفترچه ۱/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/کلید رسمی پاسخ برای این دفترچه در منابع بررسی‌شده موجود نیست/).length).toBeGreaterThan(0);

    // هیچ پاسخ صحیحی از قبل در صفحه نیست و گزینه‌ها برای سؤال بدون کلید غیرفعال‌اند.
    const optionButton = screen.getByText('۹').closest('button');
    expect(optionButton).toBeTruthy();
    expect(optionButton?.disabled).toBe(true);
    expect(screen.queryByText(/پاسخ درست است|پاسخ نادرست است/)).toBeNull();
  });

  it('در حالت API، خطای شبکه باعث fallback خاموش به بانک محلی نمی‌شود', async () => {
    __setExamContentApiModeForTesting('api');
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('network down'));
    const user = userEvent.setup();
    render(<StudyLibraryView track="phd_tourism_management" level="phd" />);

    await user.click(screen.getByRole('button', { name: /روش تحقیق و آمار/ }));
    expect((await screen.findAllByText(/دادهٔ جایگزین به‌صورت خودکار نمایش داده نمی‌شود/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/از ۵۰ نفر ثبت‌نام‌کننده برای بازدید/)).toBeNull();
    expect(fetchSpy).toHaveBeenCalled();
  });

  it('تب آموزش صوتی را در همان مقصد نگه می‌دارد', async () => {
    const user = userEvent.setup();
    render(<StudyLibraryView selectedSubjectIds={[]} />);

    await user.click(screen.getByRole('tab', { name: /آموزش صوتی/ }));
    expect(screen.getByText('هنوز درسی انتخاب نشده است')).toBeTruthy();
  });
});
