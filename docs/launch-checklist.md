# Launch checklist

Things to settle before a public launch. Each item says why it's open.

- [ ] **AI rate limit is per server instance.** `api/_lib/rate-limit.ts` keeps counts in memory (40 calls and 6 full analyses per visitor per 10 minutes). Vercel runs several instances, so the real ceiling is higher, and a script can fake the Origin header. A shared store (for example Upstash Redis) would close this, but it's a paid service. Eeshan decided on 2026-12-05 to leave it for now. Revisit before launch or if Anthropic spend jumps.
- [ ] **Anonymous visitors on one browser share saved answers.** Saved answers are keyed by the signed-in user, or by the browser's anonymous id when nobody is signed in. Two people who use the same browser without signing in share that id. Low risk (they'd also share the free attempt count). Revisit if shared devices turn out common.
- [ ] **Users can't delete their own data yet.** India's DPDP Act lets a user ask for their data to be erased, and the bot's /delete command promises it. Since Fix A the browser can no longer delete test attempts (and never could delete them safely). Build a server-side delete before public launch: a Vercel function that verifies the caller's session, then deletes their rows in test_attempts, journey_days, baseline_responses, sessions and profiles, and the auth user, with the service role. It should also cover attempts they made anonymously before signing in (claimed attempts already carry their user id). Wire the bot's /delete to the same function.
- [ ] **A full WAT is slow to score.** Measured on production on 2026-12-05 with `claude-sonnet-5-5`:
  - 10 words: 36 s in the browser (23 s in the model), 1,672 input and 2,927 output tokens, about $0.033.
  - 60 words (the real test): 29 s in the browser (28 s in the model), 3,439 input and 3,616 output tokens, about $0.043.

  Cost is at $2 per million input and $10 per million output tokens. Output tokens drive both the time and the cost, and they barely grow with the word count. Fix in the cost work: a shorter report, streaming the report, or a lower effort setting, checked against `evals/` first.
- [ ] **True AI cost per test** (measured 2026-12-05, list prices, about ₹88 per US$; check the rate):
  - Full WAT (60 words, one Sonnet call): about $0.043, ₹3.8.
  - Full SRT (60 situations, one Sonnet call): about $0.042, ₹3.7.
  - Interview: up to 24 officer turns on Haiku at about $0.0004 each, plus one Sonnet analysis at about $0.023. About $0.03, ₹2.7.
  - Practice: about $0.0005 per answer on Haiku (₹0.04), so 60 practice answers cost about ₹2.6.
  - A bad reply is retried once, so the worst case is double.
  - The old ₹26 figure most likely came from practice feedback on Haiku 4.5 ($1/$5 per million tokens): 60 answers at about $0.0045 each is about $0.27, ₹24 to ₹26.
- [ ] **Lawyer review of /privacy and /terms.** Eeshan's decision, because it costs money.
- [ ] **Playwright journeys for sign-in, a full WAT and payment.** `e2e/` doesn't cover them yet.
- [ ] **Em-dash cleanup (#12).** Older copy and the AI prompts still use em dashes.
- [ ] **PostHog still holds emails from before 2026-12-05.** The app now identifies users by account ID only, but older person records keep the email property. Delete it in PostHog.
