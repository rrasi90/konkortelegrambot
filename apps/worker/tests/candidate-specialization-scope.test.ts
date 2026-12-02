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
const businessQuestion = {
  ...base,
  id: 'candidate-business-question',
  nodeId: 'mkt.plc',
  examLevel: 'master',
  contentOrigin: 'official_booklet',
  examYear: 1405,
  accessType: 'practice',
};
const industrialQuestion = {
  ...base,
  id: 'candidate-industrial-question',
  nodeId: 'ind.or_simplex',
  examLevel: 'master',
  contentOrigin: 'official_booklet',
  examYear: 1405,
  accessType: 'practice',
};
const commonQuestion = {
  ...base,
  id: 'candidate-common-question',
  nodeId: 'mb.structure',
  examLevel: 'master',
  contentOrigin: 'official_booklet',
  examYear: 1405,
  accessType: 'practice',
};

beforeEach(async () => {
  resetRateLimitsForTesting();
  store = new MemoryStore();
  store.nodes = pack.nodes.map((node) => ({ ...node })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((dependency) => ({ ...dependency })) as typeof store.dependencies;
  store.questions = [
    ...pack.questions.map((question) => ({ ...question })),
    businessQuestion,
    industrialQuestion,
    commonQuestion,
  ] as typeof store.questions;
  app = createApp(ENV, { store });
  const login = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: 'داوطلب دامنهٔ تخصصی' }),
  });
  token = ((await login.json()) as { token: string }).token;
  const me = await app.request('/api/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  userId = ((await me.json()) as { user: { id: string } }).user.id;
  await store.setActiveTracks(userId, ['common', 'industrial']);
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

async function selectBusiness() {
  await store.saveExamSelection(userId, {
    examYear: 1405,
    subGroupId: 'business',
    combinationCode: '1',
    examLevel: 'master',
  });
}

describe('candidate specialization scope across Worker APIs', () => {
  it('the official subgroup overrides manual tracks but preserves studyTracks', async () => {
    await selectBusiness();
    const response = await app.request('/api/me', authed());
    expect(response.status).toBe(200);
    const body = (await response.json()) as any;
    expect(body.user.activeTracks).toEqual(['common', 'business', 'strategy']);
    expect(body.studyTracks).toEqual(['common', 'industrial']);
    expect(body.candidateScope.completeness).toBe('partial_mapping');

    const selection = await app.request('/api/exam-selection', authed());
    expect(((await selection.json()) as any).candidateScope.tracks).toEqual(['common', 'business', 'strategy']);
  });

  it('diagnostic questions are limited to the candidate subgroup tracks', async () => {
    await selectBusiness();
    const response = await app.request('/api/diagnostic?count=20', authed());
    expect(response.status).toBe(200);
    const body = (await response.json()) as any;
    const ids = body.items.map((item: any) => item.question.id);
    expect(ids).toContain(businessQuestion.id);
    expect(ids).toContain(commonQuestion.id);
    expect(ids).not.toContain(industrialQuestion.id);
    expect(body.meta.candidateScope.completeness).toBe('partial_mapping');
  });

  it('daily queue and map do not expose another specialization', async () => {
    await selectBusiness();
    const dueAt = new Date(Date.now() - 60_000).toISOString();
    await store.upsertCards([
      {
        id: 'scope-card-business',
        userId,
        nodeId: businessQuestion.nodeId,
        cardType: 'question',
        questionId: businessQuestion.id,
        dueAt,
        intervalDays: 1,
        ease: 2.5,
        isRepair: false,
        timesSeen: 0,
        timesCorrect: 0,
      },
      {
        id: 'scope-card-industrial',
        userId,
        nodeId: industrialQuestion.nodeId,
        cardType: 'question',
        questionId: industrialQuestion.id,
        dueAt,
        intervalDays: 1,
        ease: 2.5,
        isRepair: false,
        timesSeen: 0,
        timesCorrect: 0,
      },
    ]);

    const queue = await app.request('/api/queue?limit=20', authed());
    expect(queue.status).toBe(200);
    const queueBody = (await queue.json()) as any;
    const queueIds = queueBody.items.map((item: any) => item.question?.id).filter(Boolean);
    expect(queueIds).toContain(businessQuestion.id);
    expect(queueIds).not.toContain(industrialQuestion.id);

    const map = await app.request('/api/map', authed());
    expect(map.status).toBe(200);
    const mapBody = (await map.json()) as any;
    const visibleNodeIds = mapBody.nodes.map((node: any) => node.id);
    expect(visibleNodeIds).toContain(businessQuestion.nodeId);
    expect(visibleNodeIds).not.toContain(industrialQuestion.nodeId);
  });

  it('night quiz filters prior wrong answers to the current candidate scope', async () => {
    await selectBusiness();
    const now = new Date().toISOString();
    await store.insertAnswerEvent({
      id: 'wrong-business-answer',
      userId,
      questionId: businessQuestion.id,
      selectedOption: 1,
      isCorrect: false,
      attemptId: 'wrong-business-attempt',
      answeredAt: now,
      rippleReport: null,
    });
    await store.insertAnswerEvent({
      id: 'wrong-industrial-answer',
      userId,
      questionId: industrialQuestion.id,
      selectedOption: 1,
      isCorrect: false,
      attemptId: 'wrong-industrial-attempt',
      answeredAt: now,
      rippleReport: null,
    });

    const response = await app.request('/api/night-quiz', authed());
    expect(response.status).toBe(200);
    const body = (await response.json()) as any;
    const ids = body.items.map((item: any) => item.question.id);
    expect(ids).toContain(businessQuestion.id);
    expect(ids).not.toContain(industrialQuestion.id);

    const home = await app.request('/api/home', authed());
    expect(home.status).toBe(200);
    const homeBody = (await home.json()) as any;
    expect(homeBody.today).toEqual({ answered: 1, correct: 0 });
    expect(homeBody.nightQuiz.wrongCount).toBe(1);
  });

  it('answer submission rejects a stale ticket after the candidate subgroup changes', async () => {
    await store.issueAttemptTickets(userId, [{
      attemptId: 'issued-while-industrial',
      questionId: industrialQuestion.id,
      attemptType: 'practice',
    }]);
    await selectBusiness();
    const response = await app.request('/api/answers', authed({
      method: 'POST',
      body: JSON.stringify({
        attemptId: 'issued-while-industrial',
        questionId: industrialQuestion.id,
        selectedOption: 0,
      }),
    }));
    expect(response.status).toBe(409);
    expect(((await response.json()) as any).code).toBe('candidate_scope_changed');
    expect(await store.findAnswerByAttempt(userId, 'issued-while-industrial')).toBeNull();
  });

  it('rejects a simulation request that conflicts with the saved subgroup profile', async () => {
    await store.saveExamSelection(userId, {
      examYear: 1405,
      subGroupId: 'business',
      combinationCode: '1',
      examLevel: 'doctorate',
    });
    const response = await app.request('/api/exam-simulation/start', authed({
      method: 'POST',
      body: JSON.stringify({
        level: 'doctorate',
        examYear: 1405,
        subGroupId: 'industrial',
        combinationCode: '3',
      }),
    }));
    expect(response.status).toBe(409);
    expect(((await response.json()) as any).code).toBe('candidate_selection_mismatch');
  });

  it('fails closed to common content when the subgroup has no validated crosswalk', async () => {
    await store.saveExamSelection(userId, {
      examYear: 1405,
      subGroupId: 'public',
      combinationCode: '2',
      examLevel: 'master',
    });
    const response = await app.request('/api/diagnostic?count=20', authed());
    expect(response.status).toBe(200);
    const body = (await response.json()) as any;
    const ids = body.items.map((item: any) => item.question.id);
    expect(ids).toContain(commonQuestion.id);
    expect(ids).not.toContain(businessQuestion.id);
    expect(ids).not.toContain(industrialQuestion.id);
    expect(body.meta.candidateScope.completeness).toBe('shared_only_pending_mapping');
  });
});
