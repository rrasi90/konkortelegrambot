// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TourismYearlyExamView } from '../../components/TourismYearlyExamView';

afterEach(() => cleanup());

const tourismSubjects = [
  'research_methodology',
  'math_stats',
  'tourism_policy',
  'tourism_planning_management',
  'english',
];

describe('نمای کنکور دکتری گردشگری', () => {
  it('شفاف می‌گوید کلید رسمی در دسترس نیست و فقط تمرین بدون تصحیح است', () => {
    render(
      <TourismYearlyExamView selectedSubjectIds={tourismSubjects} initialYear={1405} />,
    );
    expect(screen.getByText(/۷۶۰ سؤال/)).toBeTruthy();
    expect(screen.getByText(/کلید رسمی این دفترچه‌ها در منابع بررسی‌شده در دسترس نیست/)).toBeTruthy();
    expect(screen.getByText(/پاسخ‌های انتخابی شما فقط برای مرور شخصی/)).toBeTruthy();
    expect(screen.queryByText(/پاسخ صحیح شما/)).toBeNull();
  });

  it('سال و بخش را عوض می‌کند و انتخاب گزینه را فقط به‌عنوان انتخاب کاربر نشان می‌دهد', async () => {
    const user = userEvent.setup();
    render(
      <TourismYearlyExamView selectedSubjectIds={tourismSubjects} initialYear={1405} />,
    );

    expect(screen.getByRole('button', { name: /۱۴۰۵ · ۷۰ سؤال/ }).getAttribute('aria-pressed')).toBe('true');

    await user.click(screen.getByRole('button', { name: /برنامه‌ریزی توسعه و مدیریت گردشگری/ }));
    expect(screen.getAllByText(/برنامه‌ریزی توسعه و مدیریت گردشگری/).length).toBeGreaterThan(1);

    const firstOption = screen.getAllByRole('button').find((button) =>
      button.getAttribute('aria-pressed') === 'false' && button.textContent?.includes(')'),
    );
    expect(firstOption).toBeTruthy();
    await user.click(firstOption!);
    expect(screen.getByText('انتخاب شما')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: /۱۳۹۶ · ۸۰ سؤال/ }));
    expect(screen.getByRole('button', { name: /۱۳۹۶ · ۸۰ سؤال/ }).getAttribute('aria-pressed')).toBe('true');
  });
});
