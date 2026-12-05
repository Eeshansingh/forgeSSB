-- Baseline: the public schema, row level security, policies, functions, triggers,
-- indexes and grants of the ForgeSSB production database as of 2026-12-05,
-- exported from the live catalog before the security fix that follows it.
-- It documents what production looks like. Every statement is idempotent or guarded,
-- so running it against production changes nothing. It exists as a backup and so a
-- fresh database can be rebuilt; do not edit it, add a new migration instead.

-- ── Tables ───────────────────────────────────────────────────────────────────

create table if not exists public.profiles (
  id uuid not null,
  email text,
  name text,
  avatar_url text,
  created_at timestamp with time zone default now(),
  is_admin boolean default false,
  plan_type text,
  is_paid boolean generated always as (plan_type IS NOT NULL) stored,
  exam text,
  ssb_history text,
  board_date date,
  baseline_score integer,
  current_day integer default 1,
  streak integer default 0,
  last_completed_day_at timestamp with time zone,
  journey_started_at timestamp with time zone,
  constraint plan_type_check CHECK ((plan_type = ANY (ARRAY['one_time'::text, 'individual'::text, 'institute'::text, 'admin'::text]))),
  constraint profiles_exam_check CHECK ((exam = ANY (ARRAY['NDA'::text, 'CDS'::text, 'AFCAT'::text, 'TA'::text]))),
  constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id),
  constraint profiles_pkey PRIMARY KEY (id),
  constraint profiles_ssb_history_check CHECK ((ssb_history = ANY (ARRAY['first'::text, 'screened_out'::text, 'conference_out'::text, 'recommended'::text])))
);

create table if not exists public.baseline_responses (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  question_index integer not null,
  answer_index integer not null,
  created_at timestamp with time zone default now(),
  constraint baseline_responses_pkey PRIMARY KEY (id),
  constraint baseline_responses_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.insight_cards (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  olq_name text not null,
  priority_tier text not null,
  occurrence_count integer default 1 not null,
  title text not null,
  synthesis_summary text not null,
  practice_plan_text text not null,
  practice_plan_olq text not null,
  generated_at_session integer not null,
  is_current boolean default true not null,
  created_at timestamp with time zone default now() not null,
  constraint insight_cards_pkey PRIMARY KEY (id),
  constraint insight_cards_priority_tier_check CHECK ((priority_tier = ANY (ARRAY['highest_priority'::text, 'quick_win'::text, 'keep_building'::text]))),
  constraint insight_cards_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.session_responses (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  session_number integer not null,
  item_index integer not null,
  item_type text not null,
  stimulus text not null,
  response_text text default ''::text not null,
  shown_at timestamp with time zone not null,
  submitted_at timestamp with time zone,
  time_limit_seconds integer not null,
  created_at timestamp with time zone default now() not null,
  constraint session_responses_item_index_check CHECK ((item_index >= 0)),
  constraint session_responses_item_type_check CHECK ((item_type = ANY (ARRAY['wat_word'::text, 'srt_situation'::text, 'reflection'::text]))),
  constraint session_responses_pkey PRIMARY KEY (id),
  constraint session_responses_session_number_check CHECK (((session_number >= 1) AND (session_number <= 30))),
  constraint session_responses_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint session_responses_user_id_session_number_item_index_key UNIQUE (user_id, session_number, item_index)
);

create table if not exists public.insight_card_quotes (
  id uuid default gen_random_uuid() not null,
  insight_card_id uuid not null,
  session_response_id uuid,
  source_label text not null,
  quote_text text not null,
  reads_as text not null,
  rewrite_text text not null,
  sort_order integer default 0 not null,
  constraint insight_card_quotes_insight_card_id_fkey FOREIGN KEY (insight_card_id) REFERENCES insight_cards(id) ON DELETE CASCADE,
  constraint insight_card_quotes_pkey PRIMARY KEY (id),
  constraint insight_card_quotes_session_response_id_fkey FOREIGN KEY (session_response_id) REFERENCES session_responses(id) ON DELETE SET NULL
);

create table if not exists public.journey_days (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  day_number integer not null,
  olq_focus text,
  drill_score integer,
  reflection_text text,
  completed_at timestamp with time zone default now(),
  constraint journey_days_pkey PRIMARY KEY (id),
  constraint journey_days_user_id_day_number_key UNIQUE (user_id, day_number),
  constraint journey_days_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.journey_profiles (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  exam_type text not null,
  attempt_number integer not null,
  failure_reason text,
  board_date date,
  created_at timestamp with time zone default now(),
  cumulative_patterns jsonb,
  overall_pattern_synthesis text,
  insights_generated_at_session integer,
  insights_generated_at timestamp with time zone,
  constraint journey_profiles_attempt_number_check CHECK ((attempt_number >= 1)),
  constraint journey_profiles_exam_type_check CHECK ((exam_type = ANY (ARRAY['nda'::text, 'cds'::text, 'afcat'::text, 'ta'::text]))),
  constraint journey_profiles_failure_reason_check CHECK ((failure_reason = ANY (ARRAY['psych'::text, 'gto'::text, 'interview'::text, 'dont_know'::text, 'everywhere'::text]))),
  constraint journey_profiles_pkey PRIMARY KEY (id),
  constraint journey_profiles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint journey_profiles_user_id_key UNIQUE (user_id)
);

create table if not exists public.purchases (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  plan text not null,
  amount_paise integer not null,
  status text default 'pending'::text not null,
  razorpay_order_id text,
  razorpay_payment_id text,
  created_at timestamp with time zone default now() not null,
  constraint purchases_pkey PRIMARY KEY (id),
  constraint purchases_plan_check CHECK ((plan = ANY (ARRAY['practice'::text, 'journey'::text]))),
  constraint purchases_razorpay_order_id_key UNIQUE (razorpay_order_id),
  constraint purchases_razorpay_payment_id_key UNIQUE (razorpay_payment_id),
  constraint purchases_status_check CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text]))),
  constraint purchases_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.reflections (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  session_number integer not null,
  prompt text not null,
  response text not null,
  word_count integer default 0 not null,
  created_at timestamp with time zone default now(),
  constraint reflections_pkey PRIMARY KEY (id),
  constraint reflections_session_number_check CHECK (((session_number >= 1) AND (session_number <= 30))),
  constraint reflections_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint reflections_user_id_session_number_key UNIQUE (user_id, session_number)
);

