# ForgeSSB

AI-powered SSB (Services Selection Board) preparation app — WAT/SRT practice and full tests, journey curriculum, and leaderboard. Built with React 19, Vite, TanStack Router, and Supabase.

## Setup

```bash
npm install
cp .env.example .env.local   # then fill in the values below
npm run dev:api   # terminal 1: api/ functions on http://localhost:3000 (vercel dev, with .env.local loaded)
npm run dev       # terminal 2: the app on http://localhost:5173, with /api proxied to port 3000
```

Open http://localhost:5173. Opening port 3000 directly shows a blank page, because the catch-all rewrite in `vercel.json` also catches Vite's own files.

### Environment variables

| Variable | Required | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Yes | From your Supabase project's Settings → API. The app crashes on load without this — the Supabase client is created at import time (`src/lib/supabase.ts`). |
| `VITE_SUPABASE_ANON_KEY` | Yes | Same page as above. |
| `ANTHROPIC_API_KEY` | Yes, for AI-scored tests | Server-side only (no VITE_ prefix). Used by `api/claude.ts` to score WAT/SRT responses. |
| `SCORE_WRITER_KEY` | Yes, for saving scores | Server-side only. Supabase Vault holds its SHA-256 as `score_writer_key`; without it, scores aren't saved. |
| `VITE_RAZORPAY_KEY_ID` | No | Omit in dev — `src/routes/pricing.tsx` falls back to writing a mock active purchase so you can test paid-tier flows without real payments. |

## Scripts

- `npm run dev`: the Vite dev server, proxying `/api` to port 3000
- `npm run dev:api`: the `api/` functions through `vercel dev`
- `npm run typecheck`: TypeScript for the app and the API
- `npm test`, `npm run test:db`: unit tests, and database policy tests on PGlite
- `npm run build`: production build (`dist/`)
- `npm run lint`: ESLint
- `npm run preview`: preview the production build locally
