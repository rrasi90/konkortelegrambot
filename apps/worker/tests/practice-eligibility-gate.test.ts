/**
 * ELIG-006 — صدور بلیت تمرین فقط پس از تأیید موتور صلاحیت.
 * شناسه‌ای که در کاتالوگ سرور رکورد دارد از موتور می‌گذرد و سؤال ردشده هیچ بلیتی
 * نمی‌گیرد؛ شناسهٔ بانک کلاینت بدون رکورد کاتالوگ، فرادادهٔ سطح ندارد و این
 * فاصله در پاسخ صریح ثبت می‌شود.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';
import { CLIENT_BANK_ANSWER_KEY_BY_ID } from '../src/data/client-bank-keys.server.ts';
import pack from '../../../content/examples/demo-pack.json';

const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
};

// شناسه‌ای که هم در بانک کلاینت است و هم می‌تواند رکورد کاتالوگ داشته باشد.
const CATALOG_BANKED_ID = [...CLIENT_BANK_ANSWER_KEY_BY_ID.keys()][0]!;
const base = pack.questions[0] as any;

let store: MemoryStore;
let app: ReturnType<typeof createApp>;
let token: string;
let userId: string;

async function signIn() {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب گیت تمرین' }),
  });
  token = ((await res.json()) as { token: string }).token;
  const me = (await (
    await app.request('/api/me', { headers: { Authorization: `Bearer ${token}` } })
  ).json()) as { user: { id: string } };
  userId = me.user.id;
}

const requestAttempts = (questionIds: string[]) =>
  app.request('/api/practice/attempts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ questionIds }),
  });

beforeEach(async () => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = pack.questions.map((q) => ({ ...q })) as typeof store.questions;
  app = createApp(ENV, { store });
  await signIn();
  await store.saveExamSelection(userId, { examYear: 1405, subGroupId: 'business', examLevel: 'master' });
});

describe('practice ticket eligibility gate', () => {
  it('سؤال کاتالوگ با سطح مخالف بلیت نمی‌گیرد', async () => {
    store.questions.push({
      ...base,
      id: CATALOG_BANKED_ID,
      examLevel: 'doctorate',
      contentOrigin: 'official_booklet',
      examYear: 1405,
      keyStatus: 'verified',
      lifecycleStatus: 'published',
    } as typeof store.questions[number]);

    const res = await requestAttempts([CATALOG_BANKED_ID]);
    expect(res.status).toBe(409);
    const body = (await res.json()) as { code: string; blockedQuestionIds: string[] };
    expect(body.code).toBe('practice_eligibility_blocked');
    expect(body.blockedQuestionIds).toContain(CATALOG_BANKED_ID);
    expect(store.tickets.size).toBe(0);
  });

  it('سؤال قرنطینه بلیت نمی‌گیرد', async () => {
    store.questions.push({
      ...base,
      id: CATALOG_BANKED_ID,
      examLevel: 'master',
      contentOrigin: 'official_booklet',
      examYear: 1405,
      keyStatus: 'verified',
      lifecycleStatus: 'quarantined',
      isQuarantined: true,
    } as typeof store.questions[number]);

    expect((await requestAttempts([CATALOG_BANKED_ID])).status).toBe(409);
    expect(store.tickets.size).toBe(0);
  });

  it('سؤال هم‌سطح و منتشرشده بلیت می‌گیرد و خلاصهٔ صلاحیت برمی‌گردد', async () => {
    store.questions.push({
      ...base,
      id: CATALOG_BANKED_ID,
      examLevel: 'master',
      contentOrigin: 'official_booklet',
      examYear: 1405,
      keyStatus: 'verified',
      lifecycleStatus: 'published',
    } as typeof store.questions[number]);

    const res = await requestAttempts([CATALOG_BANKED_ID]);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      attempts: { attemptId: string; questionId: string }[];
      eligibility: { policyVersion: string; total: number; allowed: number };
    };
    expect(body.attempts).toHaveLength(1);
    expect(body.eligibility.policyVersion).toBe('eligibility-policy-v1');
    expect(body.eligibility).toMatchObject({ total: 1, allowed: 1 });
    expect(store.tickets.size).toBe(1);
  });

  it('شناسهٔ بانک بدون رکورد کاتالوگ با خلاصهٔ خالی صادر می‌شود (فاصلهٔ ثبت‌شده)', async () => {
    const unlisted = [...CLIENT_BANK_ANSWER_KEY_BY_ID.keys()].find(
      (id) => !store.questions.some((q) => q.id === id),
    )!;
    const res = await requestAttempts([unlisted]);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { eligibility: { total: number } };
    // صفر یعنی هیچ واقعیت کاتالوگی برای قضاوت نبود؛ این همان فاصله‌ای است که
    // AER-04 (رجیستری با سطح و سال) باید ببندد.
    expect(body.eligibility.total).toBe(0);
  });
});