create table if not exists public.sessions (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  session_number integer not null,
  cluster text not null,
  olq_focus text not null,
  status text default 'not_started'::text not null,
  practice_scores jsonb,
  ai_observation text,
  completed_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  session_type text default 'olq_drill'::text not null,
  session_note text,
  pattern_remark text,
  constraint sessions_cluster_check CHECK ((cluster = ANY (ARRAY['mirror'::text, 'drive'::text, 'mind'::text, 'others'::text, 'integration'::text]))),
  constraint sessions_pkey PRIMARY KEY (id),
  constraint sessions_session_number_check CHECK (((session_number >= 1) AND (session_number <= 30))),
  constraint sessions_status_check CHECK ((status = ANY (ARRAY['not_started'::text, 'insight_complete'::text, 'practice_complete'::text, 'reflection_complete'::text, 'complete'::text]))),
  constraint sessions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint sessions_user_id_session_number_key UNIQUE (user_id, session_number)
);

create table if not exists public.ssb_outcomes (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  board_date date,
  outcome text not null,
  failure_reason text,
  created_at timestamp with time zone default now(),
  constraint ssb_outcomes_failure_reason_check CHECK ((failure_reason = ANY (ARRAY['psych'::text, 'gto'::text, 'interview'::text, 'dont_know'::text, 'everywhere'::text]))),
  constraint ssb_outcomes_outcome_check CHECK ((outcome = ANY (ARRAY['recommended'::text, 'not_recommended'::text, 'pending'::text]))),
  constraint ssb_outcomes_pkey PRIMARY KEY (id),
  constraint ssb_outcomes_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.test_attempts (
  id uuid default gen_random_uuid() not null,
  user_id uuid,
  anonymous_id text,
  test_type text not null,
  created_at timestamp with time zone default now(),
  responses jsonb,
  analysis jsonb,
  word_count integer,
  email text,
  score integer,
  display_name text,
  cluster text,
  difficulty_tier integer,
  session_id uuid,
  weak_flag boolean default false,
  ab_variant text,
  constraint test_attempts_ab_variant_check CHECK ((ab_variant = ANY (ARRAY['a'::text, 'b'::text, 'c'::text]))),
  constraint test_attempts_difficulty_tier_check CHECK (((difficulty_tier >= 1) AND (difficulty_tier <= 4))),
  constraint test_attempts_pkey PRIMARY KEY (id),
  constraint test_attempts_session_id_fkey FOREIGN KEY (session_id) REFERENCES sessions(id),
  constraint test_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE
);

create table if not exists public.transfer_checkins (
  id uuid default gen_random_uuid() not null,
  user_id uuid not null,
  session_number integer not null,
  answers jsonb not null,
  ai_feedback text,
  created_at timestamp with time zone default now(),
  constraint transfer_checkins_pkey PRIMARY KEY (id),
  constraint transfer_checkins_session_number_check CHECK ((session_number = ANY (ARRAY[10, 25]))),
  constraint transfer_checkins_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint transfer_checkins_user_id_session_number_key UNIQUE (user_id, session_number)
);

create table if not exists public.waitlist (
  id uuid default gen_random_uuid() not null,
  user_id uuid,
  email text,
  created_at timestamp with time zone default now(),
  source text,
  constraint waitlist_pkey PRIMARY KEY (id),
  constraint waitlist_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);

-- ── Row level security, as it stood (two tables had it off) ──────────────────

alter table public.baseline_responses disable row level security;
alter table public.insight_card_quotes enable row level security;
alter table public.insight_cards enable row level security;
alter table public.journey_days disable row level security;
alter table public.journey_profiles enable row level security;
alter table public.profiles enable row level security;
alter table public.purchases enable row level security;
alter table public.reflections enable row level security;
alter table public.session_responses enable row level security;
alter table public.sessions enable row level security;
alter table public.ssb_outcomes enable row level security;
alter table public.test_attempts enable row level security;
alter table public.transfer_checkins enable row level security;
alter table public.waitlist enable row level security;

-- ── Policies (create only if missing) ────────────────────────────────────────

do $baseline$
declare
  p record;
begin
  for p in
    select * from (values
      ('insight_card_quotes', 'Service role can manage insight card quotes', $q$create policy "Service role can manage insight card quotes" on public.insight_card_quotes for all to public using ((auth.role() = 'service_role'::text))$q$),
      ('insight_card_quotes', 'Users can view own insight card quotes', $q$create policy "Users can view own insight card quotes" on public.insight_card_quotes for select to public using ((EXISTS ( SELECT 1 FROM insight_cards ic WHERE ((ic.id = insight_card_quotes.insight_card_id) AND (ic.user_id = auth.uid())))))$q$),
      ('insight_cards', 'Service role can manage insight cards', $q$create policy "Service role can manage insight cards" on public.insight_cards for all to public using ((auth.role() = 'service_role'::text))$q$),
      ('insight_cards', 'Users can view own insight cards', $q$create policy "Users can view own insight cards" on public.insight_cards for select to public using ((auth.uid() = user_id))$q$),
      ('journey_profiles', 'Users can insert own journey profile', $q$create policy "Users can insert own journey profile" on public.journey_profiles for insert to public with check ((auth.uid() = user_id))$q$),
      ('journey_profiles', 'Users can view own journey profile', $q$create policy "Users can view own journey profile" on public.journey_profiles for select to public using ((auth.uid() = user_id))$q$),
      ('journey_profiles', 'Users can update own journey profile', $q$create policy "Users can update own journey profile" on public.journey_profiles for update to public using ((auth.uid() = user_id))$q$),
      ('profiles', 'Users can view own profile', $q$create policy "Users can view own profile" on public.profiles for select to public using ((auth.uid() = id))$q$),
      ('profiles', 'Users can insert own profile', $q$create policy "Users can insert own profile" on public.profiles for insert to public with check ((auth.uid() = id))$q$),
      ('profiles', 'Users can read own profile', $q$create policy "Users can read own profile" on public.profiles for select to public using ((auth.uid() = id))$q$),
      ('profiles', 'Users can update own profile', $q$create policy "Users can update own profile" on public.profiles for update to public using ((auth.uid() = id))$q$),
      ('purchases', 'Users can read own purchases', $q$create policy "Users can read own purchases" on public.purchases for select to public using ((auth.uid() = user_id))$q$),
      ('purchases', 'Service role can manage purchases', $q$create policy "Service role can manage purchases" on public.purchases for all to public using ((auth.role() = 'service_role'::text))$q$),
      ('reflections', 'Users can insert own reflections', $q$create policy "Users can insert own reflections" on public.reflections for insert to public with check ((auth.uid() = user_id))$q$),
      ('reflections', 'Users can view own reflections', $q$create policy "Users can view own reflections" on public.reflections for select to public using ((auth.uid() = user_id))$q$),
      ('reflections', 'Users can update own reflections', $q$create policy "Users can update own reflections" on public.reflections for update to public using ((auth.uid() = user_id))$q$),
      ('session_responses', 'Users can insert own session responses', $q$create policy "Users can insert own session responses" on public.session_responses for insert to public with check ((auth.uid() = user_id))$q$),
      ('session_responses', 'Users can view own session responses', $q$create policy "Users can view own session responses" on public.session_responses for select to public using ((auth.uid() = user_id))$q$),
      ('sessions', 'Users can view own sessions', $q$create policy "Users can view own sessions" on public.sessions for select to public using ((auth.uid() = user_id))$q$),
      ('sessions', 'Users can insert own sessions', $q$create policy "Users can insert own sessions" on public.sessions for insert to public with check ((auth.uid() = user_id))$q$),
      ('sessions', 'Users can update own sessions', $q$create policy "Users can update own sessions" on public.sessions for update to public using ((auth.uid() = user_id))$q$),
      ('ssb_outcomes', 'Users can view own ssb outcomes', $q$create policy "Users can view own ssb outcomes" on public.ssb_outcomes for select to public using ((auth.uid() = user_id))$q$),
      ('ssb_outcomes', 'Users can insert own ssb outcomes', $q$create policy "Users can insert own ssb outcomes" on public.ssb_outcomes for insert to public with check ((auth.uid() = user_id))$q$),
      ('test_attempts', 'Anon attempts remain updatable', $q$create policy "Anon attempts remain updatable" on public.test_attempts for update to public using ((user_id IS NULL))$q$),
      ('test_attempts', 'Anon users can insert attempts', $q$create policy "Anon users can insert attempts" on public.test_attempts for insert to public with check (((auth.uid() IS NULL) AND (anonymous_id IS NOT NULL)))$q$),
      ('test_attempts', 'Authenticated users can insert attempts', $q$create policy "Authenticated users can insert attempts" on public.test_attempts for insert to public with check ((auth.uid() IS NOT NULL))$q$),
      ('test_attempts', 'Users can update own attempts', $q$create policy "Users can update own attempts" on public.test_attempts for update to public using ((auth.uid() = user_id))$q$),
      ('test_attempts', 'Users can view own attempts', $q$create policy "Users can view own attempts" on public.test_attempts for select to public using ((auth.uid() = user_id))$q$),
      ('transfer_checkins', 'Users can insert own transfer checkins', $q$create policy "Users can insert own transfer checkins" on public.transfer_checkins for insert to public with check ((auth.uid() = user_id))$q$),
      ('transfer_checkins', 'Users can view own transfer checkins', $q$create policy "Users can view own transfer checkins" on public.transfer_checkins for select to public using ((auth.uid() = user_id))$q$),
      ('waitlist', 'Users can insert own waitlist entry', $q$create policy "Users can insert own waitlist entry" on public.waitlist for insert to public with check ((auth.uid() = user_id))$q$)
    ) v(tbl, name, ddl)
  loop
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = p.tbl and policyname = p.name) then
      execute p.ddl;
    end if;
  end loop;
