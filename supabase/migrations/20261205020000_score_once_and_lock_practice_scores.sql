-- Follows Fix A (20261205010000):
-- 1. set_attempt_score writes a score only once. A user can no longer re-score an
--    attempt by sending better answers to the AI endpoint after the first scoring.
-- 2. sessions.practice_scores (the Journey baseline OLQ scores) is written only by the
--    server, through set_session_practice_scores, with the same Vault-checked key, and
--    also only once. The browser keeps every other write it had on its own sessions.
--    Anonymous visitors get no access to sessions (they never had a session row).

begin;

-- ── 1. test_attempts: score only once ────────────────────────────────────────

create or replace function public.set_attempt_score(
  p_server_key text,
  p_id uuid,
  p_anonymous_id text,
  p_score integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_rows integer;
begin
  select decrypted_secret into v_key
  from vault.decrypted_secrets
  where name = 'score_writer_key'
  limit 1;
  -- Vault holds the SHA-256 hex of the key, never the key itself.
  if v_key is null or p_server_key is null
     or encode(pg_catalog.sha256(pg_catalog.convert_to(p_server_key, 'UTF8')), 'hex') <> v_key then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_score is null or p_score < 0 or p_score > 100 then
    raise exception 'score out of range' using errcode = '22003';
  end if;
  update public.test_attempts
  set score = p_score
  where id = p_id
    and score is null
    and (
      (v_uid is not null and user_id = v_uid)
      or (user_id is null and anonymous_id is not null and anonymous_id = p_anonymous_id)
    );
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'attempt not found, not owned by caller, or already scored';
  end if;
end;
$$;

-- ── 2. sessions.practice_scores: server only ─────────────────────────────────

revoke all on public.sessions from anon;
revoke insert, update, delete, truncate, references, trigger on public.sessions from authenticated;
grant insert (id, user_id, session_number, cluster, olq_focus, status, ai_observation, completed_at,
              created_at, session_type, session_note, pattern_remark)
  on public.sessions to authenticated;
-- Every column but practice_scores: createSession's upsert rewrites the row's own keys on
-- conflict. RLS (USING auth.uid() = user_id, which also checks the new row) keeps rows
-- from moving to another user.
grant update (id, user_id, session_number, cluster, olq_focus, status, ai_observation, completed_at,
              created_at, session_type, session_note, pattern_remark)
  on public.sessions to authenticated;

-- Called by the AI endpoint (api/claude.ts) with the candidate's own session.
create or replace function public.set_session_practice_scores(
  p_server_key text,
  p_session_number integer,
  p_scores jsonb
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_key text;
  v_rows integer;
begin
  select decrypted_secret into v_key
  from vault.decrypted_secrets
  where name = 'score_writer_key'
  limit 1;
  if v_key is null or p_server_key is null
     or encode(pg_catalog.sha256(pg_catalog.convert_to(p_server_key, 'UTF8')), 'hex') <> v_key then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v_uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_scores is null or pg_catalog.jsonb_typeof(p_scores) <> 'object' then
    raise exception 'scores must be an object' using errcode = '22023';
  end if;
  update public.sessions
  set practice_scores = p_scores
  where user_id = v_uid
    and session_number = p_session_number
    and practice_scores is null;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'session not found, not owned by caller, or already scored';
  end if;
end;
$$;

revoke all on function public.set_session_practice_scores(text, integer, jsonb) from public;
grant execute on function public.set_session_practice_scores(text, integer, jsonb) to authenticated;

commit;
