// Browser client for the server-side AI endpoint (api/claude.ts).
// The browser sends only the task name and the candidate's data. Prompts, models and
// token limits live on the server.

export type AiTask =
  | "wat_practice"
  | "srt_practice"
  | "wat_full"
  | "srt_full"
  | "baseline"
  | "journey_insights"
  | "interview_turn"
  | "interview_analysis";

export class AiError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string) {
    super(`AI request failed (${status} ${code})`);
    this.status = status;
    this.code = code;
  }
}

// The test attempt a scored analysis belongs to. The server saves the score itself.
export type AttemptRef = { id: string; anonymousId?: string };

// The signed-in candidate's access token, so the server can save a score as that
// candidate. getSession refreshes an expired token first.
async function accessToken(): Promise<string | null> {
  try {
    const { supabase } = await import("./supabase");
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

// The Journey session whose baseline scores the server saves (only session 1).
export type SessionRef = { number: 1 };

export async function callAi<T = unknown>(
  task: AiTask,
  input: unknown,
  attempt?: AttemptRef,
  session?: SessionRef,
): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const token = attempt || session ? await accessToken() : null;
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch("/api/claude", {
    method: "POST",
    headers,
    body: JSON.stringify({ task, input, ...(attempt && { attempt }), ...(session && { session }) }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !("result" in data)) {
    throw new AiError(res.status, data?.error?.code ?? "request_failed");
  }
  return data.result as T;
}
