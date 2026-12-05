import { callAi, type AttemptRef } from "./claude";
import type { PracticeFeedback } from "./anthropic";

// The prompts for these tasks live server-side in api/_lib/prompts.ts.

export async function getSRTPracticeFeedback(situation: string, response: string, targetOlq?: string) {
  return callAi<PracticeFeedback>("srt_practice", { situation, response, targetOlq });
}

export async function getSRTFullAnalysis(
  responses: { situation: string; response: string }[],
  attempt?: AttemptRef,
) {
  return callAi("srt_full", { responses }, attempt);
}
