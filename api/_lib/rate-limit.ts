// Per-visitor request limit, kept in this server instance's memory.
// Vercel reuses warm instances, so this stops a single client hammering the endpoint,
// but separate instances keep separate counts. A shared store would make it exact.

const WINDOW_MS = 10 * 60 * 1000;
// A 5-minute mock interview makes up to ~25 calls; a drill makes 10.
const MAX_CALLS = 40;
// Full analyses (WAT/SRT full, baseline, insights, interview report) are the costly ones.
const MAX_HEAVY_CALLS = 6;
const MAX_TRACKED = 10_000;

type Bucket = { calls: number[]; heavy: number[] };
const buckets = new Map<string, Bucket>();

function prune(times: number[], now: number) {
  while (times.length && now - times[0] >= WINDOW_MS) times.shift();
}

export function allow(key: string, heavy: boolean, now = Date.now()): { ok: true } | { ok: false; retryAfterSeconds: number } {
  let b = buckets.get(key);
  if (!b) {
    if (buckets.size >= MAX_TRACKED) {
      const oldest = buckets.keys().next().value;
      if (oldest !== undefined) buckets.delete(oldest);
    }
    b = { calls: [], heavy: [] };
    buckets.set(key, b);
  }
  prune(b.calls, now);
  prune(b.heavy, now);

  const full = b.calls.length >= MAX_CALLS ? b.calls : heavy && b.heavy.length >= MAX_HEAVY_CALLS ? b.heavy : null;
  if (full) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((full[0] + WINDOW_MS - now) / 1000)) };
  }
  b.calls.push(now);
  if (heavy) b.heavy.push(now);
  return { ok: true };
}

export function resetRateLimits() {
  buckets.clear();
}
