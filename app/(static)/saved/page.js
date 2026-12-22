import Script from 'next/script';
import '../../fonts.css';
import '../../job.css';
import '../../v2.css';
import '../../theme-toggle.css';
import { SITE } from '../../../lib/data';

export const metadata = {
  title: 'Saved jobs | AgentJobs',
  description: 'Your saved AI agent engineering roles shortlist and application tracker, stored locally in your browser.',
  alternates: { canonical: SITE + '/saved' },
  openGraph: { type: 'website', title: 'Saved jobs | AgentJobs', url: SITE + '/saved' },
};

const STAGES = [
  { id: 'saved', label: 'Saved' },
  { id: 'applied', label: 'Applied' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'closed', label: 'Closed' },
];

export default function SavedJobs() {
  return (
    <main>
      <p className="eyebrow">AgentJobs · Shortlist</p>
      <h1>Saved jobs</h1>
      <p className="meta" id="saved-count" aria-live="polite">Loading your saved roles…</p>
      <section className="saved-tracker" id="saved-tracker" aria-label="Application status summary" hidden>
        <div className="saved-stage-counts">
          {STAGES.map((stage) => (
            <span key={stage.id} className="saved-stage-stat" data-stage-stat={stage.id}>
              <span className="saved-stage-dot" aria-hidden="true"></span>
              <span className="saved-stage-label">{stage.label}</span>{' '}
              <strong className="saved-stage-count" data-stage-count={stage.id}>0</strong>
            </span>
          ))}
        </div>
        <p className="saved-activity" id="saved-activity" aria-live="polite">No status activity yet</p>
      </section>
      <p className="nav">
        <a href="/">AgentJobs home</a> · <a href="/jobs/">All roles</a> · <a href="/regions/">Regions</a> · <a href="/companies/">Companies</a> · <a href="/jobs/rss.xml">RSS</a>
      </p>
      <button type="button" id="saved-clear" className="saved-clear-btn" hidden>Clear all saved</button>
      <ul id="saved-list" className="saved-list" hidden></ul>
      <section id="saved-empty">
        <p>No saved jobs yet. Click the star button on any role on the <a href="/">job board</a> to keep a shortlist here in your browser.</p>
        <p className="nav"><a href="/">Browse open roles</a> · <a href="/jobs/remote/">Remote jobs</a></p>
      </section>
      <noscript>
        <p>Enable JavaScript to view roles saved in your browser.</p>
      </noscript>
      <Script src="/saved.js" strategy="afterInteractive" />
    </main>
  );
}
