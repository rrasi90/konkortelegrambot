// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AdminDashboardView } from '../../components/AdminDashboardView';
import * as serverGrading from '../../lib/serverGrading';
import { parseTelegramStartParam } from '../../utils/telegramBridge';

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const owner = {
  id: 'u1',
  telegramUserId: 345648482,
  username: 'Rera101',
  firstName: 'Reza',
  lastName: null,
  displayName: 'Reza',
  studySeconds: 1057,
  studyMinutes: 17.6,
  attempts: 4,
  answers: 3,
  reviews: 0,
  exams: 0,
  lastActiveAt: '2026-12-22T10:00:00Z',
  createdAt: '2026-12-20T14:09:32Z',
};

const stats = {
  usersTotal: 2,
  users7d: 1,
  users30d: 2,
  questionsVisible: 10,
  questionsTotal: 12,
  flashcardsActive: 5,
  examsTotal: 1,
  answersTotal: 3,
  reviewsTotal: 4,
  threadsTotal: 1,
  threadsOpen: 0,
  threadsNew: 0,
  contentReportsTotal: 0,
  contentReportsOpen: 0,
  telegramMessagesTotal: 4,
  telegramMessages7d: 2,
  totalStudyMinutes: 17.6,
  avgStudyMinutesAll: 8.8,
  avgStudyMinutesActive: 17.6,
  activeStudyUsers: 1,
  topUser: owner,
};

const analytics = {
  study: {
    totalUsers: 2,
    activeUsers: 1,
    totalSeconds: 1057,
    totalMinutes: 17.6,
    avgMinutesAll: 8.8,
    avgMinutesActive: 17.6,
    topUser: owner,
    users: [owner],
  },
  daily: Array.from({ length: 14 }, (_, index) => ({
    date: `2026-12-${String(10 + index).padStart(2, '0')}`,
    signups: index === 0 ? 1 : 0,
    answers: index === 1 ? 3 : 0,
    reviews: 0,
    attempts: index === 1 ? 4 : 0,
    exams: 0,
    telegramMessages: index === 2 ? 4 : 0,
    activeUsers: index === 1 ? 1 : 0,
  })),
  reports: {
    byStatus: [{ key: 'resolved', count: 1 }],
    byCategory: [{ key: 'general', count: 1 }],
  },
  questions: {
    byLevel: [{ key: 'master', title: 'کارشناسی ارشد', visible: 10, total: 12 }],
    bySubject: [{ key: 'marketing', title: 'بازاریابی', visible: 10, total: 12 }],
  },
  flashcards: { bySubject: [{ key: 'marketing', title: 'بازاریابی', count: 5 }] },
  usersByLevel: [{ key: 'doctorate', title: 'دکتری تخصصی', count: 1 }],
  exams: { total: 1, submitted: 0, avgScorePercent: 0 },
  telegram: { totalMessages: 4, uniqueSenders: 3, lastMessageAt: '2026-12-21T05:32:08Z' },
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('AdminDashboardView — دسترسی فقط برای ادمین', () => {
  it('برای کاربر عادی هیچ کادری از داشبورد مدیریت رندر نمی‌کند و به برنامه برمی‌گردد', async () => {
    const onDenied = vi.fn();
    vi.spyOn(serverGrading, 'authedFetch').mockResolvedValue(
      jsonResponse({ ok: false, error: { message: 'forbidden' } }, 403),
    );
    const { container } = render(<AdminDashboardView onDenied={onDenied} />);
    await waitFor(() =>
      expect(serverGrading.authedFetch).toHaveBeenCalledWith('/api/admin/me', { method: 'GET' }),
    );
    expect(container.textContent).toBe('');
    expect(onDenied).toHaveBeenCalled();
  });

  it('لینک startapp=admin را به مسیر داشبورد مدیریت می‌شناسد', () => {
    window.history.replaceState({}, '', '/?startapp=admin');
    expect(parseTelegramStartParam()).toEqual({ type: 'admin' });
    window.history.replaceState({}, '', '/');
  });

  it('برای ادمین میانگین کارکرد و کاربر با بیشترین ساعت را نشان می‌دهد', async () => {
    vi.spyOn(serverGrading, 'authedFetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/admin/me') {
        return jsonResponse({
          ok: true,
          admin: true,
          actor: 'tg:345648482',
          telegramUserId: 345648482,
        });
      }
      if (url === '/api/admin/stats') return jsonResponse({ ok: true, stats });
      return jsonResponse({ ok: false }, 404);
    });

    render(<AdminDashboardView />);
    expect(await screen.findByText('میانگین کارکرد هر کاربر')).toBeTruthy();
    expect(screen.getByText('بیشترین ساعت مطالعه')).toBeTruthy();
    expect(screen.getByText('Reza')).toBeTruthy();
    expect(screen.getAllByText(/دقیقه/).length).toBeGreaterThan(0);
  });

  it('زبانهٔ آمار و نمودار را برای ادمین باز می‌کند', async () => {
    const user = userEvent.setup();
    vi.spyOn(serverGrading, 'authedFetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url === '/api/admin/me') {
        return jsonResponse({
          ok: true,
          admin: true,
          actor: 'tg:345648482',
          telegramUserId: 345648482,
        });
      }
      if (url === '/api/admin/stats') return jsonResponse({ ok: true, stats });
      if (url === '/api/admin/analytics') return jsonResponse({ ok: true, analytics });
      return jsonResponse({ ok: false }, 404);
    });

    render(<AdminDashboardView />);
    await screen.findByText('میانگین کارکرد هر کاربر');
    await user.click(screen.getByRole('tab', { name: 'آمار و نمودار' }));
    expect(await screen.findByText('ثبت‌نام ۱۴ روز اخیر')).toBeTruthy();
    expect(screen.getByText('گزارش‌ها به تفکیک وضعیت')).toBeTruthy();
    expect(screen.getByText('زمان مطالعه کاربران (دقیقه)')).toBeTruthy();
  });
});
