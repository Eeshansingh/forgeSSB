// Writes scores through the set_attempt_score and set_session_practice_scores database
// functions.
// The function checks a server-only key (SCORE_WRITER_KEY here, the same value in
// Supabase Vault as score_writer_key) and checks ownership with the candidate's own
// session, so only this server can write a score, and only to the caller's attempt.
import { z } from "zod";

export const attemptRef = z.object({
  id: z.uuid(),
  anonymousId: z.string().min(1).max(100).optional(),
});
export type AttemptRef = z.infer<typeof attemptRef>;

// The Journey session a baseline analysis belongs to. Only session 1 has one.
export const sessionRef = z.object({ number: z.literal(1) });
export type SessionRef = z.infer<typeof sessionRef>;

async function callRpc(request: Request, fn: string, args: Record<string, unknown>, userOnly: boolean): Promise<boolean> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;
  const serverKey = process.env.SCORE_WRITER_KEY;
  if (!url || !anonKey || !serverKey) return false;

  // The candidate's own session, so the database sees who is asking. Signed-out
  // visitors fall back to the public key and prove ownership with their anonymous id.
  const auth = request.headers.get("authorization");
  const userBearer = auth && /^Bearer [\w.-]+$/.test(auth) ? auth : null;
  if (userOnly && !userBearer) return false;
  const bearer = userBearer ?? `Bearer ${anonKey}`;

  try {
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: anonKey, authorization: bearer, "content-type": "application/json" },
      body: JSON.stringify({ p_server_key: serverKey, ...args }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// Writes a signed-in candidate's Journey baseline OLQ scores (sessions.practice_scores).
export function saveSessionScores(request: Request, session: SessionRef, scores: Record<string, number>): Promise<boolean> {
  return callRpc(request, "set_session_practice_scores", { p_session_number: session.number, p_scores: scores }, true);
}

export function saveAttemptScore(request: Request, attempt: AttemptRef, score: number): Promise<boolean> {
  return callRpc(
    request,
    "set_attempt_score",
    { p_id: attempt.id, p_anonymous_id: attempt.anonymousId ?? null, p_score: score },
    false,
  );
}
