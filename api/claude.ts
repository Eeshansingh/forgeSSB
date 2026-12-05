// Server-side AI endpoint. The browser sends { task, input }: the name of an AI task and the
// candidate's data. Prompts, models and token limits live here and never leave the server.
// Requires the ANTHROPIC_API_KEY environment variable (no VITE_ prefix) in Vercel.
import { TASKS, isTaskName, type Task, type TaskName } from "./_lib/tasks.js";
import { allow } from "./_lib/rate-limit.js";
import { saveAttemptScore, attemptRef, saveSessionScores, sessionRef } from "./_lib/save-score.js";

const ENDPOINT = "/api/claude";
const MAX_BODY_CHARS = 120_000;
// Don't start a retry this late: the function would time out before it finished.
const RETRY_CUTOFF_MS = 120_000;

function originAllowed(request: Request): boolean {
  const source = request.headers.get("origin") ?? request.headers.get("referer") ?? "";
  try {
    const host = new URL(source).hostname;
    return (
      host === "forgessb.com" ||
      host === "www.forgessb.com" ||
      host === "localhost" ||
      // This project's own preview deployments only, not every site on vercel.app.
      /^forge-[a-z0-9-]+-eeshan-singhs-projects\.vercel\.app$/.test(host)
    );
  } catch {
    return false;
  }
}

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...extra },
  });
}

const fail = (code: string, status: number, extra?: Record<string, string>) => json({ error: { code } }, status, extra);

function clientIp(request: Request): string {
  // Vercel sets x-real-ip itself; a caller can't rotate it to reset their limit.
  const real = request.headers.get("x-real-ip");
  if (real) return real.trim();
  const fwd = request.headers.get("x-forwarded-for")?.split(",");
  return (fwd?.[fwd.length - 1] ?? "unknown").trim();
}

// One line per model call. Never includes the candidate's name, email or answers.
function logCall(entry: {
  task: TaskName;
  model: string;
  attempt: number;
  status: number;
  input_tokens?: number;
  output_tokens?: number;
  latency_ms: number;
  schema: "pass" | "fail" | "n/a";
}) {
  console.log(JSON.stringify({ endpoint: ENDPOINT, ...entry }));
}

type AnthropicReply = {
  content?: { type?: string; text?: string }[];
  stop_reason?: string;
  usage?: { input_tokens?: number; output_tokens?: number };
};

function extractJson(data: AnthropicReply): unknown {
  if (data.stop_reason === "refusal") return undefined;
  const raw = (data.content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("");
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return undefined;
  try {
    return JSON.parse(raw.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

async function callModel(apiKey: string, t: Task, user: string): Promise<{ status: number; data?: AnthropicReply }> {
  const headers: Record<string, string> = {
    "x-api-key": apiKey,
    "anthropic-version": "2023-06-01",
    "content-type": "application/json",
  };
  const payload: Record<string, unknown> = {
    model: t.model,
    system: t.system,
    messages: [{ role: "user", content: user }],
    max_tokens: t.maxTokens,
  };
  if (t.model === "claude-haiku-5-5") {
    // Haiku 5.5 thinks by default; these are short, latency-sensitive turns, and thinking
    // otherwise eats max_tokens and can leave the text reply empty.
    payload.thinking = { type: "disabled" };
  } else {
    // Sonnet 5.5 keeps adaptive thinking (it cannot be disabled). On a safety decline,
    // the server retries the request on another model instead of failing.
    headers["anthropic-beta"] = "server-side-fallback-2026-07-01";
    payload.fallbacks = "default";
  }
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => undefined)) as AnthropicReply | undefined;
  return { status: res.status, data };
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return fail("not_configured", 500);
  if (!originAllowed(request)) return fail("forbidden", 403);

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return fail("too_large", 413);
  let body: { task?: unknown; input?: unknown; attempt?: unknown; session?: unknown };
  try {
    body = JSON.parse(text);
  } catch {
    return fail("invalid_json", 400);
  }

  if (!isTaskName(body.task)) return fail("unknown_task", 400);
  const name = body.task;
  const t = TASKS[name] as Task;

  const parsed = t.input.safeParse(body.input);
  if (!parsed.success) return fail("invalid_input", 400);
  if (t.junk(parsed.data)) return fail("empty_input", 422);

  const limit = allow(clientIp(request), t.heavy);
  if (!limit.ok) return fail("rate_limited", 429, { "retry-after": String(limit.retryAfterSeconds) });

  const user = t.user(parsed.data);
  const started = Date.now();

  // On a bad reply (no JSON, wrong shape) or an upstream hiccup, retry once, then give up.
  let lastCode = "bad_reply";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const callStart = Date.now();
    let status = 0;
    let data: AnthropicReply | undefined;
    try {
      ({ status, data } = await callModel(apiKey, t, user));
    } catch {
      status = 0;
    }
    const usage = data?.usage ?? {};
    const base = {
      task: name,
      model: t.model,
      attempt,
      status,
      input_tokens: usage.input_tokens,
      output_tokens: usage.output_tokens,
      latency_ms: Date.now() - callStart,
    };

    const retryable = status === 0 || status === 429 || status >= 500;
    if (status !== 200) {
      logCall({ ...base, schema: "n/a" });
      if (!retryable) return fail("upstream_error", 502);
      lastCode = "upstream_error";
    } else {
      const result = t.reply.safeParse(extractJson(data ?? {}));
      logCall({ ...base, schema: result.success ? "pass" : "fail" });
      if (result.success) {
        // Scored tasks save the score themselves; the browser has no way to write one.
        const attempt = t.score ? attemptRef.safeParse(body.attempt) : undefined;
        if (t.score && attempt?.success) {
          const saved = await saveAttemptScore(request, attempt.data, (t.score as (r: unknown) => number)(result.data));
          console.log(JSON.stringify({ endpoint: ENDPOINT, task: name, target: "attempt", score_saved: saved }));
        }
        // The Journey baseline saves its OLQ scores the same way.
        const session = name === "baseline" ? sessionRef.safeParse(body.session) : undefined;
        if (session?.success) {
          const scores = (result.data as { olq_scores: Record<string, number> }).olq_scores;
          const saved = await saveSessionScores(request, session.data, scores);
          console.log(JSON.stringify({ endpoint: ENDPOINT, task: name, target: "session", score_saved: saved }));
        }
        return json({ result: result.data }, 200);
      }
      lastCode = "bad_reply";
    }
    if (Date.now() - started > RETRY_CUTOFF_MS) break;
  }
  return fail(lastCode, 502);
}
