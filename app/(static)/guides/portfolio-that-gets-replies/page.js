import { SITE } from '../../../../lib/data';
import { buildFaqPageLd } from '../../../../lib/faq-ld.mjs';
import styles from '../guides.module.css';

const SLUG = 'portfolio-that-gets-replies';
const TITLE = 'The portfolio that gets replies';
const DESC = 'How to build an AI agent engineering portfolio that hiring engineers actually read: narrow scope, typed tool contracts, reproducible evals, failure traces, and an honest README.';
const CARD = `${SITE}/og/cards/guide-${SLUG}.png`;

const FAQ_LD = buildFaqPageLd([
  {
    question: 'Why most agent portfolios get skipped',
    answer:
      'Reviewers have limited time between meetings and pull requests. When they open a repo and find a single prompt wrapping an SDK, hardcoded keys or fragile setup steps, and no tests, they close the tab. They are not looking for a flashy UI \u2014 they are looking for signs you can handle bad inputs, failing tools, regressions, and bounded latency or cost.',
  },
  {
    question: 'What one strong project contains',
    answer:
      'You only need one deeply built project if it demonstrates the engineering decisions a real team makes every week: A narrow, testable problem: pick something with clear pass/fail criteria \u2014 PR check triage, structured invoice extraction with schema checks, SQL query validation against a sample database, or support-ticket routing with escalation rules. Avoid vague \u201cautonomous personal assistant\u201d demos. Typed tool contracts and guardrails: validate every tool argument against a strict schema, return informative error messages to the model when a call fails, cap step counts and retries, and gate destructive side effects behind explicit confirmation or dry-run mode. An eval suite checked into the repo: include realistic and adversarial fixture cases plus one command to run them. Mix deterministic checks (schema validity, exact tool choice, policy rules) with carefully documented rubrics if you use a model grader. Never cite accuracy figures you cannot reproduce from the repo. Recorded traces of wins and failures: commit sanitized sample traces showing a clean run, a run that broke, what the trace revealed, and the code or prompt change that resolved it. Frictionless inspection: provide a fixture/mock mode so reviewers can run tests without supplying paid API keys, alongside a short recorded walkthrough showing the system working end to end.',
  },
  {
    question: 'What to leave out',
    answer:
      'Multi-agent roleplay demos where personas just pass text back and forth with no measurable task. Template forks where the only meaningful diff is a system prompt or CSS theme. Cherry-picked video clips with no repository, no tests, and no failure cases. Unverified metrics or vague claims about \u201cproduction-ready\u201d scale without load tests or constraints explaining what that means.',
  },
]);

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

