// Canonical location labels for the board's location filter (approved Sat Dec 26).
// Raw dataset location strings are messy: 126 multi-city blobs like
// "Seattle, WA; San Francisco, CA; New York City, NY" and 91 "City, ST" strings
// that duplicate the same city already listed bare. The filter should show one
// entry per real city, and a role in three cities should match any of the three.
const CITY_ALIASES = { 'new york city': 'New York', 'nyc': 'New York' };

export function canonLocationParts(raw) {
  if (typeof raw !== 'string') return [];
  const seen = [];
  for (const piece of raw.split(/[;|]/)) {
    let label = piece.trim();
    if (!label) continue;
    const m = label.match(/^(.+?),\s*[A-Z]{2}$/);
    if (m) label = m[1].trim();
    const alias = CITY_ALIASES[label.toLowerCase()];
    if (alias) label = alias;
    if (!label || seen.includes(label)) continue;
    seen.push(label);
  }
  return seen;
}
