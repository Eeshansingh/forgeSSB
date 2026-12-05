// Tests the Fix A migration on PGlite (in-process Postgres), with Supabase's auth and
// vault pieces stubbed the way Supabase defines them.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const dir = new URL("../migrations/", import.meta.url);
const baselinePath = new URL("20261205000000_baseline_schema.sql", dir);
const migrationPath = new URL("20261205010000_lock_down_scores_and_journey_tables.sql", dir);
const followUpPath = new URL("20261205020000_score_once_and_lock_practice_scores.sql", dir);
const db = new PGlite();
const results = [];

const SUPABASE_STUBS = `
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as
  $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_user) $$;
grant usage on schema auth to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create schema vault;
create table vault.secrets (name text primary key, secret text not null);
create view vault.decrypted_secrets as select name, secret as decrypted_secret from vault.secrets;
revoke all on schema vault from public;
`;

const A = "aaaaaaaa-0000-0000-0000-000000000001";
const B = "bbbbbbbb-0000-0000-0000-000000000002";
const KEY = "test-server-key-not-the-real-one";

async function as(role, uid, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); select set_config('request.jwt.claim.role', '${role}', false); set role ${role};`);
  try {
    return await db.query(sql, params);
  } finally {
    await db.exec("reset role;");
  }
}

async function expectFail(name, role, uid, sql, params) {
  try {
    const r = await as(role, uid, sql, params);
    const n = r.affectedRows ?? r.rows.length;
    // An UPDATE that RLS filters to zero rows "succeeds" but changes nothing: count as blocked.
    if (/^\s*update/i.test(sql) && n === 0) return results.push(["PASS", name, "0 rows changed"]);
    results.push(["FAIL", name, `unexpectedly allowed (${n} rows)`]);
  } catch (e) {
    results.push(["PASS", name, `refused: ${e.message.split("\n")[0]}`]);
  }
}
async function expectOk(name, role, uid, sql, params, check) {
  try {
    const r = await as(role, uid, sql, params);
    const ok = check ? check(r) : true;
    results.push([ok ? "PASS" : "FAIL", name, ok ? "allowed" : `wrong result ${JSON.stringify(r.rows)}`]);
  } catch (e) {
    results.push(["FAIL", name, `refused: ${e.message.split("\n")[0]}`]);
  }
}
const scoreOf = async (id) => (await db.query("select score, user_id from public.test_attempts where id = $1", [id])).rows[0];

await db.exec(SUPABASE_STUBS);
await db.exec(readFileSync(baselinePath, "utf8"));
await db.exec(`insert into auth.users (id, email) values ('${A}', 'a@test.local'), ('${B}', 'b@test.local');`);
// Old migrations on top of the baseline (function grants already in the baseline).
const policiesBefore = (await db.query("select tablename, policyname, cmd, roles::text from pg_policies where schemaname='public' order by 1,2")).rows;

await db.exec(readFileSync(migrationPath, "utf8"));
await db.exec(readFileSync(followUpPath, "utf8"));
await db.exec(`insert into vault.secrets values ('score_writer_key', encode(sha256(convert_to('${KEY}', 'UTF8')), 'hex'));`);
const policiesAfter = (await db.query("select tablename, policyname, cmd, roles::text from pg_policies where schemaname='public' order by 1,2")).rows;

// Seed rows as the database owner.
await db.exec(`
  insert into public.journey_days (user_id, day_number, drill_score) values ('${A}', 1, 70), ('${B}', 1, 40);
  insert into public.baseline_responses (user_id, question_index, answer_index) values ('${A}', 0, 1), ('${B}', 0, 2);
  insert into public.test_attempts (id, user_id, test_type, score) values ('11111111-1111-1111-1111-111111111111', '${A}', 'wat_full', null);
  insert into public.sessions (user_id, session_number, cluster, olq_focus) values ('${A}', 1, 'mirror', 'Self Confidence'), ('${B}', 1, 'mirror', 'Self Confidence');
