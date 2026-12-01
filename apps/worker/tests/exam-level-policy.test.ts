import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';
import pack from '../../../content/examples/demo-pack.json';

const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
};

let store: MemoryStore;
let app: ReturnType<typeof createApp>;
let token: string;

beforeEach(async () => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = pack.questions.map((q) => ({ ...q })) as typeof store.questions;
  app = createApp(ENV, { store });
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب سطح' }),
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

async function getSelection() {
  const res = await app.request('/api/exam-selection', authed());
  return ((await res.json()) as any).selection;
}

async function start(body: Record<string, unknown>) {
  const res = await app.request('/api/exam-simulation/start', authed({ method: 'POST', body: JSON.stringify(body) }));
  return { res, payload: (await res.json()) as any };
}

describe('AEL-ELIG-01 — سطح آزمون در پروفایل', () => {
  it('واژگان فارسی را می‌پذیرد و در قرارداد ذخیره می‌کند', async () => {
    const { res } = await putSelection({ examYear: 1405, subGroupId: 'industrial', examLevel: 'ارشد' });
    expect(res.status).toBe(200);
    expect((await getSelection()).examLevel).toBe('master');
  });

  it('نام مستعار لاتین را می‌پذیرد', async () => {
    const { res } = await putSelection({ examYear: 1405, subGroupId: 'industrial', examLevel: 'phd' });
    expect(res.status).toBe(200);
    expect((await getSelection()).examLevel).toBe('doctorate');
  });

  it('مقدار ناشناخته را رد می‌کند و انتخاب قبلی را دست نمی‌زند', async () => {
    await putSelection({ examYear: 1405, subGroupId: 'industrial', examLevel: 'master' });
    const { res } = await putSelection({ examYear: 1405, subGroupId: 'industrial', examLevel: 'mba' });
    expect(res.status).toBe(400);
    expect((await getSelection()).examLevel).toBe('master');
  });
});

describe('AEL-ELIG-01 — تطبیق سطح پروفایل با جلسه', () => {
  it('جلسهٔ سطح مخالف پروفایل ساخته نمی‌شود', async () => {
    await putSelection({ examYear: 1405, subGroupId: 'industrial', examLevel: 'master' });
    const { res, payload } = await start({ level: 'doctorate', examYear: 1405, subGroupId: 'industrial' });
    expect(res.status).toBe(409);
    expect(payload.code).toBe('exam_level_mismatch');
    expect(payload.profileExamLevel).toBe('master');
  });

  it('سطح فارسی درخواست به قرارداد تبدیل می‌شود', async () => {
    await putSelection({ examYear: 1405, subGroupId: 'industrial', examLevel: 'دکتری' });
    const { res, payload } = await start({ level: 'دکتری', examYear: 1405, subGroupId: 'industrial' });
    expect(res.status).toBe(200);
    expect(payload.session.level).toBe('doctorate');
    expect(payload.session.profileExamLevel).toBe('doctorate');
    expect(payload.session.profileLevelSource).toBe('profile');
  });

  it('پروفایل ناقص با نخستین انتخاب صریح کامل می‌شود و منبعش اعلام می‌گردد', async () => {
    await putSelection({ examYear: 1405, subGroupId: 'industrial' });
    expect((await getSelection()).examLevel).toBeNull();
    const { res, payload } = await start({ level: 'doctorate', examYear: 1405, subGroupId: 'industrial' });
    expect(res.status).toBe(200);
    expect(payload.session.profileLevelSource).toBe('inferred_from_request');
    expect((await getSelection()).examLevel).toBe('doctorate');
  });

  it('بدون انتخاب قبلی، جلسه ساخته می‌شود و منبع سطح «none» است', async () => {
    const { res, payload } = await start({ level: 'doctorate', examYear: 1405, subGroupId: 'industrial' });
    expect(res.status).toBe(200);
    expect(payload.session.profileLevelSource).toBe('none');
  });
});
