import '../terms.css';

export const metadata = {
  title: "Refunds \u2014 AgentJobs",
  description: "AgentJobs refund policy for featured listings: full refund within 7 days on request, and listings can be removed at any time.",
  alternates: { canonical: 'https://agent-jobs.pages.dev/refund' },
};

export default function Page() {
  return (
    <>

<main >
  <a className="back" href="./">&larr; Back to the jobs ledger</a>
  <p className="eyebrow">Refunds</p>
  <h1 >Refund policy</h1>
  <p className="sub">Last updated December 28, 2026</p>

  <h2 >Featured listings</h2>
  <p >Featured placement is a paid promotion on the ledger. If you are not satisfied, email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a> within 7 days of purchase and we will refund you in full, no questions asked.</p>
  <ul >
    <li >After 7 days, a listing that has been featured as purchased is non-refundable.</li>
    <li >You can ask us to remove a featured listing at any time, for any reason; removal is not a refund unless it is within the 7-day window.</li>
  </ul>

  <h2 >How refunds are paid</h2>
  <p >Refunds are returned to the original payment method through our payment provider, Paddle. Paddle is the merchant of record and appears on your receipt. Refunds usually settle within 5-10 business days depending on your bank or card.</p>

  <h2 >Everything else</h2>
  <p >Browsing, searching, and posting a standard (free) listing cost nothing, so there is nothing to refund on them. Nothing on this page changes your statutory rights.</p>

  <footer >AgentJobs · <a href="./">Verified AI agent engineering roles</a> · <a href="./terms.html">Terms</a> · <a href="./privacy.html">Privacy</a></footer>
</main>
    </>
  );
}
