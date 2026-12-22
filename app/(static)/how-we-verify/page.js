import { SITE } from '../../../lib/data';
import { buildFaqPageLd } from '../../../lib/faq-ld.mjs';

const FAQ_LD = buildFaqPageLd([
  {
    question: 'Where listings come from',
    answer:
      'Two sources only. First, hand-verified roles added one by one while the board was built \u2014 each checked on the company\u2019s own careers page at the moment it was added. Second, roles read live from companies\u2019 own applicant-tracking APIs (Greenhouse, Lever, Ashby, SmartRecruiters). An ATS listing comes back from the company\u2019s own job-board infrastructure at the moment of the read, so the opening exists right then. We never read other job boards, repost scrapers, or third-party aggregators.',
  },
  {
    question: 'How a check works',
    answer:
      'Each provider read pulls the board\u2019s current openings straight from the ATS endpoint, then merges them into the dataset: the title, location, work mode and apply link all come from the company\u2019s own record, and the apply link is the company\u2019s own application URL, not an interstitial we control.',
  },
  {
    question: 'How often, and what \u201cverified\u201d means',
    answer:
      'The full board is re-checked nightly, and every job in the public dataset carries a verifiedAt date: the last time that specific listing was seen live on its company\u2019s board. A role whose posting disappears from the ATS stops counting as open on the board, but keeps its history instead of vanishing, so an application you already started still has a record.',
  },
  {
    question: 'What we do not claim',
    answer:
      'We show salary bands exactly as employers post them, in the currency and format of the posting \u2014 never converted, never guessed. Where a posting lists no pay, the listing says so rather than estimating one. "Open" always means: seen live on the company\u2019s own board on the date shown.',
  },
]);

export const metadata = {
  title: 'How we verify every AgentJobs listing',
  description: 'Where AgentJobs listings come from, how each one is re-checked against the company\u2019s own job board, when checks run, and what happens to closed roles.',
  alternates: { canonical: SITE + '/how-we-verify/' },
  openGraph: { type: 'website', title: 'How we verify every AgentJobs listing', url: SITE + '/how-we-verify/' },
};

export default function HowWeVerify() {
  return (
    <main>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_LD).replace(/</g, '\\u003c') }} />
      <div dangerouslySetInnerHTML={{
        __html:
          '<p class="eyebrow">AgentJobs \u00b7 Method</p>\n'
          + '<h1>How we verify</h1>\n'
          + '<p class="meta">No scraped aggregators, no stale reposts. Every listing on AgentJobs is checked against the company\u2019s own systems, on a schedule, and the dataset records when each check last ran.</p>\n'
          + '<p class="nav"><a href="/">AgentJobs home</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/companies/">All companies</a> \u00b7 <a href="/salaries">Salary data</a></p>\n'
          + '<h2>Where listings come from</h2>\n'
          + '<p>Two sources only. First, hand-verified roles added one by one while the board was built \u2014 each checked on the company\u2019s own careers page at the moment it was added. Second, roles read live from companies\u2019 own applicant-tracking APIs (Greenhouse, Lever, Ashby, SmartRecruiters). An ATS listing comes back from the company\u2019s own job-board infrastructure at the moment of the read, so the opening exists right then. We never read other job boards, repost scrapers, or third-party aggregators.</p>\n'
          + '<h2>How a check works</h2>\n'
          + '<p>Each provider read pulls the board\u2019s current openings straight from the ATS endpoint, then merges them into the dataset: the title, location, work mode and apply link all come from the company\u2019s own record, and the apply link is the company\u2019s own application URL, not an interstitial we control.</p>\n'
          + '<h2>How often, and what \u201cverified\u201d means</h2>\n'
          + '<p>The full board is re-checked nightly, and every job in the public dataset carries a <strong>verifiedAt</strong> date: the last time that specific listing was seen live on its company\u2019s board. A role whose posting disappears from the ATS stops counting as open on the board, but keeps its history instead of vanishing, so an application you already started still has a record.</p>\n'
          + '<h2>What we do not claim</h2>\n'
          + '<p>We show salary bands exactly as employers post them, in the currency and format of the posting \u2014 never converted, never guessed. Where a posting lists no pay, the listing says so rather than estimating one. "Open" always means: seen live on the company\u2019s own board on the date shown.</p>\n'
          + '<h2>For builders</h2>\n'
          + '<p>The whole dataset ships as <a href="/data/jobs.json">data/jobs.json</a> with verification dates, per-role links back to the company\u2019s own posting, and an <a href="/mcp.html">MCP endpoint</a> for agents. If a listing looks wrong, the fastest fix is at the source: the company\u2019s board, which we re-read on the next nightly pass.</p>\n'
          + '<hr />\n'
          + '<p class="nav">Questions or a correction: <a href="/contact.html">contact us</a>.</p>\n'
      }} />
    </main>
  );
}
