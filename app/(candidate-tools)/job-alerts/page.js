import { SITE } from '../../../lib/data';
import styles from '../../../components/JobTools.module.css';

export const metadata = {
  title: 'AI agent job alerts | AgentJobs',
  description: 'Sign up for email updates about verified AI agent engineering jobs.',
  alternates: { canonical: SITE + '/job-alerts' },
};

export default function JobAlerts() {
  return (
    <main className={styles.tools}>
      <p className="nav"><a href="/">AgentJobs</a> · <a href="/jobs/">All roles</a></p>
      <h1>AI agent job alerts</h1>
      <p>Leave your email to sign up for updates about new verified agent engineering roles.</p>
      <form id="job-alerts-form" action="/api/job-alerts" method="post">
        <label htmlFor="alert-email">Email address</label>
        <input id="alert-email" name="email" type="email" autoComplete="email" maxLength="254" required />
        <div hidden>
          <label htmlFor="alert-website">Leave this blank</label>
          <input id="alert-website" name="website" tabIndex={-1} autoComplete="off" />
        </div>
        <label className={styles.consent}>
          <input id="alert-consent" type="checkbox" name="consent" required />
          <span>I agree to receive AgentJobs email updates. AgentJobs stores my email address for job alerts.</span>
        </label>
        <button id="alert-submit" type="submit" disabled>Sign up for alerts</button>
        <p id="alert-status" role="status" aria-live="polite"></p>
      </form>
      <noscript><p>Enable JavaScript to submit the signup form.</p></noscript>
      <p className="nav">Prefer a feed? <a href="/rss.xml">Follow new roles by RSS</a>.</p>
      <script src="/job-alerts.js" defer />
    </main>
  );
}
