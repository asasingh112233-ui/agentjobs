// Company favicons for role cards.
//
// The icons were fetched once from Google's public favicon service
// (https://www.google.com/s2/favicons?domain=<domain>&sz=64) and committed as
// 64x64 PNGs under public/favicons/<company slug>.png. Serving them from our
// own origin keeps them cached at the edge, costs nothing at runtime, and
// works under the site's strict `img-src 'self' data:` Content-Security-Policy.
//
// data/company-domains.json records which official domain each company's
// icon came from. Companies without an icon fall back to the letter tile in
// the UI (the same initials/hue helpers are mirrored in public/app.js).
import domains from '../data/company-domains.json';
import { companySlug } from './companies.mjs';

const SLUGS = new Set(Object.keys(domains).map((name) => companySlug(name)));

export const FAVICON_DIR = 'public/favicons';

export function faviconSlug(name) {
  return companySlug(name);
}

export function hasCompanyFavicon(name) {
  return SLUGS.has(companySlug(name));
}

export function hueBucket(s) {
  let h = 0;
  for (const c of String(s || '')) h = (h * 31 + c.codePointAt(0)) % 997;
  return h % 12;
}

export function initialsOf(s) {
  return String(s || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}

// Returns everything a role card needs for the 16px company mark beside the
// company name, or null when the company has no cached favicon yet.
export function companyFavicon(name) {
  const slug = companySlug(name);
  if (!SLUGS.has(slug)) return null;
  return {
    slug,
    src: '/favicons/' + slug + '.png',
    initials: initialsOf(name),
    hue: hueBucket(name),
  };
}
