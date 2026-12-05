// Every AI task the app runs. The browser names a task and sends the candidate's data;
// the server owns the prompt, the model and the token limit for each task.
import { z } from "zod";
import { WAT_WORDS, OLQ_WAT_WORDS, OLQS } from "../../src/lib/wat-data.js";
import { SRT_SITUATIONS, OLQ_SRT_SITUATIONS } from "../../src/lib/srt-data.js";
import {
  PRACTICE_SYSTEM_PROMPT,
  FULL_TEST_SYSTEM_PROMPT,
  BASELINE_SYSTEM_PROMPT,
  JOURNEY_INSIGHTS_SYSTEM_PROMPT,
  PRACTICE_SRT_SYSTEM_PROMPT,
  FULL_SRT_SYSTEM_PROMPT,
  OFFICER_PROMPT,
  INTERVIEW_ANALYSIS_PROMPT,
} from "./prompts.js";

export const MODELS = {
  fast: "claude-haiku-5-5",
  analysis: "claude-sonnet-5-5",
} as const;

// ── Allowed stimulus items ────────────────────────────────────────────────────
// Words and situations always come from the app's own lists, so free text is refused.

const WAT_ITEMS = new Set<string>([...WAT_WORDS, ...Object.values(OLQ_WAT_WORDS).flat()]);
const SRT_ITEMS = new Set<string>([...SRT_SITUATIONS, ...Object.values(OLQ_SRT_SITUATIONS).flat()]);
const TARGET_OLQS = new Set<string>([...OLQS, ...Object.keys(OLQ_WAT_WORDS), ...Object.keys(OLQ_SRT_SITUATIONS)]);

const watWord = z.string().refine((w) => WAT_ITEMS.has(w), "unknown word");
const srtSituation = z.string().refine((s) => SRT_ITEMS.has(s), "unknown situation");
const targetOlq = z.string().refine((o) => TARGET_OLQS.has(o), "unknown quality").optional();

// A candidate answer: free text, but bounded.
const answer = (max: number) => z.string().max(max);
const hasWords = (s: string) => /\p{L}.*\p{L}/u.test(s);

// ── Reply schemas ─────────────────────────────────────────────────────────────
// Loose objects: extra keys pass through, the keys the UI reads must be present.

const olqScores = z.record(z.string(), z.number()).refine((r) => Object.keys(r).length >= 10, "too few OLQ scores");
const evidence = z.looseObject({ ctx: z.string(), quote: z.string(), read: z.string() });
const rewrite = z.looseObject({ weak: z.string(), strong: z.string() });

const practiceReply = z.looseObject({
  score: z.number(),
  analysis: z.string(),
  coaching_note: z.string(),
});

const fullReply = z.looseObject({
  summary: z.string(),
  olq_scores: olqScores,
  pattern_analysis: z.string(),
  top_pattern: z.looseObject({
    title: z.string(),
    body: z.string(),
    evidence: z.array(evidence),
    rewrites: z.array(rewrite),
  }),
  other_patterns: z.array(
    z.looseObject({ title: z.string(), body: z.string(), means: z.string(), tone: z.string() }),
  ),
  assessor_note: z.string(),
});

const baselineReply = z.looseObject({
  olq_scores: olqScores,
  patterns: z.array(z.string()),
  development_areas: z.array(z.string()),
  composite: z.number(),
  report: z.string(),
});

const insightsReply = z.looseObject({
  focus_areas: z.array(
    z.looseObject({
      olq: z.string(),
      priority: z.string(),
      tag: z.string(),
      title: z.string(),
      evidence: z.array(evidence),
      rewrites: z.array(rewrite),
      plan: z.string(),
    }),
  ),
  board_read: z.string(),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  session_insights: z.array(z.looseObject({ day: z.number(), olq: z.string(), text: z.string() })),
});

const officerReply = z.looseObject({
  conduct: z.string(),
  kind: z.string(),
  say: z.string(),
});

