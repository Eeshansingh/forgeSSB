# Launch checklist

Things to settle before a public launch. Each item says why it's open.

- [ ] **AI rate limit is per server instance.** `api/_lib/rate-limit.ts` keeps counts in memory (40 calls and 6 full analyses per visitor per 10 minutes). Vercel runs several instances, so the real ceiling is higher, and a script can fake the Origin header. A shared store (for example Upstash Redis) would close this, but it's a paid service. Eeshan decided on 2026-12-05 to leave it for now. Revisit before launch or if Anthropic spend jumps.
- [ ] **Anonymous visitors on one browser share saved answers.** Saved answers are keyed by the signed-in user, or by the browser's anonymous id when nobody is signed in. Two people who use the same browser without signing in share that id. Low risk (they'd also share the free attempt count). Revisit if shared devices turn out common.
