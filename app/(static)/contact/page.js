import { SITE } from '../../../lib/data';

export const metadata = {
  title: 'Contact AgentJobs',
  description: 'Submit a role, report a closed posting, or reach the AgentJobs team by email or on X.',
  alternates: { canonical: SITE + '/contact' },
};

export default function Contact() {
  return (
    <main>
      <p className="nav"><a href="/">AgentJobs</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/about">About</a></p>
      <h1>Contact</h1>
      <p>
        Found a role we should verify? Spotted a closed posting still listed? Every fix makes the board better
        for the next reader, and listings get re-checked the same day.
      </p>
      <ul>
        <li>Email: <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a> \u2014 submissions, corrections, partnerships</li>
        <li>X: <a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a> \u2014 fastest for a quick correction</li>
        <li>Agents and assistants: use the <a href="/mcp">AgentJobs MCP server</a> \u2014 read-only, no account needed</li>
      </ul>
      <p className="nav"><a href="/jobs/">Browse all roles</a></p>
    </main>
  );
}
