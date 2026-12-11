// City landing-page registry: the three metros with enough verified roles
// to earn their own indexable page. Kept tiny on purpose — add a city here
// (slug, display name, lowercase location tokens) and the pages, sitemap,
// job-page cross-links and the /jobs/ index pick it up on the next build.
export const CITIES = [
  { slug: 'san-francisco', name: 'San Francisco', tokens: ['san francisco', 'bay area'] },
  { slug: 'new-york', name: 'New York', tokens: ['new york'] },
  { slug: 'london', name: 'London', tokens: ['london'] },
];

export function cityBySlug(slug) {
  return CITIES.find((c) => c.slug === slug) || null;
}

export function cityForLocation(location) {
  const hay = String(location || '').toLowerCase();
  return CITIES.find((c) => c.tokens.some((t) => hay.includes(t))) || null;
}

export function jobsForCity(city, jobs) {
  return jobs.filter((job) =>
    job.status !== 'closed' &&
    city.tokens.some((t) => String(job.location || '').toLowerCase().includes(t))
  );
}
