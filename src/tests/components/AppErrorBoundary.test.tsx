// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppErrorBoundary } from '../../components/AppErrorBoundary';

function Bomb({ message }: { message: string }): never {
  throw new Error(message);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AppErrorBoundary', () => {
  it('renders children when there is no error', () => {
    render(
      <AppErrorBoundary>
        <p>محتوای سالم</p>
      </AppErrorBoundary>,
    );
    expect(screen.getByText('محتوای سالم')).toBeTruthy();
  });

  it('shows a Persian error page and never leaks the raw error text', () => {
    const secret = 'SECRET-STACK-DETAIL-12345';
    // React لاگ خطای مرز را در کنسول می‌گذارد؛ برای خروجی تمیز سرکوب می‌کنیم
    vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <AppErrorBoundary>
        <Bomb message={secret} />
      </AppErrorBoundary>,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('مشکلی پیش آمد')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'تلاش دوباره' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'بازگشت به امروز' })).toBeTruthy();
    expect(screen.queryByText(secret)).toBeNull();
    expect(document.body.textContent ?? '').not.toContain(secret);
  });

  it('retry button clears the error state', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;

    function Flaky() {
      if (shouldThrow) throw new Error('boom');
      return <p>بازیابی شد</p>;
    }

    render(
      <AppErrorBoundary>
        <Flaky />
      </AppErrorBoundary>,
    );

    expect(screen.getByText('مشکلی پیش آمد')).toBeTruthy();

    shouldThrow = false;
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'تلاش دوباره' }));

    expect(screen.getByText('بازیابی شد')).toBeTruthy();
  });
});
