-- 0034: least-privilege EXECUTE on SECURITY DEFINER functions.
--
-- In PostgreSQL a new function is granted EXECUTE to PUBLIC by default. Two
-- SECURITY DEFINER functions were created without the explicit REVOKE/GRANT pair that
-- every other secure RPC in this schema has:
--
--   public.submit_learning_answer_secure(text, text, int, text, boolean, text, numeric, ...)
--   public.admin_has_permission(uuid, text)
--
-- Consequence: `anon` (the public PostgREST role) could call both over /rpc/. They do
-- not hand out answer keys, but they widen the attack surface and `admin_has_permission`
-- accepts an arbitrary admin user id, so the public role could probe role assignments.
--
-- This migration closes both gaps. It is additive: no function body, signature or table
-- changes, and no data is touched. It only narrows who may execute the function.
--
-- Both functions also get an explicit search_path. `submit_learning_answer_secure`
-- already referenced unqualified tables inside a SECURITY DEFINER body without one.

alter function public.admin_has_permission(uuid, text) set search_path = public;
alter function public.submit_learning_answer_secure(
  text, text, int, text, boolean, text, numeric, numeric, numeric, int
) set search_path = public;

-- admin_has_permission is called by the Worker with the service_role key only.
revoke all on function public.admin_has_permission(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_has_permission(uuid, text) to service_role;

-- submit_learning_answer_secure reads auth.uid(); it is meant for the signed-in learner
-- (or the Worker acting as service_role). Anonymous callers have no identity and must be
-- rejected before they reach the function at all.
revoke all on function public.submit_learning_answer_secure(
  text, text, int, text, boolean, text, numeric, numeric, numeric, int
) from public, anon;
grant execute on function public.submit_learning_answer_secure(
  text, text, int, text, boolean, text, numeric, numeric, numeric, int
) to authenticated, service_role;
