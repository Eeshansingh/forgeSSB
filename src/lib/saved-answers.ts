// Keeps a candidate's answers in localStorage while they type, so a refresh, a closed tab
// or a failed analysis never loses them. Entries expire after a day.

const PREFIX = "forgessb_saved_";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

// Every key is scoped to whoever is using the device: the signed-in user, or this
// browser's anonymous id. A shared phone never shows one candidate another's answers.
// Read synchronously from the Supabase session that supabase-js keeps in localStorage.
export function currentOwner(): string {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && /^sb-.+-auth-token$/.test(k)) {
        const id = JSON.parse(localStorage.getItem(k) ?? "null")?.user?.id;
        if (typeof id === "string" && id) return `u_${id}`;
      }
    }
    const anon = localStorage.getItem("forgessb_anonymous_id");
    return anon ? `a_${anon}` : "a_none";
  } catch {
    return "a_none";
  }
}

const fullKey = (key: string) => `${PREFIX}${currentOwner()}_${key}`;

type Entry<T> = { savedAt: number; data: T };

export function saveAnswers<T>(key: string, data: T): void {
  try {
    const entry: Entry<T> = { savedAt: Date.now(), data };
    localStorage.setItem(fullKey(key), JSON.stringify(entry));
  } catch {
    // Storage full or blocked: the in-memory answers still work for this visit.
  }
}

export function loadAnswers<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(fullKey(key));
    if (!raw) return null;
    const entry = JSON.parse(raw) as Entry<T>;
    if (typeof entry?.savedAt !== "number" || Date.now() - entry.savedAt > MAX_AGE_MS) {
      localStorage.removeItem(fullKey(key));
      return null;
    }
    return entry.data;
  } catch {
    return null;
  }
}

export function clearAnswers(key: string): void {
  try {
    localStorage.removeItem(fullKey(key));
  } catch {
    // Nothing to clear.
  }
}

// On sign-out: remove every saved answer on this device, for every owner.
export function clearAllAnswers(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // Nothing to clear.
  }
}

// A test in progress or waiting for its analysis.
export type SavedTest<R> = {
  items: string[];
  index: number;
  responses: R[];
  current: string;
  done: boolean;
};
