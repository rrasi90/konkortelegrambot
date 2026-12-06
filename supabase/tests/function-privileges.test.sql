-- Function privilege boundary (AER-P1-05).
--
-- PostgreSQL grants EXECUTE on a new function to PUBLIC unless it is revoked. These
-- assertions pin the least-privilege contract for every SECURITY DEFINER RPC so a new
-- migration cannot silently re-open a function to anon.
--
-- Runs under psql (supabase/tests/run.sh) and under PGlite (scripts/db/db-test-embedded.mjs).
\set ON_ERROR_STOP on

do $$
declare
  v_sig text;
begin
  -- admin_has_permission: service_role only.
  if has_function_privilege('anon', 'public.admin_has_permission(uuid, text)', 'EXECUTE') then
    raise exception 'admin_has_permission must not be executable by anon';
  end if;
  if has_function_privilege('authenticated', 'public.admin_has_permission(uuid, text)', 'EXECUTE') then
    raise exception 'admin_has_permission must not be executable by authenticated';
  end if;
  if not has_function_privilege('service_role', 'public.admin_has_permission(uuid, text)', 'EXECUTE') then
    raise exception 'admin_has_permission must be executable by service_role';
  end if;

  -- submit_learning_answer_secure: signed-in learner + service_role, never anon.
  v_sig := 'public.submit_learning_answer_secure(text, text, integer, text, boolean, text, numeric, numeric, numeric, integer)';
  if has_function_privilege('anon', v_sig, 'EXECUTE') then
    raise exception 'submit_learning_answer_secure must not be executable by anon';
  end if;
  if not has_function_privilege('authenticated', v_sig, 'EXECUTE') then
    raise exception 'submit_learning_answer_secure must be executable by authenticated';
  end if;
  if not has_function_privilege('service_role', v_sig, 'EXECUTE') then
    raise exception 'submit_learning_answer_secure must be executable by service_role';
  end if;

  -- submit_practice_answer_secure (migration 0033): service_role only.
  v_sig := 'public.submit_practice_answer_secure(uuid, text, text, integer, boolean, jsonb)';
  if has_function_privilege('anon', v_sig, 'EXECUTE') then
    raise exception 'submit_practice_answer_secure must not be executable by anon';
  end if;
  if has_function_privilege('authenticated', v_sig, 'EXECUTE') then
    raise exception 'submit_practice_answer_secure must not be executable by authenticated';
  end if;
  if not has_function_privilege('service_role', v_sig, 'EXECUTE') then
    raise exception 'submit_practice_answer_secure must be executable by service_role';
  end if;

  -- submit_answer_secure (migrations 0010/0014): service_role only.
  v_sig := 'public.submit_answer_secure(uuid, text, text, integer, jsonb, jsonb, jsonb, jsonb)';
  if has_function_privilege('anon', v_sig, 'EXECUTE') then
    raise exception 'submit_answer_secure must not be executable by anon';
  end if;
  if has_function_privilege('authenticated', v_sig, 'EXECUTE') then
    raise exception 'submit_answer_secure must not be executable by authenticated';
  end if;

  -- SECURITY DEFINER functions must pin search_path.
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.prosecdef
      and p.proname in ('admin_has_permission', 'submit_learning_answer_secure')
      and not exists (
        select 1 from unnest(coalesce(p.proconfig, array[]::text[])) cfg
        where cfg like 'search_path=%'
      )
  ) then
    raise exception 'SECURITY DEFINER function without an explicit search_path';
  end if;
end
$$;
