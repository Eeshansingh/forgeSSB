-- Rollback for supabase/migrations/20261205010000_lock_down_scores_and_journey_tables.sql.
-- Restores the policies, grants, RLS state and update_test_attempt exactly as they were
-- in production on 2026-12-05 before Fix A. Kept here, outside migrations/, so it is
-- never applied by accident. It reopens the holes Fix A closed: apply only to undo a
-- broken deploy, then fix forward.
-- It leaves the Vault secret score_writer_key in place (harmless without the function).

begin;

-- ── baseline_responses and journey_days: RLS off, full grants ────────────────
drop policy if exists "Users manage own baseline responses" on public.baseline_responses;
drop policy if exists "Users manage own journey days" on public.journey_days;
alter table public.baseline_responses disable row level security;
alter table public.journey_days disable row level security;
grant select, insert, update, delete, truncate, references, trigger
  on public.baseline_responses, public.journey_days to anon, authenticated;

-- ── test_attempts: previous policies ─────────────────────────────────────────
drop policy if exists "Anon users can insert attempts" on public.test_attempts;
drop policy if exists "Authenticated users can insert own attempts" on public.test_attempts;

create policy "Anon attempts remain updatable" on public.test_attempts
  for update to public using (user_id is null);
create policy "Anon users can insert attempts" on public.test_attempts
  for insert to public with check ((auth.uid() is null) and (anonymous_id is not null));
create policy "Authenticated users can insert attempts" on public.test_attempts
  for insert to public with check (auth.uid() is not null);
create policy "Users can update own attempts" on public.test_attempts
  for update to public using (auth.uid() = user_id);

-- Column grants go first so only the table-level grants remain, as before.
revoke insert (id, user_id, anonymous_id, test_type, created_at, responses, analysis, word_count, email,
               display_name, cluster, difficulty_tier, session_id, weak_flag, ab_variant)
  on public.test_attempts from anon, authenticated;
grant select, insert, update, delete, truncate, references, trigger
  on public.test_attempts to anon, authenticated;

-- ── functions ────────────────────────────────────────────────────────────────
drop function if exists public.set_attempt_score(text, uuid, text, integer);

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
set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
  v_rows integer;
begin
  update test_attempts
  set responses = p_responses,
      analysis = p_analysis,
      word_count = p_word_count,
      score = coalesce(p_score, score),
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
$function$;

commit;
