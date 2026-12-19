import { defaultSeed } from './default-seed';
/** پیاده‌سازی درون‌حافظه‌ای لایهٔ داده — برای تست و دمو */
import type { LearnerSkillState, ReviewCard, TrackId, UserNodeMastery } from '@ael/contracts';
import { normalizeExamLevel, type NormalizedExamLevel, type ProfileExamLevel } from '@ael/contracts';
import type { AttemptTicket, AnswerEvent, AppUser, AuditEventInput, DailyQueueItemRow, DataStore, ExamSelection, MasteryHistoryRow } from './store';

function makeRowId(): string {
  return `row-${crypto.randomUUID()}`;
}

export class MemoryStore implements DataStore {
  users = new Map<string, AppUser>();
  private tgIndex = new Map<number, string>();
  private usernameIndex = new Map<string, string>();
  nodes: import('@ael/contracts').KnowledgeNode[] = [];
  dependencies: import('@ael/contracts').NodeDependency[] = [];
  questions: import('@ael/contracts').Question[] = [];
  mastery = new Map<string, UserNodeMastery>(); // key: userId:nodeId
  cards = new Map<string, ReviewCard>();
  answers: AnswerEvent[] = [];
  // R-020 جداول دامنه (حافظه‌ای) — mastery_history شبیه‌سازی trigger در upsertMastery
  masteryHistory: {
    userId: string; nodeId: string; previousScore: number | null; newScore: number;
    changeReason: string; recordedAt: string;
  }[] = [];
  examSelections = new Map<string, ExamSelection>(); // key: userId:examYear
  auditLog: (AuditEventInput & { recordedAt: string })[] = [];
  queueItems: (DailyQueueItemRow & { userId: string; queueDate: string; status: string })[] = [];
  private seq = 0;

  constructor(initialData?: {
    nodes?: import('@ael/contracts').KnowledgeNode[];
    dependencies?: import('@ael/contracts').NodeDependency[];
    questions?: import('@ael/contracts').Question[];
  }) {
    if (initialData?.nodes) this.nodes = initialData.nodes;
    else if (defaultSeed?.nodes) this.nodes = (defaultSeed.nodes as unknown as any[]).map((n) => ({ ...n }));

    if (initialData?.dependencies) this.dependencies = initialData.dependencies;
    else if (defaultSeed?.dependencies) this.dependencies = (defaultSeed.dependencies as unknown as any[]).map((d) => ({ ...d }));

    if (initialData?.questions) this.questions = initialData.questions;
    else if (defaultSeed?.questions) {
      // بستهٔ نمایشی: محتوای ساختگیِ مسیر دکتری — برچسب مبدأ صریح ثبت می‌شود
      // تا جلسهٔ شبیه‌سازی هرگز آن را «سؤال دفترچهٔ رسمی» معرفی نکند.
      const packMeta = (defaultSeed as unknown as { meta?: { synthetic?: boolean } }).meta ?? {};
      const contentOrigin = packMeta.synthetic ? 'synthetic_demo' : 'textbook_designed';
      // برچسب سطح از دادهٔ خام عبور نمی‌کند؛ «دکتری» فارسی پیش از این به همین
      // شکل در حافظه می‌ماند و فیلتر شبیه‌سازی هیچ‌وقت آن را با «doctorate» برابر نمی‌دید.
      this.questions = (defaultSeed.questions as unknown as any[]).map((q) => ({
        ...q,
        examLevel: normalizeExamLevel(q.examLevel),
        contentOrigin: q.contentOrigin ?? contentOrigin,
      }));
    }
  }

  async getUser(userId: string): Promise<AppUser | null> {
    return this.users.get(userId) ?? null;
  }

  async getUserByTelegramId(telegramUserId: number): Promise<AppUser | null> {
    const id = this.tgIndex.get(telegramUserId);
    return id ? (this.users.get(id) ?? null) : null;
  }

  async getUserByTelegramUsername(username: string): Promise<AppUser | null> {
    const clean = username.replace(/^@/, '').toLowerCase().trim();
    const id = this.usernameIndex.get(clean);
    return id ? (this.users.get(id) ?? null) : null;
  }

  async createUser(input: { telegramUserId?: number; telegramUsername?: string; displayName?: string }): Promise<AppUser> {
    const id = `user-${++this.seq}`;
    const cleanUser = input.telegramUsername ? input.telegramUsername.replace(/^@/, '').trim() : undefined;
    const user: AppUser = {
      id,
      telegramUserId: input.telegramUserId,
      telegramUsername: cleanUser,
      displayName: input.displayName || (cleanUser ? `@${cleanUser}` : 'داوطلب دکتری'),
      activeTracks: ['common'],
    };
    this.users.set(id, user);
    if (input.telegramUserId) this.tgIndex.set(input.telegramUserId, id);
    if (cleanUser) this.usernameIndex.set(cleanUser.toLowerCase(), id);

    // تضمین خالی بودن کامل پروفایل جدید در هنگام ثبت‌نام
    this.stats.set(id, {
      userId: id,
      coins: 0,
      streakDays: 0,
      lastStudyDate: null,
      dayNumber: 0,
      examDate: null,
      streakFreezeUsed: 0,
      streakFreezeGranted: 0,
      streakFreezeMonth: null,
    });
    return user;
  }

