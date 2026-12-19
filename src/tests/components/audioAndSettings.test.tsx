// @vitest-environment jsdom
/**
 * تست تعاملی یکپارچه برای پخش‌کنندهٔ صوتی، فیلتر درس‌ها، تنظیمات و گزارش مشکل.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AudioLessonsView } from '../../components/AudioLessonsView';
import { CourseSelectionCard } from '../../components/CourseSelectionCard';
import { PersonalFlashcardsView } from '../../components/PersonalFlashcardsView';
import { addUserFlashcard } from '../../utils/userFlashcards';
import * as serverGrading from '../../lib/serverGrading';

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline-test'));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AudioLessonsView — پوشه‌های صوتی و پخش‌کنندهٔ تک‌موضوعی', () => {
  it('فقط پوشهٔ درس‌های انتخاب‌شده را نشان می‌دهد و پس از انتخاب درس، چند صوت تک‌موضوعی دارد', async () => {
    const user = userEvent.setup();
    const { container } = render(<AudioLessonsView selectedSubjectIds={['marketing']} />);

    // نمای اول: فقط پوشهٔ بازاریابی نمایش داده می‌شود، نه تئوری‌های مدیریت
    const folderBtn = screen.getByRole('button', { name: /بازاریابی/ });
    expect(folderBtn).toBeTruthy();
    expect(screen.queryByRole('button', { name: /تئوری‌های مدیریت/ })).toBeNull();

    // با کلیک روی پوشه، چند صوت تک‌موضوعی نمایش داده می‌شوند
    await user.click(folderBtn);
    expect(screen.getAllByText(/STP/).length).toBeGreaterThan(0);
    expect(screen.getByText(/قیمت‌گذاری سرشیرگیری/)).toBeTruthy();
    expect(screen.getByText(/آمیختهٔ ترویج/)).toBeTruthy();

    // هیچ لینک دانلود مستقیمی وجود ندارد
    expect(container.querySelector('a[download]')).toBeNull();
    expect(container.querySelector('button[aria-label*="دانلود"]')).toBeNull();
  });

  it('وقتی هیچ درسی انتخاب نشده، حالت خالی نمایش می‌دهد و همهٔ درس‌ها را لو نمی‌دهد', () => {
    render(<AudioLessonsView selectedSubjectIds={[]} />);
    expect(screen.getByText('هنوز درسی انتخاب نشده است')).toBeTruthy();
    expect(screen.queryByText(/STP/)).toBeNull();
  });

  it('در نبود فایل صوتی واقعی، پخش را شبیه‌سازی نمی‌کند و کنترل‌ها را صادقانه غیرفعال نگه می‌دارد', async () => {
    const user = userEvent.setup();
    render(<AudioLessonsView selectedSubjectIds={['marketing']} />);

    // ورود به پوشه و انتخاب اپیزود اول
    await user.click(screen.getByRole('button', { name: /بازاریابی/ }));
    await user.click(screen.getByRole('button', { name: /داستان STP و چرخهٔ عمر محصول/ }));

    // پیام صادقانه نمایش داده می‌شود
    expect(screen.getByRole('status').textContent).toContain('فایل صوتی این اپیزود هنوز بارگذاری نشده است');

    // کنترل‌های پخش غیرفعال هستند
    const playBtn = screen.getByRole('button', { name: 'فایل صوتی هنوز بارگذاری نشده است' }) as HTMLButtonElement;
    const speedBtn = screen.getByRole('button', { name: 'تغییر سرعت پخش' }) as HTMLButtonElement;
    const backBtn = screen.getByRole('button', { name: '۱۵ ثانیه عقب' }) as HTMLButtonElement;
    const fwdBtn = screen.getByRole('button', { name: '۱۵ ثانیه جلو' }) as HTMLButtonElement;
    expect(playBtn.disabled).toBe(true);
    expect(speedBtn.disabled).toBe(true);
    expect(backBtn.disabled).toBe(true);
    expect(fwdBtn.disabled).toBe(true);

    // اسلایدر پیشرفت نباید در حالت نبود صوت نمایش داده شود
    expect(screen.queryByLabelText('موقعیت پخش صوت')).toBeNull();

    // فصل‌ها فقط متن قابل‌خواندن هستند (دکمهٔ پرش نیستند)
    expect(screen.getByText('بخش‌بندی و هدف‌گیری بازار (STP)')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /بخش‌بندی و هدف‌گیری بازار/ })).toBeNull();

    // هیچ موقعیت جعلی ذخیره نمی‌شود
    expect(localStorage.getItem('ael.audio.positions.v1')).toBeNull();
  });

  it('وقتی سرور فایل صوتی واقعی (hasAudio و streamUrl) برگرداند، کنترل‌ها و ذخیرهٔ موقعیت فعال می‌شوند', async () => {
    vi.spyOn(serverGrading, 'authedFetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          episodes: [
            {
              id: 'aud.marketing.01',
              subjectId: 'marketing',
              topicTagFa: 'STP و PLC',
              titleFa: 'داستان STP و چرخهٔ عمر محصول در آزمون بازرگانی',
              durationSec: 420,
              summaryFa: 'خلاصه',
              hasAudio: true,
              streamUrl: 'https://cdn.example.invalid/audio/stp.opus?sig=test',
              chapters: [{ timeSec: 95, titleFa: 'بخش‌بندی و هدف‌گیری بازار (STP)' }],
              transcriptParagraphs: ['متن تست'],
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const user = userEvent.setup();
    render(<AudioLessonsView selectedSubjectIds={['marketing']} />);

    await user.click(await screen.findByRole('button', { name: /بازاریابی/ }));
    await user.click(screen.getByRole('button', { name: /داستان STP و چرخهٔ عمر محصول/ }));

    // تغییر سرعت: 1 -> 1.25
    const speedBtn = screen.getByRole('button', { name: 'تغییر سرعت پخش' }) as HTMLButtonElement;
    expect(speedBtn.disabled).toBe(false);
    expect(speedBtn.textContent).toContain('۱×');
    await user.click(speedBtn);
    expect(speedBtn.textContent).toContain('۱.۲۵×');

    // کلیک روی فصل دقیقه ۰۱:۳۵ (95 ثانیه)
    await user.click(screen.getByRole('button', { name: /بخش‌بندی و هدف‌گیری بازار/ }));
    const slider = screen.getByLabelText('موقعیت پخش صوت') as HTMLInputElement;
    expect(Number(slider.value)).toBe(95);

    // ۱۵ ثانیه جلو -> 110 ثانیه
    await user.click(screen.getByRole('button', { name: '۱۵ ثانیه جلو' }));
    expect(Number(slider.value)).toBe(110);

    // ۱۵ ثانیه عقب -> 95 ثانیه
    await user.click(screen.getByRole('button', { name: '۱۵ ثانیه عقب' }));
    expect(Number(slider.value)).toBe(95);

    // بررسی ذخیره در localStorage
    const saved = JSON.parse(localStorage.getItem('ael.audio.positions.v1') ?? '{}') as Record<string, number>;
    expect(saved['aud.marketing.01']).toBe(95);
  });

  it('دکمهٔ گزارش مشکل صوتی را نمایش می‌دهد و فرم را باز می‌کند', async () => {
    const user = userEvent.setup();
    render(<AudioLessonsView selectedSubjectIds={['marketing']} />);
    await user.click(screen.getByRole('button', { name: /بازاریابی/ }));
    await user.click(screen.getByRole('button', { name: /داستان STP و چرخهٔ عمر محصول/ }));
    const reportBtn = screen.getByRole('button', { name: /اعلام مشکل در این آموزش صوتی/ });
    await user.click(reportBtn);
    const noteBox = screen.getByLabelText('متن مشکل');
    const submitBtn = screen.getByRole('button', { name: 'ارسال اعلام مشکل به ادمین' }) as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);
    fireEvent.change(noteBox, { target: { value: 'در دقیقه ۲:۱۰ یکی از مراحل PLC اشتباه بیان شده است.' } });
    expect(submitBtn.disabled).toBe(false);
  });
});

describe('CourseSelectionCard — افزودن و حذف درس در تنظیمات', () => {
  it('حتی در حالت آفلاین درس‌ها را از کاتالوگ محلی می‌خواند و هنگام ذخیره آرایهٔ زنده را به onSaved می‌دهد', async () => {
    const onSaved = vi.fn<(ids: string[]) => void>();
    const user = userEvent.setup();
    render(<CourseSelectionCard examLevel="master" subGroupId="business" onSaved={onSaved} />);

    // کلیدهای انتخاب درس از کاتالوگ محلی نمایش داده می‌شوند
    const marketingSwitch = await screen.findByRole('switch', { name: /بازاریابی/ });
    await user.click(marketingSwitch);
    expect(marketingSwitch.getAttribute('aria-checked')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'ذخیرهٔ درس‌های من' }));
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(onSaved.mock.calls[0][0]).toContain('marketing');
  });
});

describe('PersonalFlashcardsView — گزارش مشکل روی کارت شخصی', () => {
  it('روی کارت شخصی دکمهٔ گزارش مشکل نمایش می‌دهد', () => {
    addUserFlashcard({
      courseId: 'marketing',
      front: 'تفاوت STP و PLC چیست؟',
      back: 'STP بخش‌بندی بازار و PLC چرخهٔ عمر محصول است.',
      layer: 'L2',
    });
    render(<PersonalFlashcardsView />);
    expect(screen.getByText('تفاوت STP و PLC چیست؟')).toBeTruthy();
    expect(screen.getByRole('button', { name: /گزارش مشکل این کارت/ })).toBeTruthy();
  });
});
