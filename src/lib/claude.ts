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

export async function callAi<T = unknown>(task: AiTask, input: unknown): Promise<T> {
  const res = await fetch("/api/claude", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ task, input }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !("result" in data)) {
    throw new AiError(res.status, data?.error?.code ?? "request_failed");
  }
  return data.result as T;
}