  async setActiveTracks(userId: string, tracks: TrackId[]): Promise<void> {
    const user = this.users.get(userId);
    if (user) user.activeTracks = tracks;
  }

  courseSelections = new Map<string, import('./store').CourseSelectionRow[]>();

  async listCourseSelections(
    userId: string,
    examLevel?: string,
    subGroupId?: string,
  ): Promise<import('./store').CourseSelectionRow[]> {
    const rows = this.courseSelections.get(userId) ?? [];
    return rows
      .filter((row) => (!examLevel || row.examLevel === examLevel) && (!subGroupId || row.subGroupId === subGroupId))
      .map((row) => ({ ...row }));
  }

  async replaceCourseSelections(
    userId: string,
    input: { examLevel: string; subGroupId: string; courseIds: string[] },
  ): Promise<import('./store').CourseSelectionRow[]> {
    const now = new Date().toISOString();
    const existing = this.courseSelections.get(userId) ?? [];
    const incoming = new Set(input.courseIds);
    const next = existing.map((row) => {
      if (row.examLevel !== input.examLevel || row.subGroupId !== input.subGroupId) return row;
      if (incoming.has(row.courseId)) return { ...row, isActive: true, deactivatedAt: null };
      return row.isActive ? { ...row, isActive: false, deactivatedAt: now } : row;
    });

    input.courseIds.forEach((courseId, index) => {
      const found = next.find(
        (row) =>
          row.courseId === courseId &&
          row.examLevel === input.examLevel &&
          row.subGroupId === input.subGroupId,
      );
      if (found) {
        found.isActive = true;
        found.deactivatedAt = null;
        found.priority = index;
        return;
      }
      next.push({
        userId,
        examLevel: input.examLevel,
        subGroupId: input.subGroupId,
        courseId,
        isActive: true,
        priority: index,
        selectedAt: now,
        deactivatedAt: null,
      });
    });

    this.courseSelections.set(userId, next);
    return this.listCourseSelections(userId, input.examLevel, input.subGroupId);
  }

  stats = new Map<string, import('./store').UserStats>();

  async getStats(userId: string): Promise<import('./store').UserStats | null> {
    return this.stats.get(userId) ?? null;
  }

  async upsertStats(stats: import('./store').UserStats): Promise<void> {
    this.stats.set(stats.userId, { ...stats });
  }

  async listAnswersSince(userId: string, sinceIso: string): Promise<AnswerEvent[]> {
    return this.answers.filter(
      (a) => a.userId === userId && new Date(a.answeredAt) >= new Date(sinceIso),
    );
  }

  async listNodes() {
    return this.nodes;
  }
  async listDependencies() {
    return this.dependencies;
  }
  async listQuestions() {
    return this.questions;
  }

  async listMastery(userId: string): Promise<UserNodeMastery[]> {
    const out: UserNodeMastery[] = [];
    for (const [key, row] of this.mastery) {
      if (key.startsWith(`${userId}:`)) out.push(row);
    }
    return out;
  }

  async upsertMastery(userId: string, rows: UserNodeMastery[]): Promise<void> {
    for (const r of rows) {
      const prev = this.mastery.get(`${userId}:${r.nodeId}`);
      if (!prev || prev.mastery !== r.mastery || prev.status !== r.status) {
        this.masteryHistory.push({
          userId,
          nodeId: r.nodeId,
          previousScore: prev?.mastery ?? null,
          newScore: r.mastery,
          changeReason: prev ? 'answer_submit' : 'backfill',
          recordedAt: new Date().toISOString(),
        });
      }
      this.mastery.set(`${userId}:${r.nodeId}`, r);
    }
  }

  async listCards(userId: string): Promise<ReviewCard[]> {
    return [...this.cards.values()].filter((c) => c.userId === userId);
  }

  async upsertCards(cards: ReviewCard[]): Promise<void> {
    for (const c of cards) this.cards.set(c.id, c);
  }

  async findAnswerByAttempt(userId: string, attemptId: string): Promise<AnswerEvent | null> {
    return this.answers.find((a) => a.userId === userId && a.attemptId === attemptId) ?? null;
  }

