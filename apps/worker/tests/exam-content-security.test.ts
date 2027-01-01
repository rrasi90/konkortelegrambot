import { describe, expect, it, vi, afterEach } from 'vitest';
import { createApp, resetRateLimitsForTesting } from '../src/index.ts';
import { MemoryStore } from '../src/memory-store.ts';
import {
  EXAM_CONTENT_PUBLICATION_POLICY,
  ExamContentRepository,
  ExamContentRepositoryError,
} from '../src/exam-content-repository.ts';

const ADMIN_TOKEN = 'test-admin-api-token-with-at-least-32-characters-2026';
const ENV = {
  ENVIRONMENT: 'development',
  SESSION_SECRET: 'test-secret',
  ALLOW_DEMO_AUTH: 'true',
  TELEGRAM_WEBHOOK_SECRET: 'test_telegram_webhook_secret_2026_secure',
  ADMIN_API_TOKEN: ADMIN_TOKEN,
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-role-key-never-exposed',
};

interface FetchCall { url: string; init?: RequestInit }

function jsonResponse(payload: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

function setupFetch(handler: (url: URL) => Response | Promise<Response>): FetchCall[] {
  const calls: FetchCall[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), init });
    return handler(url);
  });
  return calls;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('اصول انتشار عمومی', () => {
  it('allowlist صریح دارد و پاسخ/توضیح/evidence را حذف می‌کند', () => {
    expect(EXAM_CONTENT_PUBLICATION_POLICY.visibilityStatus).toEqual(['operational']);
    expect(EXAM_CONTENT_PUBLICATION_POLICY.rightsStatus).toEqual(['owner_attested_permission', 'original_ael']);
    expect(EXAM_CONTENT_PUBLICATION_POLICY.verificationStatus).toEqual(['verified', 'provisional']);
    for (const field of ['correct_option', 'explanation_text', 'source_reference', 'answer_keys', 'evidence']) {
      expect(EXAM_CONTENT_PUBLICATION_POLICY.excludedFields).toContain(field);
    }
  });
});

