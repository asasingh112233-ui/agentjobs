import { SITE } from '../../../lib/data';
import { buildFaqPageLd } from '../../../lib/faq-ld.mjs';
import styles from '../../../components/JobTools.module.css';

const TITLE = 'AgentJobs MCP server | AgentJobs';
const DESC = 'Search listed AI agent jobs from Claude, ChatGPT, or Cursor with the AgentJobs MCP server.';
const CARD = SITE + '/og/cards/mcp.png';

const FAQ_LD = buildFaqPageLd([
  {
    question: 'What you can ask',
    answer:
      'search_roles finds roles by keyword, work mode, seniority and published minimum USD pay. get_role returns the original posting, application link and last link-check date for a role ID. get_stats shows listed roles, companies, work modes and pay coverage. Try \u201cFind remote evals jobs with a published starting salary of at least $150,000.\u201d',
  },
]);

export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: SITE + '/mcp' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: SITE + '/mcp',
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

const endpoint = SITE + '/mcp';

export default function McpGuide() {
  return (
    <main className={styles.tools}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(FAQ_LD).replace(/</g, '\\u003c') }} />
      <p className="nav"><a href="/">AgentJobs</a> · <a href="/jobs/">All roles</a></p>
      <h1>Find AI agent jobs from your assistant</h1>
      <p>Connect AgentJobs to search listed openings, look up a specific role, or see what’s hiring. The server reads the public catalogue and requires no AgentJobs account.</p>
      <h2>Server URL</h2>
      <pre><code data-mcp-value="url">{endpoint}</code></pre>
      <h2>Connect AgentJobs</h2>
      <h3>Claude Code</h3>
      <pre><code data-mcp-value="claude">{`claude mcp add --transport http agentjobs ${endpoint}`}</code></pre>
      <p>Run the command, then use <code>/mcp</code> to check the connection.</p>
      <h3>Claude.ai</h3>
      <p>Open Customize → Connectors → Add custom connector. Name it AgentJobs, paste the server URL, and choose No sign in.</p>
      <h3>ChatGPT</h3>
      <p>In a workspace with custom apps enabled, turn on Developer mode in Settings → Apps → Advanced settings. Create a custom app with the server URL and choose No authentication. If you see Plugins instead, use Add custom MCP server.</p>
      <h3>Cursor</h3>
      <p>Add AgentJobs to your global <code>~/.cursor/mcp.json</code> or project <code>.cursor/mcp.json</code>. Keep any existing entries under <code>mcpServers</code>.</p>
      <pre><code data-mcp-value="cursor">{JSON.stringify({ mcpServers: { agentjobs: { url: endpoint } } }, null, 2)}</code></pre>
      <h2>What you can ask</h2>
      <ul>
        <li><code>search_roles</code> finds roles by keyword, work mode, seniority and published minimum USD pay.</li>
        <li><code>get_role</code> returns the original posting, application link and last link-check date for a role ID.</li>
        <li><code>get_stats</code> shows listed roles, companies, work modes and pay coverage.</li>
      </ul>
      <p>Try “Find remote evals jobs with a published starting salary of at least $150,000.”</p>
      <p className="nav"><a href="/llms.txt">Machine-readable site guide</a> · <a href="/resume-checker">Resume checker</a> · <a href="/job-alerts">Job alerts</a></p>
      <script src="/mcp-guide.js" defer />
    </main>
  );
}
