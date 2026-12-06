// @vitest-environment jsdom
/**
 * سه سطح مقطع در آنبوردینگ: کارشناسی فقط مسیر مطالعه است و آزمون جعلی نمی‌سازد.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { OnboardingModal, type OnboardingResult } from '../../components/OnboardingModal';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('آنبوردینگ سه‌سطحی', () => {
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
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    await user.click(screen.getByRole('button', { name: /شروع کنیم/ }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    const result = onComplete.mock.calls[0][0];
    expect(result.level).toBe('bachelor');
    expect(result.track).toBe('bachelor_general');
    expect(result.tracks).toEqual(['bachelor_general']);
  });

  it('در پایان ثبت‌نام ساعت یادآور روزانه را می‌پرسد', async () => {
    const onComplete = vi.fn<(result: OnboardingResult) => void>();
    const user = userEvent.setup();
    render(<OnboardingModal onComplete={onComplete} />);

    await user.click(screen.getByText('کارشناسی ارشد (کد ۱۱۴۲)').closest('button')!);
    await user.click(screen.getByRole('button', { name: /ادامه/ }));
    await user.click(screen.getByRole('button', { name: /ادامه/ }));

    expect(screen.getByText('ساعت یادآوری روزانه')).toBeTruthy();
    const timeInput = screen.getByLabelText('ساعت یادآوری') as HTMLInputElement;
    expect(timeInput.value).toBe('21:00');

    fireEvent.change(timeInput, { target: { value: '07:30' } });
    await user.click(screen.getByRole('button', { name: /یادآور روزانه روشن است/ }));
    await user.click(screen.getByRole('button', { name: /شروع کنیم/ }));

    const result = onComplete.mock.calls[0][0];
    expect(result.reminder).toEqual({ enabled: false, timeLocal: '07:30' });
  });
});
