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

// The signed-in candidate's access token, read from the session supabase-js keeps in
// localStorage, so the server can save a score as that candidate.
function accessToken(): string | null {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^sb-.+-auth-token$/.test(k)) {
        const token = JSON.parse(localStorage.getItem(k) ?? "null")?.access_token;
        if (typeof token === "string" && token) return token;
      }
    }
  } catch {
    // No session.
  }
  return null;
}

export async function callAi<T = unknown>(task: AiTask, input: unknown, attempt?: AttemptRef): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  const token = attempt ? accessToken() : null;
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch("/api/claude", {
    method: "POST",
    headers,
    body: JSON.stringify(attempt ? { task, input, attempt } : { task, input }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !("result" in data)) {
    throw new AiError(res.status, data?.error?.code ?? "request_failed");
  }
  return data.result as T;
}
