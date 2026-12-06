/**
 * AER-P0-01 — attempt ticket / answer event atomicity.
 *
 * The historical defect: POST /api/practice/answer consumed the ticket and then
 * inserted the answer event as two separate operations. A failure in between left a
 * consumed ticket with no answer — unrecoverable data loss for that attempt.
 *
 * These tests pin the fixed contract:
 *   - ticket is consumed if and only if the answer event is stored;
 *   - one (user, attempt) yields at most one answer event;
 *   - a different option for an already-recorded attempt is rejected, not replayed;
 *   - concurrent submits of the same attempt converge on one stored answer;
 *   - server errors never leak internal DB messages and leave the ticket reusable.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';
import { CLIENT_BANK_ANSWER_KEY_BY_ID } from '../src/data/client-bank-keys.server.ts';
import { getCanonicalRecord } from '../src/canonical-question-registry.ts';
import pack from '../../../content/examples/demo-pack.json';

const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
  TELEGRAM_WEBHOOK_SECRET: 'test_telegram_webhook_secret_2026_secure',
  ADMIN_API_TOKEN: 'test-admin-api-token-with-at-least-32-characters-2026',
};

let store: MemoryStore;
let app: ReturnType<typeof createApp>;

const questionId = [...CLIENT_BANK_ANSWER_KEY_BY_ID.keys()].find((id) => {
  if (id.startsWith('sec.')) return false;
  const record = getCanonicalRecord(id);
  return !!record?.nodeId && record.usagePolicy === 'practice_only';
})!;
const key = CLIENT_BANK_ANSWER_KEY_BY_ID.get(questionId)!;
const wrongOption = (key.correctOption + 1) % 4;

function addNodeForRecord(id: string) {
  const nodeId = getCanonicalRecord(id)?.nodeId;
  if (!nodeId || store.nodes.some((node) => node.id === nodeId)) return;
  store.nodes.push({
    id: nodeId,
    track: 'common',
    course: 'تست اتمیک',
    chapter: 'تست اتمیک',
    topic: 'تست اتمیک',
  } as typeof store.nodes[number]);
}

beforeEach(() => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = pack.questions.map((q) => ({ ...q })) as typeof store.questions;
  addNodeForRecord(questionId);
  app = createApp(ENV, { store });
});

async function login(displayName = 'داوطلب اتمیک'): Promise<string> {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName }),
  });
  return ((await res.json()) as { token: string }).token;
}

function authed(token: string, body: unknown): RequestInit {
  return {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  };
}

async function issue(token: string): Promise<string> {
  const res = await app.request('/api/practice/attempts', authed(token, { questionIds: [questionId] }));
  expect(res.status).toBe(200);
  const { attempts } = (await res.json()) as { attempts: Array<{ attemptId: string }> };
  return attempts[0].attemptId;
}

function submit(token: string, attemptId: string, selectedOption = key.correctOption) {
  return app.request(
    '/api/practice/answer',
    authed(token, { attemptId, questionId, selectedOption }),
  );
}

function ticketState(attemptId: string) {
  return store.tickets.get(attemptId);
}

function answersFor(attemptId: string) {
  return store.answers.filter((a) => a.attemptId === attemptId);
}

describe('AER-P0-01 — atomic practice answer', () => {
  it('stores the answer and consumes the ticket together on a normal submit', async () => {
    const token = await login();
    const attemptId = await issue(token);

    const res = await submit(token, attemptId);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { replay: boolean; wasCorrect: boolean };
    expect(body.replay).toBe(false);
    expect(body.wasCorrect).toBe(true);
    expect(answersFor(attemptId)).toHaveLength(1);
    expect(ticketState(attemptId)?.consumedAt).toBeTruthy();
  });

  it('leaves the ticket reusable when the atomic write fails (no partial state)', async () => {
    const token = await login();
    const attemptId = await issue(token);

    const original = store.submitPracticeAnswerAtomic.bind(store);
    let calls = 0;
    store.submitPracticeAnswerAtomic = async (input) => {
      calls += 1;
      if (calls === 1) throw new Error('connect ETIMEDOUT 10.0.0.1:5432');
      return original(input);
    };

    const failed = await submit(token, attemptId);
    expect(failed.status).toBe(503);
    // No answer stored, ticket still valid — the failure was fully rolled back.
    expect(answersFor(attemptId)).toHaveLength(0);
    expect(ticketState(attemptId)?.consumedAt).toBeNull();

    const retried = await submit(token, attemptId);
    expect(retried.status).toBe(200);
    expect(answersFor(attemptId)).toHaveLength(1);
    expect(ticketState(attemptId)?.consumedAt).toBeTruthy();
  });

  it('never leaks an internal DB error message to the client', async () => {
    const token = await login();
    const attemptId = await issue(token);
    store.submitPracticeAnswerAtomic = async () => {
      throw new Error('duplicate key value violates unique constraint "answer_events_pkey"');
    };

    const res = await submit(token, attemptId);
    // duplicate-key maps to a 409 race response, and the SQL text is not echoed.
    expect([409, 503]).toContain(res.status);
    const raw = JSON.stringify(await res.json());
    expect(raw).not.toContain('answer_events_pkey');
    expect(raw).not.toContain('unique constraint');
  });

  it('rejects a different option for an already-recorded attempt (no silent replay)', async () => {
    const token = await login();
    const attemptId = await issue(token);

    const first = await submit(token, attemptId, key.correctOption);
    expect(first.status).toBe(200);

    const second = await submit(token, attemptId, wrongOption);
    expect(second.status).toBe(409);
    const body = (await second.json()) as { code?: string };
    expect(body.code).toBe('attempt_answer_mismatch');
    // Exactly one answer, and it still holds the first (correct) option.
    const stored = answersFor(attemptId);
    expect(stored).toHaveLength(1);
    expect(stored[0]!.selectedOption).toBe(key.correctOption);
  });

  it('replays the same option without creating a second answer event', async () => {
    const token = await login();
    const attemptId = await issue(token);
    await submit(token, attemptId);

    const again = await submit(token, attemptId);
    expect(again.status).toBe(200);
    const body = (await again.json()) as { replay: boolean };
    expect(body.replay).toBe(true);
    expect(answersFor(attemptId)).toHaveLength(1);
  });

  it('concurrent identical submits converge on exactly one answer event', async () => {
    const token = await login();
    const attemptId = await issue(token);

    const [a, b] = await Promise.all([submit(token, attemptId), submit(token, attemptId)]);
    expect([200, 200, 409]).toContain(a.status);
    expect([200, 200, 409]).toContain(b.status);
    expect(answersFor(attemptId)).toHaveLength(1);
    expect(ticketState(attemptId)?.consumedAt).toBeTruthy();
  });

  it('concurrent conflicting submissions store exactly one option', async () => {
    const token = await login();
    const attemptId = await issue(token);

    const [a, b] = await Promise.all([
      submit(token, attemptId, key.correctOption),
      submit(token, attemptId, wrongOption),
    ]);
    expect([a.status, b.status].filter((s) => s === 200)).toHaveLength(1);
    expect([a.status, b.status].filter((s) => s === 409)).toHaveLength(1);
    expect(answersFor(attemptId)).toHaveLength(1);
  });

  it('a committed answer still replays after the ticket expires', async () => {
    const token = await login();
    const attemptId = await issue(token);
    await submit(token, attemptId);

    const ticket = store.tickets.get(attemptId);
    if (ticket) ticket.expiresAt = Date.now() - 1000;

    const replay = await submit(token, attemptId);
    expect(replay.status).toBe(200);
    expect(((await replay.json()) as { replay: boolean }).replay).toBe(true);
  });

  it('another user cannot submit with a foreign attempt id, and the owner ticket survives', async () => {
    const owner = await login('مالک');
    const attemptId = await issue(owner);
    const stranger = await login('غریبه');

    const res = await submit(stranger, attemptId);
    expect([403, 404]).toContain(res.status);
    expect(answersFor(attemptId)).toHaveLength(0);
    // The owner's ticket was never consumed by the stranger.
    expect(ticketState(attemptId)?.consumedAt).toBeNull();

    const ownerRes = await submit(owner, attemptId);
    expect(ownerRes.status).toBe(200);
  });

  it('a submit with no issued ticket is rejected and records nothing', async () => {
    const token = await login();
    const res = await submit(token, 'no-such-ticket');
    expect(res.status).toBe(403);
    expect(store.answers.filter((a) => a.attemptId === 'no-such-ticket')).toHaveLength(0);
  });
});
