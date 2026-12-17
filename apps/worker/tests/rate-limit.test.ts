import { describe, it, expect } from 'vitest';
import { createApp } from '../src/index';
import { MemoryStore } from '../src/memory-store';
import { InMemoryRateLimiter } from '../src/rate-limit';
import type { CloudflareRateLimit } from '../src/rate-limit';

const SECRET = 'test-secret-min-16-chars';
const SUPABASE = { SUPABASE_URL: 'https://test.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'placeholder' };

function prodEnv() {
  return { ENVIRONMENT: 'production', SESSION_SECRET: SECRET, ALLOW_DEMO_AUTH: 'false', ...SUPABASE };
}

/** limiter که همهٔ کلیدهای دریافتی را ثبت می‌کند و همیشه success */
function recordingLimiter(): CloudflareRateLimit & { keys: string[] } {
  const keys: string[] = [];
  return { keys, async limit({ key }) { keys.push(key); return { success: true }; } };
}

describe('rate limiting', () => {
  it('production without any rate-limit binding throws (fail-closed)', () => {
    expect(() => createApp(prodEnv(), { store: new MemoryStore() })).toThrow(/are all required/);
  });

  it('production with only one of the three bindings still throws (F-1)', () => {
    const lim = recordingLimiter();
    expect(() =>
      createApp({ ...prodEnv(), AUTH_RATE_LIMITER: lim }, { store: new MemoryStore() }),
    ).toThrow(/are all required/);
    expect(() =>
      createApp({ ...prodEnv(), AUTH_RATE_LIMITER: lim, WRITE_RATE_LIMITER: lim }, { store: new MemoryStore() }),
    ).toThrow(/are all required/);
  });

  it('production with all three bindings does not throw', () => {
    const lim = recordingLimiter();
    expect(() =>
      createApp(
        { ...prodEnv(), AUTH_RATE_LIMITER: lim, WRITE_RATE_LIMITER: lim, WEBHOOK_RATE_LIMITER: lim },
        { store: new MemoryStore() },
      ),
    ).not.toThrow();
  });

  it('throwing binding fails closed (503) in production, not open (F-1)', async () => {
    const throwing: CloudflareRateLimit = {
      async limit() {
        throw new Error('binding down');
      },
    };
    const app = createApp(prodEnv(), { store: new MemoryStore(), rateLimiter: throwing });
    const res = await app.request('/api/auth/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegramUserId: 1 }),
    });
    expect(res.status).toBe(503);
  });

  it('throwing binding does not block development requests (F-1)', async () => {
    const throwing: CloudflareRateLimit = {
      async limit() {
        throw new Error('binding down');
      },
    };
    const app = createApp(
      { ...prodEnv(), ENVIRONMENT: 'development' },
      { store: new MemoryStore(), rateLimiter: throwing },
    );
    const res = await app.request('/api/auth/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegramUserId: 1 }),
    });
    expect(res.status).not.toBe(503);
    expect(res.status).not.toBe(429);
  });

  it('uses Cloudflare IP (CF-Connecting-IP), ignores forged X-Forwarded-For in production', async () => {
    const lim = recordingLimiter();
    const app = createApp(prodEnv(), { store: new MemoryStore(), rateLimiter: lim });
    await app.request('/api/auth/telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'cf-connecting-ip': '198.51.100.7', 'x-forwarded-for': '1.2.3.4' },
      body: JSON.stringify({ telegramUserId: 1 }),
    });
    expect(lim.keys[0]).not.toContain('1.2.3.4');
    expect(lim.keys[0]).not.toContain('198.51.100.7');
    expect(lim.keys[0]?.startsWith('auth:ip:')).toBe(true);
  });

  it('is keyed by IP hash, not by Authorization token (token rotation cannot bypass)', async () => {
    const store = new InMemoryRateLimiter(new Map(), 1, 60_000);
    const app = createApp({ ...prodEnv(), ENVIRONMENT: 'development' }, { store: new MemoryStore(), rateLimiter: store });
    const ip = { 'cf-connecting-ip': '203.0.113.9', 'Content-Type': 'application/json' };

    // مسیر نوشتن با توکن نامعتبر متفاوت → همان کلید IP
    const r1 = await app.request('/api/answers', { method: 'POST', headers: { ...ip, Authorization: 'Bearer rotating-1' }, body: '{}' });
    const r2 = await app.request('/api/answers', { method: 'POST', headers: { ...ip, Authorization: 'Bearer rotating-2' }, body: '{}' });
    expect(r1.status).not.toBe(429);
    expect(r2.status).toBe(429); // دومی با چرخاندن توکن هم دور نمی‌زند
  });

  it('authenticated users behind one IP get separate write quotas', async () => {
    const lim = recordingLimiter();
    const app = createApp({ ...prodEnv(), ENVIRONMENT: 'development' }, { store: new MemoryStore(), rateLimiter: lim });
    const { issueSessionToken } = await import('../src/auth');
    const a = await issueSessionToken('user-a', SECRET);
    const b = await issueSessionToken('user-b', SECRET);
    const ip = { 'cf-connecting-ip': '203.0.113.9', 'Content-Type': 'application/json' };
    await app.request('/api/answers', { method: 'POST', headers: { ...ip, Authorization: `Bearer ${a}` }, body: '{}' });
    await app.request('/api/answers', { method: 'POST', headers: { ...ip, Authorization: `Bearer ${b}` }, body: '{}' });
    const writeKeys = lim.keys.filter((k) => k.startsWith('user:'));
    expect(writeKeys).toContain('user:user-a:write');
    expect(writeKeys).toContain('user:user-b:write');
  });

  it('429 response has Retry-After and Cache-Control no-store', async () => {
    const store = new InMemoryRateLimiter(new Map(), 1, 60_000);
    const app = createApp({ ...prodEnv(), ENVIRONMENT: 'development' }, { store: new MemoryStore(), rateLimiter: store });
    const ip = { 'cf-connecting-ip': '203.0.113.9', 'Content-Type': 'application/json' };
    await app.request('/api/answers', { method: 'POST', headers: ip, body: '{}' });
    const blocked = await app.request('/api/answers', { method: 'POST', headers: ip, body: '{}' });
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get('Retry-After')).toBe('60');
    expect(blocked.headers.get('Cache-Control')).toBe('no-store');
    expect(blocked.headers.get('x-ratelimit-key')).toBeNull();
  });
});
