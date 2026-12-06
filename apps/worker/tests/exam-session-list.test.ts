import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';

const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
};

let app: ReturnType<typeof createApp>;
let token: string;

async function signIn(): Promise<string> {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب جلسه‌ها' }),
  });
  return ((await res.json()) as { token: string }).token;
}

beforeEach(async () => {
  resetRateLimitsForTesting();
  app = createApp(ENV, { store: new MemoryStore() });
  token = await signIn();
});

describe('AEL-IA-04 — فهرست جلسه‌های آزمون', () => {
  it('بدون احراز هویت، دسترسی رد می‌شود', async () => {
    const res = await app.request('/api/exam-simulation');
    expect(res.status).toBe(401);
  });

  it('برای کاربر تازه، فهرست خالی برمی‌گردد', async () => {
    const res = await app.request('/api/exam-simulation', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(200);
    const payload = (await res.json()) as { sessions: unknown[] };
    expect(Array.isArray(payload.sessions)).toBe(true);
    expect(payload.sessions).toHaveLength(0);
  });

  it('خواندن جلسهٔ ناشناخته، ۴۰۴ می‌دهد', async () => {
    const res = await app.request('/api/exam-simulation/00000000-0000-0000-0000-000000000000', {
      headers: { Authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(404);
  });
});
