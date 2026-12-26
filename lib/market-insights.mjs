/* Market insights for the homepage — computed from the verified dataset at
 * build time. No estimates, no invented numbers: every count derives from
 * data/jobs.json. Employers split by the role's own work-mode label; topics
 * use the same catalog and matcher the /jobs/<topic>/ pages use
 * (lib/topic-catalog.mjs), counted across ALL active roles, so a chart row
 * and the page it links to always agree — including MCP's small counts,
 * which render as "<1%" instead of a rounded zero. A role can match more
 * than one topic. tests/market-insights.test.mjs asserts the invariants
 * against the live dataset. */
export function buildMarketInsights(jobs, topics, jobsForTopicFrom) {
  const modeCounts = (list) => {
    const m = { remote: 0, hybrid: 0, onsite: 0 };
    for (const j of list) {
      const s = String((j && j.workMode) || '').toLowerCase();
      if (s.startsWith('remote')) m.remote += 1;
      else if (s.startsWith('hybrid')) m.hybrid += 1;
      else m.onsite += 1;
    }
    return m;
  };
  const byCompany = new Map();
  for (const j of jobs) {
    const name = String((j && j.company) || '').trim() || 'Unknown';
    if (!byCompany.has(name)) byCompany.set(name, []);
    byCompany.get(name).push(j);
  }
  const employers = [...byCompany.entries()]
    .map(([name, list]) => ({ name, total: list.length, ...modeCounts(list) }))
    .sort((a, b) => b.total - a.total || String(a.name).localeCompare(String(b.name)))
    .slice(0, 8);
  const employerMax = employers.length ? employers[0].total : 0;
  const topicsOut = topics
    .map((t) => ({ id: t.slug, label: t.label, n: jobsForTopicFrom(jobs, t).length }))
    .sort((a, b) => b.n - a.n || String(a.label).localeCompare(String(b.label)));
  return { employers, employerMax, topics: topicsOut, total: jobs.length };
}
