import { useEffect, useRef, useState } from "react";
import { accountHasConfirmedAge, ageConfirmedHere, confirmAgeHere } from "@/lib/age-gate";
import { supabase, signOut } from "@/lib/supabase";

type MaybeUser = { user_metadata?: Record<string, unknown> } | null;

// Accounts created before the 18+ check have no age_confirmed_at. Ask once; under-18s
// are signed out, and their account stays until a deletion flow exists.
export function AgeCheck({ user }: { user: MaybeUser }) {
  const [saving, setSaving] = useState(false);
  const [declined, setDeclined] = useState(false);
  const firstButton = useRef<HTMLButtonElement>(null);
  const needsCheck = !!user && !accountHasConfirmedAge(user) && !ageConfirmedHere();

  useEffect(() => {
    if (needsCheck) firstButton.current?.focus();
  }, [needsCheck]);

  if (declined) {
    return (
      <Dialog title="You've been signed out.">
        <p className="text-muted-foreground">
          Accounts are for candidates aged 18 and over for now. You can still take a free WAT or SRT without
          signing in.
        </p>
        <button
          type="button"
          onClick={() => setDeclined(false)}
          className="self-start border border-gold px-5 py-3 font-mono text-xs uppercase tracking-[0.2em] text-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        >
          Close
        </button>
      </Dialog>
    );
  }
  if (!needsCheck) return null;

  async function confirm() {
    setSaving(true);
    confirmAgeHere();
    await supabase.auth.updateUser({ data: { age_confirmed_at: new Date().toISOString() } });
    setSaving(false);
  }

  async function decline() {
    await signOut();
    setDeclined(true);
  }

  return (
    <Dialog title="Are you 18 or older?">
      <p className="text-muted-foreground">
        Accounts are for candidates aged 18 and over for now. Please confirm your age to keep using your account.
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <button
          ref={firstButton}
          type="button"
          disabled={saving}
          onClick={() => void confirm()}
          className="bg-gold px-5 py-3 text-sm font-medium uppercase tracking-[0.16em] text-primary-foreground disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
        >
          I'm 18 or older
        </button>
        <button
          type="button"
          onClick={() => void decline()}
          className="border border-border px-5 py-3 text-sm font-medium uppercase tracking-[0.16em] text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
        >
          I'm under 18
        </button>
      </div>
    </Dialog>
  );
}

function Dialog({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 px-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="age-check-title"
        className="flex w-full max-w-md flex-col gap-5 border border-gold bg-surface-1 p-6"
      >
        <h2 id="age-check-title" className="font-serif text-2xl text-foreground">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}
