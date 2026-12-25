// Real company brand marks for job-card tiles. The manifest is generated from
// the live board's own company set by scripts/gen-logos.mjs (never hand-listed)
// and every asset is either the official brand mark (simple-icons, title
// verified) or the company's own site icon, cached locally on our origin.
// Companies missing from the manifest keep the letter-tile fallback.
import manifest from '../app/data/company-logos.json';
import { companySlug } from './companies.mjs';

export function companyLogo(name) {
  const entry = manifest[companySlug(name)];
  if (!entry || !entry.src) return null;
  return entry;
}
