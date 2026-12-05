import type { ReactNode } from "react";
import { LEGAL_CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/legal";

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto max-w-2xl px-6 py-14 text-[15px] leading-relaxed text-foreground/90 [&_h2]:mt-10 [&_h2]:font-serif [&_h2]:text-xl [&_h2]:text-foreground [&_li]:mt-1.5 [&_p]:mt-3 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
      <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-gold">Updated {LEGAL_UPDATED}</p>
      <h1 className="mt-3 font-serif text-3xl text-foreground">{title}</h1>
      {children}
    </article>
  );
}

export function ContactLine() {
  return LEGAL_CONTACT_EMAIL ? (
    <a className="text-gold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
      {LEGAL_CONTACT_EMAIL}
    </a>
  ) : (
    <span>our contact email (being set up)</span>
  );
}
