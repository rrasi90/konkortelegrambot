import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ExamContentApiError,
  __setExamContentApiModeForTesting,
  fetchPublicExamQuestion,
  getExamContentApiMode,
} from '../../lib/examContentApi';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  __setExamContentApiModeForTesting(null);
});

describe('examContentApi', () => {
  it('حالت پیش‌فرض static است و فقط با مقدار صریح api فعال می‌شود', () => {
    expect(getExamContentApiMode()).toBe('static');
    __setExamContentApiModeForTesting('api');
    expect(getExamContentApiMode()).toBe('api');
  });

  it('پاسخ معتبر API را برمی‌گرداند و درخواست را به مسیر عمومی می‌فرستد', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      ok: true,
      data: {
        question: { id: 'q.test.1', original_text: 'متن سؤال', options: ['الف', 'ب', 'ج', 'د'] },
        appearances: [],
      },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    const result = await fetchPublicExamQuestion('q.test.1');
    expect(result.question?.original_text).toBe('متن سؤال');
    expect(fetchSpy.mock.calls[0][0]).toContain('/api/exam-content/questions/q.test.1');
  });

  it('هرگونه فیلد پاسخ/توضیح/evidence در پاسخ عمومی را مسدود می‌کند', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      ok: true,
      data: { question: { id: 'q.test.1', original_text: 'x', options: [], correct_option: 2 } },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    await expect(fetchPublicExamQuestion('q.test.1')).rejects.toMatchObject({ message: 'EXAM_CONTENT_API_LEAK_BLOCKED' });
  });

  it('خطای شبکه و شناسهٔ نامعتبر پیام امن و بدون جزئیات داخلی می‌دهد', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('secret internal host'));
    await expect(fetchPublicExamQuestion('q.test.1')).rejects.toMatchObject({ message: 'EXAM_CONTENT_API_UNREACHABLE', status: 0 });
    await expect(fetchPublicExamQuestion('bad id /../')).rejects.toBeInstanceOf(ExamContentApiError);
  });
});
