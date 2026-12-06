-- 0033: atomic answer submission for the client-side question bank.
--
-- Problem (AER-P0-01): POST /api/practice/answer consumed the attempt ticket in one
-- HTTP round-trip and inserted the answer event in a second one. A crash, timeout or
-- network failure between the two left the attempt consumed with NO recorded answer —
-- the ticket could never be reused and the learner's answer was lost forever.
--
-- Fix: one SECURITY DEFINER function that (a) returns an existing answer as a replay,
-- (b) locks the ticket row with SELECT ... FOR UPDATE, (c) inserts the answer event,
-- and (d) marks the ticket consumed — all inside a single transaction. Either both
-- effects commit or neither does.
--
-- The correct-option comparison is still done by the Worker from the server-only key
-- registry (apps/worker/src/data/client-bank-keys.server.ts); this function receives
-- only the boolean result, never a key. Answer keys therefore never travel to the DB
-- client or the browser.
--
-- Additive + backward compatible: no table/column is dropped and the existing
-- submit_answer_secure / consume path is untouched.

create or replace function submit_practice_answer_secure(
  p_user_id uuid,
  p_attempt_id text,
  p_question_id text,
  p_selected_option int,
  p_is_correct boolean,
  p_ripple_report jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ticket record;
  v_existing record;
begin
  -- Idempotency: an attempt that is already recorded replays, it never adds a row.
  select ae.id, ae.question_id, ae.is_correct, ae.selected_option
    into v_existing
  from answer_events ae
  where ae.user_id = p_user_id and ae.attempt_id = p_attempt_id
  limit 1;

  if v_existing.id is not null then
    if v_existing.question_id <> p_question_id then
      raise exception 'Attempt ID already registered for a different question'
        using errcode = '45002';
    end if;
    -- A different answer for an already-recorded attempt is rejected, not replayed.
    if v_existing.selected_option <> p_selected_option then
      raise exception 'Attempt already answered with a different option'
        using errcode = '45009';
    end if;
    return jsonb_build_object('replay', true, 'wasCorrect', v_existing.is_correct);
  end if;

  if p_selected_option is null or p_selected_option < 0 then
    raise exception 'Selected option is invalid' using errcode = '45008';
  end if;

  -- Lock the ticket row: concurrent submits for the same attempt serialise here.
  select t.* into v_ticket
  from attempt_tickets t
  where t.attempt_id = p_attempt_id
  for update;

  if v_ticket.attempt_id is null then
    raise exception 'Attempt ticket not found' using errcode = '45007';
  end if;
  if v_ticket.user_id <> p_user_id then
    raise exception 'Attempt ticket belongs to another user' using errcode = '45003';
  end if;
  if v_ticket.question_id <> p_question_id then
    raise exception 'Attempt ticket question mismatch' using errcode = '45004';
  end if;
  if v_ticket.consumed_at is not null then
    raise exception 'Attempt ticket already consumed' using errcode = '45005';
  end if;
  if v_ticket.expires_at < now() then
    raise exception 'Attempt ticket expired' using errcode = '45006';
  end if;

  insert into answer_events (
    user_id, question_id, selected_option, is_correct, attempt_id, attempt_type,
    answered_at, ripple_report, item_version, started_at, completed_at
  ) values (
    p_user_id, p_question_id, p_selected_option, coalesce(p_is_correct, false),
    p_attempt_id, v_ticket.attempt_type, now(), p_ripple_report,
    coalesce(v_ticket.item_version, '1.0'), now(), now()
  );

  update attempt_tickets
     set consumed_at = now()
   where attempt_id = p_attempt_id and consumed_at is null;

  return jsonb_build_object('replay', false, 'wasCorrect', coalesce(p_is_correct, false));
end;
$$;

revoke all on function submit_practice_answer_secure(uuid, text, text, integer, boolean, jsonb)
  from public, anon, authenticated;
grant execute on function submit_practice_answer_secure(uuid, text, text, integer, boolean, jsonb)
  to service_role;

-- Guarantee "at most one answer event per (user, attempt)" at the storage layer.
-- Guarded: if legacy duplicates already exist the index is skipped with a notice
-- instead of failing the migration or deleting data. Duplicates are surfaced by
-- scripts/audit/reconcile.mjs and must be adjudicated by a human.
do $$
begin
  if exists (
    select 1
    from answer_events
    group by user_id, attempt_id
    having count(*) > 1
  ) then
    raise notice 'submit_practice_answer_secure: duplicate (user_id, attempt_id) rows exist; unique index skipped — see docs/audit/OPEN_BLOCKERS.md';
  else
    create unique index if not exists answer_events_user_attempt_unique
      on answer_events (user_id, attempt_id);
  end if;
end
$$;

-- Worker-side retry/repair can find committed answers that still need projections.
create index if not exists answer_events_attempt_lookup
  on answer_events (attempt_id);
