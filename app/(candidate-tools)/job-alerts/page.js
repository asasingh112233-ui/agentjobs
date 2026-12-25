import { SITE } from '../../../lib/data';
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
        <button id="alert-submit" type="submit" disabled>Sign up for 