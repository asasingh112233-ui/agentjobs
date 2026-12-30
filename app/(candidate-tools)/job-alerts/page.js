import { SITE } from '../../../lib/data';
import { SPECIALTY_OPTIONS } from '../../../lib/job-alert-matcher.mjs';
import styles from '../../../components/JobTools.module.css';

export const metadata = {
  title: 'AI agent job alerts | AgentJobs',
  description: 'Get email updates when new verified AI agent engineering roles go live on AgentJobs.',
  alternates: { canonical: SITE + '/job-alerts' },
};

export default function JobAlerts() {
  return (
    <main className={styles.tools}>
      <p className="nav"><a href="/">AgentJobs</a> · <a href="/jobs/">All roles</a></p>
      <h1>AI agent job alerts</h1>
      <p>Leave your email and we’ll let you know when new verified agent engineering roles go live. We only use your address for AgentJobs job alerts.</p>
      <form id="job-alerts-form" action="/api/job-alerts" method="post">
        <label htmlFor="alert-email">Email address</label>
        <input id="alert-email" name="email" type="email" autoComplete="email" maxLength="254" inputMode="email" placeholder="you@example.com" required />
        <div hidden>
          <label htmlFor="alert-website">Leave this blank</label>
          <input id="alert-website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        <label className={styles.consent}>
          <input id="alert-consent" type="checkbox" name="consent" required />
          <span>I agree to receive AgentJobs email updates. AgentJobs stores my email address for job alerts.</span>
        </label>
        <label className={styles.consent}>
          <input id="alert-weekly" type="checkbox" name="weekly" />
          <span>Also send me the weekly Top 10 digest (one email a week, best new roles).</span>
        </label>
        <button id="alert-submit" type="submit" disabled>Sign up for alerts</button>
        <p id="alert-status" className={styles.status} role="status" aria-live="polite"></p>
      </form>
      <section id="alert-success" className={styles.success} hidden tabIndex={-1} aria-labelledby="alert-success-title">
        <svg className={styles.successIcon} width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="m8 12.5 2.5 2.5L16 9.5" /></svg>
        <h2 id="alert-success-title">You’re on the list</h2>
        <p>We saved <strong id="alert-success-email"></strong> for AgentJobs job alerts. We’ll email you when new verified agent engineering roles go live.</p>
        <p className="nav"><a href="/jobs/">Browse open roles</a> · <a href="/rss.xml">Follow new roles by RSS instead</a></p>
      </section>
      <noscript><p>Enable JavaScript to submit the signup form.</p></noscript>

      <h2 id="keyword-alerts">Keyword alerts</h2>
      <p>Save a search (keywords, plus optional remote-only and specialty) and AgentJobs will match it against newly verified roles. Keyword alerts are saved now; email digests are not being sent yet.</p>
      <form id="keyword-alerts-form" action="/api/job-alert-searches" method="post">
        <label htmlFor="keyword-alerts-email">Email address</label>
        <input id="keyword-alerts-email" name="email" type="email" autoComplete="email" maxLength="254" inputMode="email" placeholder="you@example.com" required />
        <label htmlFor="keyword-alerts-keywords">Keywords</label>
        <input id="keyword-alerts-keywords" name="keywords" type="text" maxLength={160} placeholder="e.g. evals, Python, LLM" required />
        <label htmlFor="keyword-alerts-specialty">Specialty (optional)</label>
        <select id="keyword-alerts-specialty" name="specialty" defaultValue="">
          <option value="">Any specialty</option>
          {SPECIALTY_OPTIONS.map((option) => (
            <option key={option.slug} value={option.slug}>{option.label}</option>
          ))}
        </select>
        <label className={styles.consent}>
          <input id="keyword-alerts-remote" type="checkbox" name="remote" />
          <span>Remote roles only</span>
        </label>
        <div hidden>
          <label htmlFor="keyword-alerts-website">Leave this blank</label>
          <input id="keyword-alerts-website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        <button id="keyword-alerts-submit" type="submit">Save keyword alert</button>
        <p id="keyword-alerts-status" className={styles.status} role="status" aria-live="polite"></p>
      </form>
      <section id="keyword-alerts-success" className={styles.success} hidden tabIndex={-1} aria-labelledby="keyword-alerts-success-title">
        <h2 id="keyword-alerts-success-title">Search saved</h2>
        <p>We saved your keyword alert for <strong id="keyword-alerts-success-email"></strong> (<span id="keyword-alerts-success-summary"></span>). New verified roles will be matched against it; email sending has not launched yet.</p>
        <p className="nav"><a href="/jobs/">Browse open roles</a></p>
      </section>
      <noscript><p>Enable JavaScript to submit the keyword alert form.</p></noscript>

      <p className="nav">Prefer a feed? <a href="/rss.xml">Follow new roles by RSS</a>.</p>
      <script src="/job-alerts.js" defer />
    </main>
  );
}