`);

// ── baseline_responses and journey_days ──
await expectOk("A reads own journey_days", "authenticated", A, "select * from public.journey_days", [], (r) => r.rows.length === 1 && r.rows[0].user_id === A);
await expectOk("A cannot see B's journey_days (only own row returned)", "authenticated", A, `select * from public.journey_days where user_id = '${B}'`, [], (r) => r.rows.length === 0);
await expectFail("A cannot update B's journey_days", "authenticated", A, `update public.journey_days set drill_score = 99 where user_id = '${B}'`);
await expectFail("A cannot insert a journey_days row for B", "authenticated", A, `insert into public.journey_days (user_id, day_number) values ('${B}', 2)`);
await expectOk("A inserts own journey_days", "authenticated", A, `insert into public.journey_days (user_id, day_number) values ('${A}', 2)`);
await expectFail("anon cannot read journey_days", "anon", null, "select * from public.journey_days");
await expectOk("A cannot see B's baseline_responses", "authenticated", A, `select * from public.baseline_responses where user_id = '${B}'`, [], (r) => r.rows.length === 0);
await expectOk("A reads own baseline_responses", "authenticated", A, "select * from public.baseline_responses", [], (r) => r.rows.length === 1);
await expectFail("anon cannot read baseline_responses", "anon", null, "select * from public.baseline_responses");
await expectFail("A cannot insert baseline_responses for B", "authenticated", A, `insert into public.baseline_responses (user_id, question_index, answer_index) values ('${B}', 1, 1)`);

// ── scores: direct writes ──
await expectFail("anon cannot insert an attempt with a score", "anon", null, "insert into public.test_attempts (id, anonymous_id, test_type, score) values (gen_random_uuid(), 'anon-1', 'wat_full', 99)");
await expectFail("A cannot insert an attempt with a score", "authenticated", A, `insert into public.test_attempts (id, user_id, test_type, score) values (gen_random_uuid(), '${A}', 'wat_full', 99)`);
await expectFail("A cannot insert an attempt for B", "authenticated", A, `insert into public.test_attempts (id, user_id, test_type) values (gen_random_uuid(), '${B}', 'wat_full')`);
await expectFail("A cannot update own score directly", "authenticated", A, "update public.test_attempts set score = 100 where id = '11111111-1111-1111-1111-111111111111'");
await expectFail("anon cannot update any score directly", "anon", null, "update public.test_attempts set score = 100");
await expectFail("A cannot delete attempts", "authenticated", A, "delete from public.test_attempts where id = '11111111-1111-1111-1111-111111111111'");
await expectFail("anon cannot read other attempts (leaderboard stays closed)", "anon", null, "select score from public.test_attempts where score is not null", );
results[results.length - 1][0] === "FAIL" && (await as("anon", null, "select count(*)::int n from public.test_attempts")).rows[0].n === 0 && (results[results.length - 1] = ["PASS", "anon cannot read other attempts (leaderboard stays closed)", "0 rows visible"]);
await expectOk("B cannot read A's attempts", "authenticated", B, "select * from public.test_attempts", [], (r) => r.rows.length === 0);

// ── scores: through update_test_attempt ──
await expectOk("A saves results through update_test_attempt", "authenticated", A,
  "select public.update_test_attempt('11111111-1111-1111-1111-111111111111', null, '[]'::jsonb, '{}'::jsonb, 5, 100, 'Arjun M.')");
results.push([(await scoreOf("11111111-1111-1111-1111-111111111111")).score === null ? "PASS" : "FAIL", "update_test_attempt ignores p_score (score still empty)", ""]);

// ── scores: through set_attempt_score ──
await expectFail("A cannot call set_attempt_score without the server key", "authenticated", A,
  "select public.set_attempt_score('guess', '11111111-1111-1111-1111-111111111111', null, 100)");
await expectFail("anon cannot read the Vault key", "anon", null, "select * from vault.decrypted_secrets");
await expectFail("A cannot read the Vault key", "authenticated", A, "select * from vault.decrypted_secrets");
await expectFail("server key cannot set B's attempt from A's session", "authenticated", B,
  `select public.set_attempt_score('${KEY}', '11111111-1111-1111-1111-111111111111', null, 80)`);
await expectFail("server key rejects a score over 100", "authenticated", A,
  `select public.set_attempt_score('${KEY}', '11111111-1111-1111-1111-111111111111', null, 101)`);
await expectOk("server (with key, A's session) sets A's score", "authenticated", A,
  `select public.set_attempt_score('${KEY}', '11111111-1111-1111-1111-111111111111', null, 72)`);
results.push([(await scoreOf("11111111-1111-1111-1111-111111111111")).score === 72 ? "PASS" : "FAIL", "score is now 72", ""]);
await expectFail("server cannot re-score an attempt that already has a score", "authenticated", A,
  `select public.set_attempt_score('${KEY}', '11111111-1111-1111-1111-111111111111', null, 99)`);
results.push([(await scoreOf("11111111-1111-1111-1111-111111111111")).score === 72 ? "PASS" : "FAIL", "score is still 72", ""]);

// ── sessions.practice_scores ──
const psOf = async (u) => (await db.query("select practice_scores from public.sessions where user_id = $1 and session_number = 1", [u])).rows[0].practice_scores;
await expectFail("anon cannot read sessions", "anon", null, "select * from public.sessions");
await expectFail("anon cannot insert sessions", "anon", null, `insert into public.sessions (user_id, session_number, cluster, olq_focus) values ('${A}', 3, 'mirror', 'x')`);
await expectOk("A creates own session through upsert (onboarding)", "authenticated", A,
  `insert into public.sessions (user_id, session_number, cluster, olq_focus, session_type) values ('${A}', 2, 'mirror', 'x', 'olq_drill')
   on conflict (user_id, session_number) do update set user_id = excluded.user_id, session_number = excluded.session_number, cluster = excluded.cluster, olq_focus = excluded.olq_focus, session_type = excluded.session_type`);
await expectOk("A re-runs the same upsert on conflict", "authenticated", A,
  `insert into public.sessions (user_id, session_number, cluster, olq_focus, session_type) values ('${A}', 2, 'drive', 'y', 'olq_drill')
   on conflict (user_id, session_number) do update set user_id = excluded.user_id, session_number = excluded.session_number, cluster = excluded.cluster, olq_focus = excluded.olq_focus, session_type = excluded.session_type`);
await expectFail("A cannot insert a session with practice_scores", "authenticated", A,
  `insert into public.sessions (user_id, session_number, cluster, olq_focus, practice_scores) values ('${A}', 4, 'mirror', 'x', '{"a":99}')`);
await expectOk("A marks own session complete", "authenticated", A,
  `update public.sessions set status = 'complete', ai_observation = 'ok', completed_at = now() where user_id = '${A}' and session_number = 1`, [], (r) => r.affectedRows === 1);
await expectFail("A cannot write practice_scores directly", "authenticated", A,
  `update public.sessions set practice_scores = '{"a":99}' where user_id = '${A}' and session_number = 1`);
await expectFail("A cannot move B's session", "authenticated", A, `update public.sessions set status = 'complete' where user_id = '${B}'`);
await expectFail("A cannot set practice_scores without the server key", "authenticated", A,
  `select public.set_session_practice_scores('guess', 1, '{"a":99}')`);
await expectFail("anon cannot call set_session_practice_scores", "anon", null,
  `select public.set_session_practice_scores('${KEY}', 1, '{"a":99}')`);
await expectOk("server (with key, A's session) sets A's baseline scores", "authenticated", A,
  `select public.set_session_practice_scores('${KEY}', 1, '{"Self Confidence":64}')`);
results.push([(await psOf(A))?.["Self Confidence"] === 64 && (await psOf(B)) === null ? "PASS" : "FAIL", "A's scores saved, B's untouched", ""]);
await expectFail("server cannot overwrite baseline scores once set", "authenticated", A,
  `select public.set_session_practice_scores('${KEY}', 1, '{"Self Confidence":99}')`);
await expectFail("server rejects non-object scores", "authenticated", B, `select public.set_session_practice_scores('${KEY}', 1, '[1,2]')`);

// ── anonymous visitor finishes a test, then signs in and claims it ──
const anonAttempt = "22222222-2222-2222-2222-222222222222";
await expectOk("anon starts an attempt (no score)", "anon", null,
  `insert into public.test_attempts (id, anonymous_id, test_type) values ('${anonAttempt}', 'anon-xyz', 'wat_practice')`);
await expectOk("anon saves results through update_test_attempt", "anon", null,
  `select public.update_test_attempt('${anonAttempt}', 'anon-xyz', '[{"word":"DUTY","response":"done"}]'::jsonb, '{"olq_scores":{"a":60}}'::jsonb, 1)`);
await expectOk("server sets the anon attempt's score", "anon", null,
  `select public.set_attempt_score('${KEY}', '${anonAttempt}', 'anon-xyz', 64)`);
await expectFail("a different anon id cannot touch it", "anon", null,
  `select public.update_test_attempt('${anonAttempt}', 'anon-other', '[]'::jsonb, '{}'::jsonb, 1)`);
await expectOk("B signs in and claims the anonymous attempt", "authenticated", B,
  "select public.claim_anon_attempts('anon-xyz') as n", [], (r) => r.rows[0].n === 1);
const claimed = await scoreOf(anonAttempt);
results.push([claimed.user_id === B && claimed.score === 64 ? "PASS" : "FAIL", "claimed attempt belongs to B with score 64", JSON.stringify(claimed)]);
await expectOk("B now reads the claimed attempt", "authenticated", B, "select * from public.test_attempts", [], (r) => r.rows.length === 1);
await expectFail("anon cannot call claim_anon_attempts", "anon", null, "select public.claim_anon_attempts('anon-xyz')");

// ── output ──
const fmt = (rows) => rows.map((p) => `  ${p.tablename.padEnd(20)} ${p.cmd.padEnd(7)} ${p.roles.padEnd(17)} ${p.policyname}`).join("\n");
const changed = (rows, tbls) => rows.filter((p) => tbls.includes(p.tablename));
const T = ["test_attempts", "baseline_responses", "journey_days", "sessions"];
console.log("POLICIES BEFORE (changed tables)\n" + fmt(changed(policiesBefore, T)) + "\n");
console.log("POLICIES AFTER (changed tables)\n" + fmt(changed(policiesAfter, T)) + "\n");
console.log("TESTS");
for (const [s, n, d] of results) console.log(`  ${s}  ${n}${d ? "  (" + d + ")" : ""}`);
const failed = results.filter((r) => r[0] !== "PASS").length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
