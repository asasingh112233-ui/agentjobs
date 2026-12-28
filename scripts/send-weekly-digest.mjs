// Sends the weekly digest email for AgentJobs' /weekly top-10 edition.
// Runs on the weekly GitHub Actions cron (.github/workflows/weekly.yml).
// Repo secrets it reads:
//   DIGEST_TOKEN       - must match the WEEKLY_DIGEST_TOKEN env var on the Pages project
//   RESEND_API_KEY     - Resend API key (free tier is enough at our list size)
//   DIGEST_FROM_EMAIL  - optional From header; needs a Resend-verified domain.
//                        Defaults to Resend\'s sandbox sender, which only
//                        delivers to the Resend account owner.
// Without the secrets the script logs one line and exits 0, so the run stays green.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const SITE = (process.env.SITE_URL || 'https://agent-jobs.pages.dev').replace(/\/$/, '');
const token = process.env.DIGEST_TOKEN;
const apiKey = process.env.RESEND_API_KEY;
const from = process.env.DIGEST_FROM_EMAIL || 'AgentJobs Weekly <onboarding@resend.dev>';
const MAX_PER_RUN = 90; // stays inside Resend\'s free daily cap

function log(line) { console.log('[weekly-digest] ' + line); }

if (!token || !apiKey) {
  log('send not configured (DIGEST_TOKEN / RESEND_API_KEY missing); skipping.');
  process.exit(0);
}

const feedRes = await fetch(SITE + '/api/weekly-subscribers', {
  headers: { Authorization: 'Bearer ' + token },
});
if (!feedRes.ok) {
  console.error('[weekly-digest] subscriber feed answered ' + feedRes.status + '; not sending.');
  process.exit(1);
}
const feed = await feedRes.json();
const subscribers = (feed.subscribers || []).slice(0, MAX_PER_RUN);
if (!subscribers.length) {
  log('no weekly subscribers yet; skipping.');
  process.exit(0);
}

const weekly = JSON.parse(readFileSync(join(root, 'data', 'weekly.json'), 'utf8'));
const picks = (weekly.picks || []).slice(0, 10);
if (picks.length < 10) {
  console.error('[weekly-digest] weekly.json holds ' + picks.length + ' picks, expected 10; not sending a thin edition.');
  process.exit(1);
}

const editionLabel = weekly.editionLabel || weekly.edition || 'this week';
const subject = 'AgentJobs weekly: ' + picks.length + ' fresh verified AI agent roles (' + editionLabel + ')';

const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const items = picks.map((p) => {
  const href = SITE + '/jobs/' + (p.id || p.jobId || '') + '/';
  const meta = [p.location, p.salary, p.workMode].filter(Boolean).map(esc).join(' \u00b7 ');
  const note = p.note ? '<br /><span style="color:#555;font-size:13px">' + esc(p.note) + '</span>' : '';
  return '<li style="margin:0 0 14px 0"><a href="' + href + '" style="color:#1a1a2e;font-weight:600;text-decoration:none">'
    + esc(p.title) + '</a> <span style="color:#666">at ' + esc(p.company) + '</span>'
    + (meta ? '<br /><span style="color:#666;font-size:13px">' + meta + '</span>' : '')
    + note + '</li>';
}).join('\n');

const html =
  '<div style="font-family:Georgia,serif;max-width:600px;margin:0 auto;color:#1a1a2e">'
  + '<p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#666;margin:24px 0 4px">AgentJobs \u00b7 Weekly</p>'
  + '<h1 style="font-size:22px;margin:0 0 8px">The top 10 fresh verified roles, ' + esc(editionLabel) + '</h1>'
  + '<p style="font-size:14px;color:#444;margin:0 0 20px">Every role below was re-checked against the employer\'s own job board in the last 7 days. '
  + 'The full list lives at <a href="' + SITE + '/weekly/">' + SITE + '/weekly/</a>.</p>'
  + '<ol style="padding-left:18px;font-size:15px;line-height:1.45">' + items + '</ol>'
  + '<hr style="border:none;border-top:1px solid #ddd;margin:24px 0" />'
  + '<p style="font-size:12px;color:#888">You opted into the weekly edition on agent-jobs.pages.dev. '
  + 'Reply to this email and we\'ll take you off the list.</p>'
  + '</div>';

const messages = subscribers.map((to) => ({ from, to, subject, html }));
const sendRes = await fetch('https://api.resend.com/emails/batch', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
  body: JSON.stringify(messages),
});
if (!sendRes.ok) {
  console.error('[weekly-digest] Resend answered ' + sendRes.status + ': ' + (await sendRes.text()).slice(0, 300));
  process.exit(1);
}
const sent = await sendRes.json();
log('sent the ' + editionLabel + ' edition to ' + subscribers.length + ' subscriber(s) (' + (Array.isArray(sent) ? sent.length : '?') + ' accepted).');
