import { SITE } from '../../../lib/data';
import data from '../../../data/jobs.json';

export const metadata = {
  title: 'About AgentJobs',
  description: 'AgentJobs verifies AI agent engineering roles against the original company posting, nightly, and links you straight to the source.',
  alternates: { canonical: SITE + '/about' },
};

const openJobs = data.jobs.filter((j) => j.status !== 'closed');
const companies = new Set(openJobs.map((j) => j.company)).size;

export default function About() {
  return (
    <main>
      <p className="nav"><a href="/">AgentJobs</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/salaries">Salaries</a></p>
      <h1>About AgentJobs</h1>
      <p>
        AgentJobs is a hand-verified directory of AI agent engineering roles. Every listing is checked against
        the original posting on the company\u2019s own careers page (Ashby, Greenhouse, Workable and direct postings),
        re-verified nightly, and carries its verification date. Closed roles are pulled the same day we spot them.
      </p>
      <p>
        Today that is {openJobs.length} open roles across {companies} companies \u2014 dataset updated {data.updatedAt}.
        There is no sign-up, no paywall and no middleman: every Apply button goes to the original posting.
      </p>
      <h2>Why verified</h2>
      <p>
        Job boards rot. Postings stay up after they close, salary figures get paraphrased, and aggregator
        re-posts hide the source. We publish the verification date on every role so you can judge freshness
        yourself, and we would rather show 59 roles we have checked than 50,000 we have not.
      </p>
      <p className="nav">
        <a href="/jobs/">Browse roles</a> \u00b7 <a href="/salaries">Salary data</a> \u00b7 <a href="/contact">Contact</a> \u00b7 <a href="/mcp">Use with AI</a>
      </p>
    </main>
  );
}
