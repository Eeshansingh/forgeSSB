import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { getSRTFullAnalysis } from "@/lib/srt-anthropic";
import { supabase, updateTestAttempt, formatDisplayName, signInWithGoogle } from "@/lib/supabase";
import { AiFailure } from "@/components/AiFailure";
import { loadAnswers, clearAnswers, type SavedTest } from "@/lib/saved-answers";
import { AnalysisLoading } from "@/components/AnalysisLoading";
import { TestResultsReport, type ResultsAnalysis } from "@/components/results/TestResultsReport";

export const Route = createFileRoute("/tests/srt/full/results")({
  head: () => ({
    meta: [
      { title: "Assessment Complete — SRT Results — ForgeSSB" },
      { name: "description", content: "OLQ scores and AI pattern analysis from your SRT simulation." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: ResultsPage,
});

type SrtResponse = { situation: string; response: string };
type AuthUser = { email?: string | null; user_metadata?: { full_name?: string } } | null;

function ResultsPage() {
  const [analysis, setAnalysis] = useState<ResultsAnalysis | null>(null);
  const [responses, setResponses] = useState<SrtResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser>(null);
  const [showFirstAttemptPrompt, setShowFirstAttemptPrompt] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    const run = async () => {
      setLoading(true);
      setError(null);
      try {
        const saved = loadAnswers<SavedTest<{ situation: string; response: string }>>("srt_full");
        // A finished run saved on this device is newer than any copy left in this tab.
        const stored =
          saved?.done ? JSON.stringify(saved.responses) : sessionStorage.getItem("srt_responses");
        if (!stored) {
          setError("No responses found. Please complete the test first.");
          return;
        }

        const parsed: SrtResponse[] = JSON.parse(stored);
        setResponses(parsed);

        const { data } = await supabase.auth.getUser();
        const authUser = (data.user as AuthUser) ?? null;
        setUser(authUser);
        if (!authUser && Number(localStorage.getItem("forgessb_attempt_count") ?? "0") === 1) {
          setShowFirstAttemptPrompt(true);
        }

        // The server saves the score with the analysis; the browser only saves the answers.
        const attemptId = sessionStorage.getItem("forgessb_current_attempt_id");
        const attempt = attemptId
          ? { id: attemptId, anonymousId: localStorage.getItem("forgessb_anonymous_id") ?? undefined }
          : undefined;
        const dataAnalysis = (await getSRTFullAnalysis(parsed, attempt)) as ResultsAnalysis;
        setAnalysis(dataAnalysis);
        clearAnswers("srt_full");

        if (attemptId) {
          const fullName = authUser?.user_metadata?.full_name as string | undefined;
          const displayName = fullName ? formatDisplayName(fullName) : undefined;
          await updateTestAttempt(
            attemptId,
            parsed as unknown as { word: string; response: string }[],
            dataAnalysis as unknown as object,
            parsed.length,
            undefined,
            displayName
          );
        }
      } catch (err) {
        console.error(err);
        setError("We could not score your answers.");
      } finally {
        setLoading(false);
      }
    };

    void run();
  }, [retryCount]);

  if (loading) {
    return <AnalysisLoading />;
  }

  if (error && responses.length) {
    return (
      <AiFailure
        message={error}
        onRetry={() => setRetryCount((c) => c + 1)}
        backTo="/tests/srt/full/instructions"
        backLabel="Return to Instructions"
      />
    );
  }

  if (error || !analysis) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-6">
        <p className="font-mono text-xs uppercase tracking-[0.3em] text-danger">
          {error ?? "Something went wrong."}
        </p>
        <Link
          to="/tests/srt/full/instructions"
          className="border border-gold px-6 py-3 font-mono text-xs uppercase tracking-[0.2em] text-gold hover:bg-gold hover:text-primary-foreground"
        >
          Return to Instructions
        </Link>
      </div>
    );
  }

  return (
    <TestResultsReport
      testType="srt"
      mode="full"
      analysis={analysis}
      responses={responses}
      user={user}
      showFirstAttemptPrompt={showFirstAttemptPrompt}
      onSignIn={() => void signInWithGoogle()}
    />
  );
}
