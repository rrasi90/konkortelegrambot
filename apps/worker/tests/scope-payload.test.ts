import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';
import pack from '../../../content/examples/demo-pack.json';

const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
};

let app: ReturnType<typeof createApp>;
let token: string;

function authed(init: RequestInit = {}): RequestInit {
  return {
    ...init,
    headers: {
      ...((init.headers as Record<string, string>) ?? {}),
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
  };
}

async function signIn(name = 'داوطلب دامنه'): Promise<string> {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: name }),
  });
  return ((await res.json()) as { token: string }).token;
}

async function chooseExam() {
  return app.request(
    '/api/exam-selection',
    authed({
      method: 'PUT',
      body: JSON.stringify({ examYear: 1405, subGroupId: 'business', examLevel: 'master' }),
    }),
  );
}

beforeEach(async () => {
  resetRateLimitsForTesting();
  const store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = pack.questions.map((q) => ({ ...q })) as typeof store.questions;
  app = createApp(ENV, { store });
  token = await signIn();
});

describe('AEL-IA-02 — دامنهٔ یادگیرنده به‌صورت داده', () => {
  it('بدون انتخاب، دامنه تنظیم‌نشده و بدون درس برمی‌گردد', async () => {
    const res = await app.request('/api/me', authed());
    expect(res.status).toBe(200);
    const payload = (await res.json()) as any;
    expect(payload.scope.completeness).toBe('unset');
    expect(payload.scope.level).toBeNull();
    expect(payload.scope.courses).toEqual([]);
  });

  it('پس از انتخاب سطح، دامنهٔ فقط مشترک اعلام می‌شود', async () => {
    expect((await chooseExam()).status).toBe(200);
    const res = await app.request('/api/course-selections', authed());
    const payload = (await res.json()) as any;
    expect(payload.scope.level).toBe('master');
    expect(payload.scope.subGroupId).toBe('business');
    expect(payload.scope.completeness).toBe('common_only');
  });

  it('درس نگاشت‌نشده، دامنه را جزئی می‌کند و درس از قلم نمی‌افتد', async () => {
    await chooseExam();
    const put = await app.request(
      '/api/course-selections',
      authed({ method: 'PUT', body: JSON.stringify({ courseIds: ['authored-course-x'] }) }),
    );
    expect(put.status).toBe(200);

    const res = await app.request('/api/course-selections', authed());
    const payload = (await res.json()) as any;
    expect(payload.scope.courses).toEqual(['authored-course-x']);
    expect(payload.scope.completeness).toBe('partial_mapping');

    const me = (await (await app.request('/api/me', authed())).json()) as any;
    expect(me.scope.courses).toEqual(['authored-course-x']);
    expect(me.scope.completeness).toBe('partial_mapping');
  });
});