  async insertAnswerEvent(event: AnswerEvent): Promise<void> {
    this.answers.push(event);
  }
  async submitAnswerAtomic(input: {
    userId: string;
    questionId: string;
    selectedOption: number;
    attemptId: string;
    wasCorrect: boolean;
    rippleReport: unknown;
    masteryUpdates: UserNodeMastery[];
    cardUpserts: ReviewCard[];
    cardInserts: ReviewCard[];
  }): Promise<{ correctOption?: number; replay?: boolean } | null> {
    // همان اعتبارسنجی‌های RPC امن مهاجرت 0010: بلیت تک‌مصرفی، مالکیت، انقضا، کلید سمت سرور
    const ticket = this.tickets.get(input.attemptId);
    if (!ticket) throw new Error('Attempt ticket not found');
    if (ticket.userId !== input.userId) throw new Error('Attempt ticket belongs to another user');
    if (ticket.questionId !== input.questionId) throw new Error('Attempt ticket question mismatch');
    if (ticket.consumedAt) throw new Error('Attempt ticket already consumed');
    if (ticket.expiresAt <= Date.now()) throw new Error('Attempt ticket expired');

    const question = this.questions.find((candidate) => candidate.id === input.questionId);
    if (!question) throw new Error('Question not found');
    if (
      !Number.isInteger(input.selectedOption) ||
      input.selectedOption < 0 ||
      input.selectedOption >= question.options.length
    ) {
      throw new Error('Selected option is out of range');
    }

    ticket.consumedAt = new Date().toISOString();
    const wasCorrect = input.selectedOption === question.correctOption;
    await this.insertAnswerEvent({
      id: crypto.randomUUID(),
      userId: input.userId,
      questionId: input.questionId,
      selectedOption: input.selectedOption,
      isCorrect: wasCorrect,
      attemptId: input.attemptId,
      answeredAt: new Date().toISOString(),
      rippleReport: input.rippleReport,
    });
    await this.upsertMastery(input.userId, input.masteryUpdates);
    await this.upsertCards([...input.cardUpserts, ...input.cardInserts]);
    return { correctOption: question.correctOption, replay: false };
  }

  async issueAttemptTickets(
    userId: string,
    tickets: { attemptId: string; questionId: string; attemptType: string; itemVersion?: string }[],
  ): Promise<void> {
    for (const t of tickets) {
      if (this.tickets.has(t.attemptId)) throw new Error('Attempt ticket already exists');
      this.tickets.set(t.attemptId, {
        userId,
        questionId: t.questionId,
        attemptType: t.attemptType,
        itemVersion: t.itemVersion,
        expiresAt: Date.now() + 2 * 60 * 60 * 1000,
        consumedAt: null,
      });
    }
  }

  async getAttemptTicket(userId: string, attemptId: string, questionId: string): Promise<AttemptTicket | null> {
    const ticket = this.tickets.get(attemptId);
    if (!ticket || ticket.userId !== userId || ticket.questionId !== questionId) return null;
    return {
      attemptId,
      userId: ticket.userId,
      questionId: ticket.questionId,
      attemptType: ticket.attemptType as AttemptTicket['attemptType'],
      itemVersion: ticket.itemVersion ?? null,
      consumedAt: ticket.consumedAt ?? null,
      expiresAt: new Date(ticket.expiresAt).toISOString(),
    };
  }

  async consumeAttemptTicket(userId: string, attemptId: string, questionId: string): Promise<boolean> {
    const ticket = this.tickets.get(attemptId);
    if (!ticket || ticket.userId !== userId || ticket.questionId !== questionId) return false;
    if (ticket.consumedAt || ticket.expiresAt <= Date.now()) return false;
    ticket.consumedAt = new Date().toISOString();
    return true;
  }

  /**
   * AER-P0-01: mirrors the SQL RPC. The body is synchronous, so the Node event loop
   * cannot interleave two submits between the checks and the mutations — the ticket
   * is consumed if and only if the answer event is stored.
   */
  async submitPracticeAnswerAtomic(input: {
    userId: string;
    attemptId: string;
    questionId: string;
    selectedOption: number;
    isCorrect: boolean;
    rippleReport: unknown;
  }): Promise<{ replay: boolean; wasCorrect: boolean }> {
    const existing = this.answers.find(
      (a) => a.userId === input.userId && a.attemptId === input.attemptId,
    );
    if (existing) {
      if (existing.questionId !== input.questionId) {
        throw new Error('Attempt ID already registered for a different question');
      }
      if (existing.selectedOption !== input.selectedOption) {
        throw new Error('Attempt already answered with a different option');
      }
      return { replay: true, wasCorrect: existing.isCorrect };
    }

    const ticket = this.tickets.get(input.attemptId);
    if (!ticket || ticket.userId !== input.userId || ticket.questionId !== input.questionId) {
      throw new Error('Attempt ticket not found');
    }
    if (ticket.consumedAt) throw new Error('Attempt ticket already consumed');
    if (ticket.expiresAt <= Date.now()) throw new Error('Attempt ticket expired');

    ticket.consumedAt = new Date().toISOString();
    this.answers.push({
      id: crypto.randomUUID(),
      userId: input.userId,
      questionId: input.questionId,
      selectedOption: input.selectedOption,
      isCorrect: input.isCorrect,
      attemptId: input.attemptId,
      answeredAt: new Date().toISOString(),
      rippleReport: input.rippleReport,
    });
    return { replay: false, wasCorrect: input.isCorrect };
  }