export default function PortfolioThatGetsRepliesGuide() {
  return (
    <main className={styles.guide}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_LD).replace(/</g, '\\u003c') }} />
      <p className="eyebrow">AgentJobs · Guides</p>
      <nav aria-label="Breadcrumb" className="crumbs">
        <a href="/">AgentJobs</a>
        <span className="crumb-sep" aria-hidden="true">/</span>
        <a href="/guides/">Guides</a>
        <span className="crumb-sep" aria-hidden="true">/</span>
        <span>Portfolio that gets replies</span>
      </nav>
      <h1>{TITLE}</h1>
      <p className="meta">
        A polished chat screenshot tells an engineer almost nothing about how you ship production software. One narrow repository with typed tools, runnable evals, and honest debugging notes beats a wall of demo apps.
      </p>
      <p className="nav">
        <a href="/guides/">All guides</a> · <a href="/jobs/">All roles</a> · <a href="/jobs/evals/">Evals roles</a> · <a href="/jobs/mcp-engineer/">MCP roles</a>
      </p>

      <h2>Why most agent portfolios get skipped</h2>
      <p>
        Reviewers have limited time between meetings and pull requests. When they open a repo and find a single prompt wrapping an SDK, hardcoded keys or fragile setup steps, and no tests, they close the tab. They are not looking for a flashy UI — they are looking for signs you can handle bad inputs, failing tools, regressions, and bounded latency or cost.
      </p>

      <h2>What one strong project contains</h2>
      <p>You only need one deeply built project if it demonstrates the engineering decisions a real team makes every week:</p>
      <ul>
        <li>
          <strong>A narrow, testable problem:</strong> pick something with clear pass/fail criteria — PR check triage, structured invoice extraction with schema checks, SQL query validation against a sample database, or support-ticket routing with escalation rules. Avoid vague &ldquo;autonomous personal assistant&rdquo; demos.
        </li>
        <li>
          <strong>Typed tool contracts and guardrails:</strong> validate every tool argument against a strict schema, return informative error messages to the model when a call fails, cap step counts and retries, and gate destructive side effects behind explicit confirmation or dry-run mode.
        </li>
        <li>
          <strong>An eval suite checked into the repo:</strong> include realistic and adversarial fixture cases plus one command to run them. Mix deterministic checks (schema validity, exact tool choice, policy rules) with carefully documented rubrics if you use a model grader. Never cite accuracy figures you cannot reproduce from the repo.
        </li>
        <li>
          <strong>Recorded traces of wins and failures:</strong> commit sanitized sample traces showing a clean run, a run that broke, what the trace revealed, and the code or prompt change that resolved it.
        </li>
        <li>
          <strong>Frictionless inspection:</strong> provide a fixture/mock mode so reviewers can run tests without supplying paid API keys, alongside a short recorded walkthrough showing the system working end to end.
        </li>
      </ul>

      <h2>Write a README built for a busy engineer</h2>
      <p>Most reviewers decide whether to keep reading inside the first screen of your README. Structure it in this order:</p>
      <ol>
        <li><strong>Two-sentence summary:</strong> what the system does, who it is for, and what constraint shaped the design.</li>
        <li><strong>Architecture overview:</strong> inputs, model calls, tool boundaries, state storage, and where the eval harness plugs in. A short plain-text diagram or bullet flow is enough.</li>
        <li><strong>How to run tests and evals:</strong> exact copy-paste commands that work from a fresh clone, noting whether fixture mode works offline.</li>
        <li><strong>What broke and what changed:</strong> two or three concrete failure modes you hit (malformed JSON, runaway tool loops, stale retrieval context, silent API errors) and the fix you shipped.</li>
        <li><strong>Known limitations:</strong> name what is not handled yet — permissions, concurrency, multilingual inputs, latency ceilings — so the reviewer sees realistic judgment.</li>
      </ol>

      <h2>What to leave out</h2>
      <ul>
        <li>Multi-agent roleplay demos where personas just pass text back and forth with no measurable task.</li>
        <li>Template forks where the only meaningful diff is a system prompt or CSS theme.</li>
        <li>Cherry-picked video clips with no repository, no tests, and no failure cases.</li>
        <li>Unverified metrics or vague claims about &ldquo;production-ready&rdquo; scale without load tests or constraints explaining what that means.</li>
      </ul>

      <h2>Match your project to the lane you want</h2>
      <ul>
        <li>
          <strong>Applying to <a href="/jobs/evals/">evals &amp; observability roles</a>:</strong> emphasize fixture curation, regression diffs between runs, deterministic vs. graded checks, and tracing output.
        </li>
        <li>
          <strong>Applying to <a href="/jobs/mcp-engineer/">MCP engineer roles</a>:</strong> build a clean, tested server aligned with the <a href="https://modelcontextprotocol.io/" target="_blank" rel="noopener noreferrer">Model Context Protocol</a> with clear tool descriptions, input validation, least-privilege auth notes, and error handling.
        </li>
        <li>
          <strong>Applying to <a href="/jobs/agent-systems/">agent systems</a> or <a href="/jobs/infrastructure/">platform &amp; infrastructure</a>:</strong> focus on sandboxing, cancellation, state persistence, idempotency, retries, and resource limits.
        </li>
        <li>
          <strong>Applying to <a href="/jobs/applied-ai/">applied AI &amp; product</a>:</strong> show crisp fallback behavior when the model is uncertain, transparent UI state while tools execute, and fast recovery when a step fails.
        </li>
      </ul>
      <p>
        If you work inside Claude, ChatGPT, or Cursor, you can connect the read-only <a href="/mcp">AgentJobs MCP server</a> to inspect live role requirements and compare them against what your project demonstrates.
      </p>

      <h2>The short outreach note that pairs with the repo</h2>
      <p>Keep follow-up notes tight and specific so they read like an engineer writing to another engineer:</p>
      <ul>
        <li>Reference the exact problem described in the posting on the company&apos;s board.</li>
        <li>Link straight to the most relevant file or section (for example, the eval harness or the &ldquo;what broke&rdquo; notes), not just a bare GitHub profile.</li>
        <li>Share one concrete engineering trade-off you ran into and how you resolved it.</li>
      </ul>
      <p>
        Before sending, run your resume through the <a href="/resume-checker">AgentJobs resume checker</a> so your resume and repository reinforce the same technical signals.
      </p>

      <section className={styles.cta}>
        <h2>Put your portfolio in front of active teams</h2>
        <p>Browse verified, direct-ATS engineering roles checked against each employer&apos;s own job board.</p>
        <a className="btn" href="/jobs/">Browse verified roles</a>
      </section>

      <h2>Read next</h2>
      <ul className={styles.related}>
        <li><a href="/guides/break-into-ai-agent-engineering-without-cs-degree/">How to break into AI agent engineering without a CS degree</a></li>
        <li><a href="/guides/what-fde-interviews-test/">What FDE interviews actually test</a></li>
      </ul>

      <hr />
      <p className="nav">
        <a href="/guides/">All guides</a> · <a href="/resume-checker">Resume checker</a> · <a href="/companies/">Companies</a>
      </p>
    </main>
  );
}
