/**
 * ELIG-001 / ELIG-002 / ELIG-003 — کوییز شبانه باید از همان موتور مرکزی صلاحیت
 * استفاده کند و پیش از صدور بلیت، سؤال غیرمجاز را حذف کند.
 *
 * هر سؤال در این فایل تنها یک محور را تغییر می‌دهد تا شکست تست، علت روشنی داشته
 * باشد: سطح، سال، چرخهٔ عمر، قرنطینه، کلید یا مبدأ محتوا.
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

const base = pack.questions[0] as any;

function question(id: string, overrides: Record<string, unknown>) {
  return {
    ...base,
    id,
    examLevel: 'master',
    contentOrigin: 'official_booklet',
    examYear: 1403,
    accessType: 'practice',
    keyStatus: 'verified',
    lifecycleStatus: 'published',
    ...overrides,
  };
}

const QUESTIONS = [
  question('nq-master-allowed', {}),
  question('nq-doctorate', { examLevel: 'doctorate' }),
  question('nq-level-unknown', { examLevel: undefined }),
  question('nq-year-other', { examYear: 1402 }),
  question('nq-draft', { lifecycleStatus: 'draft' }),
  question('nq-pending-review', { lifecycleStatus: 'pending_review' }),
  question('nq-approved-not-published', { lifecycleStatus: 'approved' }),
  question('nq-quarantined', { lifecycleStatus: 'quarantined', isQuarantined: true }),
  question('nq-revoked', { lifecycleStatus: 'revoked' }),
  question('nq-key-missing', { keyStatus: 'missing' }),
  question('nq-key-invalid', { keyStatus: 'invalid' }),
  question('nq-key-disputed', { keyStatus: 'disputed' }),
  question('nq-key-unverified', { keyStatus: 'unverified' }),
  question('nq-authored', {
    examLevel: undefined,
    contentOrigin: 'authored',
    keyStatus: undefined,
    lifecycleStatus: undefined,
  }),
];

let store: MemoryStore;
let app: ReturnType<typeof createApp>;
let token: string;
let userId: string;

async function signIn(displayName: string) {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  token = ((await res.json()) as { token: string }).token;
  const me = (await (
    await app.request('/api/me', { headers: { Authorization: `Bearer ${token}` } })
  ).json()) as { user: { id: string } };
  userId = me.user.id;
}

/** پاسخ اشتباه امروز برای همهٔ سؤال‌ها؛ ورودی کوییز شبانه همین است. */
function seedWrongAnswersToday() {
  for (const q of QUESTIONS) {
    store.answers.push({
      id: `ans-${q.id}`,
      userId,
      questionId: q.id,
      selectedOption: 3,
      isCorrect: false,
      attemptId: `att-old-${q.id}`,
      answeredAt: new Date().toISOString(),
      rippleReport: null,
    });
  }
}

async function nightQuizIds(): Promise<string[]> {
  const res = await app.request('/api/night-quiz', { headers: { Authorization: `Bearer ${token}` } });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { items: { question: { id: string } }[] };
  return body.items.map((item) => item.question.id).sort();
}

beforeEach(async () => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = QUESTIONS.map((q) => ({ ...q })) as typeof store.questions;
  app = createApp(ENV, { store });
  await signIn('داوطلب کوییز شبانه');
  seedWrongAnswersToday();
});

describe('night quiz eligibility', () => {
  it('NQ-01/NQ-02/NQ-03: سطح مخالف حذف و سطح منطبق حفظ می‌شود', async () => {
    await store.saveExamSelection(userId, {
      examYear: 1403,
      subGroupId: 'business',
      examLevel: 'master',
    });
    const ids = await nightQuizIds();
    expect(ids).toContain('nq-master-allowed');
    expect(ids).not.toContain('nq-doctorate');
  });

  it('NQ-04: سؤال رسمی بی‌سطح سرو نمی‌شود', async () => {
    await store.saveExamSelection(userId, { examYear: 1403, subGroupId: 'business', examLevel: 'master' });
    expect(await nightQuizIds()).not.toContain('nq-level-unknown');
  });

  it('NQ-05: پروفایل بدون سطح، سؤال رسمی را مجاز نمی‌کند اما محتوای تألیفی می‌ماند', async () => {
    const ids = await nightQuizIds();
    expect(ids).not.toContain('nq-master-allowed');
    expect(ids).not.toContain('nq-doctorate');
    expect(ids).toContain('nq-authored');
  });

  it('NQ-06/NQ-07: منتشرنشده، تأییدنشده و قرنطینه حذف می‌شوند', async () => {
    await store.saveExamSelection(userId, { examYear: 1403, subGroupId: 'business', examLevel: 'master' });
    const ids = await nightQuizIds();
    for (const blocked of [
      'nq-draft',
      'nq-pending-review',
      'nq-approved-not-published',
      'nq-quarantined',
      'nq-revoked',
    ]) {
      expect(ids).not.toContain(blocked);
    }
  });

  it('NQ-08/NQ-09/NQ-10: کلید مفقود، نامعتبر، متعارض و تأییدنشده وارد کوییز نمی‌شود', async () => {
    await store.saveExamSelection(userId, { examYear: 1403, subGroupId: 'business', examLevel: 'master' });
    const ids = await nightQuizIds();
    for (const blocked of ['nq-key-missing', 'nq-key-invalid', 'nq-key-disputed', 'nq-key-unverified']) {
      expect(ids).not.toContain(blocked);
    }
  });

  it('NQ-12: برای هیچ سؤال حذف‌شده بلیت صادر نمی‌شود و شمارش پاسخ با آیتم‌ها می‌خواند', async () => {
    await store.saveExamSelection(userId, { examYear: 1403, subGroupId: 'business', examLevel: 'master' });
    const ids = await nightQuizIds();
    expect(store.tickets.size).toBe(ids.length);
    for (const ticket of store.tickets.values()) {
      expect(ids).toContain(ticket.questionId);
    }
    expect(ids).toEqual(['nq-authored', 'nq-master-allowed']);
  });

  it('پاسخ کوییز، خلاصهٔ ممیزی تصمیم و سطح پروفایل را برمی‌گرداند', async () => {
    await store.saveExamSelection(userId, { examYear: 1403, subGroupId: 'business', examLevel: 'master' });
    const res = await app.request('/api/night-quiz', { headers: { Authorization: `Bearer ${token}` } });
    const body = (await res.json()) as {
      items: unknown[];
      meta: {
        levelFilter: { examLevel: string | null };
        eligibility: { policyVersion: string; total: number; allowed: number; excluded: number; unknown: number };
      };
    };
    expect(body.meta.levelFilter.examLevel).toBe('master');
    expect(body.meta.eligibility.policyVersion).toBe('eligibility-policy-v1');
    expect(body.meta.eligibility.total).toBe(QUESTIONS.length);
    expect(body.meta.eligibility.allowed).toBe(body.items.length);
    expect(body.meta.eligibility.excluded + body.meta.eligibility.unknown).toBeGreaterThan(0);
  });

  it('سال آزمون پروفایل به سؤال رسمی سال دیگر اجازه نمی‌دهد', async () => {
    await store.saveExamSelection(userId, { examYear: 1403, subGroupId: 'business', examLevel: 'master' });
    expect(await nightQuizIds()).not.toContain('nq-year-other');
  });
});
