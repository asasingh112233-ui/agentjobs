// schema.org Organization JSON-LD for /companies/<slug>/ pages.
// Every field is derived from data already on file for that company: the
// company page URL, the cached /logos/ tile manifest, companyUrl on that
// company's roles or data/company-domains.json, and the page's own on-file
// role count sentence. No field is guessed or invented.
import COMPANY_DOMAINS from '../data/company-domains.json';
import { companyLogo } from './company-logos.mjs';

function httpUrl(value) {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return trimmed;
  } catch {
    return '';
  }
}

function companySiteFromFiles(name, jobs) {
  const seen = new Set();
  for (const job of Array.isArray(jobs) ? jobs : []) {
    if (job.company !== name) continue;
    const url = httpUrl(job.companyUrl);
    if (url) seen.add(url);
  }
  if (seen.size) return [...seen];
  const domain = COMPANY_DOMAINS[name];
  if (typeof domain !== 'string') return [];
  const cleaned = domain.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const url = httpUrl('https://' + cleaned);
  return url ? [url] : [];
}

export function companyOrganizationLd({ name, slug, jobs = [], trust, site }) {
  const base = String(site || '').replace(/\/+$/, '');
  const total = trust && Number.isFinite(Number(trust.total)) ? Number(trust.total) : jobs.length;
  const open = trust && Number.isFinite(Number(trust.open)) ? Number(trust.open) : null;
  const description = open === null
    ? total + ' listed AI agent engineering roles on file for ' + name + '.'
    : open + ' of ' + total + ' listed AI agent engineering roles open at ' + name + ' right now.';

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name,
    url: base + '/companies/' + slug + '/',
    description,
  };

  const logo = companyLogo(name);
  if (logo && typeof logo.src === 'string' && logo.src.startsWith('/logos/')) {
    ld.logo = base + logo.src;
  }

  const sites = companySiteFromFiles(name, jobs);
  if (sites.length === 1) ld.sameAs = sites[0];
  else if (sites.length > 1) ld.sameAs = sites;

  return ld;
}
