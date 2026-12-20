-- 0036_exam_content_consolidation.sql
-- لایهٔ canonical یکپارچه‌سازی محتوای آزمون‌ها (کنکور) در PostgreSQL.
-- جدول‌های قدیمی 0019/0025/0028 حذف نمی‌شوند؛ question_appearances گسترش می‌یابد
-- و مدل canonical برای Logical Source، Asset، سؤال، پاسخ، توضیح، موضوع و فلش‌کارت اضافه می‌شود.

-- ============ چرخه‌ها، مجموعه‌ها، رشته‌های آزمون و بسته‌های درسی ============
create table if not exists exam_cycles (
  id text primary key,
  family_code text not null references exam_families(code) on delete restrict,
  authority_id text,
  level_code text,
  year_label int,
  cycle_label text,
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  source_ids jsonb not null default '[]'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_exam_cycles_family_year on exam_cycles(family_code, year_label);

create table if not exists exam_collections (
  id text primary key,
  family_code text not null references exam_families(code) on delete restrict,
  level_code text,
  official_code text,
  title_fa text not null,
  kind text not null default 'collection',
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_exam_collections_family_code on exam_collections(family_code, official_code);

create table if not exists exam_collection_cycles (
  collection_id text not null references exam_collections(id) on delete cascade,
  cycle_id text not null references exam_cycles(id) on delete cascade,
  edition_id text,
  exam_year int,
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  metadata jsonb not null default '{}'::jsonb,
  primary key (collection_id, cycle_id)
);

create table if not exists exam_fields (
  id text primary key,
  collection_id text not null references exam_collections(id) on delete cascade,
  cycle_id text references exam_cycles(id) on delete set null,
  official_field_no int,
  title_fa text not null,
  combination_code text,
  combination_ref text,
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  specializations jsonb not null default '[]'::jsonb,
  source_ids jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_exam_fields_collection_cycle on exam_fields(collection_id, cycle_id);

create table if not exists exam_collection_subjects (
  id text primary key,
  collection_id text not null references exam_collections(id) on delete cascade,
  cycle_id text references exam_cycles(id) on delete set null,
  subject_ref text not null,
  title_fa text not null,
  official_no int,
  coefficient numeric,
  coefficient_state text not null default 'missing' check (coefficient_state in ('official','provisional','missing','conflicting')),
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  source_ids jsonb not null default '[]'::jsonb,
  unique (collection_id, cycle_id, subject_ref)
);

create table if not exists exam_collection_bundles (
  id text primary key,
  collection_id text not null references exam_collections(id) on delete cascade,
  cycle_id text references exam_cycles(id) on delete set null,
  official_no int,
  title_fa text not null,
  components jsonb not null default '[]'::jsonb,
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  source_ids jsonb not null default '[]'::jsonb
);

create table if not exists exam_collection_combinations (
  id text primary key,
  collection_id text not null references exam_collections(id) on delete cascade,
  cycle_id text references exam_cycles(id) on delete set null,
  official_code text not null,
  course_bundle_ids jsonb not null default '[]'::jsonb,
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  source_ids jsonb not null default '[]'::jsonb,
  unique (collection_id, cycle_id, official_code)
);

create table if not exists exam_collection_combination_bundles (
  combination_id text not null references exam_collection_combinations(id) on delete cascade,
  bundle_id text not null references exam_collection_bundles(id) on delete cascade,
  primary key (combination_id, bundle_id)
);

create table if not exists exam_coefficient_profiles (
  id text primary key,
  collection_id text not null references exam_collections(id) on delete cascade,
  cycle_id text references exam_cycles(id) on delete set null,
  official_code text not null,
  coefficient_by_subject_no jsonb not null default '{}'::jsonb,
  status text not null default 'provisional' check (status in (
    'official_verified','secondary_only','provisional','missing','needs_review','conflicting')),
  source_ids jsonb not null default '[]'::jsonb,
  unique (collection_id, cycle_id, official_code)
);

-- ============ Logical Source / Asset / Evidence ============
create table if not exists logical_sources (
  id text primary key,
  kind text not null,
  title text,
  exam_level text,
  exam_year int,
  official_code text,
  collection_id text references exam_collections(id) on delete set null,
  edition_id text,
  confidence numeric,
  formats jsonb not null default '{}'::jsonb,
  present_formats text[] not null default array[]::text[],
  status text not null default 'missing_all_formats' check (status in (
    'present_single_format','present_multiple_formats','missing_all_formats',
    'partial_or_incomplete','unreadable','conflicting_representations',
    'ingested_unverified','ingested_verified','needs_human_review')),
  evidence jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_logical_sources_level_year on logical_sources(exam_level, exam_year);

create table if not exists source_assets (
  id text primary key,
  sha256 text not null,
  logical_source_id text references logical_sources(id) on delete set null,
  original_path text not null,
  archived_path text,
  storage_kind text not null default 'repo' check (storage_kind in ('repo','local_archive','object_storage')),
  format text,
  true_type text,
  size_bytes bigint,
  mtime timestamptz,
  readability text,
  extraction_method text,
  language text,
  rights_status text,
  duplicate_class text,
  duplicate_of_asset_id text references source_assets(id) on delete set null,
  archived_or_removed boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sha256, original_path)
);
create index if not exists idx_source_assets_sha on source_assets(sha256);
create index if not exists idx_source_assets_logical_source on source_assets(logical_source_id);

create table if not exists source_asset_aliases (
  asset_id text not null references source_assets(id) on delete cascade,
  alias_path text not null,
  alias_type text not null default 'duplicate_path',
  sha256 text,
  primary key (asset_id, alias_path)
);
create index if not exists idx_source_asset_aliases_path on source_asset_aliases(alias_path);

create table if not exists source_evidence (
  id text primary key,
  logical_source_id text references logical_sources(id) on delete set null,
  source_asset_id text references source_assets(id) on delete set null,
  entity_type text,
  entity_id text,
  evidence_kind text not null default 'source_locator',
  locator jsonb not null default '{}'::jsonb,
  excerpt text,
  confidence numeric,
  verification_status text not null default 'needs_review' check (verification_status in (
    'verified','provisional','ambiguous','missing','rejected','needs_review')),
  created_at timestamptz not null default now()
);
create index if not exists idx_source_evidence_entity on source_evidence(entity_type, entity_id);
create index if not exists idx_source_evidence_source on source_evidence(logical_source_id);

-- ============ سؤال canonical، ظهور، کلید، توضیح، موضوع، فلش‌کارت ============
create table if not exists canonical_questions (
  id text primary key,
  original_text text not null,
  normalized_text text not null,
  content_fingerprint text not null,
  options jsonb not null default '[]'::jsonb,
  correct_option int,
  answer_state text not null default 'missing' check (answer_state in ('present','missing','conflicting','quarantined')),
  explanation_text text,
  trap_note text,
  question_type text,
  source_node_id text,
  source_reference text,
  exam_level text,
  course_id text,
  verification_status text not null default 'needs_review' check (verification_status in (
    'verified','provisional','ambiguous','missing','rejected','needs_review')),
  review_status text not null default 'needs_review',
  rights_status text,
  visibility_status text not null default 'operational' check (visibility_status in ('operational','quarantined','archived')),
  registry_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_canonical_questions_fingerprint on canonical_questions(content_fingerprint);
create index if not exists idx_canonical_questions_status on canonical_questions(verification_status, visibility_status);
create index if not exists idx_canonical_questions_fts on canonical_questions
  using gin (to_tsvector('simple', original_text || ' ' || normalized_text));

alter table question_appearances alter column question_id drop not null;
alter table question_appearances add column if not exists canonical_question_id text references canonical_questions(id) on delete cascade;
alter table question_appearances add column if not exists collection_id text references exam_collections(id) on delete set null;
alter table question_appearances add column if not exists cycle_id text references exam_cycles(id) on delete set null;
alter table question_appearances add column if not exists exam_edition_id text;
alter table question_appearances add column if not exists exam_level text;
alter table question_appearances add column if not exists exam_year int;
alter table question_appearances add column if not exists exam_set_code text;
alter table question_appearances add column if not exists booklet_control_code text;
alter table question_appearances add column if not exists primary_lesson_id text;
alter table question_appearances add column if not exists lesson_ids jsonb not null default '[]'::jsonb;
alter table question_appearances add column if not exists placement_status text;
alter table question_appearances add column if not exists source_asset_id text references source_assets(id) on delete set null;
alter table question_appearances add column if not exists source_evidence_id text references source_evidence(id) on delete set null;
alter table question_appearances add column if not exists provenance jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'question_appearances_identity_present_chk') then
    alter table question_appearances add constraint question_appearances_identity_present_chk
      check (question_id is not null or canonical_question_id is not null);
  end if;
end $$;
create unique index if not exists uq_question_appearances_canonical_identity
  on question_appearances (
    canonical_question_id,
    coalesce(exam_year, -1),
    coalesce(exam_set_code, ''),
    coalesce(booklet_control_code, ''),
    coalesce(question_number, -1)
  )
  where canonical_question_id is not null;
create index if not exists idx_question_appearances_canonical on question_appearances(canonical_question_id);
create index if not exists idx_question_appearances_collection_year on question_appearances(collection_id, exam_year);

create table if not exists answer_keys (
  id text primary key,
  question_id text not null references canonical_questions(id) on delete cascade,
  correct_option int,
  options_accepted jsonb not null default '[]'::jsonb,
  key_source text not null,
  source_evidence_id text references source_evidence(id) on delete set null,
  verification_status text not null default 'needs_review' check (verification_status in (
    'verified','provisional','ambiguous','missing','rejected','needs_review')),
  conflict_flag boolean not null default false,
  conflict_note text,
  created_at timestamptz not null default now(),
  unique (question_id, key_source, correct_option)
);
create index if not exists idx_answer_keys_question on answer_keys(question_id);

create table if not exists explanations (
  id text primary key,
  question_id text not null references canonical_questions(id) on delete cascade,
  explanation_text text,
  trap_note text,
  explanation_status text not null default 'needs_review' check (explanation_status in (
    'verified','provisional','ambiguous','missing','rejected','needs_review')),
  version int not null default 1,
  source text,
  source_evidence_id text references source_evidence(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (question_id, version)
);
create index if not exists idx_explanations_question on explanations(question_id);

create table if not exists topics (
  id text primary key,
  code text,
  title_fa text not null,
  parent_id text references topics(id) on delete set null,
  kind text not null default 'topic',
  scope_id text,
  collection_id text references exam_collections(id) on delete set null,
  status text not null default 'provisional',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists idx_topics_parent on topics(parent_id);
create index if not exists idx_topics_collection on topics(collection_id);

create table if not exists question_topics (
  question_id text not null references canonical_questions(id) on delete cascade,
  topic_id text not null references topics(id) on delete cascade,
  relation_kind text not null default 'primary' check (relation_kind in ('primary','secondary','range','candidate')),
  confidence numeric,
  source text,
  primary key (question_id, topic_id, relation_kind)
);
create index if not exists idx_question_topics_topic on question_topics(topic_id);

create table if not exists flashcards (
  id text primary key,
  front_text text not null,
  back_text text not null,
  extra_text text,
  card_type text,
  difficulty text,
  source text,
  origin text,
  node_id text,
  course_id text,
  tags jsonb not null default '[]'::jsonb,
  status text not null default 'provisional',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists flashcard_topics (
  flashcard_id text not null references flashcards(id) on delete cascade,
  topic_id text not null references topics(id) on delete cascade,
  primary key (flashcard_id, topic_id)
);

-- ============ اجرای ingest و کیفیت داده ============
create table if not exists exam_ingestion_runs (
  id text primary key,
  pipeline_version text not null,
  mode text not null default 'load',
  status text not null default 'running' check (status in ('running','completed','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  input_counts jsonb not null default '{}'::jsonb,
  output_counts jsonb not null default '{}'::jsonb,
  errors jsonb not null default '[]'::jsonb
);

create table if not exists exam_ingestion_events (
  id text primary key,
  run_id text references exam_ingestion_runs(id) on delete cascade,
  stage text not null,
  level text not null default 'info' check (level in ('info','warn','error')),
  message text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists data_quality_issues (
  id text primary key,
  entity_type text not null,
  entity_id text,
  issue_code text not null,
  severity text not null default 'normal' check (severity in ('low','normal','high','critical')),
  status text not null default 'open' check (status in ('open','needs_review','resolved','rejected')),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idx_data_quality_issues_open on data_quality_issues(status, severity);

-- ============ جست‌وجوی ساختاریافته با فیلتر SQL (RPC برای API) ============
create or replace function search_exam_questions(
  p_query text default null,
  p_exam_year int default null,
  p_exam_level text default null,
  p_collection_id text default null,
  p_topic_id text default null,
  p_limit int default 20,
  p_offset int default 0
) returns table (
  id text,
  original_text text,
  options jsonb,
  verification_status text,
  answer_state text,
  exam_year int,
  exam_level text,
  booklet_code text,
  question_number int,
  collection_id text,
  primary_topic_id text,
  explanation_text text
) language sql stable as $$
  select q.id, q.original_text, q.options, q.verification_status, q.answer_state,
         a.exam_year, a.exam_level, a.booklet_control_code, a.question_number, a.collection_id,
         a.primary_lesson_id, q.explanation_text
  from canonical_questions q
  left join lateral (
    select qa.exam_year, qa.exam_level, qa.booklet_control_code, qa.question_number,
           qa.collection_id, qa.primary_lesson_id
    from question_appearances qa
    where qa.canonical_question_id = q.id
    order by qa.exam_year nulls last, qa.booklet_control_code nulls last, qa.question_number nulls last
    limit 1
  ) a on true
  where q.visibility_status = 'operational'
    and (p_query is null or btrim(p_query) = ''
      or to_tsvector('simple', q.original_text || ' ' || q.normalized_text) @@ plainto_tsquery('simple', p_query)
      or q.normalized_text ilike '%' || lower(p_query) || '%')
    and (p_exam_year is null or exists (
      select 1 from question_appearances f where f.canonical_question_id = q.id and f.exam_year = p_exam_year))
    and (p_exam_level is null or exists (
      select 1 from question_appearances f where f.canonical_question_id = q.id and f.exam_level = p_exam_level))
    and (p_collection_id is null or exists (
      select 1 from question_appearances f where f.canonical_question_id = q.id and f.collection_id = p_collection_id))
    and (p_topic_id is null or exists (
      select 1 from question_topics qt where qt.question_id = q.id and qt.topic_id = p_topic_id))
  order by q.id collate "C"
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

grant execute on function search_exam_questions(text, int, text, text, text, int, int) to authenticated, service_role;
