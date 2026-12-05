// Tests the Fix A rollback on PGlite: baseline, then the migration, then the rollback.
// The state after the rollback must equal the baseline exactly (policies, grants, RLS,
// functions), and the pre-Fix-A behaviour must work again.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const sql = (p) => readFileSync(new URL(p, root), "utf8");
const db = new PGlite();
const results = [];
const T = "('test_attempts','journey_days','baseline_responses')";

await db.exec(`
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
`);

async function snapshot() {
  const q = async (s) => (await db.query(s)).rows;
  return {
    policies: await q(`select tablename, policyname, permissive, roles::text, cmd, qual, with_check from pg_policies where schemaname='public' and tablename in ${T} order by 1,2`),
    tableGrants: await q(`select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public' and table_name in ${T} and grantee in ('anon','authenticated') order by 1,2,3`),
    columnGrants: await q(`select a.attrelid::regclass::text t, a.attname, a.attacl::text from pg_attribute a where a.attrelid in ('public.test_attempts'::regclass,'public.journey_days'::regclass,'public.baseline_responses'::regclass) and a.attacl is not null order by 1,2`),
    rls: await q(`select relname, relrowsecurity from pg_class where oid in ('public.test_attempts'::regclass,'public.journey_days'::regclass,'public.baseline_responses'::regclass) order by 1`),
    functions: await q(`select p.oid::regprocedure::text sig, pg_get_functiondef(p.oid) def, p.proacl::text acl from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' order by 1`),
  };
}

function compare(label, a, b) {
  for (const k of Object.keys(a)) {
    const same = JSON.stringify(a[k]) === JSON.stringify(b[k]);
    results.push([same ? "PASS" : "FAIL", `${label}: ${k}`, same ? `${a[k].length} entries identical` : "differs"]);
    if (!same) console.error(k, "\nexpected", JSON.stringify(a[k], null, 1), "\nactual", JSON.stringify(b[k], null, 1));
  }
}

async function as(role, uid, text) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false); set role ${role};`);
  try { return await db.query(text); } finally { await db.exec("reset role;"); }
}
async function check(name, role, uid, text, ok = () => true) {
  try {
    const r = await as(role, uid, text);
    results.push([ok(r) ? "PASS" : "FAIL", name, `${r.affectedRows ?? r.rows.length} rows`]);
  } catch (e) {
    results.push(["FAIL", name, e.message.split("\n")[0]]);
  }
}

await db.exec(sql("migrations/20261205000000_baseline_schema.sql"));
const before = await snapshot();
await db.exec(sql("migrations/20261205010000_lock_down_scores_and_journey_tables.sql"));
const applied = await snapshot();
results.push([JSON.stringify(applied) !== JSON.stringify(before) ? "PASS" : "FAIL", "migration changed the state", ""]);
await db.exec(sql("rollbacks/20261205010000_lock_down_scores_and_journey_tables.down.sql"));
const after = await snapshot();
compare("rollback restores baseline", before, after);

// Baseline behaviour is back (these are the holes Fix A closes, so they must work here).
const A = "aaaaaaaa-0000-0000-0000-000000000001";
await db.exec(`insert into auth.users (id) values ('${A}');
  insert into public.test_attempts (id, user_id, test_type) values ('11111111-1111-1111-1111-111111111111', '${A}', 'wat_full');`);
await check("anon reads journey_days again (RLS off)", "anon", null, "select * from public.journey_days");
await check("anon inserts an attempt with a score again", "anon", null, "insert into public.test_attempts (id, anonymous_id, test_type, score) values (gen_random_uuid(), 'x', 'wat_full', 99)");
await check("A updates own score directly again", "authenticated", A, "update public.test_attempts set score = 90 where user_id = auth.uid()", (r) => r.affectedRows === 1);
await check("update_test_attempt writes p_score again", "authenticated", A, "select public.update_test_attempt('11111111-1111-1111-1111-111111111111', null, '[]', '{}', 1, 55)");
results.push([(await db.query("select score from public.test_attempts where id='11111111-1111-1111-1111-111111111111'")).rows[0].score === 55 ? "PASS" : "FAIL", "score is 55", ""]);
await check("set_attempt_score is gone", "authenticated", A, "select count(*)::int n from pg_proc where proname='set_attempt_score'", (r) => r.rows[0].n === 0);

// Applying the migration again after a rollback works (fix forward).
try {
  await db.exec(sql("migrations/20261205010000_lock_down_scores_and_journey_tables.sql"));
  compare("reapplying the migration", applied, await snapshot());
} catch (e) { results.push(["FAIL", "reapply migration", e.message]); }

for (const [s, n, d] of results) console.log(`  ${s}  ${n}${d ? "  (" + d + ")" : ""}`);
const failed = results.filter((r) => r[0] !== "PASS").length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
