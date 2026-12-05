// 18+ only until a parental-consent flow exists (DPDP: verifiable parental consent is
// required for anyone under 18). The candidate confirms their age before Google sign-in;
// the confirmation is kept on this device until sign-in, then saved on the account as
// user_metadata.age_confirmed_at.

const KEY = "forgessb_age_confirmed";

export function ageConfirmedHere(): boolean {
  try {
    return localStorage.getItem(KEY) === "yes";
  } catch {
    return false;
  }
}

export function confirmAgeHere(): void {
  try {
    localStorage.setItem(KEY, "yes");
  } catch {
    // Private mode: the account still records it after sign-in.
  }
}

export function forgetAgeHere(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}

export function accountHasConfirmedAge(user: { user_metadata?: Record<string, unknown> } | null | undefined): boolean {
  return typeof user?.user_metadata?.age_confirmed_at === "string";
}
