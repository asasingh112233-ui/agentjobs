import { SITE } from '../../../lib/data';
import data from '../../../data/jobs.json';
import { esc } from '../../../lib/htmlutil';

const TITLE = 'AI engineering salary data | Posted pay ranges | AgentJobs';
const DESC = 'Compare median posted pay ranges for AI and engineering roles from original employer listings. Annual USD ranges only, where posted; no salary estimates.';
const CARD = SITE + '/og/cards/salaries.png';

export const metadata = {
  title: TITLE,
  description: DESC,
  alternates: { canonical: SITE + '/salaries' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: TITLE,
    description: DESC,
    url: SITE + '/salaries',
    images: [{ url: CARD, width: 1200, height: 630, alt: 'What AI agent engineering roles pay | AgentJobs' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: TITLE,
    description: DESC,
    images: [CARD],
  },
};

const LEVELS = ['Mid / Core', 'Senior', 'Staff & Lead'];

// Parse a posted annual USD range like "$180K - $240K" from the original listing.
// Non-USD pay is excluded, never converted.
function usdRange(job) {
  const match = String(job.salary || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
  if (!match) return null;
  const low = Number(match[1].replaceAll(',', '')) * (match[2] ? 1000 : 1);
  const high = Number(match[3].replaceAll(',', '')) * (match[4] ? 1000 : 1);
  if (!Number.isFinite(low) || !Number.isFinite(high) || low > high) return null;
  return { low, high };
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

const fmt = (n) => '$' + Math.round(n / 1000) + 'K';

const openJobs = data.jobs.filter((j) => j.status !== 'closed');
const withPay = openJobs
  .map((job) => ({ job, range: usdRange(job) }))
  .filter((r) => r.range)
  .sort((a, b) => b.range.high - a.range.high);

const overall = {
  count: withPay.length,
  medLow: median(withPay.map((r) => r.range.low)),
  medHigh: median(withPay.map((r) => r.range.high)),
};

const levels = LEVELS.map((level) => {
  const rows = withPay.filter((r) => String(r.job.seniority || '').toLowerCase() === level.toLowerCase());
  return {
    level,
    count: rows.length,
    medLow: rows.length ? median(rows.map((r) => r.range.low)) : null,
    medHigh: rows.length ? median(rows.map((r) => r.range.high)) : null,
  };
}).filter((l) => l.count);


// Distribution of posted salary midpoints, USD only, rendered as a pure-SVG chart.
const MIDPOINTS = withPay.map((r) => (r.range.low + r.range.high) / 2);
const BANDS = [[100, 140], [140, 180], [180, 220], [220, 260], [260, 320], [320, Infinity]];
const BAND_LABELS = ['$100-140K', '$140-180K', '$180-220K', '$220-260K', '$260-320K', '$320K+'];
const bandCounts = BANDS.map(([lo, hi]) => MIDPOINTS.filter((m) => m >= lo * 1000 && m < hi * 1000).length);
const bandMax = Math.max(...bandCounts, 1);
const CHART_ROW_H = 30;
const chartRows = BAND_LABELS.map((label, i) => ({ label, count: bandCounts[i], i }))
  .filter((row) => bandCounts[row.i] > 0 || MIDPOINTS.length > 0);

const list = withPay
  .slice(0, 25)
  .map((r) => '<li><a href="/jobs/' + encodeURIComponent(r.job.id) + '/">' + esc(r.job.title) + '</a> · ' + esc(r.job.company) + ' · ' + esc(r.job.salary) + '</li>')
  .join('\n');

export default function Salaries() {
  return (
    <main>
      <p className="nav"><a href="/">AgentJobs</a> · <a href="/jobs/">All roles</a> · <a href="/jobs/remote/">Remote roles and free spreadsheet</a> · <a href="/mcp">Use with AI</a></p>
      <h1>What AI agent engineering roles pay</h1>
      <p>
        Posted pay from the original listings on AgentJobs — {overall.count} of {openJobs.length} open roles publish an annual
        USD range. Figures are exactly what employers posted, never estimates. Median across posted ranges:
        {' '}{fmt(overall.medLow)} – {fmt(overall.medHigh)} base.
      </p>
      <h2>How posted pay is distributed</h2>
      <p>
        Count of open roles by posted-range midpoint (USD only). {overall.count} of {openJobs.length}{' '}
        open roles publish a range, so this chart describes posted data, not the whole market.
      </p>
      <svg className="sal-chart" role="img" aria-label="Distribution of posted salary midpoints across open roles" viewBox={`0 0 520 ${chartRows.length * CHART_ROW_H + 10}`}>
        {chartRows.map((row) => {
          const y = row.i * CHART_ROW_H + 4;
          const w = Math.round((row.count / bandMax) * 330);
          return (
            <g key={row.label}>
              <text x="0" y={y + 14} className="sal-band">{row.label}</text>
              <rect x="110" y={y} width={Math.max(w, 2)} height="18" rx="4" className="sal-bar" />
              <text x={110 + Math.max(w, 2) + 8} y={y + 14} className="sal-count">{row.count}</text>
            </g>
          );
        })}
      </svg>
      <h2>By level</h2>
      <ul>
        {levels.map((l) => (
          <li key={l.level}>{l.level} ({l.count} roles): {fmt(l.medLow)} – {fmt(l.medHigh)} median posted range</li>
        ))}
      </ul>
      <h2>Highest posted ranges</h2>
      <ul dangerouslySetInnerHTML={{ __html: list }} />
      <p>
        Non-USD pay and hourly or equity-only listings are excluded. New verified roles land most days
        from company career pages (Ashby, Greenhouse, Workable); figures refresh with every verification pass
        (dataset updated {data.updatedAt}).
      </p>
      <p className="nav">
        <a href="/jobs/">Browse all {openJobs.length} roles</a> · <a href="/about">About AgentJobs</a> · <a href="/contact">Contact</a>
      </p>
    </main>
  );
}
