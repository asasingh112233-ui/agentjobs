import { JOBS, SITE } from '../../lib/data';
import { jobTopics } from '../../lib/job-topics.mjs';
import { esc, escAttr, safeUrl } from '../../lib/htmlutil';
import { companyLogo } from '../../lib/company-logos.mjs';
import { ajIsHandVerified, ajIsAgentRole, ajRankStable } from '../../lib/role-class.mjs';
import { TOPIC_CATALOG, jobsForTopicFrom } from '../../lib/topic-catalog.mjs';
import { CITIES, jobsForCity } from '../../lib/cities';
import { buildJobListLd } from '../../lib/job-ld.mjs';
import { topRegions } from '../../lib/regions.mjs';
import { linkStats, linkCheckDateLabel } from '../../lib/link-status.mjs';

/* Homepage rebuilt 1:1 from the approved Pomelo preview (?s=znj): same layout,
 * type (Uncut Sans / Crimson Pro / Fragment Mono, self-hosted), colors, device
 * art and interactions. Every number below is computed from data/jobs.json at
 * build time (the canonical dataset the /jobs/ pages count from); topic and
 * place counts use the same matchers those pages use, so a chart row and its
 * page always agree. No copy claims "hand-checked" beyond the seed set that
 * actually was: the hand-verified badge shows only on hand-verified roles. */

const SSR_JOBS = JOBS.jobs.filter((j) => j.status !== 'closed');
const SSR_TOTAL = SSR_JOBS.length;
const SSR_COMPANIES_N = new Set(SSR_JOBS.map((j) => j.company)).size;
/* Apply-link state from the last recorded scheduled check (data/link_status.json):
 * truthful counts only — a non-200 or missing record is unconfirmed, never relabelled. */
const SSR_LINK = linkStats(SSR_JOBS);
const SSR_LINK_DATE = linkCheckDateLabel(SSR_LINK.latestOkAt);
const modeKey = (j) => String((j && j.workMode) || '').toLowerCase().replace(/[^a-z]/g, '');
const SSR_REMOTE_JOBS = SSR_JOBS.filter((j) => modeKey(j) === 'remote');
const SSR_REMOTE_N = SSR_REMOTE_JOBS.length;
const SSR_AGENT_JOBS = SSR_JOBS.filter((j) => ajIsAgentRole(j));
const SSR_AGENT_N = SSR_AGENT_JOBS.length;
const SSR_RANKED = ajRankStable(SSR_JOBS);
const SSR_FEATURED = SSR_RANKED.filter((j) => ajIsAgentRole(j)).slice(0, 24);

