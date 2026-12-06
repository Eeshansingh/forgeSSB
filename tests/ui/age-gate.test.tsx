// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({
  signInWithOAuth: vi.fn(async () => ({ error: null })),
  updateUser: vi.fn(async () => ({ error: null })),
  signOut: vi.fn(async () => ({ error: null })),
  onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe() {} } } })),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth, rpc: vi.fn(), from: vi.fn() }) }));
const analytics = vi.hoisted(() => ({ identifyUser: vi.fn(), resetAnalyticsUser: vi.fn() }));
vi.mock("../../src/lib/analytics", () => analytics);

import { signInWithGoogle, signOut } from "../../src/lib/supabase";
import { ageConfirmedHere, confirmAgeHere } from "../../src/lib/age-gate";
import { AgeCheck } from "../../src/components/AgeCheck";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The module-level auth listener in src/lib/supabase.ts, captured before clearAllMocks runs.
const onAuth = (auth.onAuthStateChange.mock.calls[0] as unknown as [(e: string, s: unknown) => void])[0];

let assign: ReturnType<typeof vi.fn>;
beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  assign = vi.fn();
  vi.stubGlobal("location", { ...window.location, assign, origin: "https://forgessb.com" });
});
afterEach(() => vi.unstubAllGlobals());

describe("18+ before sign-in", () => {
  it("sends a candidate who hasn't confirmed their age to /sign-in, not to Google", async () => {
    await signInWithGoogle();
    expect(assign).toHaveBeenCalledWith("/sign-in");
    expect(auth.signInWithOAuth).not.toHaveBeenCalled();
  });

  it("goes to Google once the candidate has confirmed", async () => {
    confirmAgeHere();
    await signInWithGoogle();
    expect(assign).not.toHaveBeenCalled();
    expect(auth.signInWithOAuth).toHaveBeenCalledWith({ provider: "google", options: { redirectTo: "https://forgessb.com" } });
  });

  it("forgets the confirmation on sign-out, so the next person on a shared phone is asked", async () => {
    confirmAgeHere();
    await signOut();
    expect(ageConfirmedHere()).toBe(false);
  });
});

describe("accounts made before the check", () => {
  let root: Root;
  let host: HTMLDivElement;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("asks a signed-in user with no confirmation, and saves a yes on the account", async () => {
    act(() => root.render(<AgeCheck user={{ user_metadata: {} }} />));
    expect(host.textContent).toContain("Are you 18 or older?");
    const yes = [...host.querySelectorAll("button")].find((b) => b.textContent === "I'm 18 or older")!;
    await act(async () => yes.click());
    expect(auth.updateUser).toHaveBeenCalledWith({ data: { age_confirmed_at: expect.any(String) } });
  });

  it("keeps asking, with a message, when saving the answer fails", async () => {
    auth.updateUser.mockResolvedValueOnce({ error: new Error("offline") } as never);
    act(() => root.render(<AgeCheck user={{ user_metadata: {} }} />));
    const yes = [...host.querySelectorAll("button")].find((b) => b.textContent === "I'm 18 or older")!;
    await act(async () => yes.click());
    expect(host.textContent).toContain("We couldn't save that.");
    expect(yes.disabled).toBe(false);
    expect(ageConfirmedHere()).toBe(false);
  });

  it("signs out a user who says they are under 18", async () => {
    act(() => root.render(<AgeCheck user={{ user_metadata: {} }} />));
    const no = [...host.querySelectorAll("button")].find((b) => b.textContent === "I'm under 18")!;
    await act(async () => no.click());
    expect(auth.signOut).toHaveBeenCalled();
    expect(host.textContent).toContain("You've been signed out.");
  });

  it("asks nothing of an account that already confirmed, or of signed-out visitors", () => {
    act(() => root.render(<AgeCheck user={{ user_metadata: { age_confirmed_at: "2026-12-05T00:00:00Z" } }} />));
    expect(host.textContent).toBe("");
    act(() => root.render(<AgeCheck user={null} />));
    expect(host.textContent).toBe("");
  });
});

describe("analytics", () => {
  it("identifies a signed-in user to PostHog by account id only, never by email", () => {
    onAuth("SIGNED_IN", { user: { id: "user-123", email: "cadet@example.com", user_metadata: { age_confirmed_at: "x" } } });
    expect(analytics.identifyUser).toHaveBeenCalledWith("user-123");
    expect(JSON.stringify(analytics.identifyUser.mock.calls)).not.toContain("cadet@example.com");
  });

  it("forgets the user in PostHog on sign-out", async () => {
    await signOut();
    expect(analytics.resetAnalyticsUser).toHaveBeenCalled();
  });
});
