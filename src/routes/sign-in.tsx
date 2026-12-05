import { createFileRoute, Link } from "@tanstack/react-router";
import { useId, useState } from "react";
import { confirmAgeHere } from "@/lib/age-gate";
import { signInWithGoogle } from "@/lib/supabase";

export const Route = createFileRoute("/sign-in")({
  head: () => ({
    meta: [
      { title: "Sign in · ForgeSSB" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SignInPage,
});

function SignInPage() {
  const checkboxId = useId();
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function continueWithGoogle() {
    if (!adult) return;
    setBusy(true);
    setFailed(false);
    confirmAgeHere();
    try {
      await signInWithGoogle();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-md flex-col justify-center gap-6 px-6 py-16">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-gold">Sign in</p>
      <h1 className="font-serif text-3xl text-foreground">Save your results to an account.</h1>
      <p className="text-muted-foreground">
        Accounts are for candidates aged 18 and over for now. Under 18? You can still take a free WAT or SRT
        without signing in.
      </p>

      <label htmlFor={checkboxId} className="flex cursor-pointer items-start gap-3 border border-border p-4">
        <input
          id={checkboxId}
          type="checkbox"
          checked={adult}
          onChange={(e) => setAdult(e.target.checked)}
          className="mt-0.5 h-5 w-5 accent-[var(--color-gold,#c9a84c)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        />
        <span className="text-foreground">I am 18 or older.</span>
      </label>

      <button
        type="button"
        onClick={() => void continueWithGoogle()}
        disabled={!adult || busy}
        className="bg-gold px-6 py-3.5 text-sm font-medium uppercase tracking-[0.18em] text-primary-foreground transition-opacity disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
      >
        {busy ? "Opening Google…" : "Continue with Google"}
      </button>

      {failed && (
        <p role="alert" className="text-sm text-danger">
          Google sign-in didn't open. Check your connection and try again.
        </p>
      )}

      <Link to="/tests" className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">
        Take a test without signing in
      </Link>
    </div>
  );
}
