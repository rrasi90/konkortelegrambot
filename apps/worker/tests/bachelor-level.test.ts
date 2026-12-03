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

async function signIn(): Promise<string> {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب کارشناسی' }),
  });
  return ((await res.json()) as { token: string }).token;
}

async function putExamSelection(body: Record<string, unknown>) {
  const res = await app.request(
    '/api/exam-selection',
    authed({ method: 'PUT', body: JSON.stringify(body) }),
  );
  return { res, payload: (await res.json()) as any };
}

beforeEach(async () => {
  resetRateLimitsForTesting();
  app = createApp(ENV, { store: new MemoryStore() });
  token = await signIn();
});

describe('AEL-IA-02 — سطح کارشناسی در پروفایل', () => {
  it('کارشناسی پذیرفته و ذخیره می‌شود', async () => {
    const { res, payload } = await putExamSelection({
      examYear: 1405,
      subGroupId: 'business',
      examLevel: 'bachelor',
    });
    expect(res.status).toBe(200);
    expect(payload.selection.examLevel).toBe('bachelor');
  });

  it('نام فارسی «کارشناسی» هم پذیرفته می‌شود', async () => {
    const { res, payload } = await putExamSelection({
      examYear: 1405,
      subGroupId: 'business',
      examLevel: 'کارشناسی',
    });
    expect(res.status).toBe(200);
    expect(payload.selection.examLevel).toBe('bachelor');
  });

  it('دامنهٔ درس با سطح کارشناسی ساخته می‌شود', async () => {
    await putExamSelection({ examYear: 1405, subGroupId: 'business', examLevel: 'bachelor' });
    const res = await app.request(
      '/api/course-selections',
      authed({ method: 'PUT', body: JSON.stringify({ courseIds: ['marketing'] }) }),
    );
    expect(res.status).toBe(200);

    const scopeRes = await app.request('/api/course-selections', authed({ method: 'GET' }));
    const payload = (await scopeRes.json()) as any;
    expect(payload.scope.level).toBe('bachelor');
    expect(payload.scope.courses).toContain('marketing');
  });

  it('سطح ناشناخته همچنان رد می‌شود', async () => {
    const { res } = await putExamSelection({
      examYear: 1405,
      subGroupId: 'business',
      examLevel: 'diploma',
    });
    expect(res.status).toBe(400);
  });
});
