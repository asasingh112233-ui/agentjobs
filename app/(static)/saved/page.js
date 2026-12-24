import Script from 'next/script';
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
      <section className="saved-searches" id="saved-searches" aria-labelledby="saved-searches-title">
        <div className="saved-searches-head">
          <div>
            <h2 id="saved-searches-title">Saved searches</h2>
            <p className="saved-searches-meta" id="saved-searches-count" aria-live="polite">Loading saved searches…</p>
          </div>
          <button type="button" id="saved-searches-clear" className="btn-inline saved-search-clear" hidden>Clear all searches</button>
        </div>
        <ul id="saved-searches-list" className="saved-searches-list" hidden></ul>
        <p id="saved-searches-empty" className="saved-searches-empty">
          No saved searches yet. Set filters on the <a href="/">job board</a>, choose “Save this search”, and they’ll appear here.
        </p>
        <p id="saved-searches-status" className="saved-searches-status" role="status" aria-live="polite" hidden></p>
      </section>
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
      <div className="saved-actions">
        <button type="button" id="saved-share" className="btn-inline btn-inline-primary" disabled>Create share link</button>
        <button type="button" id="saved-clear" className="saved-clear-btn btn-inline" hidden>Clear all saved</button>
      </div>
      <section id="saved-share-panel" className="share-panel" aria-labelledby="saved-share-label" hidden>
        <label id="saved-share-label" htmlFor="saved-share-url" className="share-label">
          Public share link (snapshot stored in the URL — no account or server storage)
        </label>
        <div className="share-url-row">
          <input type="text" id="saved-share-url" className="share-url-input" readOnly aria-label="Shareable shortlist URL" />
          <button type="button" id="saved-share-copy" className="btn-inline">Copy link</button>
          <a id="saved-share-open" className="btn-inline share-open-link" href="/s">Open shared view</a>
        </div>
        <p id="saved-share-warning" className="share-warning" role="alert" hidden></p>
      </section>
      <p id="saved-share-status" className="meta share-status" aria-live="polite" hidden></p>
      <ul id="saved-list" className="saved-list" hidden></ul>
      <section id="saved-empty">
        <p>No saved jobs yet. Click the star button on any role on the <a href="/">job board</a> to keep a shortlist here in your browser.</p>
        <p className="nav"><a href="/">Browse open roles</a> · <a href="/jobs/remote/">Remote jobs</a></p>
      </section>
      <section className="recently-viewed" id="recently-viewed" aria-labelledby="recently-viewed-title" hidden>
        <div className="recently-viewed-head">
          <div>
            <h2 id="recently-viewed-title">Recently viewed</h2>
            <p className="recently-viewed-meta" id="recently-viewed-count" aria-live="polite"></p>
          </div>
          <button type="button" id="recently-viewed-clear" className="btn-inline recently-viewed-clear">Clear history</button>
        </div>
        <ul id="recently-viewed-list" className="recently-viewed-list" aria-label="Recently viewed roles"></ul>
        <p id="recently-viewed-empty" className="recently-viewed-empty" hidden>No recently viewed roles in the last 7 days. Roles you open on their job page appear here.</p>
        <p id="recently-viewed-status" className="recently-viewed-status" role="status" aria-live="polite" hidden></p>
      </section>
      <noscript>
        <p>Enable JavaScript to view roles saved in your browser.</p>
      </noscript>
      <Script src="/shortlist-share.js" strategy="afterInteractive" />
      <Script src="/recently-viewed.js" strategy="afterInteractive" />
      <Script src="/saved.js" strategy="afterInteractive" />
    </main>
  );
}
