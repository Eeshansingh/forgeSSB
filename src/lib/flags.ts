// Feature switches. Each is off unless its VITE_FLAG_* variable is "true" at build time.
//
// leaderboard: the leaderboard pages, the nav link, and the rank and percentile lines on
// results pages. Off until a server-side ranking function exists: the browser can only
// read the candidate's own attempts, so any rank it computes compares them with themself.
export const FLAGS = {
  leaderboard: import.meta.env.VITE_FLAG_LEADERBOARD === "true",
} as const;
