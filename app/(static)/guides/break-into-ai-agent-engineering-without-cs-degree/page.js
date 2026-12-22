import { SITE } from '../../../../lib/data';
import { buildFaqPageLd } from '../../../../lib/faq-ld.mjs';
import styles from '../guides.module.css';

const SLUG = 'break-into-ai-agent-engineering-without-cs-degree';
const TITLE = 'How to break into AI agent engineering without a CS degree';
const DESC = 'A practical path into AI agent engineering without a CS degree: real skills hiring teams screen for, gaps worth closing first, entry lanes, and how to position prior work.';
const CARD = `${SITE}/og/cards/guide-${SLUG}.png`;

const FAQ_LD = buildFaqPageLd([
  {
    question: 'What hiring teams actually screen for',
    answer:
      "Degree requirements still show up on research scientist postings and at a few large employers. On product, integration, evals, tooling, and forward-deployed teams, interviews usually come down to one question: can you build software that calls an unreliable model, connects it to real systems, and stays debuggable when it breaks? That means hiring managers look for concrete evidence in software engineering, tool boundaries, evaluation, and failure analysis \u2014 not credentials or buzzwords. Every role on AgentJobs links directly to the employer's own ATS posting so you can read the actual requirements instead of aggregator summaries.",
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

export default function BreakIntoAiAgentEngineeringGuide() {
  return (
    <main className={styles.guide}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_LD).replace(/</g, '\\u003c') }} />
      <p className="eyebrow">AgentJobs · Guides</p>
      <nav aria-label="Breadcrumb" className="crumbs">
        <a href="/">AgentJobs</a>
        <span className="crumb-sep" aria-hidden="true">/</span>
        <a href="/guides/">Guides</a>
        <span className="crumb-sep" aria-hidden="true">/</span>
        <span>Breaking in without a CS degree</span>
      </nav>
      <h1>{TITLE}</h1>
      <p className="meta">
        You do not need a computer science degree to ship reliable agent software. You do need verifiable engineering skill, clear debugging habits, and proof you can turn messy workflows into tested code.
      </p>
      <p className="nav">
        <a href="/guides/">All guides</a> · <a href="/jobs/">All roles</a> · <a href="/companies/">Companies</a> · <a href="/salaries">Salary data</a>
      </p>

      <h2>What hiring teams actually screen for</h2>
      <p>
        Degree requirements still show up on research scientist postings and at a few large employers. On product, integration, evals, tooling, and forward-deployed teams, interviews usually come down to one question: can you build software that calls an unreliable model, connects it to real systems, and stays debuggable when it breaks?
      </p>
      <p>
        That means hiring managers look for concrete evidence in software engineering, tool boundaries, evaluation, and failure analysis — not credentials or buzzwords. Every role on <a href="/jobs/">AgentJobs</a> links directly to the employer&apos;s own ATS posting so you can read the actual requirements instead of aggregator summaries.
      </p>

      <h2>Close the real skill gaps first</h2>
      <p>Skip textbook detours through compiler theory or training transformers from scratch unless a specific role asks for them. Focus on the skills that show up in daily agent engineering work:</p>
      <ul>
        <li>
          <strong>One language done cleanly (Python or TypeScript):</strong> typed data models, async requests, timeouts, retries with backoff, rate-limit handling, automated tests, and clean Git history.
        </li>
        <li>
          <strong>Tool contracts and protocol boundaries:</strong> strict JSON Schema inputs, validation before side effects, clear error payloads returned to the model, and safe permission boundaries. Reading the <a href="https://modelcontextprotocol.io/" target="_blank" rel="noopener noreferrer">Model Context Protocol specification</a> directly gives you a clearer mental model than copying wrapper tutorials.
        </li>
        <li>
          <strong>Evals before prompt tweaking:</strong> build a small set of deterministic checks and realistic input/output fixtures so you can tell whether a change actually helped or broke another case. Browse live <a href="/jobs/evals/">evals &amp; observability roles</a> to see the exact problems teams hire for.
        </li>
        <li>
          <strong>Tracing and latency/cost visibility:</strong> log model inputs, tool calls, tool responses, errors, token usage, and latency per run. If you cannot inspect a failed trace step by step, you cannot debug an agent system.
        </li>
        <li>
          <strong>Basic deployment and runtime hygiene:</strong> environment secrets, containers, CI test runs, queueing or timeouts for slow steps, and knowing how to roll back a bad change.
        </li>
      </ul>

      <h2>Pick entry lanes where shipped work carries the most weight</h2>
      <p>
        Rather than applying blindly to research titles, concentrate on roles where domain judgment, integration skill, and debugging discipline matter immediately:
      </p>
      <ul>
        <li><a href="/jobs/applied-ai/">Applied AI &amp; product</a> — turning workflows into working software end to end.</li>
        <li><a href="/jobs/developer-tools/">Developer tools</a> — CLIs, SDKs, sandboxes, and documentation backed by working examples.</li>
        <li><a href="/jobs/mcp-engineer/">MCP engineer roles</a> — connecting models to external systems through typed, secure tool servers.</li>
        <li><a href="/jobs/evals/">Evals &amp; observability</a> — building test harnesses, graders, and failure-analysis pipelines.</li>
        <li>Forward-deployed engineering — scoping and deploying integrations inside customer environments (see <a href="/guides/what-fde-interviews-test/">what FDE interviews actually test</a>).</li>
      </ul>
      <p>
        Use <a href="/companies/">Companies</a> to inspect teams with multiple open agent roles and <a href="/salaries">Salary data</a> to check employer-posted USD bands before you apply.
      </p>

      <h2>Build evidence reviewers can inspect quickly</h2>
      <ul>
        <li>
          <strong>Ship one narrow system instead of many notebooks:</strong> pick a boring workflow with clear pass/fail outcomes, write tests and an eval harness, and publish traces showing what failed and how you fixed it. Follow <a href="/guides/portfolio-that-gets-replies/">the portfolio that gets replies</a> for the exact structure.
        </li>
        <li>
          <strong>Make small, real open-source fixes:</strong> a reproduced bug report with a minimal test case, a schema validation fix, or a clear docs correction in tooling you actually use proves you can navigate an unfamiliar codebase.
        </li>
        <li>
          <strong>Document engineering trade-offs:</strong> explain why you chose a deterministic workflow over an open-ended loop, how you handled flaky tool responses, and what remains intentionally out of scope.
        </li>
      </ul>

      <h2>Translate prior experience into failure modes you already know</h2>
      <p>
        Non-CS backgrounds are useful when you frame them around real operational problems rather than apologizing for the missing degree:
      </p>
      <ul>
        <li><strong>Support, ops, or solutions work:</strong> you already know how tickets escalate, where bad customer data breaks integrations, and why human-in-the-loop review steps matter.</li>
        <li><strong>QA or test engineering:</strong> deterministic assertions, regression suites, and edge-case fixtures map directly onto agent evals.</li>
        <li><strong>Data, analytics, or finance:</strong> schema validation, reconciliation, audit trails, and spotting silent bad outputs are core production problems for AI workflows.</li>
      </ul>
      <p>
        Before sending applications, paste your draft into the <a href="/resume-checker">AgentJobs resume checker</a> to check whether it highlights concrete engineering work (tools, evals, tracing, deployment) instead of generic AI phrasing.
      </p>

      <h2>A practical sequence to execute</h2>
      <ol>
        <li>Pick five live postings on <a href="/jobs/">AgentJobs</a> that match your target lane and list the recurring technical requirements.</li>
        <li>Build one runnable repository that exercises those exact requirements — typed tools, tests, evals, and trace notes.</li>
        <li>Tailor a short outreach note linking directly to the most relevant file or eval result in that repo.</li>
        <li>Apply straight through the employer&apos;s direct ATS link, which is how every listing on AgentJobs is indexed — read <a href="/how-we-verify/">how we verify</a> for details.</li>
      </ol>

      <section className={styles.cta}>
        <h2>Browse verified roles</h2>
        <p>Start with real, currently open listings checked directly against each employer&apos;s ATS board.</p>
        <a className="btn" href="/jobs/">Browse verified roles</a>
      </section>

      <h2>Read next</h2>
      <ul className={styles.related}>
        <li><a href="/guides/portfolio-that-gets-replies/">The portfolio that gets replies</a></li>
        <li><a href="/guides/what-fde-interviews-test/">What FDE interviews actually test</a></li>
      </ul>

      <hr />
      <p className="nav">
        <a href="/guides/">All guides</a> · <a href="/resume-checker">Resume checker</a> · <a href="/how-we-verify/">How we verify</a>
      </p>
    </main>
  );
}
