/**
 * AER-10 — پاسخ با نسخه و وضعیت لحظهٔ صدور بلیت سنجیده می‌شود.
 * تغییر نسخه یا قرنطینه‌شدن سؤال پس از صدور بلیت نباید به پذیرش نادرست
 * منجر شود و بلیت هم نباید بی‌مصرف بسوزد.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';
import pack from '../../../content/examples/demo-pack.json';

const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
};

const QUESTION_ID = 'q.aer10.snapshot';
const base = pack.questions[0] as any;

let store: MemoryStore;
let app: ReturnType<typeof createApp>;
let token: string;
let userId: string;

function seedQuestion(overrides: Record<string, unknown> = {}) {
  const question = {
    ...base,
    id: QUESTION_ID,
    contentOrigin: 'authored',
    lifecycleStatus: 'published',
    itemVersion: '1.0',
    ...overrides,
  };
  store.questions = [question] as typeof store.questions;
}

async function signIn() {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب داوری تلاش' }),
  });
  token = ((await res.json()) as { token: string }).token;
  const me = (await (
    await app.request('/api/me', { headers: { Authorization: `Bearer ${token}` } })
  ).json()) as { user: { id: string } };
  userId = me.user.id;
}

function answer(attemptId: string) {
  return app.request('/api/answers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ attemptId, questionId: QUESTION_ID, selectedOption: 0 }),
  });
}

beforeEach(async () => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  seedQuestion();
  app = createApp(ENV, { store });
  await signIn();
});

describe('AER-10 — داوری پاسخ در برابر نسخهٔ بلیت', () => {
  it('نسخهٔ تغییرکردهٔ سؤال پذیرفته نمی‌شود و بلیت مصرف نمی‌شود', async () => {
    await store.issueAttemptTickets(userId, [
      { attemptId: 'att-aer10-version', questionId: QUESTION_ID, attemptType: 'practice', itemVersion: '1.0' },
    ]);
    seedQuestion({ itemVersion: '2.0' });

    const res = await answer('att-aer10-version');
    expect(res.status).toBe(409);
    const payload = (await res.json()) as any;
    expect(payload.code).toBe('content_version_changed');
    expect(payload.issuedVersion).toBe('1.0');
    expect(payload.currentVersion).toBe('2.0');

    const ticket = await store.getAttemptTicket(userId, 'att-aer10-version', QUESTION_ID);
    expect(ticket?.consumedAt).toBeNull();
  });

  it('سؤالی که پس از صدور بلیت قرنطینه می‌شود امتیاز نمی‌گیرد', async () => {
    await store.issueAttemptTickets(userId, [
      { attemptId: 'att-aer10-quarantine', questionId: QUESTION_ID, attemptType: 'practice', itemVersion: '1.0' },
    ]);
    seedQuestion({ lifecycleStatus: 'quarantined' });

    const res = await answer('att-aer10-quarantine');
    expect(res.status).toBe(409);
    const payload = (await res.json()) as any;
    expect(payload.code).toBe('content_ineligible');
    expect(payload.reasons).toContain('content_quarantined');
    expect(payload.policyVersion).toBeTruthy();

    const ticket = await store.getAttemptTicket(userId, 'att-aer10-quarantine', QUESTION_ID);
    expect(ticket?.consumedAt).toBeNull();
  });
});
