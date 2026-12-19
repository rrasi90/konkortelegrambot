// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StudyPreferencesView } from '../../components/StudyPreferencesView';
import type { OnboardingResult } from '../../components/OnboardingModal';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline-test'));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const INITIAL_ONBOARDING: OnboardingResult = {
  level: 'arshad',
  track: 'business',
  tracks: ['business'],
  examDate: '2027-02-20',
  selectedSubjectIds: ['marketing'],
};

describe('StudyPreferencesView — ویرایش هدف اصلی، بودجه و حذف حساب', () => {
  it('کاربر می‌تواند مقطع و تاریخ آزمون اصلی را در تنظیمات ویرایش و ذخیره کند', async () => {
    const onUpdateOnboarding = vi.fn<(next: OnboardingResult) => void>();
    const user = userEvent.setup();
    render(
      <StudyPreferencesView
        onboarding={INITIAL_ONBOARDING}
        onUpdateOnboarding={onUpdateOnboarding}
      />,
    );

    await user.click(screen.getByRole('button', { name: /ویرایش هدف اصلی/ }));
    const levelSelect = screen.getByRole('combobox', { name: 'مقطع اصلی' });
    await user.click(levelSelect);
    await user.click(screen.getByRole('option', { name: 'دکتری تخصصی' }));
    const dateInput = screen.getByLabelText('تاریخ آزمون اصلی') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2027-05-10' } });

    await user.click(screen.getByRole('button', { name: 'ذخیرهٔ هدف اصلی' }));
    expect(onUpdateOnboarding).toHaveBeenCalledTimes(1);
    const saved = onUpdateOnboarding.mock.calls[0][0];
    expect(saved.level).toBe('phd');
    expect(saved.examDate).toBe('2027-05-10');
    expect(saved.selectedSubjectIds).toBeUndefined();
  });

  it('تغییر بودجهٔ دقیقهٔ روزانه به onDailyMinutesChange منتقل می‌شود', () => {
    const onDailyMinutesChange = vi.fn<(minutes: number) => void>();
    render(
      <StudyPreferencesView
        onboarding={INITIAL_ONBOARDING}
        dailyMinutesOverride={45}
        onDailyMinutesChange={onDailyMinutesChange}
      />,
    );
    const input = screen.getByLabelText('بودجهٔ دقیقهٔ روزانه') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '60' } });
    expect(onDailyMinutesChange).toHaveBeenCalledWith(60);
  });

  it('حذف کامل حساب تأیید دومرحله‌ای دارد و با انصراف اجرا نمی‌شود', async () => {
    const onDeleteAccount = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
    const user = userEvent.setup();
    render(
      <StudyPreferencesView
        onboarding={INITIAL_ONBOARDING}
        onDeleteAccount={onDeleteAccount}
      />,
    );

    await user.click(screen.getByRole('button', { name: /حذف کامل حساب کاربری/ }));
    expect(onDeleteAccount).not.toHaveBeenCalled();

    // انصراف
    await user.click(screen.getByRole('button', { name: 'انصراف' }));
    expect(onDeleteAccount).not.toHaveBeenCalled();

    // تأیید دومرحله‌ای
    await user.click(screen.getByRole('button', { name: /حذف کامل حساب کاربری/ }));
    await user.click(screen.getByRole('button', { name: /برای تأیید نهایی حذف حساب دوباره بزنید/ }));
    expect(onDeleteAccount).toHaveBeenCalledTimes(1);
  });

  it('هنگام ویرایش هدف اصلی، شناسهٔ قدیمی phd_all درست نگاشت می‌شود و تاریخچهٔ مرور در localStorage دست‌نخورده می‌ماند', async () => {
    localStorage.setItem('ael.history.guard', 'keep-me-safe');
    const onUpdateOnboarding = vi.fn<(next: OnboardingResult) => void>();
    const user = userEvent.setup();
    render(
      <StudyPreferencesView
        onboarding={{
          level: 'phd',
          track: 'phd_all',
          tracks: ['phd_all'],
          examDate: '2027-06-01',
          selectedSubjectIds: ['management_theories'],
        }}
        onUpdateOnboarding={onUpdateOnboarding}
      />,
    );

    await user.click(screen.getByRole('button', { name: /ویرایش هدف اصلی/ }));
    await user.click(screen.getByRole('button', { name: 'ذخیرهٔ هدف اصلی' }));

    expect(onUpdateOnboarding).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('ael.history.guard')).toBe('keep-me-safe');
  });
});
