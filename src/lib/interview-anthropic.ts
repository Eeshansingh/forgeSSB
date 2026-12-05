import { callAi, type AttemptRef } from "./claude";

export const INTERVIEW_SECONDS = 5 * 60;
export const OFFICER_NAME = "Colonel R. Menon";
export const OFFICER_SHORT = "Col. Menon";
export const OPENING_LINE = "Come in. Sit down, relax. Tell me your name, and where you have come from.";
export const FAREWELL_LINE = "Alright. Thank you. You may go.";
export const ENDED_LINE = "That will be all. This interview is concluded. You may leave.";
// Hard stop on exchanges in case the clock is somehow never reached.
export const MAX_EXCHANGES = 24;

export type Conduct = "ok" | "lapse" | "serious";
export type TurnKind = "rapport" | "bundle" | "probe" | "new_area" | "closing";
export type InterviewTurn = {
  question: string;
  answer: string;
  kind?: TurnKind;
  conduct?: Conduct;
  conductReason?: string;
  repeats?: number;
};

// A lapse costs 1 point, a serious lapse costs 2. At 3 points the officer ends the interview.
export const LAPSE_LIMIT = 3;
export const lapsePoints = (c: Conduct | undefined) => (c === "serious" ? 2 : c === "lapse" ? 1 : 0);

// The officer and report prompts live server-side in api/_lib/prompts.ts.

export type OfficerTurn = { conduct: Conduct; reason: string; kind: TurnKind; say: string };

export async function getOfficerTurn(opts: {
  turns: InterviewTurn[];
  secondsLeft: number;
  lapseCount: number;
  closing: boolean;
}): Promise<OfficerTurn> {
  const out = await callAi<OfficerTurn>("interview_turn", opts);
  const conduct: Conduct = out.conduct === "lapse" || out.conduct === "serious" ? out.conduct : "ok";
  const kinds: TurnKind[] = ["rapport", "bundle", "probe", "new_area", "closing"];
  const kind = kinds.includes(out.kind) ? out.kind : "probe";
  return { conduct, reason: String(out.reason ?? ""), kind, say: String(out.say ?? "").trim() };
}

export type InterviewAnalysis = {
  summary: string;
  olq_scores: Record<string, number>;
  bundle?: string;
  conduct?: { rating: "Composed" | "Lapses noted" | "Ended early"; notes: string };
  profile: { background: string; claims_to_prepare: string[]; gaps_shown: string[] };
  strong_moments: { quote: string; read: string }[];
  weak_moments: { quote: string; issue: string; stronger: string }[];
  next_steps: string[];
  officer_note: string;
};

export async function getInterviewAnalysis(
  turns: InterviewTurn[],
  endedEarly = false,
  attempt?: AttemptRef,
): Promise<InterviewAnalysis> {
  return callAi<InterviewAnalysis>("interview_analysis", { turns, endedEarly }, attempt);
}