end
$baseline$;

-- ── Functions ────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION public.claim_anon_attempts(p_anonymous_id text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_rows integer;
begin
  if v_uid is null or p_anonymous_id is null or p_anonymous_id = '' then
    return 0;
  end if;
  update test_attempts
  set user_id = v_uid
  where anonymous_id = p_anonymous_id and user_id is null;
  get diagnostics v_rows = row_count;
  return v_rows;
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_user_rank(p_user_id uuid)
 RETURNS TABLE(rank bigint, total bigint)
 LANGUAGE sql
 STABLE SECURITY DEFINER
AS $function$
  with counts as (
    select user_id,
           count(*) filter (where status = 'complete') as complete_count
    from sessions
    group by user_id
  ),
  ranked as (
    select user_id,
           rank() over (order by complete_count desc) as r,
           count(*) over () as total
    from counts
  )
  select r, total from ranked where user_id = p_user_id
  union all
  select null::bigint, count(*)::bigint from counts
  where not exists (select 1 from ranked where user_id = p_user_id)
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  INSERT INTO public.profiles (id, email, name, avatar_url, created_at)
  VALUES (
    NEW.id,
    NEW.email,
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'avatar_url',
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    name = EXCLUDED.name,
    avatar_url = EXCLUDED.avatar_url;
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_test_attempt(p_id uuid, p_anonymous_id text, p_responses jsonb, p_analysis jsonb, p_word_count integer, p_score integer DEFAULT NULL::integer, p_display_name text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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

-- Function grants as they stood.
revoke all on function public.update_test_attempt(uuid, text, jsonb, jsonb, integer, integer, text) from public;
revoke all on function public.claim_anon_attempts(text) from public;
grant execute on function public.update_test_attempt(uuid, text, jsonb, jsonb, integer, integer, text) to anon, authenticated;
grant execute on function public.claim_anon_attempts(text) to authenticated;

-- ── Trigger on new sign-ups ──────────────────────────────────────────────────

do $baseline$
begin
  if not exists (select 1 from pg_trigger where tgname = 'on_auth_user_created') then
    create trigger on_auth_user_created after insert on auth.users
      for each row execute function public.handle_new_user();
  end if;
end
$baseline$;

-- ── Indexes ──────────────────────────────────────────────────────────────────

create index if not exists insight_card_quotes_card_idx on public.insight_card_quotes using btree (insight_card_id);
create index if not exists insight_cards_user_current_idx on public.insight_cards using btree (user_id, is_current) where (is_current = true);
create index if not exists purchases_user_status_idx on public.purchases using btree (user_id, plan) where (status = 'active'::text);
create index if not exists session_responses_user_session_idx on public.session_responses using btree (user_id, session_number);

-- ── Table grants as they stood (Supabase defaults: full access, RLS decides) ─

grant select, insert, update, delete, truncate, references, trigger on all tables in schema public to anon, authenticated, service_role;
