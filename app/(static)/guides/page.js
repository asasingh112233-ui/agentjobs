import { SITE } from '../../../lib/data';
import styles from './guides.module.css';

const TITLE = 'Guides for AI agent engineers | AgentJobs';
const DESC = 'Direct, practical guides for breaking into AI agent engineering, shipping portfolios that get engineering replies, preparing for forward-deployed engineering interviews, and landing remote AI agent roles that hire from India.';
const CARD = SITE + '/og/cards/guides.png';

export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: SITE + '/guides/' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: SITE + '/guides/',
    images: [{ url: CARD, width: 1200, height: 630, alt: 'Practical guides for AI agent engineers | AgentJobs' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: TITLE,
    description: DESC,
    images: [CARD],
  },
};

const GUIDES = [
  {
    slug: 'break-into-ai-agent-engineering-without-cs-degree',
    title: 'How to break into AI agent engineering without a CS degree',
    summary: 'What hiring teams actually screen for, which software fundamentals close the gap fastest, and which entry lanes care more about shipped systems than credentials.',
    tags: ['Career', 'Skills', 'Applied AI'],
  },
  {
    slug: 'portfolio-that-gets-replies',
    title: 'The portfolio that gets replies',
    summary: 'How to replace chat-wrapper demos with one narrow, testable repository featuring typed tools, evals, failure traces, and a README built for busy engineers.',
    tags: ['Portfolio', 'Evals', 'MCP'],
  },
  {
    slug: 'remote-ai-agent-jobs-that-hire-from-india',
    title: 'Remote AI agent roles that hire from India',
    summary: 'How to read remote eligibility honestly, what timezone overlap and contracting setups change for India-based engineers, and which verified roles in the ledger actually hire from India.',
    tags: ['Remote', 'India', 'Career'],
  },
  {
    slug: 'what-fde-interviews-test',
    title: 'What FDE interviews actually test',
    summary: 'What Forward Deployed Engineers own on AI agent teams, the five capabilities interviewers probe, common formats, and how to avoid the usual misses.',
    tags: ['Interviews', 'FDE', 'Systems'],
  },
];

export default function GuidesIndex() {
  return (
    <main className={styles.index}>
      <p className="eyebrow">AgentJobs · Guides</p>
      <nav aria-label="Breadcrumb" className="crumbs">
        <a href="/">AgentJobs</a>
        <span className="crumb-sep" aria-hidden="true">/</span>
        <span>Guides</span>
      </nav>
      <h1>Practical guides for AI agent engineers</h1>
      <p className="meta">
        Direct field notes on getting hired into agent, evals, MCP, and forward-deployed engineering roles — written without hype, invented stats, or filler.
      </p>
      <p className="nav">
        <a href="/">AgentJobs home</a> · <a href="/jobs/">All roles</a> · <a href="/companies/">Companies</a> · <a href="/salaries">Salary data</a> · <a href="/how-we-verify/">How we verify</a>
      </p>

      <ul className={styles.cardList}>
        {GUIDES.map((g) => (
          <li key={g.slug} className={styles.card}>
            <a className={styles.cardTitle} href={`/guides/${g.slug}/`}>{g.title}</a>
            <p>{g.summary}</p>
            <div className={styles.tags}>
              {g.tags.map((tag) => (
                <span key={tag} className="tag">{tag}</span>
              ))}
            </div>
          </li>
        ))}
      </ul>

      <h2>Tools to use alongside these guides</h2>
      <ul className={styles.related}>
        <li><a href="/resume-checker">Resume checker</a> — scan pasted resume text for concrete AI agent engineering signals in your browser.</li>
        <li><a href="/salaries">Salary data</a> — posted annual USD ranges straight from original employer listings.</li>
        <li><a href="/mcp">AgentJobs MCP server</a> — query verified roles directly from Claude, ChatGPT, or Cursor.</li>
      </ul>

      <section className={styles.cta}>
        <h2>Ready to look at live openings?</h2>
        <p>Every listing links directly to the company&apos;s own job board and carries its last verification date.</p>
        <a className="btn" href="/jobs/">Browse verified roles</a>
      </section>

      <hr />
      <p className="nav">
        Questions or a correction: <a href="/contact">contact us</a> · <a href="/how-we-verify/">How we verify</a>
      </p>
    </main>
  );
}