const interviewAnalysisReply = z.looseObject({
  summary: z.string(),
  olq_scores: olqScores,
  profile: z.looseObject({
    background: z.string(),
    claims_to_prepare: z.array(z.string()),
    gaps_shown: z.array(z.string()),
  }),
  strong_moments: z.array(z.looseObject({ quote: z.string(), read: z.string() })),
  weak_moments: z.array(z.looseObject({ quote: z.string(), issue: z.string(), stronger: z.string() })),
  next_steps: z.array(z.string()),
  officer_note: z.string(),
});

// ── Inputs ────────────────────────────────────────────────────────────────────

const watPracticeInput = z.object({ word: watWord, response: answer(500), targetOlq });
const srtPracticeInput = z.object({ situation: srtSituation, response: answer(1000), targetOlq });

const watFullInput = z.object({
  responses: z.array(z.object({ word: watWord, response: answer(500) })).min(1).max(60),
});
const srtFullInput = z.object({
  responses: z.array(z.object({ situation: srtSituation, response: answer(1000) })).min(1).max(60),
});

const baselineInput = z.object({
  mcq_answers: z.array(z.object({ question: z.string().max(1000), chosen_option: z.string().max(500) })).max(20),
  srt_responses: z.array(z.object({ prompt: z.string().max(1000), response: answer(1000) })).max(20),
  profile: z.object({ exam_type: z.enum(["nda", "cds", "afcat", "ta"]), attempt_number: z.number().int().min(1).max(20) }),
});

const insightsInput = z.object({
  baseline_scores: z.record(z.string().max(60), z.number()),
  reflections: z
    .array(
      z.object({
        session_number: z.number().int().min(1).max(30),
        olq_focus: z.string().max(60),
        prompt: z.string().max(1500),
        response: answer(4000),
      }),
    )
    .min(1)
    .max(30),
});

const turnKind = z.enum(["rapport", "bundle", "probe", "new_area", "closing"]);
const interviewTurn = z.object({
  question: z.string().max(4000),
  answer: answer(6000),
  kind: turnKind.optional(),
  conduct: z.enum(["ok", "lapse", "serious"]).optional(),
  conductReason: z.string().max(500).optional(),
  repeats: z.number().int().min(0).max(20).optional(),
});
// Matches MAX_EXCHANGES in src/lib/interview-anthropic.ts, plus room for the closing turn.
const turns = z.array(interviewTurn).min(1).max(26);

const officerTurnInput = z.object({
  turns,
  secondsLeft: z.number().min(-600).max(600),
  lapseCount: z.number().int().min(0).max(10),
  closing: z.boolean(),
});
const interviewAnalysisInput = z.object({ turns, endedEarly: z.boolean() });

// ── User messages (same wording the browser used to build) ────────────────────

const LAPSE_LIMIT = 3;

function practiceTargetLine(targetOlq?: string) {
  return targetOlq
    ? `\nThis rep is targeting the "${targetOlq}" quality specifically — weight your "analysis", "olqs_demonstrated" ordering, and "coaching_note" toward how well this response demonstrates ${targetOlq}.`
    : "";
}

function officerTranscript(ts: z.infer<typeof turns>) {
  return ts
    .map((t) => {
      const repeat = t.repeats ? ` [the candidate asked you to repeat this ${t.repeats === 1 ? "once" : `${t.repeats} times`}]` : "";
      return `Officer${t.kind ? ` (${t.kind})` : ""}: ${t.question}${repeat}\nCandidate: ${t.answer || "[no answer]"}`;
    })
    .join("\n\n");
}