describe('ExamContentRepository — public vs admin', () => {
  it('getQuestion عمومی فقط سؤال publishable را می‌خواند و هیچ answer_keys/explanation/evidence درخواست نمی‌کند', async () => {
    const publicQuestion = {
      id: 'q.pub.1', original_text: 'متن عمومی', options: ['الف', 'ب'], verification_status: 'verified',
      answer_state: 'present', visibility_status: 'operational',
      rights_status: 'owner_attested_permission', registry_status: 'verified',
    };
    const calls = setupFetch((url) => {
      const table = url.pathname.split('/').pop();
      if (table === 'canonical_questions') return jsonResponse([publicQuestion]);
      if (table === 'question_appearances') return jsonResponse([]);
      if (table === 'question_topics') return jsonResponse([]);
      return jsonResponse([]);
    });
    const repo = new ExamContentRepository('https://example.supabase.co', 'service-key');
    const result = await repo.getQuestion('q.pub.1');
    expect(result?.question).toEqual(publicQuestion);
    expect(result?.publicationPolicy).toEqual({ answerData: 'withheld', explanationData: 'withheld', evidenceData: 'withheld' });
    const tables = calls.map((call) => new URL(call.url).pathname.split('/').pop());
    expect(tables).not.toContain('answer_keys');
    expect(tables).not.toContain('explanations');
    expect(tables).not.toContain('source_evidence');
    const questionCall = calls.find((call) => new URL(call.url).pathname.endsWith('/canonical_questions'));
    const params = new URL(questionCall!.url).searchParams;
    expect(params.get('visibility_status')).toBe('eq.operational');
    expect(params.get('rights_status')).toBe('in.(owner_attested_permission,original_ael)');
    expect(params.get('verification_status')).toBe('in.(verified,provisional)');
    expect(JSON.stringify(result)).not.toMatch(/"correct_option"|"explanation_text"|"key_source"|"source_evidence"/);
    expect(Object.keys(result?.question as Record<string, unknown>)).not.toContain('correct_option');
  });

  it('سؤال غیرpublishable (قرنطینه/حقوق نامشخص) در مسیر عمومی null می‌شود', async () => {
    setupFetch(() => jsonResponse([]));
    const repo = new ExamContentRepository('https://example.supabase.co', 'service-key');
    expect(await repo.getQuestion('q.pending.1')).toBeNull();
    const apps = await repo.getAppearances('q.pending.1');
    expect(apps.appearances).toEqual([]);
  });

  it('جست‌وجو hasMore/returned را دقیق برمی‌گرداند و سقف ۱۰۰ را نگه می‌دارد', async () => {
    const rows = [{ id: 'q.1' }, { id: 'q.2' }, { id: 'q.3' }];
    setupFetch(() => jsonResponse(rows));
    const repo = new ExamContentRepository('https://example.supabase.co', 'service-key');
    const page = await repo.searchQuestions({ limit: 2, offset: 0 });
    expect(page.items).toHaveLength(2);
    expect(page.returned).toBe(2);
    expect(page.hasMore).toBe(true);
    expect(page.nextOffset).toBe(2);

    const calls = setupFetch((url) => {
      if (url.pathname.endsWith('/rpc/search_exam_questions')) {
        const body = JSON.parse(String(calls[calls.length - 1]?.init?.body ?? '{}'));
        if (body.p_limit === 1) return jsonResponse([{ id: 'q.101' }]);
        return jsonResponse(Array.from({ length: 100 }, (_, i) => ({ id: `q.${i + 1}` })));
      }
      return jsonResponse([]);
    });
    const fullPage = await repo.searchQuestions({ limit: 500 });
    expect(fullPage.limit).toBe(100);
    expect(fullPage.returned).toBe(100);
    expect(fullPage.hasMore).toBe(true);
    const bodies = calls.filter((c) => new URL(c.url).pathname.endsWith('/rpc/search_exam_questions')).map((c) => JSON.parse(String(c.init?.body)));
    expect(bodies.every((b) => b.p_limit <= 100)).toBe(true);
  });

  it('ورودی نامعتبر fail-closed با 400 رد می‌شود', async () => {
    setupFetch(() => jsonResponse({}));
    const repo = new ExamContentRepository('https://example.supabase.co', 'service-key');
    await expect(repo.searchQuestions({ year: 999 })).rejects.toMatchObject({ message: 'INVALID_YEAR', status: 400 });
    await expect(repo.searchQuestions({ level: 'bogus' })).rejects.toMatchObject({ message: 'INVALID_LEVEL', status: 400 });
    await expect(repo.searchQuestions({ limit: Number.NaN })).rejects.toMatchObject({ message: 'INVALID_LIMIT', status: 400 });
    await expect(repo.searchQuestions({ query: 'x'.repeat(201) })).rejects.toMatchObject({ message: 'QUERY_TOO_LONG', status: 400 });
    await expect(repo.getQuestion('../secret')).rejects.toMatchObject({ message: 'INVALID_QUESTIONID', status: 400 });
    await expect(repo.getQuestion('q.$injection')).rejects.toBeInstanceOf(ExamContentRepositoryError);
  });

  it('خطای upstream جزئیات/کلید سرویس را در پیام افشا نمی‌کند', async () => {
    setupFetch(() => jsonResponse({ message: 'secret upstream detail' }, 401));
    const repo = new ExamContentRepository('https://example.supabase.co', 'service-key');
    await expect(repo.getQuestion('q.pub.1')).rejects.toMatchObject({ message: 'EXAM_CONTENT_DB_ERROR_401' });
  });

  it('getQuestionAdmin پاسخ‌نامه و evidence را فقط در متد مدیریتی می‌خواند', async () => {
    const calls = setupFetch((url) => {
      const table = url.pathname.split('/').pop();
      if (table === 'canonical_questions') return jsonResponse([{ id: 'q.a.1', original_text: 'x', correct_option: 2 }]);
      if (table === 'answer_keys') return jsonResponse([{ correct_option: 2, key_source: 'official' }]);
      if (table === 'explanations') return jsonResponse([{ explanation_text: 'توضیح' }]);
      if (table === 'source_evidence') return jsonResponse([{ id: 'sev.1' }]);
      return jsonResponse([]);
    });
    const repo = new ExamContentRepository('https://example.supabase.co', 'service-key');
    const result = await repo.getQuestionAdmin('q.a.1');
    expect(result?.answerKeys).toEqual([{ correct_option: 2, key_source: 'official' }]);
    expect(result?.evidence).toEqual([{ id: 'sev.1' }]);
    expect(calls.map((call) => new URL(call.url).pathname.split('/').pop())).toEqual(
      expect.arrayContaining(['answer_keys', 'explanations', 'source_evidence']),
    );
  });
});

