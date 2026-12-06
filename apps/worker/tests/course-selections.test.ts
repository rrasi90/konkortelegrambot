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

async function signIn(name = 'داوطلب دامنه'): Promise<string> {
  const res = await app.request('/api/auth/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ displayName: name }),
  });
  return ((await res.json()) as { token: string }).token;
}

async function chooseExam(body: Record<string, unknown>) {
  const res = await app.request('/api/exam-selection', authed({ method: 'PUT', body: JSON.stringify(body) }));
  return { res, payload: (await res.json()) as any };
}

async function putCourses(body: Record<string, unknown>) {
  const res = await app.request('/api/course-selections', authed({ method: 'PUT', body: JSON.stringify(body) }));
  return { res, payload: (await res.json()) as any };
}

async function getCourses() {
  const res = await app.request('/api/course-selections', authed({ method: 'GET' }));
  return (await res.json()) as any;
}

beforeEach(async () => {
  resetRateLimitsForTesting();
  const store = new MemoryStore();
  store.nodes = pack.nodes.map((n) => ({ ...n })) as typeof store.nodes;
  store.dependencies = pack.dependencies.map((d) => ({ ...d })) as typeof store.dependencies;
  store.questions = pack.questions.map((q) => ({ ...q })) as typeof store.questions;
  app = createApp(ENV, { store });
  token = await signIn();
});

describe('AEL-IA-01 — دامنهٔ درس کاربر', () => {
  it('بدون سطح آزمون، انتخاب درس رد می‌شود', async () => {
    const { res, payload } = await putCourses({ courseIds: ['marketing'] });
    expect(res.status).toBe(409);
    expect(payload.code).toBe('exam_level_required');
  });

  it('شناسهٔ نامعتبر رد می‌شود', async () => {
    await chooseExam({ examYear: 1405, subGroupId: 'business', examLevel: 'master' });
    const { res } = await putCourses({ courseIds: ['درس نامعتبر'] });
    expect(res.status).toBe(400);
  });

  it('سقف پنجاه درس رعایت می‌شود', async () => {
    await chooseExam({ examYear: 1405, subGroupId: 'business', examLevel: 'master' });
    const many = Array.from({ length: 51 }, (_, index) => `course_${index}`);
    const { res } = await putCourses({ courseIds: many });
    expect(res.status).toBe(400);
  });

  it('انتخاب ذخیره می‌شود و تکرار حذف می‌گردد', async () => {
    await chooseExam({ examYear: 1405, subGroupId: 'business', examLevel: 'master' });
    const { res } = await putCourses({ courseIds: ['marketing', 'marketing', 'economics'] });
    expect(res.status).toBe(200);
    const read = await getCourses();
    expect(read.active).toEqual(['marketing', 'economics']);
    expect(read.selections).toHaveLength(2);
  });

  it('حذف درس، ردیف را غیرفعال می‌کند و تاریخچه می‌ماند', async () => {
    await chooseExam({ examYear: 1405, subGroupId: 'business', examLevel: 'master' });
    await putCourses({ courseIds: ['marketing', 'economics'] });
    await putCourses({ courseIds: ['marketing'] });

    const read = await getCourses();
    expect(read.active).toEqual(['marketing']);
    const economics = read.selections.find((row: any) => row.courseId === 'economics');
    expect(economics.isActive).toBe(false);
    expect(economics.deactivatedAt).not.toBeNull();
  });

  it('افزودن دوبارهٔ درس، همان ردیف را فعال می‌کند', async () => {
    await chooseExam({ examYear: 1405, subGroupId: 'business', examLevel: 'master' });
    await putCourses({ courseIds: ['marketing'] });
    await putCourses({ courseIds: [] });
    await putCourses({ courseIds: ['marketing'] });

    const read = await getCourses();
    const marketing = read.selections.filter((row: any) => row.courseId === 'marketing');
    expect(marketing).toHaveLength(1);
    expect(marketing[0].isActive).toBe(true);
  });

  it('زیرگروه ناشناخته رد می‌شود', async () => {
    const { res } = await putCourses({
      courseIds: ['marketing'],
      examLevel: 'master',
      subGroupId: 'not-a-subgroup',
    });
    expect(res.status).toBe(400);
  });

  it('کاربر دوم انتخاب کاربر اول را نمی‌بیند', async () => {
    await chooseExam({ examYear: 1405, subGroupId: 'business', examLevel: 'master' });
    await putCourses({ courseIds: ['marketing'] });

    const secondToken = await signIn('داوطلب دوم');
    const res = await app.request('/api/course-selections', {
      headers: { Authorization: `Bearer ${secondToken}`, 'Content-Type': 'application/json' },
    });
    const payload = (await res.json()) as any;
    expect(payload.active).toEqual([]);
  });

  it('کاتالوگ ناقص را صریح اعلام می‌کند', async () => {
    await chooseExam({ examYear: 1405, subGroupId: 'business', examLevel: 'master' });
    await putCourses({ courseIds: ['marketing'] });
    const read = await getCourses();
    expect(read.catalog.status).toBe('partial');
    expect(read.catalog.unmapped).toContain('marketing');
  });
});
