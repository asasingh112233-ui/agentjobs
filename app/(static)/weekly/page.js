import { SITE } from '../../../lib/data';
import weekly from '../../../data/weekly.json';

const TITLE = 'Top 10 AI agent roles this week | AgentJobs';
const DESC = 'The ' + weekly.editionLabel + ' edition: ten AI and agent engineering roles first seen and verified within seven days, with every title, location, pay band and date copied from the verified dataset.';
const CARD = SITE + '/og/cards/home.png';

export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: SITE + '/weekly' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: SITE + '/weekly',
    images: [{ url: CARD, width: 1200, height: 630, alt: 'Top 10 AI agent roles this week | AgentJobs' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: TITLE,
    description: DESC,
    images: [CARD],
  },
};

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDate(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12) return String(iso || '');
  return MONTHS_SHORT[m - 1] + ' ' + d + ', ' + y;
}

function fmtNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

const itemListLd = {
  '@context': 'https://schema.org',
  '@type': 'ItemList',
  name: 'Top 10 AI agent roles this week',
  datePublished: weekly.edition,
  numberOfItems: weekly.picks.length,
  itemListElement: weekly.picks.map((pick) => ({
    '@type': 'ListItem',
    position: pick.rank,
    url: SITE + '/jobs/' + encodeURIComponent(pick.id),
    name: pick.title + ' \u2014 ' + pick.company,
  })),
};

export default function Weekly() {
  return (
    <main className="weekly-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListLd).replace(/</g, '\\u003c') }}
      />
      <p className="eyebrow">AgentJobs · Weekly edition</p>
      <h1>Top 10 AI agent roles this week</h1>
      <p className="meta weekly-meta">
        <strong>{weekly.weekday}, <time dateTime={weekly.edition}>{weekly.editionLabel}</time></strong> edition · Ten roles
        first seen and verified within {weekly.window.days} days · Dataset updated{' '}
        <time dateTime={weekly.dataset.updatedAt}>{fmtDate(weekly.dataset.updatedAt)}</time>
      </p>
      <p className="nav">
        <a href="/">AgentJobs home</a> · <a href="/jobs/">All roles</a> · <a href="/new">Newest roles</a> ·{' '}
        <a href="/companies/">Companies</a> · <a href="/how-we-verify/">How we verify</a>
      </p>

      <section className="weekly-criteria" aria-labelledby="weekly-criteria-title">
        <h2 id="weekly-criteria-title">{weekly.criteria.title}</h2>
        <p className="weekly-window">
          Eligibility window: <time dateTime={weekly.window.from}>{fmtDate(weekly.window.from)}</time> –{' '}
          <time dateTime={weekly.window.to}>{fmtDate(weekly.window.to)}</time>. Every role below was first seen
          and verified inside it; the dataset holds {fmtNumber(weekly.dataset.openRoles)} open roles across{' '}
          {weekly.dataset.companies} companies.
        </p>
        <ol className="weekly-criteria-list">
          {weekly.criteria.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="weekly-picks-title">
        <div className="weekly-section-head">
          <h2 id="weekly-picks-title">This week’s top 10</h2>
          <span className="weekly-section-note">Ranked by fit and freshness · every fact from the verified dataset</span>
        </div>
        <ol className="weekly-picks">
          {weekly.picks.map((pick) => (
            <li key={pick.id} className="weekly-pick" data-rank={pick.rank} data-job-id={pick.id}>
              <div className="weekly-pick-head">
                <span className="weekly-rank" aria-hidden="true">{String(pick.rank).padStart(2, '0')}</span>
                <div className="weekly-pick-title">
                  <p className="weekly-company">
                    <a href={'/companies/' + pick.companySlug + '/'}>{pick.company}</a>
                  </p>
                  <h3>
                    <a href={pick.jobPath}>{pick.title}</a>
                  </h3>
                </div>
              </div>
              {pick.note ? <p className="weekly-note">{pick.note}</p> : null}
              <p className="weekly-facts">
                <span>{pick.location}</span>
                {pick.workMode ? <span>{pick.workMode}</span> : null}
                {pick.seniority ? <span>{pick.seniority}</span> : null}
                {pick.salary ? <span className="weekly-salary">{pick.salary}</span> : null}
              </p>
              <p className="weekly-dates">
                <span>
                  Verified <time dateTime={pick.verifiedAt}>{fmtDate(pick.verifiedAt)}</time>
                </span>
                <span>
                  First seen <time dateTime={pick.firstSeenAt}>{fmtDate(pick.firstSeenAt)}</time>
                </span>
              </p>
              <p className="weekly-links">
                <a className="weekly-role-link" href={pick.jobPath}>Role details</a>
                <a href={pick.applyUrl} target="_blank" rel="noopener noreferrer">
                  Original posting{pick.sourceName ? <span className="weekly-source"> · via {pick.sourceName}</span> : null}
                </a>
              </p>
            </li>
          ))}
        </ol>
      </section>

      <hr />
      <p className="weekly-footnote">
        One edition publishes each Friday. Picks are editor-ranked from roles already in the verified dataset;
        titles, companies, locations, pay bands, and dates are copied directly from it, never estimated. See{' '}
        <a href="/how-we-verify/">how we verify every listing</a> or browse <a href="/jobs/">all open roles</a>.
      </p>
    </main>
  );
}
