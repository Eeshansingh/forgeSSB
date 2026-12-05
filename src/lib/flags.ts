// Feature switches. Each is off unless its VITE_FLAG_* variable is "true" at build time.
//
// leaderboard: the leaderboard pages, the nav links, and the WAT and SRT results-page
// percentile lines and rank table. Off until a server-side ranking function exists: those
// pieces read test_attempts from the browser, which only sees the candidate's own attempts,
// so any rank they compute compares the candidate with themself. The Journey rank
// (get_user_rank, computed in the database) is not covered by this flag.
export const FLAGS = {
  leaderboard: import.meta.env.VITE_FLAG_LEADERBOARD === "true",
} as const;
