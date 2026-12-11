// Submits new/changed job URLs to the Google Indexing API (URL_UPDATED).
// Runs ONLY when a service-account credential is provided via
// GOOGLE_INDEXING_JSON (path to the JSON file, or the JSON itself). Without
// it the script is a dry run: it lists the URLs it would submit. The Indexing
// API also requires the service account to be added as a site owner in Search
// Console, so first run stays a dry run until that side is set up.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import crypto from 'node:crypto';

const data = JSON.parse(readFileSync('public/data/jobs.json', 'utf8'));
const jobs = (data.jobs || []).filter((j) => j.status !== 'closed');
const STATE = 'scripts/.indexing-state.json';
let prev = {};
if (existsSync(STATE)) { try { prev = JSON.parse(readFileSync(STATE, 'utf8')); } catch {} }

const SITE = 'https://agent-jobs.pages.dev';
const changed = jobs
  .filter((j) => prev[j.id] !== String(j.verifiedAt || '').slice(0, 10))
  .map((j) => ({ id: j.id, url: SITE + '/jobs/' + j.id + '.html', lastmod: String(j.verifiedAt || '').slice(0, 10) }));

if (changed.length === 0) { console.log('indexing: no changed job URLs'); process.exit(0); }

const raw = process.env.GOOGLE_INDEXING_JSON;
if (!raw) {
  console.log('indexing dry run: ' + changed.length + ' URL(s) would be submitted:');
  changed.forEach((c) => console.log('  ' + c.url + ' (lastmod ' + c.lastmod + ')'));
  process.exit(0);
}

const saPath = raw.endsWith('.json') ? raw : null;
const sa = JSON.parse(saPath ? readFileSync(saPath, 'utf8') : raw);
const scope = 'https://www.googleapis.com/auth/indexing';
const iat = Math.floor(Date.now() / 1000);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const claim = b64({ iss: sa.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat, exp: iat + 3600 });
const head = b64({ alg: 'RS256', typ: 'JWT' });
const signer = crypto.createSign('RSA-SHA256');
signer.update(head + '.' + claim);
const sig = signer.sign(sa.private_key).toString('base64url');
const res = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + head + '.' + claim + '.' + sig,
});
if (!res.ok) { console.error('indexing: token exchange failed ' + res.status); process.exit(1); }
const { access_token } = await res.json();
let ok = 0;
for (const c of changed) {
  const r = await fetch('https://indexing.googleapis.com/v3/urlNotifications:publish', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + access_token },
    body: JSON.stringify({ url: c.url, type: 'URL_UPDATED' }),
  });
  if (r.ok) ok += 1; else console.error('  failed: ' + c.url + ' -> ' + r.status);
}
console.log('indexing: submitted ' + ok + '/' + changed.length + ' URL(s)');
writeFileSync(STATE, JSON.stringify(Object.fromEntries(jobs.map((j) => [j.id, String(j.verifiedAt || '').slice(0, 10)])), null, 2));
