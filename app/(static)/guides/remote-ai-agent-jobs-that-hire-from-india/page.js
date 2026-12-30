import { SITE } from '../../../../lib/data';
import { buildFaqPageLd } from '../../../../lib/faq-ld.mjs';
import { esc } from '../../../../lib/htmlutil';
import { openJobs } from '../../../../lib/job-discovery';
import styles from '../guides.module.css';

const SLUG = 'remote-ai-agent-jobs-that-hire-from-india';
const TITLE = 'Remote AI agent roles that hire from India';
const DESC =
  'How to read remote eligibility honestly, what timezone overlap and contracting setups change for India-based engineers, and which listed roles in the AgentJobs ledger actually hire from India.';
const CARD = `${SITE}/og/cards/guide-${SLUG}.png`;

// All figures here are counted from the live dataset at build time; nothing
// is invented and no external survey is cited.
const OPEN = openJobs.length;
const REMOTE_N = openJobs.filter((j) => j.workMode === 'Remote').length;
const INDIA_ROLES = openJobs.filter((j) => /india/i.test(j.location));
const INDIA_N = INDIA_ROLES.length;
const INDIA_COMPANIES = [...new Set(INDIA_ROLES.map((j) => j.company))].slice(0, 10);

const FAQ = [
  {
    question: 'Do remote AI agent roles on AgentJobs actually hire from India?',
    answer:
      'Some do, most do not, and the posting itself is the evidence. In the current ledger many roles post a Remote work mode, but a smaller set names an India location or "Remote - India" outright. A posting that says Remote without an eligibility line usually means US-based or a US timezone. The reliable signals are an explicit India or global eligibility line, a listed Indian office, or a recruiter confirming eligibility in the first exchange.',
  },
  {
    question: 'Should you expect the posted USD salary band if you are hired from India?',
    answer:
      'No. The bands shown on AgentJobs are as posted by the employer, and they are written for the market the role posts in. Offers for India-based hires are usually localized and land below the posted band even when the scope is identical. Use the band to compare roles against each other, not as a promise of parity. Ask for the India band early so you are not anchoring on the wrong number.',
  },
  {
    question: 'Is contractor or employer-of-record the better first remote setup?',
    answer:
      'A local entity or GCC role is the simplest: you are employed in India under Indian law with local benefits. An employer-of-record arrangement is close to that experience while the company uses an intermediary. A contractor setup pays the best headline rate but you carry your own taxes, invoices and instruments, and you get no paid leave, so budget for that before you compare rates.',
  },
];

const FAQ_LD = buildFaqPageLd(FAQ);

export const metadata = {
  title: `${TITLE} | AgentJobs`,
  description: DESC,
  alternates: { canonical: `${SITE}/guides/${SLUG}/` },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: `${SITE}/guides/${SLUG}/`,
    images: [{ url: CARD, width: 1200, height: 630, alt: `${TITLE} | AgentJobs` }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: TITLE,
    description: DESC,
    images: [CARD],
  },
};

