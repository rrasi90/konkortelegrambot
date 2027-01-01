// @vitest-environment jsdom
/**
 * ثبت‌نام سه‌مرحله‌ای داده‌محور: مقطع ← رشته ← درس‌ها + تاریخ و یادآور.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OnboardingModal, type OnboardingResult } from '../../components/OnboardingModal';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('آنبوردینگ سه‌مرحله‌ای داده‌محور', () => {
  it('هر سه مقطع را نشان می‌دهد', () => {
    render(<OnboardingModal onComplete={() => {}} />);
    expect(screen.getByText('کارشناسی ارشد (کد ۱۱۴۲)')).toBeTruthy();
    expect(screen.getByText('دکتری تخصصی مدیریت (کد ۲۱۶۲)')).toBeTruthy();
    expect(screen.getByText('کارشناسی (مسیر مطالعه)')).toBeTruthy();
  });

  it('کارشناسی را با هشدار صادقانه و بدون آزمون کامل می‌کند', async () => {
    const onComplete = vi.fn<(result: OnboardingResult) => void>();
    const user = userEvent.setup();
    render(<OnboardingModal onComplete={onComplete} />);

    await user.click(screen.getByText('کارشناسی (مسیر مطالعه)').closest('button')!);
    expect(screen.getByText(/هیچ دفترچهٔ رسمی، بانک سؤال یا محتوای درسی/)).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    expect(screen.getByText('درس‌های موردنظر خود را انتخاب کنید')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    expect(screen.getByText('کدام همراه در مسیر مطالعه کنارت باشد؟')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /شروع کنیم/ }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.level).toBe('bachelor');
    expect(result.track).toBe('bachelor_general');
    expect(result.tracks).toEqual(['bachelor_general']);
  });

  it('در ارشد درس‌های مرتبط با گرایش را نشان می‌دهد و در پایان یادآور می‌پرسد', async () => {
    const onComplete = vi.fn<(result: OnboardingResult) => void>();
    const user = userEvent.setup();
    render(<OnboardingModal onComplete={onComplete} />);

    await user.click(screen.getByText('کارشناسی ارشد (کد ۱۱۴۲)').closest('button')!);
    await user.click(screen.getByRole('button', { name: /ادامه/ }));

    expect(screen.getByText('درس‌های مرتبط با رشتهٔ انتخابی شما')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /ادامه/ }));

    expect(screen.getByText('تاریخ آزمون و ساعت یادآوری روزانه')).toBeTruthy();
    const timeInput = screen.getByLabelText('ساعت یادآوری') as HTMLInputElement;
    expect(timeInput.value).toBe('21:00');

    fireEvent.change(timeInput, { target: { value: '07:30' } });
    await user.click(screen.getByRole('button', { name: /یادآور روزانه روشن است/ }));
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    expect(screen.getByText('کدام همراه در مسیر مطالعه کنارت باشد؟')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /شروع کنیم/ }));

    const result = onComplete.mock.calls[0][0];
    expect(result.reminder).toEqual({ enabled: false, timeLocal: '07:30' });
    expect(result.mentorId).toBe('owl');
    expect(Array.isArray(result.selectedSubjectIds)).toBe(true);
    expect((result.selectedSubjectIds ?? []).length).toBeGreaterThan(0);
  });

  it('در دکتری تخصصی مسیر phd_all و تاریخ آزمون شمسی را درست ثبت می‌کند', async () => {
    const onComplete = vi.fn<(result: OnboardingResult) => void>();
    const user = userEvent.setup();
    render(<OnboardingModal onComplete={onComplete} />);

    await user.click(screen.getByText('دکتری تخصصی مدیریت (کد ۲۱۶۲)').closest('button')!);
    await user.click(screen.getByRole('button', { name: /ادامه/ }));

    expect(screen.getByText('درس‌های مرتبط با رشتهٔ انتخابی شما')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /ادامه/ }));

    expect(screen.getByText('تاریخ آزمون و ساعت یادآوری روزانه')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    expect(screen.getByText('کدام همراه در مسیر مطالعه کنارت باشد؟')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /شروع کنیم/ }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.level).toBe('phd');
    expect(result.track).toBe('phd_all');
    expect(result.tracks).toEqual(['phd_all']);
    expect(result.reminder).toEqual({ enabled: true, timeLocal: '21:00' });
    expect((result.selectedSubjectIds ?? []).length).toBeGreaterThan(0);
  });

  it('در دکتری می‌تواند رشتهٔ مدیریت گردشگری را انتخاب کند و درس‌های همان رشته را ببیند', async () => {
    const onComplete = vi.fn<(result: OnboardingResult) => void>();
    const user = userEvent.setup();
    render(<OnboardingModal onComplete={onComplete} />);

    await user.click(screen.getByText('دکتری تخصصی مدیریت (کد ۲۱۶۲)').closest('button')!);
    await user.click(screen.getByText('دکتری مدیریت گردشگری').closest('button')!);
    await user.click(screen.getByRole('button', { name: /ادامه/ }));

    expect(screen.getByText('درس‌های مرتبط با رشتهٔ انتخابی شما')).toBeTruthy();
    expect(screen.getByText('اصول و مبانی خط‌مشی‌گذاری در گردشگری')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    expect(screen.getByText('کدام همراه در مسیر مطالعه کنارت باشد؟')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /شروع کنیم/ }));

    const result = onComplete.mock.calls[0][0];
    expect(result.level).toBe('phd');
    expect(result.track).toBe('phd_tourism_management');
    expect(result.selectedSubjectIds).toContain('tourism_policy');
    expect(result.selectedSubjectIds).toContain('tourism_planning_management');
  });
});
