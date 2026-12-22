import Script from 'next/script';
import { SITE } from '../../../lib/data';

export const metadata = {
  title: 'Shared shortlist | AgentJobs',
  description: 'A read-only snapshot of saved AI agent engineering roles shared via link.',
  robots: { index: false, follow: true },
  alternates: { canonical: SITE + '/s' },
  openGraph: { type: 'website', title: 'Shared shortlist | AgentJobs', url: SITE + '/s' },
};

export default function SharedShortlist() {
  return (
    <main className="share-page">
      <p className="eyebrow">AgentJobs · Shared Shortlist</p>
      <h1>Shared shortlist</h1>
      <p className="meta" id="shared-count" aria-live="polite">Loading shared roles…</p>
      <p className="nav">
        <a href="/">AgentJobs home</a> · <a href="/jobs/">All roles</a> · <a href="/saved">Your saved jobs</a> · <a href="/regions/">Regions</a> · <a href="/companies/">Companies</a>
      </p>
      <p className="share-warning" id="shared-warning" role="alert" hidden></p>
      <ul id="shared-list" className="saved-list" hidden></ul>
      <section id="shared-empty" className="share-empty" hidden>
        <h2 id="shared-empty-title">No shared shortlist found</h2>
        <p id="shared-empty-body">This link does not include a shortlist snapshot yet. Create a link from your saved jobs or browse open roles.</p>
        <p className="nav"><a href="/jobs/">Browse open roles</a> · <a href="/saved">Go to saved jobs</a></p>
      </section>
      <noscript>
        <p>Enable JavaScript to view this shared shortlist.</p>
      </noscript>
      <Script src="/shortlist-share.js" strategy="afterInteractive" />
      <Script src="/s.js" strategy="afterInteractive" />
    </main>
  );
}
