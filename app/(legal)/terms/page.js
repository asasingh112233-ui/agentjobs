import '../terms.css';

export const metadata = {
  title: "Terms \u2014 AgentJobs",
  description: "AgentJobs terms: the ledger is provided as-is, apply links go straight to employers, and curated listings are verified by hand without guarantees.",
  alternates: { canonical: 'https://agent-jobs.pages.dev/terms' },
};

export default function Page() {
  return (
    <>

<main >
  <a className="back" href="./">&larr; Back to the jobs ledger</a>
  <p className="eyebrow">Terms</p>
  <h1 >Terms of use</h1>
  <p className="sub">Last updated December 8, 2026</p>

  <h2 >The service</h2>
  <p >AgentJobs is a free, hand-checked index of AI-agent engineering roles, with links pointing directly to employers' own application systems. It is not a recruiter, an employer, or an agency, and it takes no fee from candidates.</p>

  <h2 >No guarantee on listings</h2>
  <ul >
    <li >Apply links are checked when a role is added and re-checked on a schedule, but postings close and change without notice. Confirm the details on the employer's own page before you apply.</li>
    <li >Job descriptions, titles, and compensation are provided by the employers that listed them. AgentJobs does not warrant their accuracy.</li>
  </ul>

  <h2 >Your applications</h2>
  <p >Anything between you and an employer happens directly on the employer's systems and under their terms. AgentJobs is not a party to it and plays no role in screening, hiring, or decisions.</p>

  <h2 >Employers and curators</h2>
  <ul >
    <li >Standard listings are free. Featured placement is a paid promotion for pinned visibility on the ledger; it does not change the hand-verification every listing goes through and is not an endorsement.</li>
    <li >Employers may request removal of a listing at any time by emailing <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a>.</li>
  </ul>

  <h2 >The ledger itself</h2>
  <p >The site and the open JSON dataset are provided as-is, without warranty of any kind. The job listings' text and trademarks belong to their respective employers.</p>

  <footer >AgentJobs · <a href="./">AI agent engineering roles</a> · <a href="./privacy.html">Privacy</a> · <a href="./refund.html">Refunds</a></footer>
</main>
    </>
  );
}
