import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  examYearFromDate,
  levelToExamLevel,
  resolveExamSubGroupId,
  syncExamProfile,
} from '../../lib/examSelection';
import * as serverGrading from '../../lib/serverGrading';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sentBody(spy: ReturnType<typeof vi.spyOn>, callIndex: number): Record<string, unknown> {
  const init = spy.mock.calls[callIndex][1] as RequestInit | undefined;
  return JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('پل انتخاب سطح آزمون', () => {
  it('سال آزمون را از تاریخ میلادی به شمسی تبدیل می‌کند', () => {
    expect(examYearFromDate('2026-03-21')).toBe(1405);
  });

  it('تاریخ تهی یا خارج از بازهٔ مجاز را رد می‌کند', () => {
    expect(examYearFromDate(null)).toBeNull();
    expect(examYearFromDate(undefined)).toBeNull();
    expect(examYearFromDate('1900-01-01')).toBeNull();
  });

  it('مقطع محلی را به واژگان قرارداد تبدیل می‌کند', () => {
    expect(levelToExamLevel('phd')).toBe('doctorate');
    expect(levelToExamLevel('arshad')).toBe('master');
  });
});

describe('resolveExamSubGroupId — مرز زیرگروه رسمی', () => {
  it('زیرگروه‌های رسمی آزمون را می‌پذیرد', () => {
    expect(resolveExamSubGroupId('business')).toBe('business');
    expect(resolveExamSubGroupId('industrial')).toBe('industrial');
    expect(resolveExamSubGroupId('financial')).toBe('financial');
  });

  it('شناسه‌های قدیمی و کاتالوگی که زیرگروه رسمی نیستند را رد می‌کند', () => {
    expect(resolveExamSubGroupId('phd_all')).toBeNull();
    expect(resolveExamSubGroupId('phd_management_all')).toBeNull();
    expect(resolveExamSubGroupId('bachelor_general')).toBeNull();
    expect(resolveExamSubGroupId('bachelor_management_general')).toBeNull();
    expect(resolveExamSubGroupId('')).toBeNull();
    expect(resolveExamSubGroupId(null)).toBeNull();
    expect(resolveExamSubGroupId(undefined)).toBeNull();
    expect(resolveExamSubGroupId('not-a-subgroup')).toBeNull();
  });
});

describe('syncExamProfile — جلوگیری از ارسال شناسهٔ نامعتبر', () => {
  it('برای ارشد، زیرگروه رسمی و سطح درست را می‌فرستد', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ selection: null }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const ok = await syncExamProfile({
      level: 'arshad',
      track: 'business',
      examDate: '2027-02-20',
    });

    expect(ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(sentBody(spy, 1)).toEqual({
      examYear: examYearFromDate('2027-02-20'),
      subGroupId: 'business',
      examLevel: 'master',
    });
  });

  it('برای دکتری با phd_all و نبود پروفایل قبلی، هیچ PUT نامعتبری نمی‌فرستد', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ selection: null }));

    const ok = await syncExamProfile({
      level: 'phd',
      track: 'phd_all',
      examDate: '2027-06-01',
    });

    expect(ok).toBe(false);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0][0]).toBe('/api/exam-selection');
    expect((spy.mock.calls[0][1] as RequestInit | undefined)?.method).toBe('GET');
  });

  it('برای دکتری با phd_all، پروفایل معتبر قبلی را حفظ می‌کند و فقط سطح را دکتری می‌کند', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(
        jsonResponse({
          selection: { examYear: 1406, subGroupId: 'business', examLevel: 'master' },
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const ok = await syncExamProfile({ level: 'phd', track: 'phd_management_all' });

    expect(ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(sentBody(spy, 1)).toEqual({
      examYear: 1406,
      subGroupId: 'business',
      examLevel: 'doctorate',
    });
  });

  it('شناسهٔ کارشناسی قدیمی را به API نمی‌فرستد', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ selection: null }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const ok = await syncExamProfile({ level: 'arshad', track: 'bachelor_general' });

    // ارشد بدون گرایش معتبر، مثل قبل به پیش‌فرض business برمی‌گردد نه شناسهٔ کارشناسی.
    expect(ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(sentBody(spy, 1)).toMatchObject({ subGroupId: 'business', examLevel: 'master' });
  });
});
