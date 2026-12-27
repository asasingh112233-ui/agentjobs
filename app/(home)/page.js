import { jobTopics } from '@/lib/job-topics.mjs';
import { TOPIC_CATALOG, jobsForTopicFrom } from '../../lib/topic-catalog.mjs';
import { JOBS } from '../../lib/data';
import { TOPIC_PAGES, jobsForTopic, monthStamp } from '../../lib/topic-pages';
import { CITIES, jobsForCity } from '../../lib/cities';
import { esc, safeUrl } from '../../lib/htmlutil';
import { companyFavicon } from '../../lib/company-favicons.mjs';
import { companyLogo } from '../../lib/company-logos.mjs';
import { ajIsHandVerified, ajIsAgentRole, ajRankStable } from '../../lib/role-class.mjs';
import { buildMarketInsights } from '../../lib/market-insights.mjs';
import { buildJobListLd } from '../../lib/job-ld.mjs';

const SSR_JOBS = JOBS.jobs.filter((j) => j.status !== 'closed');
const STAMP = monthStamp();
const HOME_TITLE = 'AgentJobs \u2014 ' + SSR_JOBS.length + ' Verified AI & Engineering Jobs (' + STAMP + ')';
const HOME_DESC = 'Direct ATS job index for engineers building AI agents, evals, and tool-use infrastructure. '
  + SSR_JOBS.length + ' verified roles in ' + STAMP + '. Free to browse, free to post.';
