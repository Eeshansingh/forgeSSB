-- Fix A: database security.
-- 1. Row level security on baseline_responses and journey_days: each user reads and
--    writes only their own rows. Anonymous visitors get nothing.
-- 2. Scores on test_attempts are written only by the server. The browser can't insert
--    or update the score column, directly or through update_test_attempt. The AI
--    endpoint writes it through set_attempt_score, which checks a server-only key held
--    in Supabase Vault (secret name: score_writer_key).
-- 3. The anonymous-attempt claim flow (claim_anon_attempts) is unchanged.
-- 4. Leaderboard reads stay closed: users still read only their own attempts.
-- The key is not in this file. SCORE_WRITER_KEY (Vercel env) holds it; Vault holds only
-- its SHA-256 hex, created once out of band with
-- vault.create_secret(<sha256 hex of the key>, 'score_writer_key').

begin;

-- ── 1. baseline_responses and journey_days ───────────────────────────────────

alter table public.baseline_responses enable row level security;
alter table public.journey_days enable row level security;

revoke all on public.baseline_responses from anon;
revoke all on public.journey_days from anon;
revoke truncate, references, trigger on public.baseline_responses from authenticated;
revoke truncate, references, trigger on public.journey_days from authenticated;

create policy "Users manage own baseline responses"
  on public.baseline_responses for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users manage own journey days"
  on public.journey_days for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ── 2. test_attempts: no score writes from the browser ───────────────────────

-- The browser never updates rows directly; results go through update_test_attempt.
drop policy if exists "Anon attempts remain updatable" on public.test_attempts;
drop policy if exists "Users can update own attempts" on public.test_attempts;

-- Inserts: a new attempt has no score, and a signed-in user can only insert for themself.
drop policy if exists "Anon users can insert attempts" on public.test_attempts;
drop policy if exists "Authenticated users can insert attempts" on public.test_attempts;

create policy "Anon users can insert attempts"
  on public.test_attempts for insert to anon
  with check (auth.uid() is null and user_id is null and anonymous_id is not null and score is null);

create policy "Authenticated users can insert own attempts"
  on public.test_attempts for insert to authenticated
  with check (auth.uid() = user_id and score is null);

-- Column privileges back the policies up: the browser roles can insert every column
-- except score, and can't update or delete at all.
revoke insert, update, delete, truncate, references, trigger on public.test_attempts from anon, authenticated;
grant insert (id, user_id, anonymous_id, test_type, created_at, responses, analysis, word_count, email,
              display_name, cluster, difficulty_tier, session_id, weak_flag, ab_variant)
  on public.test_attempts to anon, authenticated;

-- Same signature as before, so a browser still running the old bundle keeps working,
-- but p_score is ignored: the score is the server's to write.
create or replace function public.update_test_attempt(
  p_id uuid,
  p_anonymous_id text,
  p_responses jsonb,
  p_analysis jsonb,
  p_word_count integer,
  p_score integer default null,
  p_display_name text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_rows integer;
begin
  update public.test_attempts
  set responses = p_responses,
      analysis = p_analysis,
      word_count = p_word_count,
      display_name = coalesce(p_display_name, display_name),
      user_id = coalesce(user_id, v_uid)
  where id = p_id
    and (
      (v_uid is not null and user_id = v_uid)
      or (user_id is null and anonymous_id is not null and anonymous_id = p_anonymous_id)
    );
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'attempt not found or not owned by caller';
  end if;
end;
$$;

-- The only way to write a score. Called by the AI endpoint (api/claude.ts) with the
-- caller's own session, so ownership is checked exactly as in update_test_attempt.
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
    and (
      (v_uid is not null and user_id = v_uid)
      or (user_id is null and anonymous_id is not null and anonymous_id = p_anonymous_id)
    );
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'attempt not found or not owned by caller';
  end if;
end;
$$;

revoke all on function public.set_attempt_score(text, uuid, text, integer) from public;
grant execute on function public.set_attempt_score(text, uuid, text, integer) to anon, authenticated;

commit;
