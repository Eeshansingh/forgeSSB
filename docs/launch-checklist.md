# Launch checklist

Things to settle before a public launch. Each item says why it's open.

- [ ] **AI rate limit is per server instance.** `api/_lib/rate-limit.ts` keeps counts in memory (40 calls and 6 full analyses per visitor per 10 minutes). Vercel runs several instances, so the real ceiling is higher, and a script can fake the Origin header. A shared store (for example Upstash Redis) would close this, but it's a paid service. Eeshan decided on 2026-12-05 to leave it for now. Revisit before launch or if Anthropic spend jumps.
