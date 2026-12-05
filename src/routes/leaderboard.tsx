import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { FLAGS } from "@/lib/flags";

export const Route = createFileRoute("/leaderboard")({
  component: () => (FLAGS.leaderboard ? <Outlet /> : <LeaderboardOff />),
});

function LeaderboardOff() {
  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-start justify-center gap-5 px-6 py-16">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-gold">Leaderboard</p>
      <h1 className="font-serif text-3xl text-foreground">The leaderboard is switched off for now.</h1>
      <p className="text-muted-foreground">
        We'll bring it back once rankings are worked out on our server, so every score on it is one you can trust.
        Your own results and OLQ scores are saved as before.
      </p>
      <Link
        to="/tests"
        className="border border-gold px-6 py-3 font-mono text-xs uppercase tracking-[0.2em] text-gold hover:bg-gold hover:text-primary-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold"
      >
        Take a test
      </Link>
    </main>
  );
}
