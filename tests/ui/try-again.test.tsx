// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiFailure } from "../../src/components/AiFailure";
import { callAi, AiError } from "../../src/lib/claude";
import { saveAnswers, loadAnswers, clearAnswers, clearAllAnswers, adoptAnonymousAnswers, type SavedTest } from "../../src/lib/saved-answers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type R = { word: string; response: string };
const inProgress: SavedTest<R> = {
  items: ["DUTY", "HOPE", "TEAM"],
  index: 1,
  responses: [{ word: "DUTY", response: "Duty comes before comfort." }],
  current: "Hope keeps a team mov",
  done: false,
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("answers are saved on this device", () => {
  it("keeps finished answers and the half-typed one across a reload", () => {
    saveAnswers("wat_full", inProgress);
    // A reload starts with fresh memory: only localStorage is left.
    expect(loadAnswers<SavedTest<R>>("wat_full")).toEqual(inProgress);
  });

  it("forgets them after a day", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T10:00:00Z"));
    saveAnswers("wat_full", inProgress);
    vi.setSystemTime(new Date("2026-12-02T10:00:01Z"));
    expect(loadAnswers("wat_full")).toBeNull();
  });

  it("clears them once the report is in", () => {
    saveAnswers("wat_full", inProgress);
    clearAnswers("wat_full");
    expect(loadAnswers("wat_full")).toBeNull();
  });

  it("never shows one candidate another's answers on a shared device", () => {
    const signIn = (id: string) =>
      localStorage.setItem("sb-tyziltwsxqsphdhbkkhj-auth-token", JSON.stringify({ user: { id } }));
    signIn("user-a");
    saveAnswers("wat_full", inProgress);
    signIn("user-b");
    expect(loadAnswers("wat_full")).toBeNull();
    localStorage.removeItem("sb-tyziltwsxqsphdhbkkhj-auth-token");
    localStorage.setItem("forgessb_anonymous_id", "anon-1");
    expect(loadAnswers("wat_full")).toBeNull();
    signIn("user-a");
    expect(loadAnswers("wat_full")).toEqual(inProgress);
  });

  it("clears every candidate's saved answers on sign-out", () => {
    localStorage.setItem("forgessb_anonymous_id", "anon-1");
    saveAnswers("wat_full", inProgress);
    saveAnswers("drill", { x: 1 });
    localStorage.setItem("forgessb_keep_me", "1");
    clearAllAnswers();
    expect(loadAnswers("wat_full")).toBeNull();
    expect(loadAnswers("drill")).toBeNull();
    expect(localStorage.getItem("forgessb_keep_me")).toBe("1");
  });

  it("keeps an anonymous candidate's answers when they sign in mid-test", () => {
    localStorage.setItem("forgessb_anonymous_id", "anon-1");
    saveAnswers("wat_full", inProgress);
    localStorage.setItem("sb-tyziltwsxqsphdhbkkhj-auth-token", JSON.stringify({ user: { id: "user-a" } }));
    adoptAnonymousAnswers("user-a");
    expect(loadAnswers("wat_full")).toEqual(inProgress);
  });

  it("survives junk in storage", () => {
    localStorage.setItem("forgessb_anonymous_id", "anon-1");
    localStorage.setItem("forgessb_saved_a_anon-1_wat_full", "{not json");
    expect(loadAnswers("wat_full")).toBeNull();
  });
});

describe("Try again", () => {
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

  it("sends the same request again once per click, with the saved answers", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { code: "bad_reply" } }), { status: 502 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ result: { score: 7 } }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    saveAnswers("wat_full", { ...inProgress, done: true });
    const run = () => callAi("wat_full", { responses: loadAnswers<SavedTest<R>>("wat_full")!.responses });

    // First call fails: the page shows the failure state.
    await expect(run()).rejects.toBeInstanceOf(AiError);

    let result: unknown;
    const onRetry = vi.fn(async () => {
      result = await run();
    });
    act(() => root.render(<AiFailure message="We could not score your answers." onRetry={onRetry} />));

    expect(host.textContent).toContain("We could not score your answers.");
    expect(host.textContent).toContain("Your answers are saved on this device.");
    expect(host.textContent).not.toMatch(/bad_reply|502|\{/);

    const button = host.querySelector("button")!;
    expect(button.textContent).toBe("Try again");
    await act(async () => button.click());

    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][1].body).toBe(fetchMock.mock.calls[0][1].body);
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({
      task: "wat_full",
      input: { responses: [{ word: "DUTY", response: "Duty comes before comfort." }] },
    });
    expect(result).toEqual({ score: 7 });
  });

  it("can't be pressed twice while a retry is running", () => {
    const onRetry = vi.fn();
    act(() => root.render(<AiFailure message="We could not score this answer." onRetry={onRetry} retrying />));
    const button = host.querySelector("button")!;
    expect(button.disabled).toBe(true);
    expect(button.textContent).toBe("Trying again…");
    button.click();
    expect(onRetry).not.toHaveBeenCalled();
  });
});
