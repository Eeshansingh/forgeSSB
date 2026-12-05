import { createFileRoute, Link } from "@tanstack/react-router";
import { ContactLine, LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy · ForgeSSB" }] }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage title="Privacy notice">
      <p>
        This explains what ForgeSSB collects when you practise here, why, who else handles it, and what you can ask
        us to do with it. We wrote it to match how the app works today.
      </p>

      <h2>Who can use ForgeSSB</h2>
      <p>
        Accounts are for people aged 18 and over. Under 18s can take a free test without an account. We don't knowingly
        keep accounts for anyone under 18; if you tell us you're under 18 when asked, we sign you out.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Your answers</strong>: WAT sentences, SRT responses, interview replies, the options you pick in the Journey baseline and your Journey reflections, plus
          the OLQ scores and written feedback our AI produces from them.
        </li>
        <li>
          <strong>Your account</strong>, if you sign in with Google: your name, email address and Google profile
          picture, and the date you confirmed you are 18 or older.
        </li>
        <li>
          <strong>Journey details</strong> you enter during onboarding: the exam you're preparing for, your attempt
          number, why a past attempt didn't work out, and your board date if you have one. If you tell us how your SSB
          went, we keep that too.
        </li>
        <li>
          <strong>Your name on leaderboards</strong>: if you sign in and finish a full WAT or SRT, we save your first
          name and last initial (for example "Arjun M.") with your score. When the leaderboard is switched on, other
          visitors can see it.
        </li>
        <li>
          <strong>Waitlist</strong>: your email, if you join a waitlist for a feature.
        </li>
        <li>
          <strong>Payments</strong>: which plan you bought, the amount, and Razorpay's order and payment IDs. Card, UPI and bank
          details go to Razorpay and never reach us.
        </li>
        <li>
          <strong>On your device</strong>: a random ID for signed-out visitors, how many free tests you've taken, your
          answers while a test is in progress, whether you've confirmed your age, and your sign-in session.
        </li>
        <li>
          <strong>Usage</strong>: pages you visit, which buttons and links you click or tap, and, where it's turned on,
          recordings of how you move through the app. Text on the page is masked, so this never includes your answers.
          PostHog, our analytics service, keeps an ID in your browser to recognise repeat visits, and links your usage to your
          account ID (a random code, not your name or email) once you sign in. This applies to signed-out visitors
          too.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To score your answers and show you your report, OLQ scores and progress.</li>
        <li>To keep your results when you sign in, including tests you took before signing in on that device.</li>
        <li>To give you the plan you paid for.</li>
        <li>To see which parts of the app work and which confuse people, so we can fix them.</li>
      </ul>
      <p>
        We don't use your answers to train or tune our AI scoring. If that ever changes, we'll ask you first. We don't
        sell your data or show you ads.
      </p>

      <h2>Who else handles it</h2>
      <ul>
        <li>
          <strong>Supabase</strong> stores your account, answers and results (servers in Sydney, Australia).
        </li>
        <li>
          <strong>Vercel</strong> hosts the site and runs our scoring server (Mumbai).
        </li>
        <li>
          <strong>Anthropic</strong> runs the AI model that reads your answers and writes your feedback (United
          States). It receives your answers and Journey reflections, your baseline scores when it writes Journey insights, and your exam and attempt number for the Journey baseline. It doesn't
          receive your account name or email, though anything you say in an interview answer is sent as you said it.
        </li>
        <li>
          <strong>Razorpay</strong> processes payments (India).
        </li>
        <li>
          <strong>PostHog</strong> records usage, as described above (United States).
        </li>
        <li>
          <strong>Google</strong> handles sign-in if you choose it. If you answer the interview by voice in Chrome,
          Google also turns your speech into text.
        </li>
      </ul>

      <h2>How long we keep it</h2>
      <p>
        We keep your account and results until you ask us to delete them. Answers saved on your device for a test in
        progress clear within 24 hours or when you sign out; some are kept only until you close the tab.
      </p>

      <h2>Your rights</h2>
      <p>
        Under India's Digital Personal Data Protection Act, you can ask us for a summary of the data we hold about you,
        ask us to correct it, ask us to erase it, or withdraw consent. Email <ContactLine /> from the address on your
        account. We'll reply within 30 days. If you're not happy with our answer, the same address reaches our
        grievance contact, and you can then complain to the Data Protection Board of India.
      </p>

      <p className="mt-10 text-sm text-muted-foreground">
        See also our <Link to="/terms" className="text-gold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">terms of use</Link>.
      </p>
    </LegalPage>
  );
}
