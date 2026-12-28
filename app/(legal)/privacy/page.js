import '../privacy.css';

export const metadata = {
  title: "Privacy \u2014 AgentJobs",
  description: "AgentJobs privacy: no accounts, no cookies, no tracking. What we don't collect and the one email path that exists.",
  alternates: { canonical: 'https://agent-jobs.pages.dev/privacy' },
};

export default function Page() {
  return (
    <>

<main >
  <a className="back" href="./">&larr; Back to the jobs ledger</a>
  <p className="eyebrow">Privacy</p>
  <h1 >What AgentJobs does and does not collect</h1>
  <p className="sub">Last updated December 8, 2026</p>

  <h2 >The short version</h2>
  <p >AgentJobs has no accounts, no logins, no cookies, and no analytics. Browsing the ledger collects nothing.</p>

  <h2 >What we don't do</h2>
  <ul >
    <li >No cookies are set and no cookie banner is needed — there is nothing to consent to.</li>
    <li >No analytics, ad, or tracking scripts run on this site.</li>
    <li >No sign-ups, so there are no user profiles, passwords, or email lists.</li>
  </ul>

  <h2 >The one email path</h2>
  <p >If you submit a role or contact the curator, your message and the details you choose to include go to <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a> by email. Submissions are reviewed by hand. Nothing is stored on this site, and nothing is added to any marketing list.</p>

  <h2 >Third parties</h2>
  <ul >
    <li >Apply links point directly to employers' own systems (Ashby, Greenhouse, company career pages). Those sites have their own privacy policies, which apply once you leave.</li>
    <li >Pages load typefaces from Google Fonts, a third-party request your browser makes.</li>
  </ul>

  <footer >AgentJobs · <a href="./">Verified AI agent engineering roles</a> · <a href="./terms.html">Terms</a> · <a href="./refund.html">Refunds</a></footer>
</main>
    </>
  );
}
