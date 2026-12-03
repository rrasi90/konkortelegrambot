/**
 * تاریخچهٔ جلسه‌های آزمون.
 *
 * تا پیش از این، مسیر خواندن جلسه فقط با شناسه کار می‌کرد و فهرست آزمون‌های
 * قبلی وجود نداشت. این ماژول فهرست را می‌خواند و پاسخ‌های یک جلسه را برای
 * ادامه برمی‌گرداند. هیچ کلید یا نمره‌ای در کلاینت بازسازی نمی‌شود.
 */
import { authedFetch } from './serverGrading';

export interface ExamSessionSummary {
  id: string;
  level: string | null;
  examYear: number;
  subGroupId: string | null;
  bookletCode: string | null;
  status: 'active' | 'submitted' | 'scored';
  startedAt: string | null;
  submittedAt: string | null;
  expiresAt: string | null;
  resumable: boolean;
}

export interface ResumableExamSession {
  id: string;
  examYear: number;
  status: ExamSessionSummary['status'];
  /** پاسخ‌های ثبت‌شده، کلیدشده با شناسهٔ سؤال. */
  answers: Record<string, number>;
}

const STATUS_VALUES = new Set(['active', 'submitted', 'scored']);

export const EXAM_SESSION_STATUS_LABELS: Record<ExamSessionSummary['status'], string> = {
  active: 'در جریان',
  submitted: 'ارسال‌شده',
  scored: 'نمره‌داده‌شده',
};

/** فهرست تازه‌ترین جلسه‌ها؛ نبود شبکه یا پاسخ نامعتبر، فهرست خالی می‌دهد. */
export async function fetchExamSessionHistory(): Promise<ExamSessionSummary[]> {
  try {
    const response = await authedFetch('/api/exam-simulation', { method: 'GET' });
    if (!response.ok) return [];
    const payload = (await response.json()) as { sessions?: unknown };
    if (!Array.isArray(payload.sessions)) return [];
    return payload.sessions.flatMap((raw): ExamSessionSummary[] => {
      if (!raw || typeof raw !== 'object') return [];
      const item = raw as Record<string, unknown>;
      const status = String(item.status ?? '');
      if (!STATUS_VALUES.has(status) || typeof item.id !== 'string') return [];
      const examYear = Number(item.examYear);
      if (!Number.isInteger(examYear)) return [];
      return [
        {
          id: item.id,
          level: typeof item.level === 'string' ? item.level : null,
          examYear,
          subGroupId: typeof item.subGroupId === 'string' ? item.subGroupId : null,
          bookletCode: typeof item.bookletCode === 'string' ? item.bookletCode : null,
          status: status as ExamSessionSummary['status'],
          startedAt: typeof item.startedAt === 'string' ? item.startedAt : null,
          submittedAt: typeof item.submittedAt === 'string' ? item.submittedAt : null,
          expiresAt: typeof item.expiresAt === 'string' ? item.expiresAt : null,
          resumable: item.resumable === true,
        },
      ];
    });
  } catch {
    return [];
  }
}

/** پاسخ‌های ثبت‌شدهٔ یک جلسه برای ادامه؛ نبود پاسخ یعنی جلسه برنگشت. */
export async function loadExamSession(sessionId: string): Promise<ResumableExamSession | null> {
  try {
    const response = await authedFetch(`/api/exam-simulation/${encodeURIComponent(sessionId)}`, {
      method: 'GET',
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      session?: { id?: unknown; examYear?: unknown; status?: unknown };
      responses?: unknown;
    };
    const session = payload.session;
    if (!session || typeof session.id !== 'string') return null;
    const examYear = Number(session.examYear);
    if (!Number.isInteger(examYear)) return null;
    const answers: Record<string, number> = {};
    if (Array.isArray(payload.responses)) {
      for (const raw of payload.responses) {
        if (!raw || typeof raw !== 'object') continue;
        const item = raw as Record<string, unknown>;
        if (typeof item.questionId !== 'string') continue;
        const selected = Number(item.selectedOption);
        if (Number.isInteger(selected) && selected >= 0) answers[item.questionId] = selected;
      }
    }
    const status = String(session.status ?? 'active');
    return {
      id: session.id,
      examYear,
      status: (STATUS_VALUES.has(status) ? status : 'active') as ExamSessionSummary['status'],
      answers,
    };
  } catch {
    return null;
  }
}
