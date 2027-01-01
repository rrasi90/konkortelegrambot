/**
 * مسیر مهاجرت مرحله‌ای کتابخانهٔ مطالعه به API امن محتوای آزمون.
 *
 * حالت پیش‌فرض «static» است: کاتالوگ و سؤال‌های تولیدشده از همان رجیستری canonical
 * (با generator) خوانده می‌شوند. با VITE_EXAM_CONTENT_API=api صفحه فقط از API
 * می‌خواند؛ در خطا هیچ fallback خاموشی به بانک دیگر انجام نمی‌شود و پیام خطا
 * نمایش داده می‌شود. پاسخ صحیح هرگز از این API عمومی دریافت نمی‌شود؛ تصحیح
 * پاسخ فقط از مسیر server grading موجود انجام می‌شود.
 */
export type ExamContentApiMode = 'static' | 'api';

export interface PublicExamQuestion {
  id: string;
  original_text: string;
  options: string[];
  verification_status?: string;
  answer_state?: string;
  exam_level?: string | null;
}

export interface PublicExamQuestionResponse {
  question: PublicExamQuestion | null;
  appearances?: Array<{
    exam_year?: number | null;
    booklet_control_code?: string | null;
    question_number?: number | null;
    exam_set_code?: string | null;
  }>;
}

export const FORBIDDEN_PUBLIC_FIELDS = [
  'correct_option',
  'correctOption',
  'correctIndex',
  'answerIndex',
  'explanation_text',
  'trap_note',
  'source_reference',
  'answer_keys',
  'answerKeys',
  'explanations',
  'evidence',
] as const;

let testModeOverride: ExamContentApiMode | null = null;

/** فقط برای تست‌ها؛ مسیر production از VITE_EXAM_CONTENT_API می‌خواند. */
export function __setExamContentApiModeForTesting(mode: ExamContentApiMode | null): void {
  testModeOverride = mode;
}

export function getExamContentApiMode(): ExamContentApiMode {
  if (testModeOverride) return testModeOverride;
  const env = (import.meta as { env?: Record<string, unknown> }).env;
  const configured = String(env?.VITE_EXAM_CONTENT_API ?? '').trim().toLowerCase();
  return configured === 'api' ? 'api' : 'static';
}

export class ExamContentApiError extends Error {
  constructor(message: string, public readonly status = 0) {
    super(message);
    this.name = 'ExamContentApiError';
  }
}

function assertNoAnswerKeyLeak(payload: unknown): void {
  const raw = JSON.stringify(payload ?? null);
  for (const field of FORBIDDEN_PUBLIC_FIELDS) {
    if (new RegExp(`"${field}"\\s*:`).test(raw)) {
      throw new ExamContentApiError('EXAM_CONTENT_API_LEAK_BLOCKED', 502);
    }
  }
}

export async function fetchPublicExamQuestion(
  questionId: string,
  options: { signal?: AbortSignal; baseUrl?: string } = {},
): Promise<PublicExamQuestionResponse> {
  if (!/^[A-Za-z0-9._:-]{1,120}$/.test(questionId)) {
    throw new ExamContentApiError('INVALID_QUESTION_ID', 400);
  }
  const base = (options.baseUrl ?? '').replace(/\/+$/, '');
  const timeout = AbortSignal.timeout(8000);
  const signal = options.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
  let response: Response;
  try {
    response = await fetch(`${base}/api/exam-content/questions/${encodeURIComponent(questionId)}`, {
      headers: { Accept: 'application/json' },
      signal,
    });
  } catch {
    throw new ExamContentApiError('EXAM_CONTENT_API_UNREACHABLE', 0);
  }
  if (!response.ok) {
    throw new ExamContentApiError(`EXAM_CONTENT_API_ERROR_${response.status}`, response.status);
  }
  let parsed: PublicExamQuestionResponse;
  try {
    const body = (await response.json()) as { ok?: boolean; data?: PublicExamQuestionResponse };
    if (!body || body.ok !== true || !body.data || typeof body.data !== 'object') {
      throw new ExamContentApiError('EXAM_CONTENT_API_INVALID_RESPONSE', 502);
    }
    parsed = body.data;
  } catch (error) {
    if (error instanceof ExamContentApiError) throw error;
    throw new ExamContentApiError('EXAM_CONTENT_API_INVALID_RESPONSE', 502);
  }
  assertNoAnswerKeyLeak(parsed);
  return parsed;
}