  tickets = new Map<string, { userId: string; questionId: string; attemptType: string; itemVersion?: string; expiresAt: number; consumedAt: string | null }>();

  skillStates = new Map<string, LearnerSkillState & { userId: string }>(); // key: userId:skillId

  async getSkillStates(userId: string): Promise<LearnerSkillState[]> {
    const out: LearnerSkillState[] = [];
    for (const [key, row] of this.skillStates) {
      if (key.startsWith(`${userId}:`)) out.push(row);
    }
    return out;
  }

  async upsertSkillState(
    userId: string,
    update: { skillId: string; nodeId: string; state: LearnerSkillState },
  ): Promise<void> {
    this.skillStates.set(`${userId}:${update.skillId}`, { ...update.state, userId });
  }

  async listPacks(): Promise<{ packId: string; title: string; tracks: TrackId[]; isDemo: boolean }[]> {
    const meta = (defaultSeed as unknown as { meta?: { packId?: string; title?: string; isDemo?: boolean } }).meta ?? {};
    return [
      {
        packId: meta.packId ?? 'demo-pack-phd-management',
        title: meta.title ?? 'بستهٔ نمایشی دکتری مدیریت',
        tracks: ['common', 'business', 'technology', 'strategy'],
        isDemo: meta.isDemo ?? true,
      },
    ];
  }

  /* ---------- R-020 — دامنهٔ جداول (in-memory) ---------- */

  async saveExamSelection(userId: string, input: {
    examYear: number;
    subGroupId: string;
    combinationCode?: string | null;
    setCode?: string | null;
    examLevel?: ProfileExamLevel | null;
  }): Promise<ExamSelection> {
    const selection: ExamSelection = {
      examYear: input.examYear,
      subGroupId: input.subGroupId,
      combinationCode: input.combinationCode ?? null,
      setCode: input.setCode ?? null,
      examLevel: input.examLevel ?? null,
      selectedAt: new Date().toISOString(),
    };
    // فقط یک انتخاب فعال به ازای سال (معادل constraint یکتا در SQL)
    this.examSelections.set(`${userId}:${input.examYear}`, selection);
    return selection;
  }

  async getActiveExamSelection(userId: string): Promise<ExamSelection | null> {
    let latest: ExamSelection | null = null;
    for (const [key, sel] of this.examSelections) {
      if (key.startsWith(`${userId}:`) && (!latest || sel.selectedAt > latest.selectedAt)) latest = sel;
    }
    return latest;
  }

  async logAudit(event: AuditEventInput): Promise<void> {
    this.auditLog.push({ ...event, recordedAt: new Date().toISOString() });
  }

  async insertDailyQueueItems(userId: string, queueDate: string, items: DailyQueueItemRow[]): Promise<void> {
    for (const it of items) {
      if (this.queueItems.some((q) => q.attemptId === it.attemptId)) continue; // unique attempt_id
      this.queueItems.push({ ...it, userId, queueDate, status: 'pending' });
    }
  }

  async countMasteryHistoryRows(userId: string): Promise<number> {
    return this.masteryHistory.filter((h) => h.userId === userId).length;
  }

  async listMasteryHistorySince(userId: string, sinceIso: string): Promise<MasteryHistoryRow[]> {
    const since = Date.parse(sinceIso);
    return this.masteryHistory
      .filter((h) => h.userId === userId && Date.parse(h.recordedAt) >= since)
      .map((h) => ({
        nodeId: h.nodeId,
        previousScore: h.previousScore,
        newScore: h.newScore,
        changeReason: h.changeReason,
        recordedAt: h.recordedAt,
      }));
  }

  /* ---------- §8.7 — جلسهٔ شبیه‌سازی آزمون (in-memory) ---------- */

  examSessions = new Map<
    string,
    import('./store').ExamSimulationSessionRow
  >();
  examSessionItems: import('./store').ExamSimulationItemRow[] = [];
  examSessionResponses: import('./store').ExamSimulationResponseRow[] = [];

