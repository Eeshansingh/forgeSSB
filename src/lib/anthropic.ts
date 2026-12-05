import { callAi, type AttemptRef } from "./claude";

// The prompts for these tasks live server-side in api/_lib/prompts.ts.

export type PracticeFeedback = {
  word?: string;
  response?: string;
  score: number;
  analysis: string;
  olqs_demonstrated?: { olq: string; strength: string; note: string }[];
  missed_opportunity?: string;
  improved_response?: string;
  coaching_note: string;
};

export async function getPracticeFeedback(word: string, response: string, targetOlq?: string) {
  return callAi<PracticeFeedback>("wat_practice", { word, response, targetOlq });
}

export async function getFullTestAnalysis(
  responses: { word: string; response: string }[],
  attempt?: AttemptRef,
) {
  return callAi("wat_full", { responses }, attempt);
}

// ── BASELINE EVALUATION ───────────────────────────────────────────────────────

export type BaselineResult = {
  olq_scores: Record<string, number>;
  patterns: string[];
  development_areas: string[];
  composite: number;
  report: string;
};

export async function evaluateBaseline(payload: {
  mcq_answers: Array<{ question: string; chosen_option: string }>;
  srt_responses: Array<{ prompt: string; response: string }>;
  profile: { exam_type: string; attempt_number: number };
}): Promise<BaselineResult> {
  // The server saves the OLQ scores to the candidate's session 1 itself.
  return callAi<BaselineResult>("baseline", payload, undefined, { number: 1 });
}

// ── JOURNEY INSIGHTS (cross-session pattern mining) ────────────────────────────

export type JourneyInsights = {
  focus_areas: {
    olq: string;
    priority: string;
    tag: string;
    title: string;
    evidence: { ctx: string; quote: string; read: string }[];
    rewrites: { weak: string; strong: string }[];
    plan: string;
  }[];
  board_read: string;
  strengths: string[];
  gaps: string[];
  session_insights: { day: number; olq: string; text: string }[];
};

export async function getJourneyInsights(payload: {
  baseline_scores: Record<string, number>;
  reflections: { session_number: number; olq_focus: string; prompt: string; response: string }[];
}): Promise<JourneyInsights> {
  return callAi<JourneyInsights>("journey_insights", payload);
}
