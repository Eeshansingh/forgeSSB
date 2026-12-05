import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { saveAnswers, loadAnswers, clearAnswers, type SavedTest } from "@/lib/saved-answers";
import { WAT_WORDS } from "@/lib/wat-data";

export const Route = createFileRoute("/tests/wat/full/test")({
  head: () => ({
    meta: [
      { title: "WAT — Live Assessment — ForgeSSB" },
      { name: "description", content: "Word Association Test — live assessment in progress." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: WatTestScreen,
});

const SAVE_KEY = "wat_full";
const SECONDS_PER_WORD = 15;

function WatTestScreen() {
  const navigate = useNavigate();
  const stored = sessionStorage.getItem("wat_word_count");
  // A test interrupted by a refresh picks up where it stopped.
  const [restored] = useState(() => {
    const saved = loadAnswers<SavedTest<{ word: string; response: string }>>(SAVE_KEY);
    return saved && !saved.done && saved.items?.length ? saved : null;
  });
  const TOTAL_WORDS = restored ? restored.items.length : stored ? Math.min(parseInt(stored), WAT_WORDS.length) : 60;
  const words = useMemo(() => {
    if (restored) return restored.items;
	  const shuffled = [...WAT_WORDS].sort(() => Math.random() - 0.5);
	  return shuffled.slice(0, TOTAL_WORDS);
  }, [TOTAL_WORDS, restored]);
  const [index, setIndex] = useState(restored?.index ?? 0);
  const [response, setResponse] = useState(restored?.current ?? "");
  const [timeLeft, setTimeLeft] = useState(SECONDS_PER_WORD);
  const [prevIndex, setPrevIndex] = useState(index);
  const [allResponses, setAllResponses] = useState<{ word: string; response: string }[]>(restored?.responses ?? []);

  // Set once the last answer is in, so the in-progress save can't overwrite the finished one.
  const finishedRef = useRef(false);
  useEffect(() => {
    if (finishedRef.current) return;
    saveAnswers<SavedTest<{ word: string; response: string }>>(SAVE_KEY, { items: words, index, responses: allResponses, current: response, done: false });
  }, [words, index, allResponses, response]);
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const word = words[index];
  const isLast = index >= TOTAL_WORDS - 1;

  if (index !== prevIndex) {
    setPrevIndex(index);
    setTimeLeft(SECONDS_PER_WORD);
  }

  useEffect(() => {
    inputRef.current?.focus();
  }, [index]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimeLeft((t) => {
        if (t <= 1) {
          clearInterval(interval);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [index]);

  useEffect(() => {
    if (timeLeft !== 0) return;
    advance();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft]);

  function advance() {
    const updated = [...allResponses, { word, response }];
    setAllResponses(updated);
    if (isLast) {
      finishedRef.current = true;
      sessionStorage.setItem("wat_responses", JSON.stringify(updated));
      saveAnswers<SavedTest<{ word: string; response: string }>>(SAVE_KEY, { items: words, index, responses: updated, current: "", done: true });
      navigate({ to: "/tests/wat/full/results" });
      return;
    }
    setIndex((i) => i + 1);
    setResponse("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    advance();
  }

  function endSession() {
    setShowEndConfirm(true);
  }

  const progressPct = ((index + 1) / TOTAL_WORDS) * 100;
  const timerPct = (timeLeft / SECONDS_PER_WORD) * 100;

  const timerTone =
    timeLeft <= 4 ? "text-danger" : timeLeft <= 8 ? "text-amber" : "text-gold";

  const timerBarColour =
    timeLeft <= 4 ? "bg-danger" : timeLeft <= 8 ? "bg-amber" : "bg-gold";

  const mins = Math.floor(timeLeft / 60);
  const secs = timeLeft % 60;
  const timerText = `${mins}:${secs.toString().padStart(2, "0")}`;

  return (
    <div className="fixed inset-0 flex flex-col bg-background">
      {/* TOP BAR */}
      <header className="border-b border-border/50">
        <div className="mx-auto max-w-5xl px-4 py-4 sm:px-8 sm:py-5">
          <div className="flex items-center gap-4 sm:gap-6">
            <div className="font-mono text-xs uppercase tracking-[0.25em] text-gold">
              WAT · Live
            </div>
            <div className="flex-1">
              <div className="mb-1.5 flex items-center justify-between font-mono text-xs">
                <span className="text-muted-foreground">PROGRESS</span>
                <span className="text-foreground">
                  {String(index + 1).padStart(2, "0")} / {TOTAL_WORDS}
                </span>
              </div>
              <div className="h-px w-full bg-border">
                <div
                  className="h-full bg-gold transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={endSession}
              className="shrink-0 border border-border/50 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:border-destructive/50 hover:text-destructive"
            >
              ✕ End
            </button>
          </div>
          {showEndConfirm && (
            <div className="mt-3 flex flex-col gap-3 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[11px] text-muted-foreground">
                End this session? Your progress will be lost.
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    clearAnswers(SAVE_KEY);
                    navigate({ to: "/tests" });
                  }}
                  className="border border-gold bg-gold/10 px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-gold transition-all hover:bg-gold hover:text-primary-foreground"
                >
                  Yes, End Session
                </button>
                <button
                  type="button"
                  onClick={() => setShowEndConfirm(false)}
                  className="px-4 py-1.5 font-mono text-[10px] uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground"
                >
                  Continue
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      {/* CENTRE */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden px-4 sm:px-6">
        <div className="absolute inset-0 grid-texture opacity-40" aria-hidden="true" />
        <div className="relative w-full max-w-3xl">
          <p className="text-center font-mono text-[10px] uppercase tracking-[0.4em] text-gold/70">
            Stimulus
          </p>
          <h1
            key={index}
            className="animate-word-in mt-4 text-center font-serif font-semibold uppercase leading-none text-foreground sm:mt-6"
            style={{ fontSize: "clamp(2.5rem, 11vw, 7rem)", letterSpacing: "0.05em" }}
          >
            {word}
          </h1>
          <form onSubmit={handleSubmit} className="mt-8 sm:mt-12">
            <input
              ref={inputRef}
              type="text"
              value={response}
              onChange={(e) => setResponse(e.target.value)}
              placeholder="Your response..."
              autoComplete="off"
              className="w-full border-b-2 border-border bg-surface-1/40 px-4 py-3 text-center font-serif text-xl text-foreground placeholder:font-sans placeholder:text-sm placeholder:uppercase placeholder:tracking-[0.2em] placeholder:text-muted-foreground/70 focus:border-gold focus:bg-surface-1 focus:outline-none sm:px-5 sm:py-4 sm:text-2xl"
            />
            <div className="mt-4 flex items-center justify-center gap-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground hidden sm:block">
                Press Enter to submit · Auto-advance on timer
              </p>
              <button
                type="submit"
                className="sm:hidden border border-gold/60 bg-gold/10 px-8 py-3 font-mono text-xs uppercase tracking-[0.2em] text-gold active:bg-gold/20"
              >
                Submit →
              </button>
              <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground sm:hidden">
                Auto-advances on timer
              </p>
            </div>
          </form>
        </div>
      </div>

      {/* BOTTOM TIMER */}
      <footer className="border-t border-border/50 px-4 py-4 sm:px-8 sm:py-6">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-end justify-between">
            <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-muted-foreground">
              Time Remaining
            </p>
            <p className={`font-mono text-4xl font-medium tabular-nums sm:text-5xl ${timerTone}`}>
              {timerText}
            </p>
          </div>
          <div className="mt-3 h-1 w-full bg-border/60">
            <div
              className={`h-full transition-all duration-1000 ease-linear ${timerBarColour}`}
              style={{ width: `${timerPct}%` }}
            />
          </div>
        </div>
      </footer>
    </div>
  );
}