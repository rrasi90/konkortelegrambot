/**
 * AER-04 — گیت رجیستری canonical روی مسیر تمرین.
 *
 * اثبات می‌کند: سؤال سطح‌دار از رکورد canonical ارزیابی می‌شود، ناسازگاری سطح
 * و رکورد قرنطینه بلیت نمی‌گیرند، payload کلاینت نمی‌تواند سطح/سال را عوض کند،
 * بلیت با نسخهٔ رکورد به تلاش گره می‌خورد، و تغییر رجیستری پس از صدور بلیت
 * پیش از مصرف دیده می‌شود — بدون حذف یا بازنویسی پاسخ‌های قبلی.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';
import {
  canonicalRecordVersion,
  getCanonicalRecord,
  isCanonicalQuestionIssuable,
} from '../src/canonical-question-registry.ts';
import pack from '../../../content/examples/demo-pack.json';

const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
};

const MASTER_EXAM_ID = 'q.k1391.1';
// این رکورد دکتری گره‌ای در کاتالوگ تست دارد؛ بنابراین از گیت دامنه می‌گذرد و
// ناسازگاری سطح باید در ارزیابی eligibility دیده شود. رکوردهای بدون نگاشت گره
// جداگانه با reason=candidate_scope_unmapped پیش از این مرحله بلاک می‌شوند.
const DOCTORATE_EXAM_ID = 'q.phd2162.1397.126D.17';
const QUARANTINED_ID = 'q.k1391.62';
const AUTHORED_ID = 'bus.econ_nazari#conceptCheck';

let store: MemoryStore;
let app: ReturnType<typeof createApp>;
let token: string;
let userId: string;

async function signIn(displayName = 'داوطلب گیت رجیستری') {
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

const requestAttempts = (body: unknown) =>
  app.request('/api/practice/attempts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

const requestAnswer = (body: unknown) =>
  app.request('/api/practice/answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });

async function selectMaster(year = 1405) {
  await store.saveExamSelection(userId, { examYear: year, subGroupId: 'business', examLevel: 'master' });
}

beforeEach(async () => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = [
    ...pack.nodes.map((n) => ({ ...n })),
    {
      id: 'bus.english_eshraghi',
      track: 'common',
      course: 'زبان انگلیسی',
      chapter: 'درک مطلب',
      topic: 'واژگان و درک مطلب',
    },
  ] as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = pack.questions.map((q) => ({ ...q })) as typeof store.questions;
  app = createApp(ENV, { store });
  await signIn();
  await selectMaster();
});

describe('registry facts are the only source of exam metadata', () => {
  it('سؤال ارشد از رجیستری بدون رکورد کاتالوگ، بلیت نسخه‌دار می‌گیرد', async () => {
    const fixture = getCanonicalRecord(MASTER_EXAM_ID);
    expect(fixture).not.toBeNull();
    expect(fixture!.status).toBe('verified');

    const res = await requestAttempts({ questionIds: [MASTER_EXAM_ID] });
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      attempts: { attemptId: string; questionId: string }[];
      eligibility: { total: number; allowed: number };
    };
    expect(body.eligibility).toMatchObject({ total: 1, allowed: 1 });
    const ticket = store.tickets.get(body.attempts[0]!.attemptId);
    expect(ticket?.itemVersion).toBe(fixture!.recordVersion);
    expect(ticket?.itemVersion).toBe(canonicalRecordVersion(MASTER_EXAM_ID));
  });

  it('سؤال تألیفی بدون نگاشت گره/Track در پروفایل گرایش‌دار بلیت نمی‌گیرد', async () => {
    const record = getCanonicalRecord(AUTHORED_ID);
    expect(record?.status).toBe('authored');
    expect(record?.usagePolicy).toBe('practice_only');
    expect(record?.nodeId).toBeNull();

    const res = await requestAttempts({ questionIds: [AUTHORED_ID] });
    expect(res.status).toBe(409);
    const body = (await res.json()) as {
      code: string;
      blockedReasons: { questionId: string; reason: string }[];
    };
    expect(body.code).toBe('practice_eligibility_blocked');
    expect(body.blockedReasons).toContainEqual({
      questionId: AUTHORED_ID,
      reason: 'candidate_scope_unmapped',
    });
    expect(store.tickets.size).toBe(0);
  });

  it('سؤال دکتری با پروفایل ارشد بلیت نمی‌گیرد', async () => {
    const res = await requestAttempts({ questionIds: [DOCTORATE_EXAM_ID] });
    expect(res.status).toBe(409);
    const body = (await res.json()) as {
      code: string;
      blockedQuestionIds: string[];
      summary: { exclusionReasons: Record<string, number> };
    };
    expect(body.code).toBe('practice_eligibility_blocked');
    expect(body.blockedQuestionIds).toContain(DOCTORATE_EXAM_ID);
    expect(body.summary.exclusionReasons.exam_level_mismatch).toBeGreaterThanOrEqual(1);
    expect(store.tickets.size).toBe(0);
  });

  it('شناسهٔ قرنطینه‌شده هرگز بلیت نمی‌گیرد', async () => {
    const record = getCanonicalRecord(QUARANTINED_ID);
    expect(record?.status).toBe('blocked');
    expect(isCanonicalQuestionIssuable(QUARANTINED_ID)).toBe(false);

    const res = await requestAttempts({ questionIds: [QUARANTINED_ID] });
    expect(res.status).toBe(409);
    const body = (await res.json()) as {
      code: string;
      blockedQuestionIds: string[];
      blockedReasons: { questionId: string; reason: string }[];
    };
    expect(body.code).toBe('practice_eligibility_blocked');
    expect(body.blockedQuestionIds).toContain(QUARANTINED_ID);
    expect(body.blockedReasons[0]?.reason).toMatch(/^quarantined:/);
    expect(store.tickets.size).toBe(0);
  });

  it('پروفایل بدون سطح برای سؤال رسمی نامعلوم است، نه مجاز', async () => {
    store.examSelections.clear();
    const res = await requestAttempts({ questionIds: [MASTER_EXAM_ID] });
    expect(res.status).toBe(409);
    const body = (await res.json()) as {
      summary: { exclusionReasons: Record<string, number> };
    };
    expect(body.summary.exclusionReasons.profile_level_unknown).toBeGreaterThanOrEqual(1);
    expect(store.tickets.size).toBe(0);
  });

  it('فیلدهای سطح و سال در payload کلاینت نادیده گرفته می‌شوند', async () => {
    const allowed = await requestAttempts({
      questionIds: [MASTER_EXAM_ID],
      examLevel: 'doctorate',
      examYear: 1399,
    });
    expect(allowed.status).toBe(200);

    await store.saveExamSelection(userId, { examYear: 1405, subGroupId: 'business', examLevel: 'doctorate' });
    const blocked = await requestAttempts({
      questionIds: [MASTER_EXAM_ID],
      examLevel: 'master',
      examYear: 1391,
    });
    expect(blocked.status).toBe(409);
  });
});

describe('ticket version binding on answer', () => {
  it('پاسخ موفق، بلیت را مصرف و نتیجه را ثبت می‌کند', async () => {
    const attemptsRes = await requestAttempts({ questionIds: [MASTER_EXAM_ID] });
    const { attempts } = (await attemptsRes.json()) as {
      attempts: { attemptId: string; questionId: string }[];
    };
    const answerRes = await requestAnswer({
      attemptId: attempts[0]!.attemptId,
      questionId: MASTER_EXAM_ID,
      selectedOption: 0,
    });
    expect(answerRes.status).toBe(200);
    const answer = (await answerRes.json()) as { submitted: boolean; replay: boolean; correctOption: number };
    expect(answer.submitted).toBe(true);
    expect(answer.replay).toBe(false);
    expect(answer.correctOption).toBeGreaterThanOrEqual(0);

    const replayRes = await requestAnswer({
      attemptId: attempts[0]!.attemptId,
      questionId: MASTER_EXAM_ID,
      selectedOption: 0,
    });
    expect(replayRes.status).toBe(200);
    expect(((await replayRes.json()) as { replay: boolean }).replay).toBe(true);
  });

  it('تغییر نسخهٔ رجیستری پس از صدور بلیت، پیش از مصرف دیده می‌شود', async () => {
    const attemptId = 'attempt-stale-version';
    await store.issueAttemptTickets(userId, [
      { attemptId, questionId: MASTER_EXAM_ID, attemptType: 'practice', itemVersion: 'vr-0000000000000000' },
    ]);

    const res = await requestAnswer({ attemptId, questionId: MASTER_EXAM_ID, selectedOption: 0 });
    expect(res.status).toBe(409);
    const body = (await res.json()) as { code: string };
    expect(body.code).toBe('content_version_changed');
    expect(await store.findAnswerByAttempt(userId, attemptId)).toBeNull();
    expect(store.tickets.get(attemptId)?.consumedAt ?? null).toBeNull();
  });

  it('پاسخ برای رکورد blocked حتی با بلیت دستی ثبت نمی‌شود', async () => {
    const attemptId = 'attempt-blocked-record';
    // بلیت دستی وضعیت رجیستری را دور نمی‌زند: گیت پاسخ مستقل از بلیت است.
    await store.issueAttemptTickets(userId, [
      { attemptId, questionId: QUARANTINED_ID, attemptType: 'practice' },
    ]);

    const res = await requestAnswer({ attemptId, questionId: QUARANTINED_ID, selectedOption: 0 });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('content_ineligible');
    expect(await store.findAnswerByAttempt(userId, attemptId)).toBeNull();
  });

  it('بلیت صادرشدهٔ قبل از رجیستری (بدون نسخه) سازگار می‌ماند', async () => {
    const attemptId = 'attempt-legacy-ticket';
    await store.issueAttemptTickets(userId, [
      { attemptId, questionId: MASTER_EXAM_ID, attemptType: 'practice' },
    ]);
    const res = await requestAnswer({ attemptId, questionId: MASTER_EXAM_ID, selectedOption: 0 });
    expect(res.status).toBe(200);
  });
  it('canonical questions outside the candidate track never receive a ticket', async () => {
    const record = getCanonicalRecord(MASTER_EXAM_ID);
    expect(record?.nodeId).toBe('bus.english_eshraghi');
    store.nodes = store.nodes.map((node) =>
      node.id === record!.nodeId ? { ...node, track: 'industrial' } : node,
    );

    const res = await requestAttempts({ questionIds: [MASTER_EXAM_ID] });
    expect(res.status).toBe(409);
    const body = (await res.json()) as {
      blockedReasons: { questionId: string; reason: string }[];
    };
    expect(body.blockedReasons).toContainEqual({
      questionId: MASTER_EXAM_ID,
      reason: 'candidate_scope_mismatch',
    });
    expect(store.tickets.size).toBe(0);
  });

  it('practice answer rechecks candidate scope before consuming the ticket', async () => {
    const attemptId = 'candidate-scope-changed-after-issue';
    const record = getCanonicalRecord(MASTER_EXAM_ID)!;
    await store.issueAttemptTickets(userId, [
      { attemptId, questionId: MASTER_EXAM_ID, attemptType: 'practice', itemVersion: record.recordVersion },
    ]);
    store.nodes = store.nodes.map((node) =>
      node.id === record.nodeId ? { ...node, track: 'industrial' } : node,
    );

    const res = await requestAnswer({ attemptId, questionId: MASTER_EXAM_ID, selectedOption: 0 });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('candidate_scope_changed');
    expect(await store.findAnswerByAttempt(userId, attemptId)).toBeNull();
    expect(store.tickets.get(attemptId)?.consumedAt ?? null).toBeNull();
  });

});