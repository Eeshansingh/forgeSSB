// Writes a test attempt's score through the set_attempt_score database function.
// The function checks a server-only key (SCORE_WRITER_KEY here, the same value in
// Supabase Vault as score_writer_key) and checks ownership with the candidate's own
// session, so only this server can write a score, and only to the caller's attempt.
import { z } from "zod";

export const attemptRef = z.object({
  id: z.uuid(),
  anonymousId: z.string().min(1).max(100).optional(),
});
export type AttemptRef = z.infer<typeof attemptRef>;

export async function saveAttemptScore(request: Request, attempt: AttemptRef, score: number): Promise<boolean> {
  const url = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY;
  const serverKey = process.env.SCORE_WRITER_KEY;
  if (!url || !anonKey || !serverKey) return false;

  // The candidate's own session, so the database sees who is asking. Signed-out
  // visitors fall back to the public key and prove ownership with their anonymous id.
  const auth = request.headers.get("authorization");
  const bearer = auth && /^Bearer [\w.-]+$/.test(auth) ? auth : `Bearer ${anonKey}`;

  try {
    const res = await fetch(`${url}/rest/v1/rpc/set_attempt_score`, {
      method: "POST",
      headers: { apikey: anonKey, authorization: bearer, "content-type": "application/json" },
      body: JSON.stringify({
        p_server_key: serverKey,
        p_id: attempt.id,
        p_anonymous_id: attempt.anonymousId ?? null,
        p_score: score,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