function officerUser({ turns: ts, secondsLeft, lapseCount, closing }: z.infer<typeof officerTurnInput>) {
  const bundleAsked = ts.some((t) => t.kind === "bundle");
  const last = ts[ts.length - 1];
  const justAnsweredBundle = last?.kind === "bundle";
  let probesInRow = 0;
  for (let i = ts.length - 1; i >= 0 && ts[i].kind === "probe"; i--) probesInRow++;
  const guidance = closing
    ? `TIME IS UP. If the latest answer is acceptable, close the interview the way an IO does: one short line that winds down and asks whether there is anything they would like to ask you or tell you. Set "kind" to "closing".`
    : `About ${Math.max(0, Math.round(secondsLeft))} seconds of the interview remain.${
        bundleAsked ? "" : ts.length >= 1 ? " You have not asked your bundle of questions yet: ask it now unless you are dealing with a lapse." : ""
      }${
        justAnsweredBundle
          ? " The latest answer was to your bundle. Check every part of the bundle against it. If any part was skipped, your next words must point that out briefly and ask for it, before anything else."
          : ""
      }${probesInRow >= 4 ? ` You have asked ${probesInRow} follow-ups in a row on this thread. Leave it now and open a different area that matters, connected to something they said.` : ""}${
        secondsLeft < 50 ? " Little time is left: ask one last question that matters most." : ""
      }`;
  return `Interview so far:\n\n${officerTranscript(ts)}\n\nJudge the conduct of the candidate's latest answer, then speak.
Lapse points recorded so far, not counting this answer: ${lapseCount} (the interview ends at ${LAPSE_LIMIT}).
${guidance}`;
}

function interviewAnalysisUser({ turns: ts, endedEarly }: z.infer<typeof interviewAnalysisInput>) {
  const body = ts
    .map((t, i) => {
      const note = t.conduct && t.conduct !== "ok" ? ` [officer noted: ${t.conduct}${t.conductReason ? ` - ${t.conductReason}` : ""}]` : "";
      const repeat = t.repeats ? ` [candidate asked for this to be repeated ${t.repeats}x]` : "";
      return `Q${i + 1} (Officer${t.kind ? `, ${t.kind}` : ""})${repeat}: ${t.question}\nA${i + 1} (Candidate)${note}: ${t.answer || "[no answer]"}`;
    })
    .join("\n\n");
  const tail = endedEarly ? "\n\n[The officer ended the interview early because of the candidate's conduct.]" : "";
  return `Interview transcript:\n\n${body}${tail}`;
}

// ── The task table ────────────────────────────────────────────────────────────

export type Task<I = unknown> = {
  model: string;
  maxTokens: number;
  heavy: boolean; // long, expensive analyses get a tighter rate limit
  system: string;
  input: z.ZodType<I>;
  // Returns a reason when the input is empty or junk, so the model is not called.
  junk: (input: I) => string | null;
  user: (input: I) => string;
  reply: z.ZodType;
  // For tasks whose result is saved as a score on test_attempts: the 0-100 score,
  // computed here on the server from the validated reply. The browser never sends one.
  score?: (reply: never) => number;
};

const clampScore = (n: number) => Math.max(0, Math.min(100, Math.round(Number.isFinite(n) ? n : 0)));
// Average of every OLQ score the model returned (what the results page showed before).
const averageOlq = (reply: { olq_scores: Record<string, number> }) => {
  const vals = Object.values(reply.olq_scores);
  return clampScore(vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : 0);
};
// Average over the 15 OLQs, counting a missing one as 0 (what the interview page did).
const averageAllOlqs = (reply: { olq_scores?: Record<string, number> }) =>
  clampScore(OLQS.reduce((a, o) => a + (reply.olq_scores?.[o] ?? 0), 0) / OLQS.length);

function task<I>(t: Task<I>): Task<I> {
  return t;
}