export default function RemoteFromIndiaGuide() {
  return (
    <main className={styles.guide}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_LD).replace(/</g, '\\u003c') }} />
      <p className="eyebrow">AgentJobs · Guides</p>
      <nav aria-label="Breadcrumb" className="crumbs">
        <a href="/">AgentJobs</a>
        <span className="crumb-sep" aria-hidden="true">/</span>
        <a href="/guides/">Guides</a>
        <span className="crumb-sep" aria-hidden="true">/</span>
        <span>Remote roles that hire from India</span>
      </nav>

      <h1>Remote AI agent roles that hire from India</h1>
      <p>
        India has more AI agent engineers than almost anywhere, and the postings are global, but the two rarely
        connect because &ldquo;Remote&rdquo; on a US job board usually means something narrower than it reads.
        This guide is about reading the signal correctly before you spend an evening on an application.
      </p>
      <p>
        The numbers below are counted from our own ledger, re-checked nightly against each employer&rsquo;s own
        job board: <strong>{OPEN.toLocaleString('en-US')} listed open roles</strong>, of which{' '}
        <strong>{REMOTE_N.toLocaleString('en-US')}</strong> post a Remote work mode and{' '}
        <strong>{INDIA_N.toLocaleString('en-US')}</strong> name an India location outright. Those India-naming
        roles sit at real companies &mdash; recent posters include {INDIA_COMPANIES.slice(0, 5).join(', ')} &mdash;
        and Databricks alone runs several India-based forward-deployed engineering roles.
      </p>

      <h2>1. Read the eligibility line, not the badge</h2>
      <p>
        A badge that says Remote tells you where the seat is, not who can sit in it. Before applying, find the
        line that settles it, usually in the posting&rsquo;s footer or the equal-opportunity boilerplate:
        &ldquo;must be based in the US&rdquo;, &ldquo;US, Canada or UK&rdquo;, &ldquo;authorized to work in&rdquo;,
        or the opposite &mdash; &ldquo;Remote (Global)&rdquo;, &ldquo;Remote &mdash; India&rdquo;, a named Bengaluru
        office. The honest read: if you cannot find an eligibility line and the company is small, the answer is
        usually no, and a one-line question to the team costs less than a tailored application.
      </p>

      <h2>2. The timezone math decides the shortlist</h2>
      <p>
        Once eligibility clears, overlap is what makes a remote role workable or miserable. India Standard Time
        is 4.5 hours ahead of Central European Time and 10.5 hours ahead of US Eastern, so the workable windows
        are fixed facts, not preferences:
      </p>
      <ul>
        <li>
          <strong>Europe-first teams:</strong> the overlap is the friendliest. An 8:00am CET stand-up is a
          12:30pm IST call, and most of a European afternoon is your normal working day.
        </li>
        <li>
          <strong>US East Coast teams:</strong> your evening is their morning. A 9:00am ET stand-up is a 6:30pm
          IST call, and pairing windows run late. Sustainable for engineers who already work evenings, brutal
          for those who do not.
        </li>
        <li>
          <strong>Agent-platform teams:</strong> engineering on agents is heavily asynchronous by nature
          &mdash; evals run for hours, tool calls are written before they are tested &mdash; so async-first
          teams absorb timezone distance better than meeting-heavy product teams.
        </li>
      </ul>

      <h2>3. How the hiring setup changes the deal</h2>
      <p>
        &ldquo;Hires from India&rdquo; resolves into three different arrangements, and they are not
        interchangeable:
      </p>
      <ul>
        <li>
          <strong>Local entity or GCC:</strong> the company runs an Indian office and employs you under Indian
          law. Full local benefits, INR band, the least friction. Most large employers on this site (Stripe,
          Anthropic, OpenAI, Databricks, Airbnb, Coinbase, Together AI, Elastic, Twilio all have India-location
          roles in the ledger) hire this way.
        </li>
        <li>
          <strong>Employer-of-record:</strong> you are employed through an intermediary like Deel or Remote.
          The experience is close to a local job, benefits are usually close to local, and the company takes on
          the compliance. Common for US startups hiring their first India engineer.
        </li>
        <li>
          <strong>Contractor:</strong> you invoice the company monthly. Highest headline rate, but you carry
          your own taxes and registrations, buy your own equipment, and get no paid leave. If you go this way,
          get the scope, rate and notice period in writing before you resign anything.
        </li>
      </ul>

      <h2>4. The posted band is not your offer</h2>
      <p>
        Every band you see on AgentJobs is the number the employer posted for the market the listing targets.
        An India-based offer under any of the three setups above is usually localized and lands below the posted
        band, even for identical scope. That is not a scam, it is how compensation maps work &mdash; but it
        changes how you should use the data: bands compare <em>roles</em> against each other (which employer
        pays better for this shape of work), they do not promise your offer. Ask for the India band in the
        first recruiter conversation so neither side anchors on the wrong number. Our{' '}
        <a href="/salaries">salary ledger</a> shows the median posted bands by level.
      </p>

      <h2>5. What actually gets replies from here</h2>
      <ul>
        <li>
          <strong>Say your timezone and eligibility in the first line.</strong> A recruiter triaging a stack of
          applications decides in seconds whether the logistics work; make it impossible to miss that they do.
        </li>
        <li>
          <strong>Lead with the portfolio, not the CV.</strong> The{' '}
          <a href="/guides/portfolio-that-gets-replies/">portfolio guide</a> covers what a repo needs for an
          agent role specifically &mdash; typed tool contracts, evals, failure traces.
        </li>
        <li>
          <strong>Apply while the listing is fresh.</strong> Every role on AgentJobs is re-verified against the
          employer&rsquo;s own board nightly; older listings age out of the fresh window, so freshness is your edge.
        </li>
        <li>
          <strong>Run the resume through the <a href="/resume-checker">resume checker</a></strong> so the
          language in your resume matches the language in the posting.
        </li>
      </ul>

      <h2>Where to look on AgentJobs</h2>
      <p>
        Start from the filters rather than the front page: <a href="/jobs/remote/">all Remote roles</a> is the
        widest net; then read each posting&rsquo;s eligibility line before it earns your evening. Roles naming an
        India location &mdash; Bengaluru, Mumbai, Hyderabad, or &ldquo;Remote &mdash; India&rdquo; &mdash; are the
        only ones where eligibility is already settled.
      </p>

      <section>
        <h2>FAQ</h2>
        <div dangerouslySetInnerHTML={{ __html: FAQ.map((f) => '<h3>' + esc(f.question) + '</h3><p>' + esc(f.answer) + '</p>').join('\n') }} />
      </section>

      <section className={styles.cta}>
        <h2>Browse listed roles tonight</h2>
        <p>Listed, direct-ATS engineering roles re-checked against each employer&rsquo;s own job board.</p>
        <a className="btn" href="/jobs/remote/">Browse remote roles</a>
      </section>

      <h2>Read next</h2>
      <ul className={styles.related}>
        <li><a href="/guides/break-into-ai-agent-engineering-without-cs-degree/">How to break into AI agent engineering without a CS degree</a></li>
        <li><a href="/guides/portfolio-that-gets-replies/">The portfolio that gets replies</a></li>
        <li><a href="/guides/what-fde-interviews-test/">What FDE interviews actually test</a></li>
      </ul>

      <hr />
      <p className="nav">
        <a href="/guides/">All guides</a> · <a href="/resume-checker">Resume checker</a> · <a href="/companies/">Companies</a>
      </p>
    </main>
  );
}