const SSR_REMOTE_N = SSR_JOBS.filter((j) => j.workMode === 'Remote').length;
function bandTop(salary) {
  const m = String(salary || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
  if (!m) return null;
  const toNum = (x, k) => { const v = parseFloat(String(x).replace(/,/g, '')); return k ? v * 1000 : v; };
  return toNum(m[3], m[4]);
}
const SSR_HIGH_N = SSR_JOBS.filter((j) => { const t = bandTop(j.salary); return t !== null && t >= 200000; }).length;
const LAST_VERIFIED_AT = JOBS.lastVerifiedAt
  || ((JOBS.jobs || []).reduce((m, j) => (String(j.verifiedAt || '') > m ? String(j.verifiedAt) : m), '') + 'T00:00:00Z');
const SSR_UPDATED = JOBS.updatedAt ? new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
}).format(new Date(JOBS.updatedAt)) : 'verified';
const SSR_LAST_VERIFIED = SSR_JOBS.map((j) => String(j.verifiedAt || '')).sort().pop() || '';
// Urgency in words (not raw dates) for the no-JS fallback; app.js recomputes live on boot.
const SSR_CHECK_AGE_WORDS = (() => {
  if (!SSR_LAST_VERIFIED) return '';
  const t = Date.parse(String(SSR_LAST_VERIFIED).slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return '';
  const d = Math.floor((Date.now() - t) / 86400000);
  if (d <= 0) return 'verified today';
  if (d === 1) return 'verified yesterday';
  if (d <= 6) return 're-verified ' + d + ' days ago';
  return '';
})();
// Board default view: AI-agent roles (agent, MCP, evals, AI infrastructure),
// ranked hand-verified seed first. The full engineering catalog stays one
// reversible toggle away (see #view-pills); nothing is deleted from the data.
const SSR_RANKED = ajRankStable(SSR_JOBS);
const SSR_AGENT_JOBS = SSR_JOBS.filter((j) => ajIsAgentRole(j));
const SSR_AGENT_N = SSR_AGENT_JOBS.length;
// Market insights: same verified dataset; topics counted exactly the way the
// /jobs/<topic>/ pages count them (topic-catalog over all active roles).
const SSR_INSIGHTS = buildMarketInsights(SSR_JOBS, TOPIC_CATALOG, jobsForTopicFrom);
const HOME_LIST_LD = buildJobListLd('https://agent-jobs.pages.dev/', 'AI & engineering jobs on AgentJobs', SSR_AGENT_JOBS.slice(0, 10));
const pctLabel = (n, d) => { if (!d) return '0%'; const p = Math.round((n / d) * 1000) / 10; return p > 0 && p < 1 ? '<1%' : p + '%'; };
const widthPct = (n, max) => (max > 0 ? Math.max(n > 0 ? 3 : 0, Math.round((n / max) * 100)) : 0) + '%';
const SSR_LEDGER = SSR_RANKED.filter((j) => ajIsAgentRole(j)).slice(0, 100);
const hueBucket = (s) => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.codePointAt(0)) % 997; return h % 12; };
const initialsOf = (s) => String(s || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
// 16px company favicon beside the company name (64px source for crisp 2x
// rendering). If the icon cannot load, app.js flips .co-fav to .is-fallback,
// which swaps the image for the small letter tile rendered underneath.
function CompanyFavicon({ name }) {
  const fav = companyFavicon(name);
  if (!fav) return null;
  return (
    <span className="co-fav" data-co-fav aria-hidden="true">
      <img className="co-fav-img" src={fav.src} width="16" height="16" alt="" loading="lazy" decoding="async" />
      <span className={'co-tile co-tile-sm ct' + fav.hue}>{fav.initials}</span>
    </span>
  );
}
// 44px company tile: the real brand mark when one is on file (generated
// manifest), the letter tile otherwise; app.js flips .is-fallback if the mark
// cannot load, so the letter tile is always the fallback.
function CoTile({ name }) {
  const logo = companyLogo(name);
  const cls = 'co-tile' + (logo ? ' has-logo' : '') + ' ct' + hueBucket(name);
  if (!logo) return <span className={cls} aria-hidden="true">{initialsOf(name)}</span>;
  return (
    <span className={cls + (logo.bg === 'dark' ? ' co-tile-dark' : '')} aria-hidden="true">
      <img className="co-logo" src={logo.src} width="44" height="44" alt="" loading="lazy" decoding="async" />
      <span className="co-tile-fallback">{initialsOf(name)}</span>
    </span>
  );
}
// Fresh drops bias toward the agent-first board: the newest agent-classified
// roles first (still real first-seen order, no invented ranking), filled from
// the newest of the rest so the strip always shows 3 genuine recent roles.
const SSR_FRESH = (() => {
  // Wide candidate window: bulk imports land many same-day roles from one
  // company, and the 2-per-company cap needs room to find the rest. Every
  // candidate here is still among the newest ~9% of the board, same verified
  // day as the top 30, so freshness is unchanged.
  const recent = [...SSR_JOBS]
    .sort((a, b) => String(b.firstSeenAt || b.verifiedAt || '').localeCompare(String(a.firstSeenAt || a.verifiedAt || '')))
    .slice(0, 200);
  // Variety when the data offers it (at most 2 per company), agent roles
  // first, but the strip always ends up with 3 genuine recent roles.
  const picks = [];
  const coCount = new Map();
  const tryAdd = (j) => {
    if (picks.length >= 3 || picks.includes(j)) return;
    const n = coCount.get(j.company) || 0;
    if (n >= 2) return;
    picks.push(j); coCount.set(j.company, n + 1);
  };
  for (const j of recent) if (ajIsAgentRole(j)) tryAdd(j);
  for (const j of recent) tryAdd(j);
  for (const j of recent) { if (picks.length >= 3) break; if (!picks.includes(j)) picks.push(j); }
  return picks;
})();
const modeClassOf = (mode) => {
  const m = String(mode || '').toLowerCase();
  if (m === 'remote') return 'mode-remote';
  if (m === 'hybrid') return 'mode-hybrid';
  return 'mode-onsite';
};
const SSR_TOPIC_BROWSE_HTML = 'Browse by topic: ' + TOPIC_PAGES
  .map((t) => '<a href="/jobs/' + t.slug + '/">' + esc(t.label) + ' (' + jobsForTopic(t).length + ')</a>')
  .join(' \u00b7 ');
const SSR_PLACE_BROWSE_HTML = 'Browse by place: '
  + '<a href="/jobs/remote/">Remote (' + SSR_REMOTE_N + ')</a> \u00b7 '
  + CITIES.map((c) => '<a href="/jobs/' + c.slug + '/">' + esc(c.name) + ' (' + jobsForCity(c, SSR_JOBS).length + ')</a>').join(' \u00b7 ')
  + ' \u00b7 <a href="/jobs/200k/">$200K+ (' + SSR_HIGH_N + ')</a>';

export const metadata = {
  other: { 'google-site-verification': '1zgCzaoLnUTBL6O1p8673LRA1VyzY96VgKxpx9Hm4G4' },
  title: HOME_TITLE,
  description: HOME_DESC,
  alternates: { canonical: 'https://agent-jobs.pages.dev/' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: HOME_TITLE,
    description: 'Direct ATS roles building AI agents, evals, and tool-use infrastructure at LangChain, OpenAI, Anthropic, LiveKit, n8n, and more.',
    url: 'https://agent-jobs.pages.dev/',
    images: [{ url: 'https://agent-jobs.pages.dev/og/cards/home.png', width: 1200, height: 630, alt: HOME_TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: HOME_TITLE,
    description: 'Direct ATS roles building agents, evals, and tool-use infrastructure. Free to browse, free to post.',
    images: ['https://agent-jobs.pages.dev/og/cards/home.png'],
  },
};

export const viewport = { themeColor: '#0c1611' };

export default function Home() {
  const roleCount = JOBS.jobs.length;
  const companyCount = new Set(JOBS.jobs.map((j) => j.company)).size;
  const remoteCount = JOBS.jobs.filter((j) => (j.workMode || '').toLowerCase().indexOf('remote') !== -1).length;
  return (
    <>

<div hidden itemScope itemtype="https://schema.org/WebSite"><meta itemprop="name" content="AgentJobs" /><meta itemprop="alternateName" content={HOME_TITLE} /><meta itemprop="url" content="https://agent-jobs.pages.dev/" /></div>
<div hidden itemScope itemtype="https://schema.org/Organization"><meta itemprop="name" content="AgentJobs" /><meta itemprop="url" content="https://agent-jobs.pages.dev/" /><meta itemprop="logo" content="https://agent-jobs.pages.dev/og-image.png" /><meta itemprop="sameAs" content="https://x.com/AIAgentUseCase" /><meta itemprop="sameAs" content="https://github.com/asasingh112233-ui" /></div>
{HOME_LIST_LD ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_LIST_LD).replace(/</g, '\\u003c') }} /> : null}
<div className="scroll-progress-track" aria-hidden="true">
  <div className="scroll-progress-bar" id="scroll-progress"></div>
</div>

<a className="skip-link" href="#main">Skip to main content</a>

<header className="site">
  <div className="wrap header-in">
    <a className="brand" href="#/">
      <span className="mark" aria-hidden="true" translate="no">AJ</span>
      <span className="brand-text">
        <span className="brand-name" translate="no">AgentJobs</span>
        <span className="brand-sub">by <span translate="no">@AIAgentUseCase</span></span>
      </span>
    </a>
    <nav className="top-nav" aria-label="Primary navigation">
      <a className="navlink" href="#/">Browse Jobs</a>
      <a className="navlink" href="/jobs/remote/">Remote Jobs</a>
      <a className="navlink" href="/saved">Saved</a>
      <a className="navlink" href="#about">About</a>
      <button type="button" className="theme-toggle" data-theme-toggle aria-label="Switch color theme"></button>
      <a className="navlink nav-cta" href="#/post">Post a Role</a>
    </nav>
  </div>
</header>

<main className="wrap" id="main" tabIndex="-1">
  <section id="view-list">
    <div className="editorial-shell">
      <aside className="section-rail" aria-label="Section index">
        <div className="rail-label">Index</div>
        <nav className="rail-nav" aria-label="Page sections">
          <a className="rail-link is-active" href="#overview" data-rail-target="overview">Overview</a>
          <a className="rail-link" href="#about" data-rail-target="about">About</a>
          <a className="rail-link" href="#jobs-board" data-rail-target="jobs-board">Open Roles</a>
          <a className="rail-link" href="#market-insights" data-rail-target="market-insights">Market insights</a>
          <a className="rail-link" href="#curator" data-rail-target="curator">Curator</a>
        </nav>
        <div className="rail-divider" aria-hidden="true"></div>
        <a className="rail-post-link" href="#/post">
          <span >Post a Role</span>
          <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
        </a>
      </aside>

      <div className="editorial-main">
        <div className="hero aj:relative aj:isolate aj:overflow-hidden" id="overview">
          <p className="masthead-kicker">Direct <span translate="no">ATS</span> index · AI agents, evals, and tool-use</p>
          <h1>AI &amp; Engineering Jobs, <span>Verified at the Source</span></h1>
          <p className="hero-pitch">Direct <span translate="no">ATS</span> roles building agents, evals, and tool-use infrastructure — free to browse, free to post, every apply link checked by hand</p>
          <div className="hero-actions">
            <a className="btn-primary btn-lg" href="#jobs-board" id="hero-browse-btn">Browse {roleCount.toLocaleString('en-US')}&nbsp;Open Roles</a>
            <a className="btn-secondary" href="/weekly">
              <span >This Week’s Top 10</span>
              <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
            </a>
            <a className="btn-secondary" href="#/post">
              <span >Post a Role Free</span>
              <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></svg>
            </a>
          </div>

          <div className="dispatch-bar" id="dispatch-bar" role="region" aria-label="Verification status">
            <div className="dispatch-summary" id="dispatch-summary">
              <span className="dispatch-chip"><strong id="stat-roles" suppressHydrationWarning>{roleCount}</strong> open roles</span>
              <span className="dispatch-chip"><strong id="stat-companies" suppressHydrationWarning>{companyCount}</strong> companies</span>
              <span className="dispatch-chip"><strong id="stat-remote" suppressHydrationWarning>{remoteCount}</strong> remote</span>
            </div>
            <div className="dispatch-dates">
              <div>Dataset <span id="hero-updated" suppressHydrationWarning>{SSR_UPDATED}</span></div>
              <div className="dispatch-ticker" id="last-verified-ticker">
                <span className="live-dot" aria-hidden="true"></span>
                <span id="last-verified-text" suppressHydrationWarning>Last verification check · {SSR_CHECK_AGE_WORDS || SSR_LAST_VERIFIED.slice(0, 10)}</span>
              </div>
            </div>
          </div>
        </div>


        <div className="fresh-strip" id="fresh-strip" role="region" aria-label="Newest verified roles">
          <span className="fresh-label mono" translate="no">Fresh drops</span>
          <ul className="fresh-list">
            {SSR_FRESH.map((job) => (
              <li key={job.id}>
                <a className="fresh-card" href={'/jobs/' + job.id}>
                  <CoTile name={job.company} />
                  <span className="fresh-text">
                    <span className="fresh-role">{job.title}</span>
                    <span className="fresh-co mono" translate="no">
                      <CompanyFavicon name={job.company} />
                      <span className="fresh-co-text">{job.company} · {job.workMode}</span>
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <a className="fresh-more" href="/new">See what’s new →</a>
        </div>

        <section id="jobs-board" aria-labelledby="jobs-board-heading">
          <h2 id="jobs-board-heading" className="section-heading">Verified Roles</h2>
          <div className="controls" role="region" aria-label="Search and filter jobs">
            <div className="pill-bar view-bar" id="view-pills" role="group" aria-labelledby="view-filter-label">
              <span className="filter-label" id="view-filter-label">Board view</span>
              <div className="seg-control">
                <button type="button" className="pill active" data-view="agent" aria-pressed="true">AI Agent Roles <span className="pcnt tnum" aria-hidden="true">{SSR_AGENT_N}</span></button>
                <button type="button" className="pill" data-view="all" aria-pressed="false">All Engineering Jobs <span className="pcnt tnum" aria-hidden="true">{SSR_JOBS.length}</span></button>
              </div>
            </div>
            <div className="search-row">
              <div className="field-group">
                <label className="field-label" htmlFor="q">Search Roles</label>
                <div className="search-box" id="q-box">
                  <svg className="icon-search" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                  <input id="q" name="q" className="field" type="search" placeholder="Search roles, companies, stack…" autoComplete="off" aria-describedby="q-kbd-hint" />
                  <span id="q-kbd-hint" className="sr-only">Press slash from anywhere on the page to jump to search. Type to filter roles, then press the down or up arrow key to walk the results and Enter to open the highlighted role.</span>
                  <kbd className="search-kbd" id="q-kbd" aria-hidden="true">/</kbd>
                  <button type="button" className="search-clear" id="q-clear" aria-label="Clear search">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
                  </button>
                </div>
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="sort">Sort By</label>
                <div className="select-wrap">
                  <select id="sort" name="sort" className="field" aria-label="Sort by">
                    <option value="0">Relevance (hand-verified first)</option>
                    <option value="1">Salary High to Low</option>
                    <option value="2">Company A–Z</option>
                  </select>
                  <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                </div>
              </div>
            </div>

            <div className="filter-groups">
              <div className="seg-row">
                <div className="pill-bar" id="mode-pills" role="group" aria-labelledby="mode-filter-label">
                  <span className="filter-label" id="mode-filter-label">Work Mode</span>
                  <div className="seg-control">
                    <button type="button" className="pill active" data-mode="" aria-pressed="true">All <span className="pcnt tnum" aria-hidden="true" /></button>
                    <button type="button" className="pill" data-mode="Remote" aria-pressed="false">Remote <span className="pcnt tnum" aria-hidden="true" /></button>
                    <button type="button" className="pill" data-mode="Hybrid" aria-pressed="false">Hybrid <span className="pcnt tnum" aria-hidden="true" /></button>
                    <button type="button" className="pill" data-mode="On-site" aria-pressed="false">On-site <span className="pcnt tnum" aria-hidden="true" /></button>
                  </div>
                </div>

                <div className="pill-bar" id="sen-pills" role="group" aria-labelledby="sen-filter-label">
                  <span className="filter-label" id="sen-filter-label">Seniority</span>
                  <div className="seg-control">
                    <button type="button" className="pill active" data-sen="" aria-pressed="true">All Levels <span className="pcnt tnum" aria-hidden="true" /></button>
                    <button type="button" className="pill" data-sen="Mid / Core" aria-pressed="false">Mid / Core <span className="pcnt tnum" aria-hidden="true" /></button>
                    <button type="button" className="pill" data-sen="Senior" aria-pressed="false">Senior <span className="pcnt tnum" aria-hidden="true" /></button>
                    <button type="button" className="pill" data-sen="Staff & Lead" aria-pressed="false">Staff &amp; Lead <span className="pcnt tnum" aria-hidden="true" /></button>
                  </div>
                </div>
              </div>

              <div className="select-row">
                <div className="field-group">
                  <label className="field-label" htmlFor="fcategory">Category</label>
                  <div className="select-wrap">
                    <select id="fcategory" aria-label="Filter by category" name="category" className="field">
                      <option value="">All categories</option>
                      {jobTopics.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
                    </select>
                    <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </div>
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="fcompany">Company</label>
                  <div className="select-wrap">
                    <select id="fcompany" name="company" className="field" aria-label="Filter by company">
                      <option value="">All Companies</option>
                    </select>
                    <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </div>
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="floc">Location</label>
                  <div className="select-wrap">
                    <select id="floc" name="location" className="field" aria-label="Filter by location">
                      <option value="">All Locations</option>
                    </select>
                    <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </div>
                </div>
                <div className="field-group">
                  <label className="field-label" htmlFor="fsalary">Salary</label>
                  <div className="select-wrap">
                    <select id="fsalary" name="salary" className="field" aria-label="Filter by minimum salary">
                      <option value="">Any salary</option>
                      <option value="100">$100k+</option>
                      <option value="150">$150k+</option>
                      <option value="200">$200k+</option>
                    </select>
                    <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
                  </div>
                </div>
              </div>
              <div className="filter-footer">
                <div className="filter-toggles">
                  <label htmlFor="finclunsal"><input type="checkbox" id="finclunsal" defaultChecked /> Include roles without a listed salary</label>
                  <div className="jd-toggle-wrap">
                    <label className="jd-toggle" htmlFor="fjd">
                      <input type="checkbox" id="fjd" name="jd" aria-describedby="jd-status" /> Search full job descriptions
                    </label>
                    <span className="jd-toggle-status" id="jd-status" role="status" aria-live="polite">Off by default — searches titles, summaries, tags and companies only</span>
                  </div>
                </div>
                <div className="filter-footer-actions">
                  <button type="button" id="save-search-btn" className="btn-reset" aria-controls="save-search-panel" aria-expanded="false" disabled>Save this search</button>
                  <button type="button" id="clear" className="btn-reset">Reset Filters</button>
                </div>
              </div>
            </div>
            <div className="save-search-panel" id="save-search-panel" hidden>
              <label className="field-label" htmlFor="save-search-name">Name this search</label>
              <input
                className="field"
                id="save-search-name"
                name="saved-search-name"
                type="text"
                maxLength={60}
                autoComplete="off"
                placeholder="e.g. Remote senior agent roles"
                aria-describedby="save-search-preview save-search-error"
              />
              <p className="save-search-preview" id="save-search-preview"></p>
              <p className="save-search-error" id="save-search-error" role="alert" hidden></p>
              <div className="save-search-panel-actions">
                <button type="button" id="save-search-confirm" className="btn-reset">Save search</button>
                <button type="button" id="save-search-cancel" className="btn-reset">Cancel</button>
                <a className="save-search-manage" href="/saved#saved-searches">Manage saved searches</a>
              </div>
            </div>
          </div>


<div className="meta-row">
            <span className="result-count tnum" id="count" role="status" aria-live="polite" aria-atomic="true">Showing <strong className="tnum">{SSR_AGENT_N}</strong> of <strong className="tnum">{SSR_JOBS.length}</strong>{'\u00A0'}roles</span>
            <span className="mono-meta tnum" id="updated" suppressHydrationWarning>Dataset verified {SSR_UPDATED}</span>
          </div>

          <div id="featured-section" className="featured-section" hidden>
            <h3 className="featured-heading">
              <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
              <span >Featured Placements</span>
            </h3>
            <div className="featured-grid" id="featured-list"></div>
          </div>

                    <a className="campus-entry" href="/walkin/">
            <img src="/walkin/og/gateway.png" alt="Night view of the AI Career Campus" width="220" height="116" loading="lazy" decoding="async" />
            <span className="campus-copy">
              <span className="campus-kicker">New · Immersive</span>
              <span className="campus-title">Explore the AI Career Campus</span>
              <span className="campus-sub">Walk through five AI engineering worlds — agent systems, MCP, evals, infrastructure and remote — with all {SSR_JOBS.length.toLocaleString('en-US')} verified roles along the way.</span>
              <span className="campus-cta">Enter the campus <span aria-hidden="true">→</span></span>
            </span>
          </a>

          <div className="jobs-ledger" id="list">
            {SSR_LEDGER.map((job) => (
              <article className={job.featured ? 'ledger-row featured-card' : 'ledger-row'} key={job.id} aria-label={`${job.title} at ${job.company}`}>
                
                <div className="ledger-main">
                  <CoTile name={job.company} />
                  <div className="ledger-company-line">
                    <CompanyFavicon name={job.company} />
                    <span className="co-name" translate="no">{job.company}</span>
                    <span className="ledger-source"><span translate="no">{job.sourceName || 'ATS'}</span> · {String(job.verifiedAt || '').slice(0, 10)}</span>
                    {ajIsHandVerified(job) && (
                      <span className="hv-badge" title="Hand-checked one by one on the company careers page when it was added">Hand-verified</span>
                    )}
                    <span className="verified-inline">Verified</span>
                  </div>
                  <h3 className="ledger-title"><a className="job-link" href={'/jobs/' + job.id}>{job.title}</a></h3>
                  <p className="ledger-summary">{job.summary || ''}</p>
                  <div className="ledger-tags">{(job.tags || []).map((t) => <span className="tag" key={t}>{t}</span>)}</div>
                </div>
                <div className="ledger-meta">
                  <span className={'mode-indicator ' + modeClassOf(job.workMode)}>{job.workMode}</span>
                  <span className="info-item">{job.location}</span>
                  <span className="sen-label">{job.seniority}</span>
                </div>
                <div className="ledger-actions">
                  <span className={'salary-text' + (job.salary ? '' : ' muted')}>{job.salary || 'Salary unlisted'}</span>
                  <div className="action-row">
                    <a className="btn-details" href={'/jobs/' + job.id} aria-label={`Details for ${job.title} at ${job.company}`}>Details</a>
                    {safeUrl(job.applyUrl || job.sourceUrl) ? <a className="btn-apply" href={safeUrl(job.applyUrl || job.sourceUrl)} data-apply-slug={job.id} data-apply-company={job.company} aria-label={`Apply to ${job.title} at ${job.company} (opens in new tab)`} target="_blank" rel="noopener noreferrer"><span>Apply</span></a> : <span className="btn-apply" aria-disabled="true"><span>Apply</span></span>}
                  </div>
                </div>
              </article>
            ))}
            <p className="ledger-note">Showing the 100 newest of {SSR_JOBS.length} verified roles. The full searchable board loads on the live site.</p>
          </div>
        </section>
        <section className="insights" id="market-insights" aria-labelledby="insights-heading">
          <div className="insights-head">
            <h2 id="insights-heading" className="insights-heading">Market <span className="insights-serif">Insights</span></h2>
            <p className="insights-note">Live counts from the board, not estimates. Both charts cover all {SSR_JOBS.length.toLocaleString('en-US')} active verified roles; a role can match more than one topic. Dataset verified {SSR_UPDATED}.</p>
          </div>
          <div className="insights-grid">
            <div className="insight-card">
              <h3>Who&rsquo;s hiring most</h3>
              <p className="insight-sub">Top {SSR_INSIGHTS.employers.length} employers by open verified roles, split by work mode</p>
              <ul className="chart-rows">
                {SSR_INSIGHTS.employers.map((co) => (
                  <li className="chart-row" key={co.name}>
                    <div className="row-head">
                      <span className="row-name" translate="no">{co.name}</span>
                      <span className="row-n tnum">{co.total} roles</span>
                    </div>
                    <div className="bar-scale" style={{ maxWidth: widthPct(co.total, SSR_INSIGHTS.employerMax) }}>
                      <div className="bar-track" aria-hidden="true">
                        <span className="bar-seg seg-remote" style={{ width: (co.total ? Math.round((co.remote / co.total) * 1000) / 10 : 0) + '%' }} />
                        <span className="bar-seg seg-hybrid" style={{ width: (co.total ? Math.round((co.hybrid / co.total) * 1000) / 10 : 0) + '%' }} />
                        <span className="bar-seg seg-onsite" style={{ width: (co.total ? Math.round((co.onsite / co.total) * 1000) / 10 : 0) + '%' }} />
                      </div>
                    </div>
                    <p className="row-meta tnum">
                      <span>{co.remote} remote</span>
                      <span>{co.hybrid} hybrid</span>
                      <span>{co.onsite} on-site</span>
                    </p>
                  </li>
                ))}
              </ul>
              <div className="chart-legend" aria-hidden="true">
                <span className="lg lg-remote">Remote</span>
                <span className="lg lg-hybrid">Hybrid</span>
                <span className="lg lg-onsite">On-site</span>
              </div>
            </div>
            <div className="insight-card">
              <h3>What the work is about</h3>
              <p className="insight-sub">Counted the same way the topic pages count &middot; a role can match more than one topic</p>
              <ul className="chart-rows">
                {SSR_INSIGHTS.topics.map((t) => (
                  <li className="chart-row" key={t.id}>
                    <div className="row-head">
                      <a className="row-name topic-link" href={'/jobs/' + t.id + '/'}>{t.label}</a>
                      <span className="row-n tnum">{t.n} &middot; {pctLabel(t.n, SSR_INSIGHTS.total)}</span>
                    </div>
                    <div className="bar-scale" style={{ maxWidth: widthPct(t.n, SSR_INSIGHTS.topics[0] ? SSR_INSIGHTS.topics[0].n : 1) }}>
                      <div className="bar-track" aria-hidden="true">
                        <span className="bar-seg seg-topic" style={{ width: '100%' }} />
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="insight-note-foot">Active roles only ({SSR_JOBS.length.toLocaleString('en-US')} of {JOBS.jobs.length.toLocaleString('en-US')} indexed are open). Shares under 1% show as &lt;1% rather than rounding to zero.</p>
            </div>
          </div>
        </section>
        <section className="about-editorial" id="about" aria-labelledby="about-heading">
          <div className="about-head">
            <div className="about-head-text">
              <h2 id="about-heading" className="about-heading">About — Why This Board Exists</h2>
              <p className="about-why">Stale aggregators and generic AI job spam bury real engineering work. <span translate="no">AgentJobs</span> indexes hand-checked, direct-<span translate="no">ATS</span> roles for engineers building agent harnesses, evals, tool calling, <span translate="no">MCP</span>, and sandbox infra — with zero candidate paywalls or login walls. Every listing is an engineering role: sales, recruiting, product, support and other non-engineering titles never make the board.</p>
            </div>
            <a className="about-link" href="./data/jobs.json">
              <span >Open JSON Dataset</span>
              <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 7h10v10" /><path d="M7 17 17 7" /></svg>
            </a>
          </div>
          <div className="about-grid" role="region" aria-label="How it works">
            <div className="about-item">
              <span className="about-num">01</span>
              <h3 >Free to Browse and Post</h3>
              <p >Zero paywalls or candidate accounts — engineering teams submit agent roles at no cost</p>
            </div>
            <div className="about-item">
              <span className="about-num">02</span>
              <h3 >Direct <span translate="no">ATS</span> Apply Links</h3>
              <p >Every listing points directly to <span translate="no">Ashby</span>, <span translate="no">Greenhouse</span>, or company career pages</p>
            </div>
            <div className="about-item">
              <span className="about-num">03</span>
              <h3 >Focused on Agent Systems</h3>
              <p >Curated strictly for agent architectures, evals, tool calling, <span translate="no">MCP</span>, and sandbox infrastructure</p>
            </div>
          </div>
          <p className="about-curator-line"><strong >For curators: submit a job</strong> — <a href="#/post">use the submission form</a>, DM <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener noreferrer" translate="no">@AIAgentUseCase</a> on X, or email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a>.</p>
        </section>
      </div>
    </div>
  </section>

  <section id="view-post" hidden>
    <div className="hero">
      <p className="masthead-kicker">Curated submission · hand-checked <span translate="no">ATS</span> links</p>
      <h1 >Post an AI Agent Role</h1>
      <p className="hero-pitch">Submit a free standard listing or choose Featured placement for pinned visibility above the main ledger</p>
    </div>

    <div className="pricing-panel" role="region" aria-label="Listing tiers">
      <h2 className="section-heading">Choose a Listing Tier</h2>
      <div className="pricing-grid">
        <section className="tier-card selected" id="tier-card-free" aria-labelledby="tier-free-title">
          <div className="tier-head">
            <h3 className="tier-name" id="tier-free-title">Free</h3>
            <span className="tier-tag">Standard listing</span>
          </div>
          <div className="tier-price muted tnum"><span className="price-amt">$0</span><span className="price-period">/ listing</span></div>
          <ul className="tier-list">
            <li >
              <svg className="icon ck" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              <span >Included in the verified roles ledger</span>
            </li>
            <li >
              <svg className="icon ck" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              <span >Direct <span translate="no">ATS</span> apply link and shareable permalink</span>
            </li>
            <li >
              <svg className="icon ck" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              <span >Standard verified-order placement</span>
            </li>
          </ul>
          <div className="tier-actions">
            <button type="button" className="btn-secondary tier-btn" id="choose-free-btn">Using Free Listing</button>
          </div>
        </section>

        <section className="tier-card featured-tier" id="tier-card-featured" aria-labelledby="tier-featured-title">
          <div className="tier-head">
            <h3 className="tier-name" id="tier-featured-title">Featured</h3>
            <span className="featured-badge">
              <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
              <span >Featured Placement</span>
            </span>
          </div>
          <div className="tier-price tnum" id="featured-price-display"><span className="price-amt">$49</span><span className="price-period">/ 30&nbsp;days</span></div>
          <ul className="tier-list">
            <li >
              <svg className="icon ck-star" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
              <span >Highlighted card with Featured badge</span>
            </li>
            <li >
              <svg className="icon ck-star" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
              <span >Pinned above the standard verified roles ledger</span>
            </li>
            <li >
              <svg className="icon ck" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>
              <span >Includes all standard verified listing features</span>
            </li>
          </ul>
          <div className="tier-actions">
            <button type="button" className="btn-secondary tier-btn" id="choose-featured-btn">Choose Featured Listing</button>
            <a className="btn-secondary tier-btn" id="dodo-pay-btn" href="#/post" hidden target="_blank" rel="noopener noreferrer">
              <span >Pay $49 · secure checkout</span>
              <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 7h10v10" /><path d="M7 17 17 7" /></svg>
            </a>
            <div className="pay-link-box" id="dodo-link-status" aria-live="polite">Direct checkout link is not active yet — submit the form below to request Featured placement by email</div>
          </div>
        </section>
      </div>
    </div>

    <h2 className="section-heading">Role Details</h2>
    <form className="pj panel" id="pjform" noValidate>
      <div className="row2">
        <div >
          <label className="f" htmlFor="p-tier">Listing tier *</label>
          <div className="select-wrap">
            <select className="field" id="p-tier" name="tier" autocomplete="off">
              <option value="free">Free — Standard listing ($0)</option>
              <option value="featured">Featured — Pinned placement ($49 / 30&nbsp;days)</option>
            </select>
            <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </div>
        </div>
        <div >
          <label className="f" htmlFor="p-title">Role title *</label>
          <input className="field" id="p-title" name="title" autocomplete="off" required placeholder="Staff Engineer, Agents…" />
          <p className="field-error" id="err-p-title" aria-live="polite" hidden></p>
        </div>
      </div>
      <div className="row2">
        <div >
          <label className="f" htmlFor="p-company">Company *</label>
          <input className="field" id="p-company" name="company" autocomplete="organization" required placeholder="Acme&nbsp;AI…" />
          <p className="field-error" id="err-p-company" aria-live="polite" hidden></p>
        </div>
        <div >
          <label className="f" htmlFor="p-mode">Work mode *</label>
          <div className="select-wrap">
            <select className="field" id="p-mode" name="workMode" autocomplete="off"><option >Remote</option><option >Hybrid</option><option >On-site</option></select>
            <svg className="select-chevron" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </div>
        </div>
      </div>
      <div className="row2">
        <div >
          <label className="f" htmlFor="p-loc">Location *</label>
          <input className="field" id="p-loc" name="location" autocomplete="off" required placeholder="Remote (US) / SF…" />
          <p className="field-error" id="err-p-loc" aria-live="polite" hidden></p>
        </div>
        <div >
          <label className="f" htmlFor="p-sal">Compensation (optional)</label>
          <input className="field" id="p-sal" name="salary" autocomplete="off" placeholder="$160K–$240K…" />
        </div>
      </div>
      <div className="row2">
        <div >
          <label className="f" htmlFor="p-tags">Stack / tags (comma-separated)</label>
          <input className="field" id="p-tags" name="tags" autocomplete="off" placeholder="Agents, Evals, TypeScript…" />
        </div>
        <div >
          <label className="f" htmlFor="p-url">Direct apply URL *</label>
          <input className="field" id="p-url" name="applyUrl" type="url" inputmode="url" spellCheck="false" autocomplete="url" required placeholder="https://jobs.ashbyhq.com/company/role…" />
          <p className="field-error" id="err-p-url" aria-live="polite" hidden></p>
        </div>
      </div>
      <div >
        <label className="f" htmlFor="p-sum">Short role summary *</label>
        <textarea className="field" id="p-sum" name="summary" autocomplete="off" required placeholder="2–3 sentences on what the engineer will build…"></textarea>
        <p className="field-error" id="err-p-sum" aria-live="polite" hidden></p>
      </div>
      <button className="btn-primary btn-lg" type="submit" id="pj-submit-btn">Email Free Listing for Review</button>
      <p className="note" id="pj-note">Opens a pre-filled email draft to <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a> for curator review</p>
    </form>
    <p style={{ marginTop: 'var(--sp-3)' }}>
      <a className="navlink" href="#/">
        <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7" /><path d="M19 12H5" /></svg>
        <span >Back to All Jobs</span>
      </a>
    </p>
  </section>
</main>

<div className="overlay" id="overlay">
  <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">
    <button type="button" className="close-btn" id="closex" aria-label="Close job details">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
    </button>
    <div id="sheet-body"></div>
  </div>
</div>

<div className="toast-stack" id="toast-stack" aria-live="polite" aria-atomic="false"></div>

<footer className="site" id="curator">
  <div className="wrap">
    <div className="acq-box">
      <h2 className="acq-heading">For Curators &amp; Hiring Teams</h2>
      <p ><strong >For curators: submit a job</strong> via the <a href="#/post">submission form</a>, DM <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener noreferrer" translate="no">@AIAgentUseCase</a> on X, or email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a>.</p>
      <p className="acq-sub">Featured placements, partnerships, or acquisition inquiries: DM <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener noreferrer" translate="no">@AIAgentUseCase</a> on X or email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a>.</p>
    </div>
    <div className="footer-meta">
      <span dangerouslySetInnerHTML={{ __html: SSR_TOPIC_BROWSE_HTML }} />
      <span dangerouslySetInnerHTML={{ __html: SSR_PLACE_BROWSE_HTML }} />
      <span ><span translate="no">AgentJobs</span> · Verified AI & engineering roles · <a href="./data/jobs.json">Open JSON Dataset</a> · <a href="/jobs/rss.xml">RSS Feed</a> · <a href="/api">API Docs</a></span>
      <span ><a href="#/">Browse Jobs</a> · <a href="/weekly">Weekly Top 10</a> · <a href="/saved">Saved</a> · <a href="/guides/">Guides</a> · <a href="/regions/">Regions</a> · <a href="/companies/">Companies</a> · <a href="#/post">Post a Role</a> · <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener noreferrer" translate="no">@AIAgentUseCase</a> · <a href="./jobs/">All {roleCount} Roles</a> · <a href="./salaries">Salaries</a> · <a href="./about">About</a> · <a href="./mcp">Use with AI</a> · <a href="./privacy">Privacy</a> · <a href="./terms">Terms</a></span>
    </div>
  </div>
</footer>

<div id="agentjobs-config" hidden>
  {'{ "dodoPaymentLinkUrl": "", "featuredPriceLabel": "$49 \u00b7 30 days", "lastVerifiedAt": "' + LAST_VERIFIED_AT + '" }'}
</div>
    </>
  );
}
