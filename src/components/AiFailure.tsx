import { Link } from "@tanstack/react-router";

type Props = {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
  backTo?: string;
  backLabel?: string;
  className?: string;
  // Shown only on screens that really keep the candidate's answers on this device.
  savedNote?: boolean;
};

// Shown when an AI call fails. Try again sends the same request once more; the
// candidate's answers are kept (see lib/saved-answers.ts).
export function AiFailure({ message, onRetry, retrying = false, backTo, backLabel, className, savedNote = true }: Props) {
  return (
    <div role="alert" className={className ?? "flex min-h-screen flex-col items-center justify-center gap-6 px-6 text-center"}>
      <p className="font-mono text-xs uppercase tracking-[0.3em] text-danger">{message}</p>
      {savedNote && <p className="max-w-[40ch] text-sm text-muted-foreground">Your answers are saved on this device.</p>}
      <div className="flex flex-wrap items-center justify-center gap-4">
        <button
          type="button"
          onClick={onRetry}
          autoFocus
          disabled={retrying}
          className="border border-gold bg-gold px-6 py-3 font-mono text-xs uppercase tracking-[0.2em] text-primary-foreground hover:bg-gold/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold disabled:opacity-60"
        >
          {retrying ? "Trying again…" : "Try again"}
        </button>
        {backTo && (
          <Link
            to={backTo}
            className="border border-gold px-6 py-3 font-mono text-xs uppercase tracking-[0.2em] text-gold hover:bg-gold hover:text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            {backLabel ?? "Back"}
          </Link>
        )}
      </div>
    </div>
  );
}
