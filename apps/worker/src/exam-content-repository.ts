/**
 * لایهٔ repository برای محتوای یکپارچهٔ آزمون‌ها.
 * تنها مسیر خواندن داده‌های canonical از PostgreSQL (از طریق Supabase REST) است.
 *
 * سیاست انتشار عمومی (allowlist صریح):
 *   visibility_status = operational
 *   rights_status IN (owner_attested_permission, original_ael)
 *   verification_status IN (verified, provisional)
 * پاسخ صحیح، توضیح، trap_note، source_reference و evidence مدیریتی هرگز در
 * projection عمومی قرار نمی‌گیرند؛ این داده‌ها فقط از مسیر admin با احراز هویت و
 * RBAC موجود در دسترس‌اند.
 */
export interface ExamContentEnv {
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

export class ExamContentRepositoryError extends Error {
  constructor(message: string, public readonly status = 500) {
    super(message);
    this.name = 'ExamContentRepositoryError';
  }
}

type Row = Record<string, unknown>;
type QueryParam = [string, string];

export const EXAM_CONTENT_PUBLICATION_POLICY = {
  visibilityStatus: ['operational'],
  rightsStatus: ['owner_attested_permission', 'original_ael'],
  verificationStatus: ['verified', 'provisional'],
  excludedFields: [
    'correct_option', 'correctOption', 'explanation_text', 'explanation', 'trap_note',
    'source_reference', 'answer_keys', 'explanations', 'source_evidence', 'evidence', 'provenance',
  ],
} as const;

const MAX_LIMIT = 100;
const MAX_OFFSET = 100_000;
const MAX_QUERY_LENGTH = 200;
const MAX_ID_LENGTH = 120;
const DEFAULT_TIMEOUT_MS = 5000;
const ID_PATTERN = /^[A-Za-z0-9._:-]+$/;
const LEVELS = new Set(['master', 'doctorate', 'bachelor']);

function badRequest(message: string): never {
  throw new ExamContentRepositoryError(message, 400);
}

function clampLimit(value: unknown, fallback = 20): number {
  if (value === undefined || value === null) return fallback;
  const n = Number(value);
  if (!Number.isFinite(n)) badRequest('INVALID_LIMIT');
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(n)));
}

function clampOffset(value: unknown): number {
  if (value === undefined || value === null) return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) badRequest('INVALID_OFFSET');
  return Math.min(MAX_OFFSET, Math.floor(n));
}

function validateId(value: string, field = 'id'): string {
  const id = String(value ?? '').trim();
  if (!id || id.length > MAX_ID_LENGTH || !ID_PATTERN.test(id)) badRequest(`INVALID_${field.toUpperCase()}`);
  return id;
}

function validateYear(value: unknown): number | null {
  if (value === undefined || value === null) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1300 || n > 1500) badRequest('INVALID_YEAR');
  return n;
}

function validateLevel(value: unknown): string | null {
  if (value === undefined || value === null || value === '') return null;
  const level = String(value).trim().toLowerCase();
  if (!LEVELS.has(level)) badRequest('INVALID_LEVEL');
  return level;
}

function validateQuery(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const q = String(value).trim();
  if (q.length > MAX_QUERY_LENGTH) badRequest('QUERY_TOO_LONG');
  return q || null;
}

function validateOptionalToken(value: unknown, field: string): string | null {
  if (value === undefined || value === null || value === '') return null;
  return validateId(String(value), field);
}

export class ExamContentRepository {
  private readonly baseUrl: string;
  private readonly serviceKey: string;

