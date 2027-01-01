import { JOBS, SITE } from '../../../lib/data';
import { companyLogo } from '../../../lib/company-logos.mjs';

export const metadata = {
  title: 'Post a role | AgentJobs',
  description: 'List an AI or engineering role on AgentJobs — free, or Featured for $49 with 30 days pinned at the top of the board. Direct-ATS link required, every listing reviewed by a human before it goes up.',
  alternates: { canonical: SITE + '/post' },
};

const MODES = ['Remote', 'Hybrid', 'On-site'];

/* Shared payment config for the Featured tier. Keep in step with the same
   fields in content/home.html (#agentjobs-config) — the Dodo payment link is
   filled in there and here when it goes live. */
const POST_CONFIG = {
  dodoPaymentLinkUrl: '',
  razorpayCheckoutEnabled: false,
  featuredPriceLabel: '$49 · 30 days',
};

/* Trust numbers are computed from the same canonical dataset the /jobs/ pages
 * count from, at build time, exactly the way the homepage counts them. */
const SSR_JOBS = JOBS.jobs.filter((j) => j.status !== 'closed');
const SSR_TOTAL = SSR_JOBS.length;
const SSR_COMPANIES_N = new Set(SSR_JOBS.map((j) => j.company)).size;
const SSR_LAST_VERIFIED = SSR_JOBS.map((j) => String(j.verifiedAt || '')).sort().pop() || '';
const SSR_VERIFIED_WORDS = (() => {
  if (!SSR_LAST_VERIFIED) return '';
  const t = Date.parse(String(SSR_LAST_VERIFIED).slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return '';
  const d = Math.floor((Date.now() - t) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  return d + ' days ago';
})();
const fmt = (n) => n.toLocaleString('en-US');

/* Small trust row: companies already hiring on the board, read from the same
   generated logo manifest the board uses. They did NOT post through this form
   and the caption says so. */
const SSR_TOP_COMPANIES = (() => {
  const byCompany = new Map();
  for (const j of SSR_JOBS) {
    const name = String(j.company || '').trim();
    if (!name) continue;
    byCompany.set(name, (byCompany.get(name) || 0) + 1);
  }
  return [...byCompany.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => ({ name, logo: companyLogo(name) }))
    .filter((x) => x.logo && x.logo.src)
    .slice(0, 8);
})();

function Field({ id, label, hint, required, children }) {
  return (
    <div className="post-field">
      <label htmlFor={id}>{label}{required ? <span aria-hidden="true"> *</span> : null}</label>
      {children}
      {hint ? <p className="post-hint" id={id + '-hint'}>{hint}</p> : null}
      <p className="post-err" id={id + '-err'} hidden></p>
    </div>
  );
}

/* Page-scoped stylesheet: /post takes the homepage's warm off-white look
   (Uncut Sans / Crimson Pro / Fragment Mono, self-hosted) without touching
   the shared static-page theme. Everything is scoped to .post-page or loads
   only on this route. */
const POST_CSS = `
@font-face{font-family:"Uncut Sans";src:url(/fonts/UncutSans-Variable-MYi2hofh.woff2) format("woff2");font-weight:300 700;font-stretch:100%;font-style:normal;font-display:swap}
@font-face{font-family:"Crimson Pro";src:url(/fonts/CrimsonPro-Variable-CLh6v8Dr.woff2) format("woff2");font-weight:200 900;font-stretch:100%;font-style:normal;font-display:swap}
@font-face{font-family:"Fragment Mono";src:url(/fonts/FragmentMono-Regular-D2FAFsFG.woff2) format("woff2");font-weight:400;font-stretch:100%;font-style:normal;font-display:swap}
body.aj-static { background: #f4f1ec; }
body.aj-static .theme-toggle-float { display: none; }
.post-page { color: #1a1a1a; font-family: "Uncut Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
.post-page a { color: #1a1a1a; }
.post-hdr { border-bottom: 1px solid rgba(20,20,20,.09); background: #f4f1ec; }
.post-hdr-in { max-width: 1080px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.post-brand { display: flex; gap: 10px; align-items: center; text-decoration: none; }
.post-brand-mark { width: 34px; height: 34px; border-radius: 10px; background: #141414; color: #f4f1ec; display: inline-flex; align-items: center; justify-content: center; font: 700 13px/1 "Fragment Mono", monospace; flex: 0 0 auto; }
.post-brand-copy b { display: block; font-size: 15px; line-height: 1.2; }
.post-brand-copy small { display: block; color: #6b6b66; font-size: 12px; line-height: 1.3; }
.post-nav { display: flex; gap: 18px; font-size: 14px; flex-wrap: wrap; }
.post-nav a { text-decoration: none; color: #1a1a1a; }
.post-nav a:hover { text-decoration: underline; text-underline-offset: 3px; }
.post-wrap { max-width: 720px; margin: 0 auto; padding: 8px 20px 48px; }
@media (min-width: 960px) { .post-wrap { max-width: 1080px; } }
.post-title { font-family: "Crimson Pro", Georgia, "Times New Roman", serif; font-weight: 600; font-size: clamp(40px, 7.5vw, 62px); line-height: 1.02; letter-spacing: -0.01em; margin: 26px 0 10px; }
.post-lede { font-size: 1.12rem; line-height: 1.5; margin: 0 0 6px; }
.post-note { color: #4a4a45; font-size: .98rem; line-height: 1.5; margin: 0 0 10px; }
.post-skip { color: #4a4a45; font-size: .92rem; margin: 0 0 22px; }
.post-skip a { text-decoration: underline; text-underline-offset: 2px; }
.post-steps { border: 1px solid rgba(20,20,20,.1); border-radius: 14px; background: #fffdf9; padding: 18px 20px; margin: 0 0 28px; }
.post-steps h2 { font-size: 1rem; margin: 0 0 8px; }
.post-steps-list { margin: 0; padding-left: 20px; }
.post-steps-list li { margin: 7px 0; color: #33332f; font-size: .95rem; line-height: 1.5; }
.post-grid { display: grid; gap: 28px; }
@media (min-width: 960px) { .post-grid { grid-template-columns: minmax(0, 1fr) 320px; gap: 40px; align-items: start; } }

/* Corrective pass (root QA on 6f1d24a): the shared .aj-static container (v2.css, 900px) was
   capping the 1080px post grid, and .aj-static h1 (v2.css, font-weight 730) was outranking
   .post-title, so the headline computed as system-ui instead of Crimson Pro. Scoped to
   .post-page only; other pages keep their own layout and type. */
@media (min-width: 960px) {
  body.aj-static:has(.post-page) { max-width: 1184px; padding: 32px 24px; }
  .post-page .post-wrap { max-width: 1080px; }
  .post-page .post-grid { grid-template-columns: minmax(0, 1fr) 320px; gap: 32px; }
}
.post-page .tier-note { font-weight: 400; }
.post-page .post-title { font-family: "Crimson Pro", Georgia, serif; font-size: clamp(40px, 7.5vw, 62px); font-weight: 600; letter-spacing: -0.01em; }
.post-page .nav a { color: #1a1a1a; }
.post-field { margin: 0 0 18px; }
.post-page .post-field label { display: block; font-weight: 600; margin-bottom: 6px; color: #1a1a1a; }
.post-page .post-field input, .post-page .post-field select, .post-page .post-field textarea {
  width: 100%; min-height: 48px; padding: 10px 14px; border: 1px solid rgba(20,20,20,.2);
  border-radius: 10px; background: #fffdf9; color: #1a1a1a; font: inherit; font-size: 1rem;
}
.post-page .post-field textarea { min-height: 96px; resize: vertical; }
.post-page .post-field input:focus-visible, .post-page .post-field select:focus-visible, .post-page .post-field textarea:focus-visible { outline: 2px solid #141414; outline-offset: 1px; }
.post-page .post-field input[aria-invalid="true"], .post-page .post-field select[aria-invalid="true"] { border-color: #a13a2a; }
.post-page .post-hint { color: #6b6b66; font-size: .86rem; line-height: 1.45; margin: 6px 0 0; }
.post-page .post-err { color: #a13a2a; font-size: .86rem; margin: 6px 0 0; }
.post-ats-chips { margin: 8px 0 0; }
.post-ats-chip { display: inline-block; padding: 4px 10px; margin: 0 6px 6px 0; border: 1px solid rgba(20,20,20,.16); border-radius: 999px; background: #fffdf9; color: #4a4a45; font: 12px/1.4 "Fragment Mono", monospace; }
.post-url-check { display: block; min-height: 20px; font-size: .86rem; margin: 4px 0 0; }
.post-url-check.url-ok { color: #1e7a4f; }
.post-url-check.url-warn { color: #8a6d1f; }
fieldset.post-field { border: 0; padding: 0; margin: 0 0 18px; }
fieldset.post-field legend { font-weight: 600; padding: 0; margin-bottom: 8px; }
.tier-choice { display: grid; gap: 10px; }
@media (min-width: 660px) { .tier-choice { grid-template-columns: 1fr 1fr; } }
.post-page .tier-choice label {
  display: flex; gap: 12px; align-items: flex-start; min-height: 48px;
  padding: 12px 14px; border: 1px solid rgba(20,20,20,.16); border-radius: 12px;
  background: #fffdf9; cursor: pointer;
}
.post-page .tier-choice label:hover { border-color: rgba(20,20,20,.4); }
.post-page .tier-choice label:has(input:checked) { border-color: #1e7a4f; background: #eef6f0; }
.post-page .tier-choice label:has(input:focus-visible) { outline: 2px solid #1e7a4f; outline-offset: 2px; }
/* Native radios stay a normal 18px control: the shared .post-field input
   sizing (width 100% / min-height 48px) is for text fields, not choices. */
.tier-choice input {
  width: 18px; height: 18px; max-width: 18px; min-height: 0; padding: 0;
  flex: 0 0 18px; margin: 2px 0 0; accent-color: #1e7a4f;
}
.tier-copy { flex: 1 1 auto; min-width: 0; }
.tier-note { display: block; color: #6b6b66; font-size: .85rem; line-height: 1.45; margin-top: 3px; }
.tier-note-pay { color: #8a6d1f; }
.post-row { display: grid; gap: 0 16px; }
@media (min-width: 660px) { .post-row { grid-template-columns: 1fr 1fr; } }
.post-actions { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
.post-page .btn-inline { display: inline-flex; align-items: center; justify-content: center; min-height: 48px; padding: 10px 20px; border: 1px solid rgba(20,20,20,.28); border-radius: 12px; background: transparent; color: #1a1a1a; font: inherit; font-size: .95rem; font-weight: 600; cursor: pointer; text-decoration: none; }
.post-page .btn-inline:hover { border-color: #141414; }
.post-page .btn-inline-primary { background: #141414; border-color: #141414; color: #f4f1ec; font-weight: 700; }
.post-page .btn-inline-primary:hover { background: #2a2a28; color: #f4f1ec; }
.post-submit-note { display: block; color: #6b6b66; font-size: .84rem; margin: 8px 0 0; }
.post-page .meta { color: #4a4a45; background: #fffdf9; border: 1px solid rgba(20,20,20,.1); border-radius: 12px; padding: 14px 16px; margin: 14px 0 0; overflow-wrap: anywhere; }
.post-page .meta a { text-decoration: underline; }
.post-page .post-thanks { border: 1px solid rgba(20,20,20,.12); border-radius: 14px; background: #fffdf9; padding: 22px 20px; margin: 24px 0 0; }
.post-page .post-thanks h2 { font-family: "Crimson Pro", Georgia, serif; font-size: 1.6rem; margin: 0 0 8px; }
.post-page .post-thanks p { color: #33332f; line-height: 1.55; margin: 0 0 14px; overflow-wrap: anywhere; }
.post-side { display: grid; gap: 18px; }
.post-side-label { font: 11px/1 "Fragment Mono", monospace; text-transform: uppercase; letter-spacing: .08em; color: #6b6b66; margin: 0 0 8px; }
.pv-card { border: 1px solid rgba(20,20,20,.14); border-radius: 14px; background: #fffdf9; padding: 16px; }
.pv-card b { display: block; font-size: 1.02rem; line-height: 1.3; margin: 0 0 2px; overflow-wrap: anywhere; }
.pv-card > span { display: block; color: #4a4a45; font-size: .9rem; overflow-wrap: anywhere; }
.pv-chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 10px 0 0; }
.pv-chips span { display: inline-block; padding: 4px 10px; border: 1px solid rgba(20,20,20,.14); border-radius: 999px; background: #f4f1ec; color: #4a4a45; font-size: 12px; }
.pv-chips span.pv-featured { border-color: rgba(180,124,32,.4); background: #f7efdd; color: #7a5a1c; font-weight: 600; }
.pv-note { color: #6b6b66; font-size: .82rem; line-height: 1.45; margin: 8px 0 0; }
.post-trust { border: 1px solid rgba(20,20,20,.1); border-radius: 14px; background: #fffdf9; padding: 16px; }
.post-trust-line { color: #33332f; font-size: .92rem; line-height: 1.55; margin: 0; }
.post-trust-line a { text-decoration: underline; text-underline-offset: 2px; }
.post-logos { margin: 12px 0 0; }
.post-logos img { width: 28px; height: 28px; border-radius: 8px; border: 1px solid rgba(20,20,20,.1); background: #fff; margin: 0 6px 6px 0; vertical-align: middle; }
.post-trust-note { color: #6b6b66; font-size: .8rem; line-height: 1.45; margin: 8px 0 0; }
@media (max-width: 659px) {
  .post-actions { position: sticky; bottom: 0; z-index: 5; background: #f4f1ec; border-top: 1px solid rgba(20,20,20,.08); padding: 12px 0 14px; margin: 18px 0 0; }
  .post-actions .btn-inline { flex: 1 1 auto; }
  .post-submit-note { margin: 0; padding: 0 0 0 2px; }
}
`;

export default function Post() {
  return (
    <main className="post-page">
      <style>{POST_CSS}</style>
      <header className="post-hdr">
        <div className="post-hdr-in">
          <a className="post-brand" href="/" aria-label="AgentJobs home">
            <span className="post-brand-mark" aria-hidden="true">AJ</span>
            <span className="post-brand-copy"><b>AgentJobs</b><small>by @AIAgentUseCase</small></span>
          </a>
          <nav className="post-nav" aria-label="Main">
            <a href="/jobs/">All roles</a>
            <a href="/how-we-verify">How we verify</a>
            <a href="/about">About</a>
          </nav>
        </div>
      </header>
      <div className="post-wrap">
        <h1 className="post-title">Post a role, free</h1>
        <p className="post-lede">Free to list. New submissions are reviewed before going live, and apply links are re-checked on a schedule.</p>
        <p className="post-note">Submitting opens a draft in your own email app. You send it from there. Nothing is listed until the check passes.</p>
        <p className="post-skip">
          Prefer to skip the form? Email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a> or DM{' '}
          <a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a> on X.
        </p>
        <section aria-labelledby="post-steps-title" className="post-steps">
          <h2 id="post-steps-title">What happens after you send it</h2>
          <ol className="post-steps-list">
            <li><b>Check.</b> The apply link is opened and checked the way every listing on the board is checked, and the check is dated.</li>
            <li><b>Review.</b> A human reads the submission. Only engineering roles are listed. If the role does not fit, you get a reply saying why.</li>
            <li><b>Live.</b> The role appears on the next dataset pass with its own verification trail. Featured placement sits pinned at the top of the board for 30 days.</li>
          </ol>
        </section>
        <div className="post-grid">
          <form id="post-form" noValidate>
            <div id="post-config" hidden>{JSON.stringify(POST_CONFIG)}</div>
            <fieldset className="post-field" id="pf-tier-field">
              <legend>Listing type</legend>
              <div className="tier-choice">
                <label>
                  <input type="radio" name="tier" value="free" defaultChecked />
                  <span className="tier-copy">
                    <b>Standard, free.</b>
                    <span className="tier-note">Reviewed and listed on the board like every role here.</span>
                  </span>
                </label>
                <label>
                  <input type="radio" name="tier" value="featured" />
                  <span className="tier-copy">
                    <b>Featured, <span id="tier-price-label">{POST_CONFIG.featuredPriceLabel.replace('days', '\u00A0days')}</span>.</b>
                    <span className="tier-note">Sits pinned at the top of the board with the Featured badge for 30 days. The same human review applies.</span>
                    <span className="tier-note tier-note-pay">{POST_CONFIG.razorpayCheckoutEnabled ? 'Pays $49 through Razorpay\u2019s secure checkout; card details stay with Razorpay. The same human review applies before anything goes live.' : 'Online checkout is currently unavailable. You may send an enquiry about a featured listing; we will confirm availability before asking for payment. Standard listings remain free.'}</span>
                  </span>
                </label>
              </div>
            </fieldset>
            <div className="post-row">
              <Field id="pf-company" label="Company name" required>
                <input id="pf-company" name="company" type="text" autoComplete="organization" required aria-describedby="pf-company-err" />
              </Field>
              <Field id="pf-title" label="Job title" required>
                <input id="pf-title" name="title" type="text" required aria-describedby="pf-title-err" />
              </Field>
            </div>
            <Field id="pf-url" label="Direct ATS posting URL" required>
              <input id="pf-url" name="url" type="url" inputMode="url" placeholder="https://jobs.ashbyhq.com/…" required aria-describedby="pf-url-err" />
              <div className="post-ats-chips" aria-hidden="true">
                <span className="post-ats-chip">Ashby</span>
                <span className="post-ats-chip">Greenhouse</span>
                <span className="post-ats-chip">Lever</span>
                <span className="post-ats-chip">Workable</span>
                <span className="post-ats-chip">SmartRecruiters</span>
              </div>
              <p className="post-hint">Paste the link candidates actually apply through, not a careers home page.</p>
              <span className="post-url-check" id="pf-url-check" aria-live="polite"></span>
            </Field>
            <div className="post-row">
              <Field id="pf-mode" label="Work mode" required>
                <select id="pf-mode" name="mode" required aria-describedby="pf-mode-err">
                  <option value="">Choose one…</option>
                  {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </Field>
              <div id="pf-location-wrap">
                <Field id="pf-location" label="Location">
                  <input id="pf-location" name="location" type="text" autoComplete="off" aria-describedby="pf-location-err" />
                </Field>
              </div>
            </div>
            <Field id="pf-email" label="Your email (recommended)">
              <input id="pf-email" name="email" type="email" autoComplete="email" aria-describedby="pf-email-err" />
              <p className="post-hint" id="pf-email-note">Only used to follow up about this role, and it is not listed publicly. It is also the only way we can tell you if the role needs changes or does not make the board.</p>
            </Field>
            <Field id="pf-notes" label="Anything else (optional)">
              <textarea id="pf-notes" name="notes" rows={3} placeholder="Salary range, team, stack" aria-describedby="pf-notes-err" />
            </Field>
            <div className="post-actions">
              <button type="submit" id="post-submit" className="btn-inline btn-inline-primary">Send for review</button>
              <button type="button" id="post-copy" className="btn-inline">Copy draft text</button>
            </div>
            <p className="post-submit-note" id="post-submit-note">Opens your email app. You send the email from there.</p>
            <p id="post-status" className="meta" role="status" aria-live="polite"></p>
          </form>
          <aside className="post-side">
            <div>
              <p className="post-side-label">Preview</p>
              <div className="pv-card" aria-label="Preview of how this role will read on the board">
                <b id="pv-title">Your role title</b>
                <span id="pv-company">Company</span>
                <div className="pv-chips">
                  <span id="pv-mode">Work mode</span>
                  <span id="pv-location" hidden></span>
                  <span id="pv-tier">Standard</span>
                </div>
              </div>
              <p className="pv-note">How the listing will read on the board. Updates as you type.</p>
            </div>
            <div className="post-trust">
              <p className="post-side-label">The board today</p>
              <p className="post-trust-line">
                {fmt(SSR_TOTAL)} roles from {fmt(SSR_COMPANIES_N)} companies. Last verification check {SSR_VERIFIED_WORDS}. <a href="/how-we-verify">How we verify</a>.
              </p>
              {SSR_TOP_COMPANIES.length > 0 ? (
                <div className="post-logos">
                  {SSR_TOP_COMPANIES.map((c) => (
                    <img key={c.name} src={c.logo.src} alt={c.name} title={c.name} width="28" height="28" loading="lazy" />
                  ))}
                </div>
              ) : null}
              <p className="post-trust-note">Companies already hiring on the board. They did not post through this form.</p>
            </div>
          </aside>
        </div>
        <div id="post-thanks" className="post-thanks" hidden>
          <h2>Draft ready in your email app</h2>
          <p id="post-thanks-note"></p>
          <div className="post-actions">
            <a className="btn-inline btn-inline-primary" href="/jobs/">Browse all roles</a>
            <button type="button" id="post-again" className="btn-inline">Post another</button>
          </div>
        </div>
        <p className="nav"><a href="/jobs/">Browse all roles</a></p>
        <noscript><p className="meta">Enable JavaScript to use the form. Or email the details to asasingh112233@fo.wajo.ai.</p></noscript>
        <script src="/post-form.js" defer />
      </div>
    </main>
  );
}
