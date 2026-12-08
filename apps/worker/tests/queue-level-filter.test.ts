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
let userId: string;

const base = pack.questions[0] as any;
const officialMaster = {
  ...base,
  id: 'test-q-master',
  examLevel: 'master',
  contentOrigin: 'official_booklet',
  examYear: 1403,
  accessType: 'practice',
};
const officialDoctorate = {
  ...base,
  id: 'test-q-doctorate',
  examLevel: 'doctorate',
  contentOrigin: 'official_booklet',
  examYear: 1403,
  accessType: 'practice',
};

beforeEach(async () => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = [...pack.questions.map((q) => ({ ...q })), officialMaster, officialDoctorate] as typeof store.questions;
  app = createApp(ENV, { store });
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب صف سطح' }),
  });
  token = ((await res.json()) as { token: string }).token;
  const me = (await (await app.request('/api/me', {
    headers: { Authorization: `Bearer ${token}` },
  })).json()) as { user: { id: string } };
  userId = me.user.id;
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

async function makeCards() {
  const dueAt = new Date(Date.now() - 60_000).toISOString();
  await store.upsertCards([
    {
      id: 'card-master',
      userId,
      nodeId: base.nodeId,
      cardType: 'question',
      questionId: officialMaster.id,
      dueAt,
      intervalDays: 1,
      ease: 2.5,
      isRepair: false,
      timesSeen: 0,
      timesCorrect: 0,
    },
    {
      id: 'card-doctorate',
      userId,
      nodeId: base.nodeId,
      cardType: 'question',
      questionId: officialDoctorate.id,
      dueAt,
      intervalDays: 1,
      ease: 2.5,
      isRepair: false,
      timesSeen: 0,
      timesCorrect: 0,
    },
  ]);
}

describe('AEL-ELIG-02 — فیلتر سطح در صف روزانه', () => {
  it('سؤال رسمی سطح مخالف پروفایل را از صف کنار می‌گذارد', async () => {
    const selection = await app.request(
      '/api/exam-selection',
      authed({ method: 'PUT', body: JSON.stringify({ examYear: 1405, subGroupId: 'industrial', examLevel: 'master' }) }),
    );
    expect(selection.status).toBe(200);
    await makeCards();

    const queue = (await (await app.request('/api/queue?limit=50', authed())).json()) as any;
    const ids = queue.items.map((item: any) => item.question?.id).filter(Boolean);
    expect(ids).toContain('test-q-master');
    expect(ids).not.toContain('test-q-doctorate');
    expect(queue.levelFilter.examLevel).toBe('master');
    expect(queue.levelFilter.summary.excluded).toBeGreaterThan(0);
  });

  it('آزمون تشخیصی هم سؤال رسمی سطح مخالف را کنار می‌گذارد', async () => {
    await app.request(
      '/api/exam-selection',
      authed({ method: 'PUT', body: JSON.stringify({ examYear: 1405, subGroupId: 'industrial', examLevel: 'master' }) }),
    );
    const diagnostic = (await (await app.request('/api/diagnostic?count=20', authed())).json()) as any;
    const ids = diagnostic.items.map((item: any) => item.question?.id);
    expect(diagnostic.meta.levelFilter.examLevel).toBe('master');
    expect(ids).not.toContain('test-q-doctorate');
    expect(diagnostic.meta.levelFilter.summary.excluded).toBeGreaterThan(0);
  });

  it('کوییز شبانه سؤال سطح مخالف را برنمی‌گرداند', async () => {
    // سال پروفایل و سال fixture برابرند تا تست صرفاً فیلتر سطح را بسنجد.
    await app.request(
      '/api/exam-selection',
      authed({ method: 'PUT', body: JSON.stringify({ examYear: 1403, subGroupId: 'industrial', examLevel: 'master' }) }),
    );
    const now = new Date().toISOString();
    for (const questionId of ['test-q-master', 'test-q-doctorate']) {
      await store.insertAnswerEvent({
        id: `ans-${questionId}`,
        userId,
        questionId,
        selectedOption: 0,
        isCorrect: false,
        attemptId: `att-${questionId}`,
        answeredAt: now,
        rippleReport: null,
      });
    }
    const quiz = (await (await app.request('/api/night-quiz', authed())).json()) as any;
    const ids = quiz.items.map((item: any) => item.question?.id);
    expect(quiz.meta.levelFilter.examLevel).toBe('master');
    expect(ids).toContain('test-q-master');
    expect(ids).not.toContain('test-q-doctorate');
  });

  it('بدون سطح پروفایل، سؤال رسمی سرو نمی‌شود ولی صف خالی نمی‌ماند', async () => {
    await makeCards();

    const queue = (await (await app.request('/api/queue?limit=50', authed())).json()) as any;
    const ids = queue.items.map((item: any) => item.question?.id).filter(Boolean);
    expect(ids).not.toContain('test-q-doctorate');
    expect(ids).not.toContain('test-q-master');
    expect(queue.levelFilter.examLevel).toBeNull();
    expect(queue.items.length).toBeGreaterThan(0);
  });
});