  async createExamSimulationSession(input: {
    userId: string;
    level: string;
    examYear: number;
    subGroupId: string;
    bookletCode: string;
    plan: unknown;
    disclosures: string[];
    expiresAt: string;
    items: { questionId: string; sectionId: string; questionNumber: number; attemptId: string }[];
  }): Promise<import('./store').ExamSimulationSessionRow> {
    const now = new Date().toISOString();
    const session: import('./store').ExamSimulationSessionRow = {
      id: `exs-${crypto.randomUUID()}`,
      userId: input.userId,
      level: input.level,
      examYear: input.examYear,
      subGroupId: input.subGroupId,
      bookletCode: input.bookletCode,
      status: 'active',
      plan: input.plan,
      disclosures: input.disclosures,
      startedAt: now,
      expiresAt: input.expiresAt,
      submittedAt: null,
      report: null,
    };
    this.examSessions.set(session.id, session);
    for (const item of input.items) {
      this.examSessionItems.push({ sessionId: session.id, ...item });
    }
    return session;
  }

  async listExamSimulationSessions(userId: string, limit = 20): Promise<import('./store').ExamSimulationSessionRow[]> {
    const safeLimit = Math.max(1, Math.min(50, Math.round(limit)));
    return [...this.examSessions.values()]
      .filter((session) => session.userId === userId)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, safeLimit);
  }

  async getExamSimulationSession(userId: string, sessionId: string): Promise<import('./store').ExamSimulationSessionRow | null> {
    const session = this.examSessions.get(sessionId);
    if (!session || session.userId !== userId) return null;
    return session;
  }

  async listExamSimulationItems(sessionId: string): Promise<import('./store').ExamSimulationItemRow[]> {
    return this.examSessionItems
      .filter((i) => i.sessionId === sessionId)
      .sort((a, b) => a.questionNumber - b.questionNumber);
  }

  async recordExamSimulationResponse(input: {
    userId: string;
    sessionId: string;
    attemptId: string;
    questionId: string;
    selectedOption: number;
    responseTimeMs?: number | null;
  }): Promise<void> {
    // ترتیب بررسی‌ها با RPC مهاجرت 0012 یکسان است:
    // جلسه → مالکیت → فعال‌بودن → انقضا → بلیت → سؤال → نوع تلاش → مصرف → آیتم → تکرار
    const session = this.examSessions.get(input.sessionId);
    if (!session) throw new Error('Exam session not found');
    if (session.userId !== input.userId) throw new Error('Exam session belongs to another user');
    if (session.status !== 'active') throw new Error('Exam session is not active');
    if (Date.parse(session.expiresAt) < Date.now()) throw new Error('Exam session expired');

    const ticket = this.tickets.get(input.attemptId);
    if (!ticket) throw new Error('Attempt ticket not found');
    if (ticket.userId !== input.userId) throw new Error('Attempt ticket belongs to another user');
    if (ticket.questionId !== input.questionId) throw new Error('Attempt ticket question mismatch');
    if (ticket.attemptType !== 'exam_simulation') throw new Error('Attempt ticket is not an exam simulation ticket');
    if (ticket.expiresAt <= Date.now()) throw new Error('Attempt ticket expired');

    const item = this.examSessionItems.find(
      (i) => i.sessionId === input.sessionId && i.questionId === input.questionId,
    );
    if (!item) throw new Error('Question is not part of this exam session');
    if (item.attemptId !== input.attemptId) throw new Error('Attempt ticket does not match session item');
    const existing = this.examSessionResponses.find((r) => r.sessionId === input.sessionId && r.questionId === input.questionId);
    if (existing) {
      if (ticket.consumedAt && existing.selectedOption === input.selectedOption) return;
      throw new Error('Question already answered in this exam session');
    }
    if (ticket.consumedAt) throw new Error('Attempt ticket already consumed');

    const question = this.questions.find((candidate) => candidate.id === input.questionId);
    if (!question) throw new Error('Question not found');
    if (
      !Number.isInteger(input.selectedOption) ||
      input.selectedOption < 0 ||
      input.selectedOption >= question.options.length
    ) {
      throw new Error('Selected option is out of range');
    }

    ticket.consumedAt = new Date().toISOString();
    const isCorrect = input.selectedOption === question.correctOption;
    this.examSessionResponses.push({
      sessionId: input.sessionId,
      questionId: input.questionId,
      selectedOption: input.selectedOption,
      isCorrect,
      responseTimeMs: input.responseTimeMs ?? null,
      answeredAt: new Date().toISOString(),
    });
  }

  async listExamSimulationResponses(sessionId: string): Promise<import('./store').ExamSimulationResponseRow[]> {
    return this.examSessionResponses.filter((r) => r.sessionId === sessionId);
  }

  async beginExamSimulationSubmission(userId: string, sessionId: string): Promise<import('./store').ExamSimulationSessionRow> {
    const session = this.examSessions.get(sessionId);
    if (!session || session.userId !== userId) throw new Error('Exam session not found');
    if (session.status === 'active') {
      session.status = 'submitted';
      session.submittedAt = new Date().toISOString();
    }
    return session;
  }

  async submitExamSimulationSession(userId: string, sessionId: string, report: unknown): Promise<unknown> {
    const session = this.examSessions.get(sessionId);
    if (!session || session.userId !== userId) throw new Error('Exam session not found');
    if (session.status === 'submitted') {
      session.status = 'scored';
      session.report = report;
    }
    if (session.status !== 'scored') throw new Error('Exam session is not submitted');
    return session.report;
  }  /* ---------- AEL-610/612 + ADR-011 — ثبت پایدار پاسخ تألیفی (شبیه‌سازی RPC اتمیک) ---------- */

  private learningAttempts = new Map<string, { userId: string; courseId: string; courseVersion: string; questionIds: string[]; expiresAt: number; status: string }>();
  private learningAnswers = new Map<string, { isCorrect: boolean; selected: number | null }>();
  private topicMastery = new Map<string, { mastery: number; correct: number; wrong: number }>();

  async createLearningAttempt(input: {
    attemptId: string; userId: string; courseId: string; courseVersion: string;
    releaseId: string | null; mode: string; questionIds: string[]; expiresAt: string;
  }): Promise<void> {
    this.learningAttempts.set(input.attemptId, {
      userId: input.userId, courseId: input.courseId, courseVersion: input.courseVersion,
      questionIds: [...input.questionIds], expiresAt: new Date(input.expiresAt).getTime(), status: 'open',
    });
  }

  async submitLearningAnswerAtomic(input: {
    userId: string; attemptId: string; questionId: string; selected: number | null;
    operationId: string; isCorrect: boolean; topicId: string; mastery: number;
    fsrs: { stability: number; difficulty: number; dueDays: number } | null;
  }): Promise<{ replay: boolean } | null> {
    const attempt = this.learningAttempts.get(input.attemptId);
    // امنیت: بلیت متعلق به همین کاربر و باز باشد (شبیه‌سازی گاردهای RPC)
    if (!attempt || attempt.userId !== input.userId || attempt.status !== 'open') return null;
    if (Date.now() > attempt.expiresAt) { attempt.status = 'expired'; return null; }
    if (!attempt.questionIds.includes(input.questionId)) return null;
    const key = `${input.userId}:${input.operationId}`;
    const existing = this.learningAnswers.get(key);
    if (existing) {
      if (existing.isCorrect !== input.isCorrect || existing.selected !== input.selected) {
        throw new Error('OPERATION_CONFLICT');
      }
      return { replay: true };
    }
    this.learningAnswers.set(key, { isCorrect: input.isCorrect, selected: input.selected });
    const mKey = `${input.userId}:${attempt.courseId}:${input.topicId}`;
    const current = this.topicMastery.get(mKey) ?? { mastery: 50, correct: 0, wrong: 0 };
    this.topicMastery.set(mKey, {
      mastery: input.mastery,
      correct: current.correct + (input.isCorrect ? 1 : 0),
      wrong: current.wrong + (input.isCorrect ? 0 : 1),
    });
    return { replay: false };
  }

  /* ---------- مأموریت v2 ---------- */

  private telegramUpdates = new Set<string>();
  private replyEffects = new Map<string, { status: string; telegramMessageId: number | null; lastError: string | null }>();
  private loginAttempts: Array<{ telegramUserId: number; success: boolean; at: number }> = [];
  private launchTickets = new Map<string, { adminUserId: string; telegramUserId: number; expiresAt: number; consumed: boolean }>();
  private feedbackThreads: Array<Record<string, unknown>> = [];
  private feedbackMessages: Array<Record<string, unknown>> = [];
  private nextRowId = 1;

  async claimTelegramUpdate(input: { botId: string; updateId: number; chatId: number | null; senderTelegramId: number | null; isEdit: boolean; kind: string }): Promise<'claimed' | 'duplicate'> {
    const key = `${input.botId}:${input.updateId}`;
    if (this.telegramUpdates.has(key)) return 'duplicate';
    this.telegramUpdates.add(key);
    return 'claimed';
  }

  async recordReplyEffect(input: { botId: string; updateId: number; intentKey: string; chatId: number }): Promise<'created' | 'existing'> {
    const key = `${input.botId}:${input.updateId}:${input.intentKey}`;
    if (this.replyEffects.has(key)) return 'existing';
    this.replyEffects.set(key, { status: 'pending', telegramMessageId: null, lastError: null });
    return 'created';
  }

  async finishReplyEffect(input: { botId: string; updateId: number; intentKey: string; status: 'sent' | 'retryable_rejected' | 'failed_permanent' | 'delivery_uncertain'; telegramMessageId?: number | null; lastError?: string | null; retryAfterSeconds?: number | null }): Promise<void> {
    const key = `${input.botId}:${input.updateId}:${input.intentKey}`;
    const row = this.replyEffects.get(key);
    if (row) {
      row.status = input.status;
      row.telegramMessageId = input.telegramMessageId ?? null;
      row.lastError = input.lastError ?? null;
    }
  }

  async recordAdminLoginAttempt(input: { telegramUserId: number; success: boolean }): Promise<void> {
    this.loginAttempts.push({ telegramUserId: input.telegramUserId, success: input.success, at: Date.now() });
  }

  async countRecentFailedAdminLogins(input: { telegramUserId: number; sinceIso: string }): Promise<number> {
    const since = new Date(input.sinceIso).getTime();
    return this.loginAttempts.filter(row => row.telegramUserId === input.telegramUserId && !row.success && row.at >= since).length;
  }

  async createAdminLaunchTicket(input: { tokenHash: string; adminUserId: string; telegramUserId: number; expiresAt: string }): Promise<void> {
    this.launchTickets.set(input.tokenHash, { adminUserId: input.adminUserId, telegramUserId: input.telegramUserId, expiresAt: new Date(input.expiresAt).getTime(), consumed: false });
  }

  async consumeAdminLaunchTicket(input: { tokenHash: string; nowIso: string }): Promise<{ adminUserId: string; telegramUserId: number } | null> {
    const row = this.launchTickets.get(input.tokenHash);
    if (!row || row.consumed) return null;
    if (row.expiresAt <= new Date(input.nowIso).getTime()) return null;
    row.consumed = true;
    return { adminUserId: row.adminUserId, telegramUserId: row.telegramUserId };
  }

  async createFeedbackThread(input: { userId: string | null; telegramUserId: number | null; chatId: number | null; category: string; body: string; relatedEntityType?: string | null; relatedEntityId?: string | null }): Promise<string> {
    const id = makeRowId();
    this.feedbackThreads.push({
      id, user_id: input.userId, telegram_user_id: input.telegramUserId, chat_id: input.chatId,
      category: input.category, severity: 'normal', status: 'new',
      related_entity_type: input.relatedEntityType ?? null,
      related_entity_id: input.relatedEntityId ?? null,
      assignee: null, created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
    });
    this.feedbackMessages.push({
      id: makeRowId(), thread_id: id, author_kind: 'user',
      author_id: input.telegramUserId === null ? null : String(input.telegramUserId),
      body: input.body, is_internal_note: false, created_at: new Date().toISOString(),
    });
    return id;
  }

  async addFeedbackMessage(input: { threadId: string; authorKind: 'user' | 'admin'; authorId: string | null; body: string; isInternalNote: boolean }): Promise<void> {
    this.feedbackMessages.push({
      id: makeRowId(), thread_id: input.threadId, author_kind: input.authorKind,
      author_id: input.authorId, body: input.body, is_internal_note: input.isInternalNote,
      created_at: new Date().toISOString(),
    });
  }

  async listFeedbackThreads(input: { status: string | null; limit: number }): Promise<unknown[]> {
    return this.feedbackThreads
      .filter(row => !input.status || row.status === input.status)
      .slice(0, input.limit);
  }

  async listFeedbackMessages(threadId: string): Promise<unknown[]> {
    return this.feedbackMessages.filter(row => row.thread_id === threadId);
  }

  private reminders = new Map<string, import('./store').ReminderPreference>();

  async getReminderPreference(userId: string): Promise<import('./store').ReminderPreference | null> {
    return this.reminders.get(userId) ?? null;
  }

  async upsertReminderPreference(preference: import('./store').ReminderPreference): Promise<import('./store').ReminderPreference> {
    this.reminders.set(preference.userId, { ...preference });
    return { ...preference };
  }

  async listReminderPreferences(): Promise<import('./store').ReminderPreference[]> {
    return [...this.reminders.values()].filter((preference) => preference.enabled);
  }

  async markReminderSent(userId: string, localDate: string): Promise<void> {
    const preference = this.reminders.get(userId);
    if (preference) this.reminders.set(userId, { ...preference, lastSentOn: localDate });
  }

  /* ---------- مأموریت v2 Phase 2 ---------- */

  private domainTables = new Map<string, Map<string, Record<string, unknown>>>();
  private domainRowId = 1;

  private domainTable(name: string): Map<string, Record<string, unknown>> {
    const table = this.domainTables.get(name) ?? new Map<string, Record<string, unknown>>();
    this.domainTables.set(name, table);
    return table;
  }

  async upsertDomainRow(table: string, row: Record<string, unknown>): Promise<Record<string, unknown>> {
    const store = this.domainTable(table);
    const key = String(row.id ?? row.slug ?? `row-${this.domainRowId++}`);
    // تقلید گاردهای Trigger مهاجرت 0025 برای mapping (آزمون E-09 و SoD)
    if (table === 'question_chapter_mappings') {
      const mappedBy = row.mapped_by ?? null;
      if (row.review_status === 'approved' && row.relation_kind === 'direct_source_verified' && !row.evidence_id) {
        throw new Error('MAPPING_EVIDENCE_REQUIRED');
      }
      if (row.review_status === 'approved' && row.reviewed_by && mappedBy && row.reviewed_by === mappedBy) {
        throw new Error('MAPPING_SELF_APPROVAL');
      }
    }
    const merged = { ...row, id: key, updated_at: new Date().toISOString() };
    store.set(key, merged);
    return merged;
  }

  async listDomainRows(table: string, filters: Array<{ column: string; value: string }>, limit: number): Promise<Array<Record<string, unknown>>> {
    return [...this.domainTable(table).values()]
      .filter(row => filters.every(f => String(row[f.column]) === f.value))
      .slice(0, limit);
  }

  async updateDomainRow(table: string, filters: Array<{ column: string; value: string }>, patch: Record<string, unknown>): Promise<Array<Record<string, unknown>>> {
    const store = this.domainTable(table);
    const updated: Array<Record<string, unknown>> = [];
    for (const [key, row] of store.entries()) {
      if (filters.every(f => String(row[f.column]) === f.value)) {
        const next: Record<string, unknown> = { ...row, ...patch, updated_at: new Date().toISOString() };
        if (table === 'question_chapter_mappings') {
          if (next.review_status === 'approved' && next.relation_kind === 'direct_source_verified' && !next.evidence_id) {
            throw new Error('MAPPING_EVIDENCE_REQUIRED');
          }
          if (next.review_status === 'approved' && next.reviewed_by && next.mapped_by && next.reviewed_by === next.mapped_by) {
            throw new Error('MAPPING_SELF_APPROVAL');
          }
        }
        store.set(key, next);
        updated.push(next);
      }
    }
    return updated;
  }

  async deleteUserAccount(userId: string): Promise<boolean> {
    const user = this.users.get(userId);
    if (!user) return false;
    this.users.delete(userId);
    if (typeof user.telegramUserId === 'number') {
      this.tgIndex.delete(user.telegramUserId);
    }
    for (const [uname, uid] of [...this.usernameIndex.entries()]) {
      if (uid === userId) this.usernameIndex.delete(uname);
    }
    for (const key of [...this.mastery.keys()]) {
      if (key.startsWith(`${userId}:`)) this.mastery.delete(key);
    }
    for (const [id, card] of [...this.cards.entries()]) {
      if ((card as { userId?: string }).userId === userId || id.startsWith(`${userId}:`)) {
        this.cards.delete(id);
      }
    }
    for (const key of [...this.examSelections.keys()]) {
      if (key.startsWith(`${userId}:`)) this.examSelections.delete(key);
    }
    this.courseSelections.delete(userId);
    this.stats.delete(userId);
    this.reminders.delete(userId);
    for (const key of [...this.skillStates.keys()]) {
      if (key.startsWith(`${userId}:`)) this.skillStates.delete(key);
    }
    for (const [id, ticket] of [...this.tickets.entries()]) {
      if (ticket.userId === userId) this.tickets.delete(id);
    }
    for (const [id, session] of [...this.examSessions.entries()]) {
      if ((session as { userId?: string }).userId === userId) this.examSessions.delete(id);
    }
    for (const [id, attempt] of [...this.learningAttempts.entries()]) {
      if (attempt.userId === userId) this.learningAttempts.delete(id);
    }
    for (const key of [...this.topicMastery.keys()]) {
      if (key.startsWith(`${userId}:`)) this.topicMastery.delete(key);
    }
    // گزارش‌های محتوا برای حفظ کیفیت بانک ناشناس‌سازی می‌شوند.
    for (const thread of this.feedbackThreads) {
      if (thread.user_id === userId) {
        thread.user_id = null;
        thread.telegram_user_id = null;
        thread.chat_id = null;
      }
    }
    return true;
  }

  /** فقط برای تست/ممیزی */
  debugTopicMastery(userId: string): Array<{ key: string; mastery: number; correct: number; wrong: number }> {
    return [...this.topicMastery.entries()]
      .filter(([key]) => key.startsWith(`${userId}:`))
      .map(([key, value]) => ({ key, ...value }));
  }
}
