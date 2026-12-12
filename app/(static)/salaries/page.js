import { SITE } from '../../../lib/data';
import data from '../../../data/jobs.json';

export const metadata = {
  title: 'AI agent engineering salary data | AgentJobs',
  description: 'Median posted pay for verified AI agent engineering roles, from the original listings. ' + data.jobs.filter((j) => j.status !== 'closed').length + ' open roles, re-checked nightly.',
  alternates: { canonical: SITE + '/salaries' },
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

const list = withPay
  .slice(0, 25)
  .map((r) => '<li><a href="/jobs/' + r.job.id + '/">' + r.job.title + '</a> \u00b7 ' + r.job.company + ' \u00b7 ' + r.job.salary + '</li>')
  .join('\n');

export default function Salaries() {
  return (
    <main>
      <p className="nav"><a href="/">AgentJobs</a> \u00b7 <a href="/jobs/">All roles</a> \u00b7 <a href="/mcp">Use with AI</a></p>
      <h1>What AI agent engineering roles pay</h1>
      <p>
        Posted pay from the original listings on AgentJobs \u2014 {overall.count} of {openJobs.length} open roles publish an annual
        USD range. Figures are exactly what employers posted, never estimates. Median across posted ranges:
        {' '}{fmt(overall.medLow)} \u2013 {fmt(overall.medHigh)} base.
      </p>
      <h2>By level</h2>
      <ul>
        {levels.map((l) => (
          <li key={l.level}>{l.level} ({l.count} roles): {fmt(l.medLow)} \u2013 {fmt(l.medHigh)} median posted range</li>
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
        <a href="/jobs/">Browse all {openJobs.length} roles</a> \u00b7 <a href="/about">About AgentJobs</a> \u00b7 <a href="/contact">Contact</a>
      </p>
    </main>
  );
}
