import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const AUTH_TOKEN = 'session-token-1';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('serverGrading 401 re-auth', () => {
  beforeEach(() => { vi.resetModules(); });
  afterEach(() => { vi.restoreAllMocks(); });

  it('on 401 clears token, re-authenticates once, retries once', async () => {
    const calls: string[] = [];
    let authCount = 0;
    const fetchMock = vi.fn(async (url: string | URL, init?: RequestInit) => {
      const u = String(url);
      calls.push(u + ' auth=' + ((init?.headers as Record<string, string>)?.Authorization ?? ''));
      if (u.includes('/api/auth/')) {
        authCount++;
        return jsonResponse({ token: `token-${authCount}` });
      }
      // مسیر محافظت‌شده: اولین بار ۴۰۱، بار دوم ۲۰۰
      const authHeader = (init?.headers as Record<string, string>)?.Authorization ?? '';
      if (authHeader === `Bearer token-${authCount}` && calls.filter((c) => !c.includes('/api/auth/')).length >= 2) {
        return jsonResponse({ ok: true });
      }
      if (authHeader === `Bearer token-1` && authCount === 1) return jsonResponse({ error: 'expired' }, 401);
      return jsonResponse({ ok: true });
    });
    vi.stubGlobal('fetch', fetchMock);

    const { authedFetch } = await import('../lib/serverGrading');
    const res = await authedFetch('/api/practice/answer', { method: 'POST', body: '{}' });

    expect(res.status).toBe(200);
    // دقیقاً یک احراز هویت دوباره
    expect(authCount).toBe(2);
    // مجموع ۴ فراخوانی: auth + protected(401) + re-auth + retry
    expect(fetchMock.mock.calls.length).toBe(4);
  });

  it('if re-authentication fails, throws Persian session-expired message', async () => {
    const fetchMock = vi.fn(async (url: string | URL) => {
      const u = String(url);
      if (u.includes('/api/auth/')) return jsonResponse({ error: 'no' }, 401);
      return jsonResponse({ error: 'expired' }, 401);
    });
    vi.stubGlobal('fetch', fetchMock);

    const { authedFetch, GradingUnavailableError } = await import('../lib/serverGrading');
    await expect(authedFetch('/api/practice/answer', { method: 'POST', body: '{}' }))
      .rejects.toThrow(GradingUnavailableError);
  });
});
