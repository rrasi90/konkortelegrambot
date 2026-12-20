/**
 * لایهٔ repository برای محتوای یکپارچهٔ آزمون‌ها.
 * تنها مسیر خواندن داده‌های canonical از PostgreSQL (از طریق Supabase REST) است؛
 * APIها projection فشرده و صفحه‌بندی محدود برمی‌گردانند.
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

const MAX_LIMIT = 100;
const DEFAULT_TIMEOUT_MS = 5000;

function clampLimit(value: unknown, fallback = 20): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(n)));
}

function clampOffset(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.floor(n);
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
    } catch (error) {
      throw new ExamContentRepositoryError(`EXAM_CONTENT_DB_UNREACHABLE: ${String((error as Error)?.message ?? error)}`, 503);
    }
    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new ExamContentRepositoryError(`EXAM_CONTENT_DB_ERROR_${response.status}: ${text.slice(0, 200)}`, response.status === 404 ? 503 : response.status);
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
    const collectionFilter: QueryParam[] = [['select', 'id,family_code,level_code,official_code,title_fa,kind,status']];
    if (filters.level) collectionFilter.push(['level_code', `eq.${filters.level}`]);
    if (filters.collection) collectionFilter.push(['id', `eq.${filters.collection}`]);
    collectionFilter.push(['limit', '200']);
    const { rows: collections } = await this.request('exam_collections', { params: collectionFilter });
    const collectionIds = collections.map((c) => String(c.id));
    const collectionFilterParams: QueryParam[] = [['select', 'id,collection_id,cycle_id,edition_id,exam_year,status']];
    if (filters.year) collectionFilterParams.push(['exam_year', `eq.${filters.year}`]);
    if (collectionIds.length) collectionFilterParams.push(['collection_id', `in.(${collectionIds.join(',')})`]);
    collectionFilterParams.push(['limit', '500']);
    const { rows: editionLinks } = await this.request('exam_collection_cycles', { params: collectionFilterParams });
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
    const combinationFilter = filters.combination?.trim();
    return {
      filters: { level: filters.level ?? null, year: filters.year ?? null, collection: filters.collection ?? null, combination: combinationFilter ?? null },
      collections,
      cycles,
      editions: editionLinks,
      subjects: combinationFilter ? subjects : subjects,
      fields: combinationFilter ? fields.filter((f) => String(f.combination_code ?? '') === combinationFilter || String(f.combination_ref ?? '').includes(combinationFilter)) : fields,
      bundles,
      combinations: combinationFilter ? combinations.filter((c) => String(c.official_code ?? '') === combinationFilter) : combinations,
      coefficientProfiles: combinationFilter ? coefficients.filter((c) => String(c.official_code ?? '') === combinationFilter) : coefficients,
    };
  }

  async searchQuestions(filters: {
    query?: string; year?: number; level?: string; collection?: string; topic?: string;
    limit?: number; offset?: number;
  }): Promise<Row> {
    const limit = clampLimit(filters.limit, 20);
    const offset = clampOffset(filters.offset);
    const { rows } = await this.request('rpc/search_exam_questions', {
      method: 'POST',
      body: {
        p_query: filters.query?.trim() || null,
        p_exam_year: Number.isFinite(filters.year) ? filters.year : null,
        p_exam_level: filters.level || null,
        p_collection_id: filters.collection || null,
        p_topic_id: filters.topic || null,
        p_limit: limit,
        p_offset: offset,
      },
    });
    return { items: rows, limit, offset, count: rows.length, hasMore: rows.length === limit };
  }

  async getQuestion(questionId: string): Promise<Row | null> {
    const id = questionId.trim();
    if (!id) return null;
    const encoded = `eq.${id}`;
    const [questions, answers, explanations, appearances, topics, evidence] = await Promise.all([
      this.request('canonical_questions', {
        params: [['select', 'id,original_text,options,verification_status,answer_state,explanation_text,trap_note,question_type,exam_level,source_node_id,source_reference,rights_status,review_status,visibility_status,registry_status'], ['id', encoded], ['limit', '1']],
      }),
      this.request('answer_keys', {
        params: [['select', 'correct_option,options_accepted,key_source,verification_status,conflict_flag,conflict_note'], ['question_id', encoded], ['limit', '20']],
      }),
      this.request('explanations', {
        params: [['select', 'explanation_text,trap_note,explanation_status,version,source'], ['question_id', encoded], ['order', 'version.desc'], ['limit', '5']],
      }),
      this.request('question_appearances', {
        params: [['select', 'id,exam_year,exam_level,exam_set_code,booklet_control_code,question_number,collection_id,cycle_id,placement_status,primary_lesson_id,lesson_ids,entry_status'], ['canonical_question_id', encoded], ['order', 'exam_year.asc'], ['limit', '50']],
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

  async getAppearances(questionId: string): Promise<Row> {
    const encoded = `eq.${questionId.trim()}`;
    const [appearances, evidence] = await Promise.all([
      this.request('question_appearances', {
        params: [['select', 'id,exam_year,exam_level,exam_set_code,booklet_control_code,question_number,collection_id,cycle_id,placement_status,primary_lesson_id,lesson_ids,entry_status,provenance'], ['canonical_question_id', encoded], ['order', 'exam_year.asc'], ['limit', '100']],
      }),
      this.request('source_evidence', {
        params: [['select', 'id,evidence_kind,locator,verification_status,source_asset_id,logical_source_id'], ['entity_type', 'eq.canonical_question'], ['entity_id', encoded], ['limit', '50']],
      }),
    ]);
    return { questionId, appearances: appearances.rows, evidence: evidence.rows };
  }

  async getTopics(filters: { parent?: string; collection?: string; kind?: string; limit?: number; offset?: number }): Promise<Row> {
    const limit = clampLimit(filters.limit, 50);
    const offset = clampOffset(filters.offset);
    const params: QueryParam[] = [['select', 'id,code,title_fa,parent_id,kind,scope_id,collection_id,status'], ['limit', String(limit)], ['offset', String(offset)]];
    if (filters.parent) params.push(['parent_id', `eq.${filters.parent}`]);
    if (filters.collection) params.push(['collection_id', `eq.${filters.collection}`]);
    if (filters.kind) params.push(['kind', `eq.${filters.kind}`]);
    const { rows } = await this.request('topics', { params });
    return { items: rows, limit, offset, count: rows.length, hasMore: rows.length === limit };
  }

  async getFlashcards(filters: { topic?: string; course?: string; limit?: number; offset?: number }): Promise<Row> {
    const limit = clampLimit(filters.limit, 20);
    const offset = clampOffset(filters.offset);
    let ids: string[] | null = null;
    if (filters.topic) {
      const { rows } = await this.request('flashcard_topics', {
        params: [['select', 'flashcard_id'], ['topic_id', `eq.${filters.topic}`], ['limit', '200']],
      });
      ids = rows.map((r) => String(r.flashcard_id));
      if (ids.length === 0) return { items: [], limit, offset, count: 0, hasMore: false };
    }
    const params: QueryParam[] = [['select', 'id,front_text,back_text,extra_text,card_type,difficulty,source,origin,node_id,course_id,tags,status'], ['limit', String(limit)], ['offset', String(offset)]];
    if (ids) params.push(['id', `in.(${ids.join(',')})`]);
    if (filters.course) params.push(['course_id', `eq.${filters.course}`]);
    const { rows } = await this.request('flashcards', { params });
    return { items: rows, limit, offset, count: rows.length, hasMore: rows.length === limit };
  }

  async getCoverage(): Promise<Row> {
    const [operational, quarantined, appearances, answerKeys, openIssues, missingSources] = await Promise.all([
      this.countOnly('canonical_questions', [['visibility_status', 'eq.operational']]),
      this.countOnly('canonical_questions', [['visibility_status', 'eq.quarantined']]),
      this.countOnly('question_appearances'),
      this.countOnly('answer_keys'),
      this.request('data_quality_issues', { params: [['select', 'id,entity_type,entity_id,issue_code,severity,status,details'], ['status', 'eq.open'], ['order', 'severity.desc,id.asc'], ['limit', '50']] }),
      this.request('logical_sources', { params: [['select', 'id,kind,title,exam_level,exam_year,official_code,status,present_formats,evidence'], ['status', 'eq.missing_all_formats'], ['limit', '50']] }),
    ]);
    const openIssueCount = await this.countOnly('data_quality_issues', [['status', 'eq.open']]);
    return {
      counts: { canonicalOperational: operational, canonicalQuarantined: quarantined, appearances, answerKeys, openIssues: openIssueCount },
      openIssues: openIssues.rows,
      missingLogicalSources: missingSources.rows,
    };
  }
}
