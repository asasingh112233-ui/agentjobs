import { SITE } from '../../../lib/data';
import styles from '../../../components/JobTools.module.css';

const TITLE = 'AI agent engineering resume checker | AgentJobs';
const DESC = 'Check your resume for MCP, evals, tool calling, RAG and agent framework experience. All checks run in your browser.';
const CARD = SITE + '/og/cards/resume-checker.png';

export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: SITE + '/resume-checker' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: SITE + '/resume-checker',
    images: [{ url: CARD, width: 1200, height: 630, alt: TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: TITLE,
    description: DESC,
    images: [CARD],
  },
};

export default function ResumeChecker() {
  return (
    <main className={styles.tools}>
      <div id="resume-generic">
      <p className="nav"><a href="/">AgentJobs</a> · <a href="/jobs/">All roles</a></p>
      <h1>AI agent engineering resume checker</h1>
      <p>See where your resume signals MCP, evals, tool calling, RAG and agent frameworks. Your resume stays in this browser.</p>
      <form id="resume-checker">
        <label htmlFor="resume-text">Paste your resume text</label>
        <textarea id="resume-text" rows="12" minLength="30" maxLength="50000" required spellCheck={false} autoComplete="off" />
        <button id="check-resume" type="submit" disabled>Check resume</button>
      </form>
      <noscript><p>Enable JavaScript to run the checker in your browser.</p></noscript>
      <section id="resume-results" aria-labelledby="resume-results-title" tabIndex={-1} hidden>
        <h2 id="resume-results-title">Skill coverage</h2>
        <p id="resume-score"></p>
        <p>Keyword matches show what your resume mentions. Use the prompts to add concrete evidence where it reflects work you’ve done.</p>
        <ul id="resume-signals" className={styles.signals}></ul>
      </section>
      <p className="nav"><a href="/jobs/">Browse agent engineering roles</a> · <a href="/mcp">Use AgentJobs with MCP</a></p>
      </div>
      <section id="role-fit" hidden></section>
      <link rel="stylesheet" href="/role-fit.css" />
      <script src="/resume-checker.js" defer />
      <script src="/role-fit.js" defer />
    </main>
  );
}