  constructor(baseUrl: string, serviceKey: string) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
    this.serviceKey = serviceKey;
  }

  static fromEnv(env: ExamContentEnv): ExamContentRepository | null {
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return new ExamContentRepository(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
  }

  static publicAllowlistParams(): QueryParam[] {
    return [
      ['visibility_status', 'eq.operational'],
      ['rights_status', `in.(${EXAM_CONTENT_PUBLICATION_POLICY.rightsStatus.join(',')})`],
      ['verification_status', `in.(${EXAM_CONTENT_PUBLICATION_POLICY.verificationStatus.join(',')})`],
    ];
  }

  private async request(path: string, { method = 'GET', params = [], body, count = false }: {
    method?: 'GET' | 'POST' | 'HEAD';
    params?: QueryParam[];
    body?: unknown;
    count?: boolean;
  } = {}): Promise<{ rows: Row[]; count: number | null }> {
    const url = new URL(`${this.baseUrl}/rest/v1/${path}`);
    for (const [key, value] of params) url.searchParams.append(key, value);
    const headers: Record<string, string> = {
      apikey: this.serviceKey,
      Authorization: `Bearer ${this.serviceKey}`,
      Accept: 'application/json',
    };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (count) headers.Prefer = 'count=exact';
    let response: Response;
    try {
      response = await fetch(url.toString(), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
      });
    } catch {
      // جزئیات خطای شبکه/URL می‌تواند میزبان یا پارامتر داخلی را افشا کند.
      throw new ExamContentRepositoryError('EXAM_CONTENT_DB_UNREACHABLE', 503);
    }
    if (!response.ok) {
      throw new ExamContentRepositoryError(
        `EXAM_CONTENT_DB_ERROR_${response.status}`,
        response.status === 404 ? 503 : response.status >= 500 ? 502 : response.status,
      );
    }
    let rows: Row[] = [];
    if (method !== 'HEAD' && response.status !== 204) {
      const contentType = response.headers.get('content-type') ?? '';
      if (contentType.includes('application/json')) {
        const parsed = await response.json();
        rows = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed as Row] : [];
      }
    }
    const contentRange = response.headers.get('content-range') ?? '';
    const totalMatch = contentRange.match(/\/(\d+)$/);
    return { rows, count: totalMatch ? Number(totalMatch[1]) : null };
  }

  private async countOnly(path: string, params: QueryParam[] = []): Promise<number> {
    const { count } = await this.request(path, { method: 'HEAD', params, count: true });
    return count ?? 0;
  }

  async getExamMap(filters: { level?: string; year?: number; collection?: string; combination?: string }): Promise<Row> {
    const level = validateLevel(filters.level);
    const year = validateYear(filters.year);
    const collection = validateOptionalToken(filters.collection, 'collection');
    const combination = validateOptionalToken(filters.combination, 'combination');
    const collectionFilter: QueryParam[] = [['select', 'id,family_code,level_code,official_code,title_fa,kind,status']];
    if (level) collectionFilter.push(['level_code', `eq.${level}`]);
    if (collection) collectionFilter.push(['id', `eq.${collection}`]);
    collectionFilter.push(['limit', '200']);
    const { rows: collections } = await this.request('exam_collections', { params: collectionFilter });
    const collectionIds = collections.map((c) => String(c.id));
    const editionFilterParams: QueryParam[] = [['select', 'id,collection_id,cycle_id,edition_id,exam_year,status']];
    if (year) editionFilterParams.push(['exam_year', `eq.${year}`]);
    if (collectionIds.length) editionFilterParams.push(['collection_id', `in.(${collectionIds.join(',')})`]);
    editionFilterParams.push(['limit', '500']);
    const { rows: editionLinks } = await this.request('exam_collection_cycles', { params: editionFilterParams });
    const cycleIds = [...new Set(editionLinks.map((e) => String(e.cycle_id)))];
    const { rows: cycles } = cycleIds.length
      ? await this.request('exam_cycles', { params: [['select', 'id,family_code,level_code,year_label,cycle_label,status'], ['id', `in.(${cycleIds.join(',')})`], ['limit', '300']] })
      : { rows: [] };
    const scopedIds = collectionIds.length ? `in.(${collectionIds.join(',')})` : 'in.()';
    const { rows: subjects } = await this.request('exam_collection_subjects', {
      params: [['select', 'id,collection_id,cycle_id,subject_ref,title_fa,official_no,coefficient,coefficient_state,status'], ['collection_id', scopedIds], ['limit', '500']],
    });
    const { rows: fields } = await this.request('exam_fields', {
      params: [['select', 'id,collection_id,cycle_id,official_field_no,title_fa,combination_code,combination_ref,status'], ['collection_id', scopedIds], ['limit', '500']],
    });
    const { rows: bundles } = await this.request('exam_collection_bundles', {
      params: [['select', 'id,collection_id,cycle_id,official_no,title_fa,components,status'], ['collection_id', scopedIds], ['limit', '300']],
    });
    const { rows: combinations } = await this.request('exam_collection_combinations', {
      params: [['select', 'id,collection_id,cycle_id,official_code,course_bundle_ids,status'], ['collection_id', scopedIds], ['limit', '300']],
    });
    const { rows: coefficients } = await this.request('exam_coefficient_profiles', {
      params: [['select', 'id,collection_id,cycle_id,official_code,coefficient_by_subject_no,status'], ['collection_id', scopedIds], ['limit', '200']],
    });
    return {
      filters: { level, year, collection, combination },
      collections,
      cycles,
      editions: editionLinks,
      subjects,
      fields: combination ? fields.filter((f) => String(f.combination_code ?? '') === combination || String(f.combination_ref ?? '').includes(combination)) : fields,
      bundles,
      combinations: combination ? combinations.filter((c) => String(c.official_code ?? '') === combination) : combinations,
      coefficientProfiles: combination ? coefficients.filter((c) => String(c.official_code ?? '') === combination) : coefficients,
    };
  }

  async searchQuestions(filters: {
    query?: string; year?: number; level?: string; collection?: string; topic?: string;
    limit?: number; offset?: number;
  }): Promise<Row> {
    const limit = clampLimit(filters.limit, 20);
    const offset = clampOffset(filters.offset);
    const query = validateQuery(filters.query);
    const year = validateYear(filters.year);
    const level = validateLevel(filters.level);
    const collection = validateOptionalToken(filters.collection, 'collection');
    const topic = validateOptionalToken(filters.topic, 'topic');
    const rpc = (pLimit: number, pOffset: number) => this.request('rpc/search_exam_questions', {
      method: 'POST',
      body: {
        p_query: query,
        p_exam_year: year,
        p_exam_level: level,
        p_collection_id: collection,
        p_topic_id: topic,
        p_limit: pLimit,
        p_offset: pOffset,
      },
    });
    // page size سقف ۱۰۰ دارد؛ برای hasMore دقیق یک ردیف بیشتر (یا probe یک‌ردیفی) می‌گیریم.
    let rows: Row[];
    let hasMore: boolean;
    if (limit < MAX_LIMIT) {
      const result = await rpc(limit + 1, offset);
      rows = result.rows;
      hasMore = rows.length > limit;
      rows = rows.slice(0, limit);
    } else {
      const result = await rpc(limit, offset);
      rows = result.rows;
      hasMore = rows.length === limit;
      if (hasMore) {
        const probe = await rpc(1, offset + limit);
        hasMore = probe.rows.length > 0;
      }
    }
    return {
      items: rows,
      limit,
      offset,
      returned: rows.length,
      hasMore,
      nextOffset: hasMore ? offset + rows.length : null,
    };
  }

  private async findPublicQuestion(questionId: string): Promise<Row | null> {
    const id = validateId(questionId, 'questionId');
    const { rows } = await this.request('canonical_questions', {
      params: [
        ['select', 'id,original_text,options,verification_status,answer_state,question_type,exam_level,source_node_id,rights_status,review_status,visibility_status,registry_status'],
        ['id', `eq.${id}`],
        ...ExamContentRepository.publicAllowlistParams(),
        ['limit', '1'],
      ],
    });
    return rows[0] ?? null;
  }

  /** عمومی: فقط projection امن یک سؤال publishable؛ بدون پاسخ/توضیح/evidence. */
  async getQuestion(questionId: string): Promise<Row | null> {
    const question = await this.findPublicQuestion(questionId);
    if (!question) return null;
    const id = String(question.id);
    const [appearances, topics] = await Promise.all([
      this.request('question_appearances', {
        params: [
          ['select', 'id,exam_year,exam_level,exam_set_code,booklet_control_code,question_number,collection_id,cycle_id,placement_status,primary_lesson_id,lesson_ids,entry_status'],
          ['canonical_question_id', `eq.${id}`],
          ['order', 'exam_year.asc,exam_set_code.asc,booklet_control_code.asc,question_number.asc'],
          ['limit', '50'],
        ],
      }),
      this.request('question_topics', {
        params: [['select', 'topic_id,relation_kind,confidence'], ['question_id', `eq.${id}`], ['limit', '50']],
      }),
    ]);
    return {
      question,
      appearances: appearances.rows,
      topics: topics.rows,
      publicationPolicy: {
        answerData: 'withheld',
        explanationData: 'withheld',
        evidenceData: 'withheld',
      },
    };
  }

  /** مدیریتی: نیازمند احراز هویت/RBAC در مسیر فراخوانی؛ شامل پاسخ‌نامه و evidence. */
  async getQuestionAdmin(questionId: string): Promise<Row | null> {
    const id = validateId(questionId, 'questionId');
    const encoded = `eq.${id}`;
    const [questions, answers, explanations, appearances, topics, evidence] = await Promise.all([
      this.request('canonical_questions', {
        params: [['select', 'id,original_text,options,correct_option,verification_status,answer_state,explanation_text,trap_note,question_type,exam_level,source_node_id,source_reference,rights_status,review_status,visibility_status,registry_status'], ['id', encoded], ['limit', '1']],
      }),
      this.request('answer_keys', {
        params: [['select', 'correct_option,options_accepted,key_source,verification_status,conflict_flag,conflict_note'], ['question_id', encoded], ['limit', '20']],
      }),
      this.request('explanations', {
        params: [['select', 'explanation_text,trap_note,explanation_status,version,source'], ['question_id', encoded], ['order', 'version.desc'], ['limit', '5']],
      }),
      this.request('question_appearances', {
        params: [['select', 'id,exam_year,exam_level,exam_set_code,booklet_control_code,question_number,collection_id,cycle_id,placement_status,primary_lesson_id,lesson_ids,entry_status,provenance'], ['canonical_question_id', encoded], ['order', 'exam_year.asc'], ['limit', '50']],
      }),
      this.request('question_topics', {
        params: [['select', 'topic_id,relation_kind,confidence'], ['question_id', encoded], ['limit', '50']],
      }),
      this.request('source_evidence', {
        params: [['select', 'id,evidence_kind,locator,verification_status,source_asset_id,logical_source_id'], ['entity_type', 'eq.canonical_question'], ['entity_id', encoded], ['limit', '20']],
      }),
    ]);
    const question = questions.rows[0];
    if (!question) return null;
    return {
      question,
      answerKeys: answers.rows,
      explanations: explanations.rows,
      appearances: appearances.rows,
      topics: topics.rows,
      evidence: evidence.rows,
    };
  }

  /** عمومی: appearanceهای امن یک سؤال publishable؛ بدون provenance/evidence. */
  async getAppearances(questionId: string): Promise<Row> {
    const question = await this.findPublicQuestion(questionId);
    const id = String(question?.id ?? validateId(questionId, 'questionId'));
    if (!question) return { questionId: id, appearances: [] };
    const { rows } = await this.request('question_appearances', {
      params: [
        ['select', 'id,exam_year,exam_level,exam_set_code,booklet_control_code,question_number,collection_id,cycle_id,placement_status,primary_lesson_id,lesson_ids,entry_status'],
        ['canonical_question_id', `eq.${id}`],
        ['order', 'exam_year.asc,exam_set_code.asc,booklet_control_code.asc,question_number.asc'],
        ['limit', '100'],
      ],
    });
    return { questionId: id, appearances: rows };
  }

  /** مدیریتی: شامل provenance و evidence. */
  async getAppearancesAdmin(questionId: string): Promise<Row> {
    const id = validateId(questionId, 'questionId');
    const encoded = `eq.${id}`;
    const [appearances, evidence] = await Promise.all([
      this.request('question_appearances', {
        params: [['select', 'id,exam_year,exam_level,exam_set_code,booklet_control_code,question_number,collection_id,cycle_id,placement_status,primary_lesson_id,lesson_ids,entry_status,provenance'], ['canonical_question_id', encoded], ['order', 'exam_year.asc'], ['limit', '100']],
      }),
      this.request('source_evidence', {
        params: [['select', 'id,evidence_kind,locator,verification_status,source_asset_id,logical_source_id'], ['entity_type', 'eq.canonical_question'], ['entity_id', encoded], ['limit', '50']],
      }),
    ]);
    return { questionId: id, appearances: appearances.rows, evidence: evidence.rows };
  }

  async getTopics(filters: { parent?: string; collection?: string; kind?: string; limit?: number; offset?: number }): Promise<Row> {
    const limit = clampLimit(filters.limit, 50);
    const offset = clampOffset(filters.offset);
    const parent = validateOptionalToken(filters.parent, 'parent');
    const collection = validateOptionalToken(filters.collection, 'collection');
    const kind = validateOptionalToken(filters.kind, 'kind');
    const params: QueryParam[] = [['select', 'id,code,title_fa,parent_id,kind,scope_id,collection_id,status'], ['order', 'id.asc'], ['limit', String(limit + 1)], ['offset', String(offset)]];
    if (parent) params.push(['parent_id', `eq.${parent}`]);
    if (collection) params.push(['collection_id', `eq.${collection}`]);
    if (kind) params.push(['kind', `eq.${kind}`]);
    const { rows } = await this.request('topics', { params });
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    return { items, limit, offset, returned: items.length, hasMore, nextOffset: hasMore ? offset + items.length : null };
  }

  async getFlashcards(filters: { topic?: string; course?: string; limit?: number; offset?: number }): Promise<Row> {
    const limit = clampLimit(filters.limit, 20);
    const offset = clampOffset(filters.offset);
    const topic = validateOptionalToken(filters.topic, 'topic');
    const course = validateOptionalToken(filters.course, 'course');
    let ids: string[] | null = null;
    if (topic) {
      const { rows } = await this.request('flashcard_topics', {
        params: [['select', 'flashcard_id'], ['topic_id', `eq.${topic}`], ['limit', '200']],
      });
      ids = rows.map((r) => String(r.flashcard_id));
      if (ids.length === 0) return { items: [], limit, offset, returned: 0, hasMore: false, nextOffset: null };
    }
    const params: QueryParam[] = [['select', 'id,front_text,back_text,extra_text,card_type,difficulty,source,origin,node_id,course_id,tags,status'], ['order', 'id.asc'], ['limit', String(limit + 1)], ['offset', String(offset)]];
    if (ids) params.push(['id', `in.(${ids.join(',')})`]);
    if (course) params.push(['course_id', `eq.${course}`]);
    const { rows } = await this.request('flashcards', { params });
    const hasMore = rows.length > limit;
    const items = rows.slice(0, limit);
    return { items, limit, offset, returned: items.length, hasMore, nextOffset: hasMore ? offset + items.length : null };
  }

  /** مدیریتی: شمارش‌های عملیاتی و مسائل باز. */
  async getCoverage(): Promise<Row> {
    const allowlist = ExamContentRepository.publicAllowlistParams();
    const [operational, publishable, quarantined, appearances, answerKeys, openIssues, missingSources] = await Promise.all([
      this.countOnly('canonical_questions', [['visibility_status', 'eq.operational']]),
      this.countOnly('canonical_questions', allowlist),
      this.countOnly('canonical_questions', [['visibility_status', 'eq.quarantined']]),
      this.countOnly('question_appearances'),
      this.countOnly('answer_keys'),
      this.request('data_quality_issues', { params: [['select', 'id,entity_type,entity_id,issue_code,severity,status,details'], ['status', 'eq.open'], ['order', 'severity.desc,id.asc'], ['limit', '50']] }),
      this.request('logical_sources', { params: [['select', 'id,kind,title,exam_level,exam_year,official_code,status,present_formats,evidence'], ['status', 'eq.missing_all_formats'], ['limit', '50']] }),
    ]);
    const openIssueCount = await this.countOnly('data_quality_issues', [['status', 'eq.open']]);
    return {
      counts: { canonicalOperational: operational, canonicalPublishable: publishable, canonicalQuarantined: quarantined, appearances, answerKeys, openIssues: openIssueCount },
      publicationPolicy: EXAM_CONTENT_PUBLICATION_POLICY,
      openIssues: openIssues.rows,
      missingLogicalSources: missingSources.rows,
    };
  }
}
