import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  examYearFromDate,
  levelToExamLevel,
  resolveDoctorateSelectionUnitId,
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

  it('برای دکتری رشتهٔ رسمی کاتالوگ را می‌پذیرد و phd_all را به شناسهٔ رسمی نگاشت می‌کند', () => {
    expect(resolveDoctorateSelectionUnitId('phd_tourism_management')).toBe('phd_tourism_management');
    expect(resolveDoctorateSelectionUnitId('phd_all')).toBe('phd_management_all');
    expect(resolveDoctorateSelectionUnitId('phd_management_all')).toBe('phd_management_all');
    expect(resolveDoctorateSelectionUnitId('phd_business')).toBe('phd_business');
    expect(resolveDoctorateSelectionUnitId('business')).toBeNull();
    expect(resolveDoctorateSelectionUnitId('bachelor_general')).toBeNull();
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

  it('برای دکتری با phd_all شناسهٔ رسمی phd_management_all را می‌فرستد', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ selection: null }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const ok = await syncExamProfile({
      level: 'phd',
      track: 'phd_all',
      examDate: '2027-06-01',
    });

    expect(ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(sentBody(spy, 1)).toEqual({
      examYear: examYearFromDate('2027-06-01'),
      subGroupId: 'phd_management_all',
      examLevel: 'doctorate',
    });
  });

  it('برای دکتری گردشگری، شناسهٔ رسمی رشته را با سطح دکتری می‌فرستد', async () => {
    const spy = vi
      .spyOn(serverGrading, 'authedFetch')
      .mockResolvedValueOnce(jsonResponse({ selection: null }))
      .mockResolvedValueOnce(jsonResponse({ ok: true }));

    const ok = await syncExamProfile({
      level: 'phd',
      track: 'phd_tourism_management',
      examDate: '2027-06-01',
    });

    expect(ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(sentBody(spy, 1)).toEqual({
      examYear: examYearFromDate('2027-06-01'),
      subGroupId: 'phd_tourism_management',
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
