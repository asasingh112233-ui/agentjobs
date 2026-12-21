// Region aggregation for /regions/ pages: top geographic hiring hubs derived
// from the canonical dataset so counts and sitemap entries never drift.
const REGION_DEFS = [
  {
    slug: 'san-francisco-bay-area',
    name: 'San Francisco Bay Area',
    patterns: [
      /\bsan francisco\b/i, /\bbay area\b/i, /\bmenlo park\b/i, /\bpalo alto\b/i,
      /\bmountain view\b/i, /\bredwood city\b/i, /\bsunnyvale\b/i, /\bsanta clara\b/i,
      /\bsan mateo\b/i, /\bfoster city\b/i, /\bberkeley\b/i, /\boakland\b/i,
    ],
  },
  {
    slug: 'united-states',
    name: 'United States',
    patterns: [
      /\bunited states\b/i, /\busa\b/i, /\bremote\s*[-–,:]\s*us\b/i,
      /\bremote\s+in\s+the\s+us\b/i, /\bus-remote\b/i, /,\s*us\b/i,
    ],
  },
  { slug: 'new-york', name: 'New York', patterns: [/\bnew york\b/i, /\bnyc\b/i, /\bmanhattan\b/i, /\bbrooklyn\b/i] },
  { slug: 'seattle', name: 'Seattle', patterns: [/\bseattle\b/i, /\bbellevue\b/i, /\bredmond\b/i] },
  { slug: 'united-kingdom', name: 'United Kingdom', patterns: [/\bunited kingdom\b/i, /\blondon\b/i, /,\s*uk\b/i, /\buk\b/i] },
  { slug: 'canada', name: 'Canada', patterns: [/\bcanada\b/i, /\btoronto\b/i, /\bvancouver\b/i, /\bmontreal\b/i, /\bottawa\b/i, /\bwaterloo\b/i] },
  {
    slug: 'india',
    name: 'India',
    patterns: [
      /\bindia\b/i, /\bbengaluru\b/i, /\bbangalore\b/i, /\bgurugram\b/i, /\bgurgaon\b/i,
      /\bhyderabad\b/i, /\bmumbai\b/i, /\bpune\b/i, /\bnew delhi\b/i, /\bnoida\b/i,
    ],
  },
  { slug: 'singapore', name: 'Singapore', patterns: [/\bsingapore\b/i] },
  { slug: 'washington-dc', name: 'Washington, D.C.', patterns: [/\bwashington,?\s*d\.?c\.?\b/i, /\barlington,?\s*va\b/i, /\bmclean,?\s*va\b/i, /\breston,?\s*va\b/i] },
  { slug: 'ireland', name: 'Ireland', patterns: [/\bireland\b/i, /\bdublin\b/i] },
  { slug: 'germany', name: 'Germany', patterns: [/\bgermany\b/i, /\bmunich\b/i, /\bberlin\b/i, /\bfrankfurt\b/i, /\bhamburg\b/i] },
  { slug: 'south-korea', name: 'South Korea', patterns: [/\bsouth korea\b/i, /\bseoul\b/i] },
  { slug: 'spain', name: 'Spain', patterns: [/\bspain\b/i, /\bmadrid\b/i, /\bbarcelona\b/i] },
  { slug: 'australia', name: 'Australia', patterns: [/\baustralia\b/i, /\bsydney\b/i, /\bmelbourne\b/i] },
  { slug: 'japan', name: 'Japan', patterns: [/\bjapan\b/i, /\btokyo\b/i] },
  { slug: 'poland', name: 'Poland', patterns: [/\bpoland\b/i, /\bwarsaw\b/i, /\bkrakow\b/i] },
  { slug: 'austin', name: 'Austin', patterns: [/\baustin\b/i] },
  { slug: 'boston', name: 'Boston', patterns: [/\bboston\b/i, /\bcambridge,?\s*ma\b/i] },
  { slug: 'netherlands', name: 'Netherlands', patterns: [/\bnetherlands\b/i, /\bamsterdam\b/i] },
  { slug: 'brazil', name: 'Brazil', patterns: [/\bbrazil\b/i, /\bsao paulo\b/i, /\bsão paulo\b/i] },
  { slug: 'france', name: 'France', patterns: [/\bfrance\b/i, /\bparis\b/i] },
  { slug: 'sweden', name: 'Sweden', patterns: [/\bsweden\b/i, /\bstockholm\b/i] },
];

export const TOP_REGION_LIMIT = 16;

export function matchesRegion(region, job) {
  const loc = String(job && job.location || '');
  return region.patterns.some((re) => re.test(loc));
}

export function topRegions(jobs, limit = TOP_REGION_LIMIT) {
  const open = (jobs || []).filter((j) => j.status !== 'closed');
  return REGION_DEFS
    .map((r) => {
      const matched = open.filter((j) => matchesRegion(r, j));
      const remote = matched.filter((j) => j.workMode === 'Remote').length;
      const companies = new Set(matched.map((j) => j.company).filter(Boolean)).size;
      return { slug: r.slug, name: r.name, patterns: r.patterns, count: matched.length, remote, companies };
    })
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function regionBySlug(slug, jobs, limit = TOP_REGION_LIMIT) {
  return topRegions(jobs, limit).find((r) => r.slug === slug) || null;
}

export function jobsForRegion(region, jobs) {
  if (!region) return [];
  return (jobs || [])
    .filter((j) => j.status !== 'closed' && matchesRegion(region, j))
    .sort((a, b) => String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')) || a.title.localeCompare(b.title));
}
