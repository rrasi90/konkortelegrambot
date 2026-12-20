import { afterEach, describe, expect, it, vi } from 'vitest';
import { syncCourseSelection } from '../../lib/learningProfile';
import * as serverGrading from '../../lib/serverGrading';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sentBody(spy: ReturnType<typeof vi.spyOn>): Record<string, unknown> {
  const init = spy.mock.calls[0][1] as RequestInit | undefined;
  return JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('syncCourseSelection — نرمال‌سازی زیرگروه', () => {
  it('زیرگروه رسمی را همان‌طور می‌فرستد', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ ok: true, active: ['marketing'] }));

    const ok = await syncCourseSelection(['marketing'], {
      examLevel: 'master',
      subGroupId: 'business',
    });

    expect(ok).toBe(true);
    expect(sentBody(spy)).toEqual({
      courseIds: ['marketing'],
      examLevel: 'master',
      subGroupId: 'business',
    });
  });

  it('برای دکتری شناسهٔ رسمی رشته را می‌فرستد و phd_all را به phd_management_all نگاشت می‌کند', async () => {
    const first = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ ok: true, active: ['management_theories'] }));

    const ok = await syncCourseSelection(['management_theories'], {
      examLevel: 'doctorate',
      subGroupId: 'phd_all',
    });

    expect(ok).toBe(true);
    expect(sentBody(first)).toEqual({
      courseIds: ['management_theories'],
      examLevel: 'doctorate',
      subGroupId: 'phd_management_all',
    });

    vi.restoreAllMocks();
    const second = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ ok: true, active: ['tourism_policy'] }));

    const okTourism = await syncCourseSelection(['tourism_policy'], {
      examLevel: 'doctorate',
      subGroupId: 'phd_tourism_management',
    });

    expect(okTourism).toBe(true);
    expect(sentBody(second)).toEqual({
      courseIds: ['tourism_policy'],
      examLevel: 'doctorate',
      subGroupId: 'phd_tourism_management',
    });
  });

  it('شناسهٔ نامعتبر را به null تبدیل می‌کند تا سرور از پروفایل فعال استفاده کند', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ ok: true, active: [] }));

    const ok = await syncCourseSelection(['marketing'], {
      examLevel: 'doctorate',
      subGroupId: 'not-a-real-major',
    });

    expect(ok).toBe(true);
    expect(sentBody(spy)).toEqual({
      courseIds: ['marketing'],
      examLevel: 'doctorate',
      subGroupId: null,
    });
  });

  it('پاسخ ناموفق سرور را false برمی‌گرداند و انتخاب محلی را پاک نمی‌کند', async () => {
    vi.spyOn(serverGrading, 'authedFetch').mockResolvedValueOnce(
      jsonResponse({ error: 'اول زیرگروه آزمون را انتخاب کن' }, 409),
    );

    const ok = await syncCourseSelection(['marketing'], {
      examLevel: 'doctorate',
      subGroupId: 'phd_management_all',
    });

    expect(ok).toBe(false);
  });
});
