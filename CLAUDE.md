# ForgeSSB: rules for Claude Code

ForgeSSB is an AI-scored SSB prep app for Indian defence aspirants: WAT and SRT tests, a voice interview mock, a 30-session journey, leaderboards and paid plans.
Stack: React 19, Vite, TanStack Router, Tailwind, Supabase (auth, Postgres), Vercel (hosting, `api/` functions), Anthropic API, Razorpay, PostHog.

## How we work

- One task at a time. Read every file the task touches before you change anything. Say what you found before you propose a fix.
- A task is done only when it works in the browser. Passing TypeScript is not done. Show proof: a test run, a screenshot or a curl.
- Claude does every step itself: installs, CLI logins it can drive, env vars, deploys, database changes, reviews and merges. Eeshan does no manual steps. Come to Eeshan only for a yes or no on approvals and on anything involving money.
- Database changes: write the SQL as one new file in `supabase/migrations/`, test it on a non-production database first, show Eeshan the SQL, and apply it to production through the Supabase connector only after his "yes". Never change the database any other way.
- UI work: read the design bundle in `design-review/` (README and every import) before touching a screen. Match it; don't approximate it.
- Never commit secrets. Keys live in `.env.local` and in Vercel env vars.
- Never switch Razorpay to live mode, change billing settings or add a paid service. Stop and ask.

## Definition of done (every task)

1. `npm run typecheck`, `npm run lint`, `npm run build` and `npm test` pass.
2. The Playwright journeys in `e2e/` pass. A new feature adds or updates its journey.
3. No errors in the browser console on the pages you touched.
4. Screenshots at 390 px (phone) and 1440 px (desktop) of every screen you changed, attached to the PR.
5. Every AI call shows a loading state, a failure state with retry, and never shows raw JSON or an error stack to the user.
6. The PR description says what changed, how you checked it and what you did not check.

## AI and the scorer

- Prompts live server-side only, in `api/`. The browser sends the candidate's data, never a prompt or a model name.
- Validate every model reply against a zod schema before it reaches the UI. On a bad reply, retry once, then show the failure state.
- Reject empty or junk input before calling the model.
- Log per call: endpoint, model, input tokens, output tokens, latency, schema pass or fail. Never log the candidate's name or email next to their answers.
- Any prompt change runs the eval set in `evals/` first and reports the before and after.

## Copy rules (all user-facing text)

The voice is a senior who got through SSB helping a junior: direct, warm, specific. Write like a person, not a model.

- No em dashes. Use periods, commas, colons or parentheses.
- No "It's not X, it's Y" contrasts.
- Never use: delve, leverage, seamless, robust, elevate, unlock, empower, harness, streamline, game-changer, transformative, tapestry, landscape, journey (except the product's 30-session Journey), revolutionize, cutting-edge, supercharge.
- No forced groups of three. Use the real number of points.
- Specific beats vague: real numbers, real SSB terms (OLQ, GTO, TAT, WAT, SRT, PPDT, conference), real examples.
- No fear or pressure copy ("most aspirants fail here"). No fake urgency, no fake social proof, no invented numbers or testimonials.
- Short sentences. Vary their length.

## Design

- Use the Hallmark skill for visual quality. Run `/hallmark audit` before any visual change, and make changes at `polish` depth (keep our look) unless Eeshan asks for a redesign.
- Phone first: most aspirants are on Android phones. Check 390 px before 1440 px.
- Accessibility floor: text contrast at least 4.5:1, visible keyboard focus, labels on every input, respects reduced motion.

## Data and users

- Sign-up is 18+ only until a parental-consent flow exists (India's DPDP rules require verifiable parental consent for under-18s).
- Answers may be used to improve the scorer only if the privacy notice says so and the user agreed. Anonymize anything shown outside the app.
- Every table has RLS on. Paid access is granted only by the `verify-payment` function, never by the browser.
