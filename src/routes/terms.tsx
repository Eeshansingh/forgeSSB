import { createFileRoute, Link } from "@tanstack/react-router";
import { ContactLine, LegalPage } from "@/components/LegalPage";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms of use · ForgeSSB" }] }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage title="Terms of use">
      <p>
        By using ForgeSSB you agree to these terms. They're short on purpose.
      </p>

      <h2>What ForgeSSB is</h2>
      <p>
        ForgeSSB is an independent practice tool for the SSB psychology tests and interview. We are not affiliated with
        the Ministry of Defence, the Services Selection Boards, or any selection centre. Our scores and feedback come
        from an AI model. They are practice feedback, not an official assessment, and they don't predict your SSB
        result.
      </p>

      <h2>Accounts</h2>
      <p>
        You must be 18 or older to create an account. Keep your Google account secure; anything done through it on
        ForgeSSB is treated as done by you.
      </p>

      <h2>Fair use</h2>
      <ul>
        <li>Don't try to get scores you didn't earn, or interfere with other people's results.</li>
        <li>Don't use scripts or bots to send answers or call our scoring service.</li>
        <li>Don't copy and republish our tests, prompts or feedback as your own product.</li>
      </ul>
      <p>We may suspend accounts that break these rules.</p>

      <h2>Paid plans</h2>
      <p>
        Prices and what each plan includes are shown on the <Link to="/pricing" className="text-gold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">pricing page</Link> at
        the time you buy. Payments are processed by Razorpay. If something you paid for doesn't work, email us and
        we'll sort it out.
      </p>

      <h2>Your content</h2>
      <p>
        Your answers stay yours. You let us store and process them to score them and show you your results, as set
        out in our <Link to="/privacy" className="text-gold underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold">privacy notice</Link>.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If we change these terms, we'll update the date at the top of this page. Questions: <ContactLine />.
      </p>
    </LegalPage>
  );
}
