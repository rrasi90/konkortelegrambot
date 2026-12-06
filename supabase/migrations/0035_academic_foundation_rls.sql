-- 0035: Row Level Security for the academic foundation tables (0027).
--
-- 0027 created eight academic_* tables but never enabled RLS and never defined a
-- policy. In Supabase the public `anon` and `authenticated` roles receive broad
-- default grants on new public tables, so those tables were readable and writable
-- through PostgREST with the anon key. The taxonomy holds only curriculum
-- metadata, but it also carries question mappings and exam course assignments;
-- direct client writes there could silently change what the learning engine sees.
--
-- Access model: these tables are written and read only by the Cloudflare Worker,
-- which connects with the service_role key. service_role bypasses RLS, so enabling
-- RLS without a permissive policy closes the anon/authenticated path while leaving
-- the Worker untouched. No SELECT policy is added on purpose: there is no direct
-- client consumer, and the app reads this data through the Worker API.
--
-- Additive only: no table shape, column, index or row is changed.

alter table academic_tag_namespaces enable row level security;
alter table academic_tag_definitions enable row level security;
alter table academic_tag_assignments enable row level security;
alter table academic_knowledge_relations enable row level security;
alter table academic_question_mappings enable row level security;
alter table academic_unmapped_questions enable row level security;
alter table academic_lesson_topic_mappings enable row level security;
alter table academic_exam_course_assignments enable row level security;

-- Supabase grants table privileges to anon/authenticated by default. RLS alone is
-- already deny-by-default with no policy; revoking the grants removes the second
-- half of the exposure (a future policy mistake cannot silently re-open a table
-- that the role has no privilege on).
revoke all on table academic_tag_namespaces from anon, authenticated;
revoke all on table academic_tag_definitions from anon, authenticated;
revoke all on table academic_tag_assignments from anon, authenticated;
revoke all on table academic_knowledge_relations from anon, authenticated;
revoke all on table academic_question_mappings from anon, authenticated;
revoke all on table academic_unmapped_questions from anon, authenticated;
revoke all on table academic_lesson_topic_mappings from anon, authenticated;
revoke all on table academic_exam_course_assignments from anon, authenticated;

-- The Worker remains the only writer/reader of this layer.
grant select, insert, update, delete on table academic_tag_namespaces to service_role;
grant select, insert, update, delete on table academic_tag_definitions to service_role;
grant select, insert, update, delete on table academic_tag_assignments to service_role;
grant select, insert, update, delete on table academic_knowledge_relations to service_role;
grant select, insert, update, delete on table academic_question_mappings to service_role;
grant select, insert, update, delete on table academic_unmapped_questions to service_role;
grant select, insert, update, delete on table academic_lesson_topic_mappings to service_role;
grant select, insert, update, delete on table academic_exam_course_assignments to service_role;

comment on table academic_question_mappings is
  'Curriculum mapping read/written only by the Worker (service_role); RLS deny-by-default for anon/authenticated (0035).';
