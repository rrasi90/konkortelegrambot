-- 0037: اصلاح معناشناسی جست‌وجوی canonical، حذف نشت پاسخ/توضیح از RPC عمومی،
-- آرشیو تراکنشی ردیف‌های stale پایپ‌لاین، و بستن دسترسی مستقیم anon/authenticated.
-- مهاجرت‌های قبلی بازنویسی نمی‌شوند.

-- ============ آرشیو ردیف‌های stale پایپ‌لاین (بازیابی‌پذیر) ============
create table if not exists exam_content_stale_archive (
  run_id text not null references exam_ingestion_runs(id) on delete cascade,
  table_name text not null,
  row_key text not null,
  row_data jsonb not null,
  archived_at timestamptz not null default now(),
  primary key (run_id, table_name, row_key)
);
create index if not exists idx_exam_content_stale_archive_table on exam_content_stale_archive(table_name, archived_at desc);

-- ============ جست‌وجو با appearance هم‌فیلتر و بدون افشای توضیح ============
drop function if exists search_exam_questions(text, int, text, text, text, int, int);

create function search_exam_questions(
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
  primary_topic_id text
) language sql stable as $$
  select q.id, q.original_text, q.options, q.verification_status, q.answer_state,
         a.exam_year, a.exam_level, a.booklet_control_code, a.question_number, a.collection_id,
         a.primary_lesson_id
  from canonical_questions q
  left join lateral (
    select qa.canonical_question_id, qa.exam_year, qa.exam_level, qa.booklet_control_code,
           qa.question_number, qa.collection_id, qa.primary_lesson_id
    from question_appearances qa
    where qa.canonical_question_id = q.id
      and (p_exam_year is null or qa.exam_year = p_exam_year)
      and (p_exam_level is null or qa.exam_level = p_exam_level)
      and (p_collection_id is null or qa.collection_id = p_collection_id)
    order by qa.exam_year nulls last, qa.exam_set_code nulls last,
             qa.booklet_control_code nulls last, qa.question_number nulls last, qa.id
    limit 1
  ) a on true
  where q.visibility_status = 'operational'
    and q.rights_status in ('owner_attested_permission', 'original_ael')
    and q.verification_status in ('verified', 'provisional')
    and (p_query is null or btrim(p_query) = ''
      or to_tsvector('simple', q.original_text || ' ' || q.normalized_text)
         @@ plainto_tsquery('simple', left(btrim(p_query), 200))
      or q.normalized_text ilike '%' || lower(left(btrim(p_query), 200)) || '%')
    and (p_exam_year is null or a.canonical_question_id is not null)
    and (p_exam_level is null or a.canonical_question_id is not null)
    and (p_collection_id is null or a.canonical_question_id is not null)
    and (p_topic_id is null or exists (
      select 1 from question_topics qt where qt.question_id = q.id and qt.topic_id = p_topic_id))
  order by q.id collate "C"
  limit least(greatest(coalesce(p_limit, 20), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create index if not exists idx_question_appearances_search_scope
  on question_appearances (canonical_question_id, exam_year, exam_level, collection_id);

-- ============ حداقل دسترسی: بدون policy عمومی؛ Worker با service_role ============
do $$
declare
  t text;
  tables text[] := array[
    'exam_families','exam_cycles','exam_collections','exam_collection_cycles',
    'exam_collection_subjects','exam_fields','exam_collection_bundles',
    'exam_collection_combinations','exam_collection_combination_bundles',
    'exam_coefficient_profiles','logical_sources','source_assets','source_asset_aliases',
    'source_evidence','topics','canonical_questions','question_appearances',
    'answer_keys','explanations','question_topics','flashcards','flashcard_topics',
    'data_quality_issues','exam_ingestion_runs','exam_ingestion_events',
    'exam_content_stale_archive'
  ];
begin
  foreach t in array tables loop
    execute format('alter table %I enable row level security', t);
    if exists (select 1 from pg_roles where rolname = 'anon') then
      execute format('revoke all on table %I from anon', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then
      execute format('revoke all on table %I from authenticated', t);
    end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then
      execute format('grant all on table %I to service_role', t);
    end if;
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke execute on function search_exam_questions(text, int, text, text, text, int, int) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke execute on function search_exam_questions(text, int, text, text, text, int, int) from authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function search_exam_questions(text, int, text, text, text, int, int) to service_role';
  end if;
end $$;