export const TASKS = {
  wat_practice: task({
    model: MODELS.fast,
    maxTokens: 1500,
    heavy: false,
    system: PRACTICE_SYSTEM_PROMPT,
    input: watPracticeInput,
    junk: (i) => (hasWords(i.response) ? null : "empty response"),
    user: (i) => `Stimulus word: "${i.word}"\nCandidate response: "${i.response}"${practiceTargetLine(i.targetOlq)}`,
    reply: practiceReply,
  }),
  srt_practice: task({
    model: MODELS.fast,
    maxTokens: 1500,
    heavy: false,
    system: PRACTICE_SRT_SYSTEM_PROMPT,
    input: srtPracticeInput,
    junk: (i) => (hasWords(i.response) ? null : "empty response"),
    user: (i) => `Situation: "${i.situation}"\nCandidate response: "${i.response}"${practiceTargetLine(i.targetOlq)}`,
    reply: practiceReply,
  }),
  wat_full: task({
    model: MODELS.analysis,
    maxTokens: 12000,
    heavy: true,
    system: FULL_TEST_SYSTEM_PROMPT,
    input: watFullInput,
    junk: (i) => (i.responses.some((r) => hasWords(r.response)) ? null : "every response is empty"),
    user: (i) =>
      `Analyse the following WAT responses:\n\n${i.responses
        .map((r, n) => `${n + 1}. Word: "${r.word}" | Response: "${r.response || "[no response]"}"`)
        .join("\n")}`,
    reply: fullReply,
    score: averageOlq,
  }),
  srt_full: task({
    model: MODELS.analysis,
    maxTokens: 12000,
    heavy: true,
    system: FULL_SRT_SYSTEM_PROMPT,
    input: srtFullInput,
    junk: (i) => (i.responses.some((r) => hasWords(r.response)) ? null : "every response is empty"),
    user: (i) =>
      `Analyse the following SRT responses:\n\n${i.responses
        .map((r, n) => `${n + 1}. Situation: "${r.situation}" | Response: "${r.response || "[no response]"}"`)
        .join("\n")}`,
    reply: fullReply,
    score: averageOlq,
  }),
  baseline: task({
    model: MODELS.analysis,
    maxTokens: 12000,
    heavy: true,
    system: BASELINE_SYSTEM_PROMPT,
    input: baselineInput,
    junk: (i) => (i.mcq_answers.length || i.srt_responses.some((r) => hasWords(r.response)) ? null : "no answers"),
    user: (i) => {
      const mcqBlock = i.mcq_answers
        .map((a, n) => `${n + 1}. Situation: "${a.question}"\n   Chosen: "${a.chosen_option}"`)
        .join("\n");
      const srtBlock = i.srt_responses
        .map((a, n) => `${n + 1}. Prompt: "${a.prompt}"\n   Response: "${a.response || "[no response]"}"`)
        .join("\n");
      return `SCENARIO MCQ RESPONSES (10 situations):\n${mcqBlock}\n\nTIMED SHORT RESPONSES (30 seconds each):\n${srtBlock}\n\nCANDIDATE PROFILE: ${i.profile.exam_type.toUpperCase()} preparation, attempt number ${i.profile.attempt_number}`;
    },
    reply: baselineReply,
  }),
  journey_insights: task({
    model: MODELS.analysis,
    maxTokens: 12000,
    heavy: true,
    system: JOURNEY_INSIGHTS_SYSTEM_PROMPT,
    input: insightsInput,
    junk: (i) => (i.reflections.some((r) => hasWords(r.response)) ? null : "every reflection is empty"),
    user: (i) => {
      const baselineBlock = Object.entries(i.baseline_scores)
        .map(([olq, score]) => `${olq}: ${score}`)
        .join("\n");
      const reflectionsBlock = i.reflections
        .map((r) => `Day ${r.session_number} · ${r.olq_focus || "General"}\nPrompt: "${r.prompt}"\nResponse: "${r.response}"`)
        .join("\n\n");
      return `Day 1 baseline OLQ scores:\n${baselineBlock}\n\nReflections so far:\n\n${reflectionsBlock}`;
    },
    reply: insightsReply,
  }),
  interview_turn: task({
    model: MODELS.fast,
    maxTokens: 1000,
    heavy: false,
    system: OFFICER_PROMPT,
    input: officerTurnInput,
    junk: (i) => (hasWords(i.turns[i.turns.length - 1].answer) ? null : "empty answer"),
    user: officerUser,
    reply: officerReply,
  }),
  interview_analysis: task({
    model: MODELS.analysis,
    maxTokens: 12000,
    heavy: true,
    system: INTERVIEW_ANALYSIS_PROMPT,
    input: interviewAnalysisInput,
    junk: (i) => (i.turns.some((t) => hasWords(t.answer)) ? null : "every answer is empty"),
    user: interviewAnalysisUser,
    reply: interviewAnalysisReply,
    score: averageAllOlqs,
  }),
} as const;

export type TaskName = keyof typeof TASKS;
export const isTaskName = (t: unknown): t is TaskName => typeof t === "string" && Object.hasOwn(TASKS, t);
