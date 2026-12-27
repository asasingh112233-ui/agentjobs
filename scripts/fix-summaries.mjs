// One-off summary repair for two real data defects found in the Dec 27 audit:
//   1) summaries that carry raw HTML fragments or escaped entities into cards;
//   2) company boilerplate ("About Stripe" and friends) pasted over many roles
//      at one company, describing the company instead of the role.
// Policy: never invent copy. Where the authoritative dataset has no per-role
// prose (the JD index is a token set for search, not ordered text), a role
// whose summary is pure company boilerplate gets an empty summary: the card
// shows the role, the role page links to the original posting.
// Run: node scripts/fix-summaries.mjs [--dry]
import { readFileSync, writeFileSync } from 'node:fs';

const dry = process.argv.includes('--dry');
const path = 'data/jobs.json';
const data = JSON.parse(readFileSync(path, 'utf8'));

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", mdash: '\u2014', ndash: '\u2013', rsquo: '\u2019', lsquo: '\u2018', rdquo: '\u201d', ldquo: '\u201c', hellip: '\u2026', middot: '\u00b7', bull: '\u2022', copy: '\u00a9', reg: '\u00ae', trade: '\u2122', dagger: '\u2020',sect: '\u00a7',deg: '\u00b0' };
function decodeEntities(t) {
  return t.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (m, code) => {
    if (code[0] === '#') {
      const hex = code[1] === 'x' || code[1] === 'X';
      const n = parseInt(hex ? code.slice(2) : code.slice(1), hex ? 16 : 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return Object.prototype.hasOwnProperty.call(ENTITIES, code) ? ENTITIES[code] : m;
  });
}
function sanitize(t) {
  return decodeEntities(String(t)
    .replace(/<[^>]*>/g, ' ')          // complete tags
    .replace(/<[a-zA-Z][^<>]{0,200}$/g, ' ')) // tag truncated by the 400-char cut, never closed
    .replace(/\s+/g, ' ').trim();
}

const titleWords = (t) => String(t || '').toLowerCase().split(/[^a-z0-9+#.]+/).filter((w) => w.length > 2);

let htmlFixed = 0;
let boilerCleared = 0;
const seen = new Map(); // company+summary -> count

for (const job of data.jobs) {
  const s = String(job.summary || '');
  if (s && (/<[a-zA-Z!/]|&[a-zA-Z#0-9]+;/.test(s))) {
    job.summary = sanitize(s);
    htmlFixed++;
  }
}

// Boilerplate pass runs after sanitizing so counts reflect final text.
for (const job of data.jobs) {
  const s = String(job.summary || '').trim();
  if (!s) continue;
  const key = job.company + '\u0000' + s;
  seen.set(key, (seen.get(key) || 0) + 1);
}
const boilerKeys = new Set([...seen.entries()].filter(([, c]) => c >= 3).map(([k]) => k));
for (const job of data.jobs) {
  const s = String(job.summary || '').trim();
  if (!s) continue;
  if (!boilerKeys.has(job.company + '\u0000' + s)) continue;
  const words = titleWords(job.title);
  const lower = s.toLowerCase();
  const mentionsRole = words.some((w) => lower.includes(w));
  if (mentionsRole) continue; // the text speaks about this specific role; keep it
  job.summary = '';
  boilerCleared++;
}

// Third pass: repeated first-sentence boilerplate the identical-text rule
// missed. When a posting's summary is truncated by the 400-char cut, each
// copy differs in its tail, so identical-key counting never fires. A role
// summary whose (header-stripped) first sentence is identical to at least two
// other roles at the same company is company copy, not role copy. Clear it
// unless the text mentions the role's own title words, matched on word
// boundaries (so a plural "engineers" inside boilerplate does not keep an
// "Engineer" role's boilerplate alive). Still no invented copy: the summary
// goes empty and the role page links to the original posting.
const stripHeaders = (t) => String(t).replace(/^(who we are|about (us|the company)|our mission)\b[:,]?\s*/i, '');
const firstSentence = (t) => {
  const m = String(t).match(/^(.{10,400}?[.!?])(\s|$)/s);
  return (m ? m[1] : String(t)).toLowerCase().replace(/\s+/g, ' ').trim();
};
const firstSentenceGroups = new Map();
for (const job of data.jobs) {
  const s = String(job.summary || '').trim();
  if (!s) continue;
  const key = job.company + '\u0000' + firstSentence(stripHeaders(s));
  firstSentenceGroups.set(key, (firstSentenceGroups.get(key) || 0) + 1);
}
let sentenceCleared = 0;
for (const job of data.jobs) {
  const s = String(job.summary || '').trim();
  if (!s) continue;
  const key = job.company + '\u0000' + firstSentence(stripHeaders(s));
  if ((firstSentenceGroups.get(key) || 0) < 3) continue;
  const words = titleWords(job.title);
  // Role words must appear OUTSIDE the shared first sentence: that sentence is
  // proven company copy, and generic words it contains ("platform",
  // "infrastructure", the company name) otherwise keep real boilerplate alive.
  const lowerRest = s.toLowerCase().replace(firstSentence(stripHeaders(s)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), '');
  const mentionsRole = words.some((w) => new RegExp('\\b' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b').test(lowerRest));
  if (mentionsRole) continue;
  job.summary = '';
  sentenceCleared++;
}

if (!dry) writeFileSync(path, JSON.stringify(data) + '\n');
console.log('summaries: html-sanitized ' + htmlFixed + ', boilerplate cleared ' + boilerCleared + ', repeated-first-sentence cleared ' + sentenceCleared + (dry ? ' (dry run, nothing written)' : ' (written)'));