describe('Worker routes — بدون نشت کلید/مسیر مدیریتی', () => {
  it('endpoint عمومی پاسخ صحیح/توضیح/evidence برنمی‌گرداند', async () => {
    resetRateLimitsForTesting();
    setupFetch((url) => {
      const table = url.pathname.split('/').pop();
      if (pathnameIsRpc(url)) {
        return jsonResponse([{ id: 'q.pub.1', original_text: 'متن', options: ['الف', 'ب'], exam_year: 1396 }]);
      }
      if (table === 'canonical_questions') {
        return jsonResponse([{
          id: 'q.pub.1', original_text: 'متن', options: ['الف', 'ب'], visibility_status: 'operational',
          rights_status: 'owner_attested_permission', verification_status: 'verified',
        }]);
      }
      return jsonResponse([]);
    });
    const app = createApp(ENV, { store: new MemoryStore() });
    const detail = await app.request('/api/exam-content/questions/q.pub.1');
    expect(detail.status).toBe(200);
    const rawDetail = await detail.text();
    expect(rawDetail).not.toMatch(/correct_option|correctOption|explanation_text|answer_keys|source_evidence/);

    const search = await app.request('/api/exam-content/questions?limit=2');
    expect(search.status).toBe(200);
    const rawSearch = await search.text();
    expect(rawSearch).not.toMatch(/correct_option|explanation_text|source_reference/);
  });

  it('endpointهای مدیریتی بدون توکن 403 و با توکن ادمین داده لازم را می‌دهند', async () => {
    resetRateLimitsForTesting();
    setupFetch((url) => {
      const table = url.pathname.split('/').pop();
      if (table === 'canonical_questions') return jsonResponse([{ id: 'q.a.1', correct_option: 3, original_text: 'x' }]);
      if (table === 'answer_keys') return jsonResponse([{ correct_option: 3 }]);
      if (table === 'explanations') return jsonResponse([{ explanation_text: 'توضیح مدیریتی' }]);
      if (table === 'source_evidence') return jsonResponse([{ id: 'sev.1' }]);
      return jsonResponse([]);
    });
    const app = createApp(ENV, { store: new MemoryStore() });
    const noAuth = await app.request('/api/exam-content/admin/questions/q.a.1');
    expect(noAuth.status).toBe(403);
    const wrongAuth = await app.request('/api/exam-content/admin/questions/q.a.1', {
      headers: { Authorization: 'Bearer wrong-token' },
    });
    expect(wrongAuth.status).toBe(403);
    const ok = await app.request('/api/exam-content/admin/questions/q.a.1', {
      headers: { Authorization: `Bearer ${ADMIN_TOKEN}` },
    });
    expect(ok.status).toBe(200);
    const body = (await ok.json()) as { ok: boolean; data: { answerKeys: unknown[]; explanations: unknown[] } };
    expect(body.ok).toBe(true);
    expect(body.data.answerKeys).toHaveLength(1);
    expect(body.data.explanations).toHaveLength(1);
    // پوشش مدیریتی قبلاً عمومی بود؛ اکنون بدون مجوز مسدود است.
    const coverage = await app.request('/api/exam-content/coverage');
    expect(coverage.status).toBe(404);
    const adminCoverage = await app.request('/api/exam-content/admin/coverage');
    expect(adminCoverage.status).toBe(403);
  });

  it('خطای پایگاه داده پیام hashed/کوتاه برمی‌گرداند و کلید سرویس را افشا نمی‌کند', async () => {
    resetRateLimitsForTesting();
    setupFetch(() => jsonResponse({ detail: 'service key leaked? test-service-role-key-never-exposed' }, 500));
    const app = createApp(ENV, { store: new MemoryStore() });
    const res = await app.request('/api/exam-content/questions/q.pub.1');
    expect(res.status).toBe(502);
    const raw = await res.text();
    expect(raw).toContain('EXAM_CONTENT_DB_ERROR_500');
    expect(raw).not.toContain('test-service-role-key-never-exposed');
  });

  it('ورودی نامعتبر با 400 رد می‌شود', async () => {
    resetRateLimitsForTesting();
    setupFetch(() => jsonResponse([]));
    const app = createApp(ENV, { store: new MemoryStore() });
    const badYear = await app.request('/api/exam-content/questions?year=abc');
    expect(badYear.status).toBe(400);
    const badLimit = await app.request('/api/exam-content/questions?limit=abc');
    expect(badLimit.status).toBe(400);
  });
});

function pathnameIsRpc(url: URL): boolean {
  return url.pathname.endsWith('/rpc/search_exam_questions');
}