/* A real case panel: the featured agent role with the deepest verification trail, read from data. */
const SSR_CASE_JOB = SSR_FEATURED.find((j) => ajIsHandVerified(j) && (j.verificationHistory || []).length >= 3) || SSR_FEATURED.find((j) => ajIsHandVerified(j)) || SSR_FEATURED[0];
const SSR_CASE_HISTORY = [...(SSR_CASE_JOB.verificationHistory || [])].slice(-4).reverse();
const SSR_UPDATED = JOBS.updatedAt ? new Intl.DateTimeFormat('en-US', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
}).format(new Date(JOBS.updatedAt)) : 'verified';
const SSR_LAST_VERIFIED = SSR_JOBS.map((j) => String(j.verifiedAt || '')).sort().pop() || '';
const SSR_CHECK_AGE_WORDS = (() => {
  if (!SSR_LAST_VERIFIED) return '';
  const t = Date.parse(String(SSR_LAST_VERIFIED).slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return '';
  const d = Math.floor((Date.now() - t) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return d + ' days ago';
})();
function bandTop(salary) {
  const m = String(salary || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
  if (!m) return null;
  const toNum = (x, k) => { const v = parseFloat(String(x).replace(/,/g, '')); return k ? v * 1000 : v; };
  return toNum(m[3], m[4]);
}
const SSR_HIGH_N = SSR_JOBS.filter((j) => { const t = bandTop(j.salary); return t !== null && t >= 200000; }).length;
const HOME_TITLE = 'AgentJobs — ' + SSR_TOTAL + ' AI & Engineering Jobs';
const HOME_DESC = 'Direct ATS job index for engineers building AI agents, evals, and tool-use infrastructure. '
  + SSR_TOTAL + ' listed roles. Free to browse, free to post.';
const HOME_LIST_LD = buildJobListLd('https://agent-jobs.pages.dev/', 'AI & engineering jobs on AgentJobs', SSR_AGENT_JOBS.slice(0, 10));

/* "Who's hiring most": open roles by work mode, top 10 companies. Percentages
 * are Math.round(count/total*100) for remote and hybrid; on-site is the rest. */
const SSR_BARS = (() => {
  const byCompany = new Map();
  for (const j of SSR_JOBS) {
    const name = String(j.company || '').trim() || 'Unknown';
    let c = byCompany.get(name);
    if (!c) { c = { r: 0, h: 0, n: 0 }; byCompany.set(name, c); }
    const m = modeKey(j);
    if (m === 'remote') c.r += 1;
    else if (m === 'hybrid') c.h += 1;
    c.n += 1;
  }
  return [...byCompany.entries()]
    .map(([name, c]) => ({ name, n: c.n, r: Math.round((c.r / c.n) * 100), h: Math.round((c.h / c.n) * 100) }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 10)
    .map((x) => Object.assign(x, { o: 100 - x.r - x.h }));
})();

/* "What the work is about": share of roles touching each topic, all roles vs
 * remote roles. Topics are counted exactly the way /jobs/<topic>/ counts them. */
const RADAR_ORDER = ['agent-systems', 'evals', 'mcp-engineer', 'voice', 'models', 'developer-tools', 'infrastructure', 'applied-ai'];
const RADAR_LINES = {
  'agent-systems': ['Agent', 'systems'],
  'evals': ['Evals &', 'observability'],
  'mcp-engineer': ['MCP'],
  'voice': ['Voice &', 'multimodal'],
  'models': ['Models &', 'inference'],
  'developer-tools': ['Developer', 'tools'],
  'infrastructure': ['Platform &', 'infrastructure'],
  'applied-ai': ['Applied AI', '& product'],
};
const topicJobs = (slug, list) => {
  const t = TOPIC_CATALOG.find((x) => x.slug === slug);
  return t ? jobsForTopicFrom(list, t) : [];
};
const SSR_RADAR = RADAR_ORDER.map((slug) => ({
  slug,
  all: (topicJobs(slug, SSR_JOBS).length / SSR_TOTAL) * 100,
  rem: (topicJobs(slug, SSR_REMOTE_JOBS).length / Math.max(1, SSR_REMOTE_N)) * 100,
}));
const RMAX = Math.max(10, Math.ceil(Math.max(...SSR_RADAR.flatMap((x) => [x.all, x.rem])) / 10) * 10);
const rToPx = (v) => Math.sqrt(Math.max(0, v) / RMAX) * 205;
const angAt = (t) => (Math.PI * 2 * t) / SSR_RADAR.length - Math.PI / 2;
const ptAt = (t, v) => [260 + Math.cos(angAt(t)) * rToPx(v), 260 + Math.sin(angAt(t)) * rToPx(v)];
const polyOf = (vals) => vals.map((v, t) => ptAt(t, v).map((n) => String(n)).join(',')).join(' ');
const SSR_RINGS = [RMAX / 16, RMAX / 4, RMAX / 2, RMAX];

/* Fresh drops: three newest roles by first-seen date. */
const SSR_FRESH = [...SSR_JOBS]
  .sort((a, b) => String(b.firstSeenAt || b.verifiedAt || '').localeCompare(String(a.firstSeenAt || a.verifiedAt || '')))
  .slice(0, 3);

/* This week's Top 10: a transparent, deterministic curation, not an editorial
 * pick and not the newest ten. Eligible = hand-verified seed roles only; rank =
 * most dated re-checks first, then newest verifiedAt, then id for stability.
 * Nothing is invented: every field below comes straight from the dataset. */
const SSR_HAND_JOBS = SSR_JOBS.filter((j) => ajIsHandVerified(j));

/* Quick-filter chips: counts derived here from the same jobs.json the page
 * ships with, with the exact rules the client board applies (agent view,
 * topic regex over title+tags, MCP = exact tag, seniority equality). The
 * client applies them against the same data, so chip counts always match. */
const QUICK_BASE = SSR_JOBS.filter((j) => ajIsAgentRole(j));
const quickTopicN = (slug) => QUICK_BASE.filter((j) => {
  if (slug === 'mcp-engineer') return (j.tags || []).some((t) => String(t).toLowerCase() === 'mcp');
  const def = jobTopics.find(([sid]) => sid === slug);
  if (!def) return false;
  const hay = [String(j.title || '')].concat(Array.isArray(j.tags) ? j.tags.map(String) : []).join(' ');
  try { return new RegExp(def[2], 'i').test(hay); } catch (_) { return false; }
}).length;
const QUICK_CHIPS = [
  { label: 'Remote', attr: 'mode:Remote', n: QUICK_BASE.filter((j) => String(j.workMode || '').toLowerCase().replace(/[^a-z]/g, '') === 'remote').length },
  { label: 'Evals', attr: 'topic:evals', n: quickTopicN('evals') },
  { label: 'Senior', attr: 'sen:Senior', n: QUICK_BASE.filter((j) => String(j.seniority || '') === 'Senior').length },
  { label: 'MCP', attr: 'topic:mcp-engineer', n: quickTopicN('mcp-engineer') },
].filter((c) => c.n >= 5);
const SSR_TOP10 = [...SSR_HAND_JOBS]
  .sort((a, b) =>
    (b.verificationHistory || []).length - (a.verificationHistory || []).length ||
    String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')) ||
    String(a.id || '').localeCompare(String(b.id || '')))
  .slice(0, 10);
const SSR_TOP10_MIN_CHECKS = SSR_TOP10.length
  ? Math.min(...SSR_TOP10.map((j) => (j.verificationHistory || []).length))
  : 0;

const COMPANY_OPTIONS = [...new Set(SSR_JOBS.map((j) => String(j.company || '').trim()).filter(Boolean))]
  .sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
const SSR_TOPIC_LINKS = ['agent-systems', 'evals', 'mcp-engineer', 'voice', 'models', 'developer-tools', 'infrastructure', 'applied-ai']
  .map((slug) => {
    const t = TOPIC_CATALOG.find((x) => x.slug === slug);
    if (!t) return null;
    return '<a href="/jobs/' + slug + '/">' + esc(t.label) + ' (' + topicJobs(slug, SSR_JOBS).length + ')</a>';
  }).filter(Boolean).join(' · ');
const SSR_PLACE_LINKS = (() => {
  const parts = [];
  const citySlugs = new Set(CITIES.map((c) => c.slug));
  for (const slug of ['san-francisco', 'new-york', 'london']) {
    const c = CITIES.find((x) => x.slug === slug);
    if (c) parts.push('<a href="/jobs/' + slug + '/">' + esc(c.name) + ' (' + jobsForCity(c, SSR_JOBS).length + ')</a>');
  }
  return '<a href="/jobs/remote/">Remote (' + SSR_REMOTE_N + ')</a> · ' + parts.join(' · ')
    + ' · <a href="/jobs/200k/">$200K+ (' + SSR_HIGH_N + ')</a>';
})();
/* Crawlable, no-JS navigation to the region pages: same dataset as /regions/. */
const SSR_REGION_LINKS = topRegions(SSR_JOBS)
  .map((r) => '<a href="/regions/' + escAttr(r.slug) + '/">' + esc(r.name) + ' (' + r.count + ')</a>')
  .join(' · ');

/* Logo tile: the real brand mark when the generated manifest has one, the
 * letter tile otherwise; the same few marks that read better on dark get the
 * dark tile. Mirrors lib/company-logos.mjs so SSR and client agree. */
const DARK_LOGO_SLUGS = new Set(['livekit', 'robinhood', 'hugging-face', 'deepgram', 'langchain']);
function companySlugSafe(name) {
  return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
function LogoTile({ company, size }) {
  const logo = companyLogo(company);
  const slug = companySlugSafe(company);
  const dark = (logo && logo.bg === 'dark') || DARK_LOGO_SLUGS.has(slug);
  const cls = 'logo' + (size ? ' ' + size : '');
  const style = dark ? { background: '#141414', borderColor: '#141414' } : undefined;
  const initials = String(company || '').trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  if (!logo) return <span className={cls} aria-hidden="true" style={style}>{initials}</span>;
  return (
    <span className={cls} aria-hidden="true" style={style}>
      {initials}
      <img src={logo.src} alt="" loading="lazy" decoding="async" />
    </span>
  );
}
const MODE_LABEL = (m) => {
  const k = modeKey({ workMode: m });
  if (k === 'remote') return 'Remote';
  if (k === 'hybrid') return 'Hybrid';
  return 'On-site';
};
const fmtDay = (iso) => {
  const t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return '';
  return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(t));
};
const ArrowIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
);
const ExtIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9" /></svg>
);
const StarIcon = ({ filled }) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z" /></svg>
);

function JobCard({ j, saved }) {
  const hand = ajIsHandVerified(j);
  return (
    <article className="card sq" data-id={String(j.id || '')}>
      <div className="card-top">
        <LogoTile company={j.company} />
        <div>
          <div className="co">{j.company}</div>
          <div className="meta mono">{j.sourceName} · {String(j.verifiedAt || '').slice(0, 10)}</div>
        </div>
        <span className="badge">{hand ? '✓ Hand-verified' : '✓ Listed'}</span>
      </div>
      <h3>{j.title}</h3>
      {j.summary ? <p>{String(j.summary)}</p> : null}
      {Array.isArray(j.tags) && j.tags.length > 0 ? (
        <div className="tags">
          {j.tags.map((t, i) => <span className={'tag t' + (i % 3)} key={i}>{String(t)}</span>)}
        </div>
      ) : null}
      <div className="facts">
        <span>{MODE_LABEL(j.workMode)}</span>
        <span>{j.location}</span>
        {j.seniority ? <span>{j.seniority}</span> : null}
        <span className="sal">{j.salary || 'Salary unlisted'}</span>
      </div>
      <div className="card-actions">
        <button className="star" aria-pressed={saved ? 'true' : 'false'} aria-label={(saved ? 'Unsave ' : 'Save ') + j.title} data-star={String(j.id || '')}><StarIcon filled={!!saved} /></button>
        <button className="btn btn-line btn-sm" data-details={String(j.id || '')}>Details</button>
        <a className="btn btn-dark btn-sm" href={safeUrl(j.applyUrl)} target="_blank" rel="noopener noreferrer">Apply <ExtIcon /></a>
      </div>
    </article>
  );
}

/* Device art: a DOM-built miniature of the board (sidebar, two mode columns,
 * detail panel) laid over the hero-hands photo, scaled to the stage width. */
function ScreenUI() {
  const cols = [['Remote', '#d9efe2'], ['Hybrid', '#e7e1ef']].map(([m, c]) => ({
    m, c, list: SSR_JOBS.filter((j) => modeKey(j) === m.toLowerCase()).slice(0, 3),
  }));
  const first = cols[0].list[0] || null;
  return (
    <div className="screen">
      <div className="screen-ui" aria-hidden="true" style={{ transform: 'scale(0.806481)' }}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', fontSize: 15, color: '#1a1a1a' }}>
          <aside style={{ width: 210, borderRight: '1px solid #eeeae3', padding: '20px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '0 8px 18px', borderBottom: '1px solid #eeeae3', marginBottom: 12 }}>
              <span style={{ width: 26, height: 26, borderRadius: 8, background: '#141414', color: '#fff', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700 }}>AJ</span>
              <b style={{ fontWeight: 600 }}>AgentJobs</b>
            </div>
            {[['Search', ''], ['Saved', ''], ['Remote Jobs', String(SSR_REMOTE_N)]].map(([label, n]) => (
              <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '7px 10px', color: '#55524c' }}>
                <span>{label}</span>
                {n ? <span className="mono" style={{ fontSize: 12, color: '#6b675f' }}>{n}</span> : null}
              </div>
            ))}
            <div style={{ fontSize: 12, color: '#6b675f', padding: '18px 10px 6px' }}>Topics</div>
            {['Agent systems', 'Evals & observability', 'Voice & multimodal', 'Developer tools'].map((t, i) => (
              <div key={t} style={{ padding: '7px 10px', borderRadius: 8, background: i === 0 ? '#f3f0ea' : 'transparent', fontWeight: i === 0 ? 500 : 400, color: i === 0 ? '#141414' : '#55524c' }}>{t}</div>
            ))}
          </aside>
          <main style={{ flex: 1, padding: '20px 24px', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, marginBottom: 20 }}>
              <b style={{ fontSize: 19, fontWeight: 600 }}>Listed Roles</b>
              <span className="mono" style={{ fontSize: 12, color: '#6b675f' }}>{SSR_TOTAL.toLocaleString('en-US')}</span>
            </div>
            <div style={{ display: 'flex', gap: 16 }}>
              {cols.map(({ m, c, list }, ci) => (
                <div key={m} style={{ width: 204, flex: 'none' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <span style={{ background: c, padding: '3px 10px', borderRadius: 7, fontSize: 14 }}>{m}</span>
                  </div>
                  <div style={{ display: 'grid', gap: 12 }}>
                    {list.map((j, ji) => (
                      <div key={String(j.id || ji)} data-si={String(ji)} data-col={String(ci)}
                        style={{ border: '1px solid ' + (ci === 0 && ji === 0 ? '#141414' : '#e8e4dc'), borderRadius: 12, padding: 14, background: '#fff', boxShadow: ci === 0 && ji === 0 ? '0 6px 16px -10px rgba(0,0,0,.4)' : 'none', transition: 'border-color .2s' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <LogoTile company={j.company} size="sm" />
                          <span style={{ fontWeight: 500, fontSize: 14 }}>{j.company}</span>
                        </div>
                        <div style={{ fontSize: 14, lineHeight: 1.5, marginTop: 10, height: 42, overflow: 'hidden' }}>{j.title}</div>
                        <div className="mono" style={{ fontSize: 11.5, color: '#66625b', marginTop: 8 }}>{j.salary || 'Salary unlisted'}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </main>
        </div>
        {first ? (
          <div data-detail="0" style={{ position: 'absolute', right: 22, top: 18, width: 384, bottom: -20, background: '#fff', borderRadius: 18, border: '1px solid #ebe7e0', boxShadow: '-20px 0 50px -30px rgba(40,30,10,.35)', padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <span style={{ transform: 'scale(1.25)', transformOrigin: 'left center', marginRight: 10 }}><LogoTile company={first.company} /></span>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 17, lineHeight: 1.5 }}>{first.company}</div>
                <div style={{ fontSize: 13, color: '#66625b' }}>{first.sourceName} · {MODE_LABEL(first.workMode)}</div>
              </div>
              <span style={{ marginLeft: 'auto', background: '#141414', color: '#fff', borderRadius: 999, padding: '7px 16px', fontSize: 13 }}>Apply</span>
            </div>
            <div style={{ fontSize: 20, fontWeight: 500, lineHeight: 1.4, letterSpacing: '-0.01em' }}>{first.title}</div>
            <div style={{ background: '#dfeaf7', borderRadius: 12, padding: '12px 14px', fontSize: 14, color: '#1f3550', display: 'flex', gap: 10 }}>
              <span style={{ fontSize: 16 }}>✓</span>
              <span>Apply link checked on <b style={{ fontWeight: 600 }}>{fmtDay(first.verifiedAt)}</b>, straight to {first.sourceName}</span>
            </div>
            {Array.isArray(first.tags) && first.tags.length > 0 ? (
              <div>
                <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 10 }}>Stack</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {first.tags.slice(0, 5).map((t, i) => (
                    <span key={i} className="mono" style={{ fontSize: 12, padding: '4px 9px', borderRadius: 7, background: ['#e3f1ef', '#ece7f2', '#f1ebe0'][i % 3] }}>{String(t)}</span>
                  ))}
                </div>
              </div>
            ) : null}
            <div>
              <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 6 }}>Verification</div>
              {(first.verificationHistory || []).slice(0, 4).map((entry, i) => {
                const s = String(entry || '');
                const re = s.toLowerCase().indexOf('re-verified') !== -1;
                return (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f0ede7', fontSize: 14 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ width: 8, height: 8, borderRadius: 9, background: re ? '#cfe7d9' : '#2fae74' }} />
                      {re ? 'Re-verified' : 'Link checked'}
                    </span>
                    <span style={{ color: '#6b675f' }}>{fmtDay(s.match(/\d{4}-\d{2}-\d{2}/) ? s.match(/\d{4}-\d{2}-\d{2}/)[0] : s) || s}</span>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export const metadata = {
  other: { 'google-site-verification': '1zgCzaoLnUTBL6O1p8673LRA1VyzY96VgKxpx9Hm4G4' },
  title: HOME_TITLE,
  description: HOME_DESC,
  alternates: { canonical: 'https://agent-jobs.pages.dev/' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: HOME_TITLE,
    description: 'Direct ATS roles building AI agents, evals, and tool-use infrastructure. Free to browse, free to post.',
    url: 'https://agent-jobs.pages.dev/',
    images: [{ url: 'https://agent-jobs.pages.dev/og/cards/home.png', width: 1200, height: 630, alt: HOME_TITLE }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: HOME_TITLE,
    description: HOME_DESC,
    images: ['https://agent-jobs.pages.dev/og/cards/home.png'],
  },
};

export const viewport = { themeColor: '#f4f1ec' };

export default function Home() {
  return (
    <>
<div hidden itemScope itemtype="https://schema.org/WebSite"><meta itemProp="name" content="AgentJobs" /><meta itemProp="alternateName" content={HOME_TITLE} /><meta itemProp="url" content="https://agent-jobs.pages.dev/" /></div>
<div hidden itemScope itemtype="https://schema.org/Organization"><meta itemProp="name" content="AgentJobs" /><meta itemProp="url" content="https://agent-jobs.pages.dev/" /><meta itemProp="logo" content="https://agent-jobs.pages.dev/og-image.png" /><meta itemProp="sameAs" content="https://x.com/AIAgentUseCase" /><meta itemProp="sameAs" content="https://github.com/asasingh112233-ui" /></div>
{HOME_LIST_LD ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(HOME_LIST_LD).replace(/</g, '\\u003c') }} /> : null}
<link rel="stylesheet" href="/atlas/atlas.css" />
<a href="#main" className="sr-only focus:not-sr-only" style={{ position: 'absolute', left: 16, top: 16, zIndex: 100 }}>Skip to main content</a>
<header className="hdr">
  <div className="wrap hdr-in">
    <a className="brand" href="#top" aria-label="AgentJobs home">
      <span className="brand-mark">AJ</span>
      <span><b>AgentJobs</b><small>by @AIAgentUseCase</small></span>
    </a>
    <nav className="nav" id="main-nav" aria-label="Main">
      <button className="navlink hide-sm" data-nav-view="all">Browse Jobs</button>
      <button className="navlink hide-sm" data-nav-remote="1">Remote Jobs</button>
      <button className="navlink hide-sm" data-nav-saved="1">Saved</button>
      <a href="/saved" className="sr-only" tabIndex={-1} aria-hidden="true">Saved jobs page</a>
      <a className="navlink-sm" href="#about">About</a>
      <a className="btn btn-dark btn-sm" href="/post" style={{ marginLeft: 8 }}>Post a Role</a>
    </nav>
    <button className="nav-burger" type="button" aria-expanded="false" aria-controls="main-nav" data-menu-toggle="1">Menu</button>
  </div>
</header>
<main id="main" tabIndex={-1}>
  <section className="hero" id="top">
    <div className="wrap hero-copy">
      <h1>AI &amp; <span style={{ whiteSpace: 'nowrap' }}>Engineering Jobs,</span> Straight from the Source</h1>
      <p className="lede">
        Direct ATS roles building agents, evals, and tool-use infrastructure. Free to browse, free to post.{' '}
        {SSR_LINK.ok.toLocaleString('en-US')} of {SSR_LINK.total.toLocaleString('en-US')} apply links last returned HTTP 200 at the scheduled
        check{SSR_LINK_DATE ? ' on ' + SSR_LINK_DATE : ''}; the other {SSR_LINK.unconfirmed.toLocaleString('en-US')} are listed but not
        confirmed at that check.
      </p>
      <div className="hero-cta">
        <button className="btn btn-dark" data-nav-view="all">Browse {SSR_TOTAL.toLocaleString('en-US')} Open Roles</button>
        <a className="linkbtn linkbtn-hero" href="#top10">This Week&rsquo;s Top 10</a>
        <a className="btn btn-line" href="/post">Post a Role Free</a>
      </div>
    </div>
    <div className="stage"><img srcSet="/hero-hands-1280.webp 1280w, /hero-hands.webp 2560w" sizes="(max-width: 760px) 124vw, min(100vw, 1640px)" width="2560" height="1280" alt="Two hands holding a tablet showing the AgentJobs board" fetchPriority="high" src="/hero-hands.webp" /><ScreenUI /></div>
  </section>
  <div className="stats">
    <div className="wrap stats-in">
      <div className="stat-line">
        <b>{SSR_TOTAL.toLocaleString('en-US')}</b> open roles, counted from the hiring pages of {SSR_COMPANIES_N} companies.
      </div>
      <div className="live mono">
        <span className="dot" aria-hidden="true" />
        <span>Dataset {SSR_UPDATED}<br />Last verification check ran {SSR_CHECK_AGE_WORDS}.
        <br />Apply links: {SSR_LINK.ok.toLocaleString('en-US')} of {SSR_LINK.total.toLocaleString('en-US')} returned HTTP 200 at the last
        check{SSR_LINK_DATE ? ' (' + SSR_LINK_DATE + ')' : ''}; {SSR_LINK.unconfirmed.toLocaleString('en-US')} not confirmed at that check.</span>
      </div>
    </div>
  </div>
  <section className="block" aria-label="Find, check and track" style={{ paddingTop: 0 }}>
    <div className="wrap">
      <p className="lede" style={{ maxWidth: 780, marginBottom: 12 }}>
        <b>Find</b> with the quick filters on the board below, <b>check</b> your resume against any single role in the <a href="/resume-checker">resume checker</a>, and <b>track</b> applications in <a href="/saved">Saved &amp; tracker</a> — all free, no account.
      </p>
      <p className="mono" style={{ fontSize: 13, color: 'var(--ink-3)', margin: 0 }}>
        Read-only MCP: <code style={{ userSelect: 'all' }}>{SITE}/mcp</code> · point Claude, ChatGPT or Cursor at it (<a className="linkbtn" href="/mcp">full guide</a>)
      </p>
    </div>
  </section>
  <section className="block numbers" aria-labelledby="numbers-title">
    <div className="wrap">
      <div className="numbers-head">
        <h2 className="sec-title" id="numbers-title">Where the roles are</h2>
        <p>{SSR_TOTAL.toLocaleString('en-US')} listed openings across {SSR_COMPANIES_N} companies, counted straight from their hiring pages</p>
      </div>
      <div className="panels">
        <div className="panel">
          <h3>Who&rsquo;s hiring most</h3>
          <p>Open roles by work mode, top 10 companies (%)</p>
          <div data-bars="1">
            <div className="legend" aria-hidden="true">
              <span><i style={{ background: 'var(--teal-2)' }} />Remote</span>
              <span><i style={{ background: 'var(--mint)' }} />Hybrid</span>
              <span><i style={{ background: 'var(--beige)' }} />On-site</span>
            </div>
            <div className="bars" role="list">
              {SSR_BARS.map((b) => {
                const rTxt = b.r >= 12 ? b.r + '%' : '';
                const hTxt = b.h >= 9 ? b.h + '%' : '';
                const oTxt = b.o >= 9 ? b.o + '%' : '';
                return (
                  <div role="listitem" key={b.name} aria-label={b.name + ': ' + b.n + ' roles, ' + b.r + '% remote, ' + b.h + '% hybrid, ' + b.o + '% on-site'} style={{ display: 'contents' }}>
                    <div className="bar-label">{b.name}<small>{b.n} roles</small></div>
                    <div className="bar" aria-hidden="true">
                      <span className={'r' + (b.r >= 12 ? '' : ' e')} data-b={String(b.r)} style={{ flexBasis: '0%' }}>{rTxt}</span>
                      <span className={'h' + (b.h >= 9 ? '' : ' e')} data-b={String(b.h)} style={{ flexBasis: '0%' }}>{hTxt}</span>
                      <span className={'o' + (b.o >= 9 ? '' : ' e')} data-b={String(b.o)} style={{ flexBasis: '100%', flexGrow: 1 }}>{oTxt}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        <div className="panel">
          <h3>What the work is about</h3>
          <p>Share of roles touching each topic (%)</p>
          <div data-radar="1">
            <div className="legend" aria-hidden="true">
              <span><i style={{ background: 'var(--lav)' }} />All roles</span>
              <span><i style={{ background: 'var(--blue-2)' }} />Remote roles</span>
            </div>
            <div className="radar-box">
              <svg className="radar" viewBox="0 0 520 520" role="img" aria-label={'Share of roles by topic. ' + SSR_RADAR.map((x, t) => x.slug.replace(/-/g, ' ') + ': ' + Math.round(x.all) + '% of all, ' + Math.round(x.rem) + '% of remote').join('; ')}>
                {SSR_RINGS.map((v, i) => <polygon key={i} points={polyOf(Array(SSR_RADAR.length).fill(v))} fill="none" stroke="rgba(60,50,70,.16)" strokeWidth="1" />)}
                {SSR_RADAR.map((x, t) => {
                  const [x2, y2] = ptAt(t, RMAX);
                  return <line key={t} x1="260" y1="260" x2={String(x2)} y2={String(y2)} stroke="rgba(60,50,70,.12)" />;
                })}
                <g className="shape" style={{ transform: 'scale(0.2)', opacity: 0 }} data-rem-points={polyOf(SSR_RADAR.map((x) => x.rem))}>
                  <polygon points={polyOf(SSR_RADAR.map((x) => x.rem))} fill="rgba(140,180,228,.6)" stroke="#6f98cc" strokeWidth="1.5" strokeLinejoin="round" />
                </g>
                <g className="shape" style={{ transform: 'scale(0.2)', opacity: 0, transitionDelay: '.25s' }} data-all-points={polyOf(SSR_RADAR.map((x) => x.all))}>
                  <polygon points={polyOf(SSR_RADAR.map((x) => x.all))} fill="rgba(160,140,184,.5)" stroke="#8a7a9c" strokeWidth="1.5" strokeLinejoin="round" />
                </g>
                {SSR_RADAR.map((x, t) => {
                  const [cx, cy] = ptAt(t, RMAX);
                  return <circle key={t} cx={String(cx)} cy={String(cy)} r="3" fill="#fff" stroke="#9d8faa" />;
                })}
              </svg>
              {SSR_RINGS.slice(1).map((v, i) => {
                const left = (260 + Math.cos((3 * Math.PI) / 8) * rToPx(v) + 4) / 520 * 100;
                const top = (260 + Math.sin((3 * Math.PI) / 8) * rToPx(v)) / 520 * 100;
                return <span key={i} className="radar-ring" aria-hidden="true" style={{ left: left + '%', top: top + '%' }}>{String(Math.round(v * 10) / 10)}%</span>;
              })}
              {SSR_RADAR.map((x, t) => {
                const [lx, ly] = ptAt(t, RMAX * 1.28);
                const dx = lx - 260;
                const tx = Math.abs(dx) < 20 ? '-50%' : dx > 0 ? '0%' : '-100%';
                const ta = Math.abs(dx) < 20 ? 'center' : dx > 0 ? 'left' : 'right';
                return (
                  <span key={t} className="radar-label" aria-hidden="true" style={{ left: (lx / 520) * 100 + '%', top: (ly / 520) * 100 + '%', transform: 'translate(' + tx + ', -50%)', textAlign: ta }}>
                    <span className="rl-n">{t + 1}</span>
                    <span className="rl-t">{RADAR_LINES[x.slug].map((ln, i) => <span key={i} style={{ display: 'block' }}>{ln}</span>)}</span>
                  </span>
                );
              })}
            </div>
            <ol className="radar-key" aria-hidden="true">
              {SSR_RADAR.map((x, t) => {
                const cat = TOPIC_CATALOG.find((c) => c.slug === x.slug);
                return (
                  <li key={t}>
                    <span className="rl-n">{t + 1}</span>
                    <span>{cat ? cat.label : x.slug}</span>
                    <span className="mono">{Math.round(x.all)}% · {Math.round(x.rem)}%</span>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>
    </div>
  </section>
  <section data-agentjobs-atlas="" data-atlas-source="/data/jobs.json" data-role-base="/jobs/"></section>
  <section className="block" aria-label="Browse jobs by hiring region" style={{ paddingTop: 0 }}>
    <div className="wrap">
      <p className="lede" style={{ maxWidth: 780, marginBottom: 10 }}>
        <b>Browse by region:</b> the hiring hubs with the most listed roles right now, each with its own page.
      </p>
      <p style={{ margin: 0 }} dangerouslySetInnerHTML={{ __html: SSR_REGION_LINKS }} />
    </div>
  </section>
  <section className="block" id="jobs" aria-labelledby="jobs-title">
    <div className="wrap">
      <div id="top10" style={{ marginBottom: 96 }}>
        <div className="sec-head" style={{ marginBottom: 24 }}>
          <span className="kicker">This week&rsquo;s Top 10</span>
        </div>
        <p className="lede" style={{ maxWidth: 720, marginBottom: 24 }}>
          {SSR_TOP10.length >= 10
            ? `Ten hand-verified roles with the deepest re-check trails: each apply link checked at least ${SSR_TOP10_MIN_CHECKS} times, newest verified first. Curated from the live dataset, no paid placement.`
            : `Only ${SSR_TOP10.length} hand-verified role${SSR_TOP10.length === 1 ? '' : 's'} has deep enough re-check trails right now. A shorter, real list beats a padded one.`}
        </p>
        <div className="cards" data-top10="1">
          {SSR_TOP10.map((j) => <JobCard key={String(j.id || '')} j={j} saved={false} />)}
        </div>
      </div>
      <div style={{ marginBottom: 96 }}>
        <div className="sec-head" style={{ marginBottom: 24 }}>
          <span className="kicker">Fresh drops</span>
          <button className="linkbtn" data-nav-new="1">See what&rsquo;s new</button>
        </div>
        <div className="fresh">
          {SSR_FRESH.map((j) => (
            <button className="tile sq" key={String(j.id || '')} data-details={String(j.id || '')}>
              <LogoTile company={j.company} />
              <span><b>{j.title}</b><small>{j.company} · {MODE_LABEL(j.workMode)}</small></span>
            </button>
          ))}
        </div>
      </div>
      <div className="sec-head">
        <h2 className="sec-title" id="jobs-title">Listed Roles</h2>
      </div>
      <div className="filter-group" role="group" aria-label="Quick filters" style={{ marginBottom: 16 }}>
        <span className="lbl">Quick filters</span>
        {QUICK_CHIPS.map((c) => (
          <button className="chip" aria-pressed="false" data-quick={c.attr} key={c.attr}>
            {c.label} <span className="mono">{c.n}</span>
          </button>
        ))}
      </div>
      <div className="board-controls sq">
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="seg" role="group" aria-label="Board view">
            <button aria-pressed="true" data-view="agent">AI Agent Roles <span className="mono">{SSR_AGENT_N}</span></button>
            <button aria-pressed="false" data-view="all">All Engineering Jobs <span className="mono">{SSR_TOTAL}</span></button>
            <button aria-pressed="false" data-view="saved">Saved <span className="mono" data-saved-count="1">0</span></button>
          </div>
          <label className="field" style={{ minWidth: 220 }}>
            <span>Sort by</span>
            <select data-sort="1" defaultValue="rel">
              <option value="rel">Relevance (hand-verified first)</option>
              <option value="new">Newest first</option>
              <option value="sal">Salary High to Low</option>
              <option value="az">Company A–Z</option>
            </select>
          </label>
        </div>
        <div className="search">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
          <input placeholder="Search roles, companies, stacks" aria-label="Search roles" type="search" data-q="1" defaultValue="" />
          <kbd aria-hidden="true">/</kbd>
        </div>
        <div className="filter-row">
          <div className="filter-group" role="group" aria-label="Work mode">
            <span className="lbl">Work mode</span>
            {[['', 'All'], ['Remote', 'Remote'], ['Hybrid', 'Hybrid'], ['Onsite', 'On-site']].map(([v, label]) => (
              <button className="chip" aria-pressed={v === '' ? 'true' : 'false'} data-mode={v} key={label}>{label}</button>
            ))}
          </div>
          <div className="filter-group" role="group" aria-label="Seniority">
            <span className="lbl">Seniority</span>
            {[['', 'All Levels'], ['__none', 'Not listed'], ['Entry', 'Entry'], ['Internship', 'Internship'], ['Mid / Core', 'Mid / Core'], ['Senior', 'Senior'], ['Staff & Lead', 'Staff & Lead'], ['Director & above', 'Director & above']].map(([v, label]) => (
              <button className="chip" aria-pressed={v === '' ? 'true' : 'false'} data-sen={v} key={label}>{label === 'Staff & Lead' ? 'Staff & Lead' : label}</button>
            ))}
          </div>
        </div>
        <div className="selects">
          <label className="field">
            <span>Category</span>
            <select data-topic="1" defaultValue="">
              <option value="">All categories</option>
              {TOPIC_CATALOG.map((t) => <option key={t.slug} value={t.slug}>{t.label}</option>)}
            </select>
          </label>
          <div className="field">
            <span id="aj-company-label">Company</span>
            <input
              type="text"
              data-company-filter="1"
              placeholder="Type to narrow"
              aria-label="Filter the company list"
              aria-controls="aj-company-select"
              autoComplete="off"
              style={{ width: '100%', boxSizing: 'border-box', margin: '0 0 6px', padding: '6px 10px', fontSize: 13, borderRadius: 8, border: '1px solid var(--border)', background: 'var(--surface-2, transparent)', color: 'inherit' }}
            />
            <select id="aj-company-select" data-company="1" aria-labelledby="aj-company-label" defaultValue="">
              <option value="">All Companies</option>
              {COMPANY_OPTIONS.map((c) => <option key={c}>{c}</option>)}
            </select>
          </div>
          <label className="field">
            <span>Location</span>
            <select data-place="1" defaultValue="">
              <option value="">All Locations</option>
              {CITIES.map((c) => <option key={c.slug}>{c.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Salary</span>
            <select data-salary="1" defaultValue="0">
              <option value="0">Any salary</option>
              <option value="100">$100k+</option>
              <option value="150">$150k+</option>
              <option value="200">$200k+</option>
            </select>
          </label>
          <div className="field" style={{ alignContent: 'end' }}>
            <button className="btn btn-line btn-sm" disabled style={{ height: 44, borderRadius: 12, borderColor: 'var(--line-2)' }} data-reset="1">Reset Filters</button>
          </div>
        </div>
        <div className="toggles">
          <label><input type="checkbox" defaultChecked data-unsal="1" />Include roles without a listed salary</label>
          <label><input type="checkbox" data-deep="1" />Search full job descriptions</label>
          <span className="mono" style={{ fontSize: 12, color: 'var(--ink-3)' }} data-jd-status="1" role="status" aria-live="polite">Off — searching titles, companies and tags.</span>
        </div>
      </div>
      <div className="result-meta" aria-live="polite">
        <span>Showing <b data-shown="1">{SSR_AGENT_N}</b> of {SSR_TOTAL.toLocaleString('en-US')} roles</span>
        <button type="button" className="linkbtn" data-save-search="1">Save this search</button>
        <span className="mono" style={{ fontSize: 12 }}>Dataset updated {SSR_UPDATED}</span>
      </div>
      <h3 className="featured-title">Featured Placements</h3>
      <div className="cards" data-cards="1">
        {SSR_FEATURED.map((j) => <JobCard key={String(j.id || '')} j={j} saved={false} />)}
      </div>
      <div hidden data-empty="1"><div className="empty">No roles match those filters right now.</div></div>
      <div className="more">
        <button className="btn btn-line" data-more="1">Show more roles <span className="mono" style={{ fontSize: 13, color: 'var(--ink-3)' }} data-left="1">{Math.max(0, SSR_AGENT_N - 24)} left</span></button>
      </div>
    </div>
  </section>
  <section className="block" id="about" aria-labelledby="about-title" style={{ paddingTop: 40 }}>
    <div className="wrap">
      <div className="about-grid">
        <h2 className="sec-title" id="about-title">Why this board exists</h2>
        <div>
          <p className="big">Stale aggregators and generic AI job spam bury real engineering work. AgentJobs indexes direct-ATS roles for engineers building agent harnesses, evals, tool calling, MCP, and sandbox infra, with zero candidate paywalls or login walls. Every listing is an engineering role: sales, recruiting, product, support and other non-engineering titles never make the board.</p>
          <a className="btn btn-line btn-sm" href="/data/jobs.json" target="_blank" rel="noopener noreferrer" style={{ marginTop: 28 }}>Open JSON Dataset ↗</a>
        </div>
      </div>
      <div className="case-grid">
        <article className="card sq">
          <div className="card-top">
            <LogoTile company={SSR_CASE_JOB.company} />
            <div>
              <div className="co">{SSR_CASE_JOB.company}</div>
              <div className="meta mono">{SSR_CASE_JOB.sourceName} · {String(SSR_CASE_JOB.verifiedAt || '').slice(0, 10)}</div>
            </div>
            <span className="badge">{ajIsHandVerified(SSR_CASE_JOB) ? '✓ Hand-verified' : '✓ Listed'}</span>
          </div>
          <h3>{SSR_CASE_JOB.title}</h3>
          {SSR_CASE_JOB.summary ? <p>{String(SSR_CASE_JOB.summary)}</p> : null}
          <div className="facts">
            <span>{MODE_LABEL(SSR_CASE_JOB.workMode)}</span>
            <span>{SSR_CASE_JOB.location}</span>
            {SSR_CASE_JOB.seniority ? <span>{SSR_CASE_JOB.seniority}</span> : null}
            <span className="sal">{SSR_CASE_JOB.salary || 'Salary unlisted'}</span>
          </div>
          <div className="card-actions">
            <a className="btn btn-dark btn-sm" href={safeUrl(SSR_CASE_JOB.applyUrl)} target="_blank" rel="noopener noreferrer">Apply <ExtIcon /></a>
          </div>
        </article>
        <aside className="case-side sq">
          <h3>How a listing is verified</h3>
          <ul>
            {SSR_CASE_HISTORY.map((entry, i) => {
              const again = /re-?verified/i.test(String(entry));
              const d = (String(entry).match(/\d{4}-\d{2}-\d{2}/) || [])[0];
              return (
                <li key={i}>
                  <span>{again ? 'Re-verified' : 'Link checked'}</span>
                  <span className="mono">{d ? fmtDay(d) : ''}</span>
                </li>
              );
            })}
          </ul>
          <p className="case-note">The hand-verified roles carry full trails like this one: the apply link is re-checked and every check is dated.</p>
        </aside>
      </div>
    </div>
  </section>
  <section className="block" id="curator" aria-labelledby="curator-title" style={{ paddingTop: 0, paddingBottom: 0 }}>
    <div className="wrap">
      <div className="curator">
        <div>
          <h2 className="sec-title" id="curator-title">For Curators &amp; Hiring Teams</h2>
          <p>Submit a job via the <a href="/post">submission form</a>, DM <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener noreferrer">@AIAgentUseCase</a> on X, or email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a>.</p>
          <p style={{ fontSize: 15 }}>Featured placements, partnerships, or acquisition inquiries: DM <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener noreferrer">@AIAgentUseCase</a> on X or email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a>.</p>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <a className="btn btn-light" href="/post">List your open roles</a>
        </div>
      </div>
    </div>
  </section>
</main>
<footer className="wrap foot">
  <div className="browse">
    <div>Browse by topic: <span dangerouslySetInnerHTML={{ __html: SSR_TOPIC_LINKS }} /></div>
    <div>Browse by place: {SSR_PLACE_LINKS ? <span dangerouslySetInnerHTML={{ __html: SSR_PLACE_LINKS }} /> : null}</div>
    <div>Browse by region: <span dangerouslySetInnerHTML={{ __html: SSR_REGION_LINKS }} /></div>
    <div className="foot-dir">Explore: <a href="/jobs/">Full ledger (every role)</a> · <a href="/companies/">Companies</a> · <a href="/regions/">Regions</a> · <a href="/salaries">Salaries</a> · <a href="/how-we-verify">How we verify</a> · <a href="/mcp">MCP server</a> · <a href="/resume-checker">Resume checker</a> · <a href="/job-alerts">Job alerts</a> · <a href="/saved">Saved &amp; tracker</a> · <a href="/weekly">Weekly digest</a> · <a href="/guides/">Guides</a></div>
  </div>
  <div className="bottom">
    <span>AgentJobs by <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener noreferrer">@AIAgentUseCase</a></span>
    <span className="mono" style={{ fontSize: 12 }}>Dataset {SSR_UPDATED}</span>
    <a href="/jobs/rss.xml" className="sr-only" tabIndex={-1} aria-hidden="true">RSS feed</a>
    <span><a href="./refund">Refunds</a></span>
  </div>
</footer>
<dialog className="detail" tabIndex={-1} aria-label="Role details" data-detail-dlg="1"><div className="dlg" data-dlg-body="1" /></dialog>
<div className="toast" role="status" aria-live="polite" hidden data-toast="1"><span data-toast-msg="1" /><button aria-label="Dismiss" data-toast-x="1">×</button></div>
    </>
  );
}
