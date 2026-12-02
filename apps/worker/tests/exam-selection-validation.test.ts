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

beforeEach(async () => {
  resetRateLimitsForTesting();
  const store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = pack.questions.map((q) => ({ ...q })) as typeof store.questions;
  app = createApp(ENV, { store });
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب اعتبارسنجی' }),
  });
  token = ((await res.json()) as { token: string }).token;
});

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

async function putSelection(body: Record<string, unknown>) {
  const res = await app.request('/api/exam-selection', authed({ method: 'PUT', body: JSON.stringify(body) }));
  return { res, payload: (await res.json()) as any };
}

describe('اعتبارسنجی زیرگروه و کد ترکیب آزمون', () => {
  it('زیرگروه ناشناخته را رد می‌کند و پروفایل نمی‌سازد', async () => {
    const { res } = await putSelection({ examYear: 1405, subGroupId: 'not-a-subgroup' });
    expect(res.status).toBe(400);

    const read = await app.request('/api/exam-selection', authed());
    expect(((await read.json()) as any).selection).toBeNull();
  });

  it('کد ترکیب ناسازگار با زیرگروه را رد می‌کند', async () => {
    const { res, payload } = await putSelection({
      examYear: 1405,
      subGroupId: 'industrial',
      combinationCode: '1',
    });
    expect(res.status).toBe(400);
    expect(payload.allowedCombinationCodes).toEqual(['3']);
  });

  it('کد ترکیب سازگار را می‌پذیرد', async () => {
    const { res } = await putSelection({
      examYear: 1405,
      subGroupId: 'industrial',
      combinationCode: '3',
    });
    expect(res.status).toBe(200);
  });

  it('نبود کد ترکیب مانع ثبت زیرگروه معتبر نمی‌شود', async () => {
    const { res } = await putSelection({ examYear: 1405, subGroupId: 'business' });
    expect(res.status).toBe(200);
  });
});
