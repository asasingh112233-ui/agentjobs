import { SITE } from '../../../lib/data';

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
  featuredPriceLabel: '$49 · 30 days',
};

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

export default function Post() {
  return (
    <main>
      <p className="nav"><a href="/">AgentJobs</a> · <a href="/jobs/">All roles</a> · <a href="/how-we-verify">How we verify</a></p>
      <h1>Post a role</h1>
      <p>
        Listing on AgentJobs is free. Fill in the role below and the form opens an email draft
        addressed to the AgentJobs inbox — you send it, a human reads it, and the listing only
        goes live after its apply link checks out. Want the role seen first? Featured placement
        pins it to the top of the board with the Featured badge for 30 days.
      </p>
      <style>{`
        .tier-choice { display: grid; gap: 10px; }
        @media (min-width: 660px) { .tier-choice { grid-template-columns: 1fr 1fr; } }
        .tier-choice label {
          display: flex; gap: 12px; align-items: flex-start;
          padding: 12px 14px; border: 1px solid var(--border, #28453a); border-radius: 10px;
          background: var(--surface-1, #12211a); cursor: pointer;
        }
        .tier-choice label:hover { border-color: var(--border-strong, #5e8474); }
        .tier-choice label:has(input:checked) { border-color: var(--live, #83e5bc); background: var(--live-soft, #17352a); }
        .tier-choice label:has(input:focus-visible) { outline: 2px solid var(--live, #83e5bc); outline-offset: 2px; }
        /* Native radios stay a normal 18px control: the shared .post-field input
           sizing (width 100% / min-height 44px) is for text fields, not choices. */
        .tier-choice input {
          width: 18px; height: 18px; max-width: 18px; min-height: 0; padding: 0;
          flex: 0 0 18px; margin: 2px 0 0; accent-color: var(--live, #83e5bc);
        }
        .tier-copy { flex: 1 1 auto; min-width: 0; }
        .tier-note { display: block; color: var(--muted, #93ab9f); font-size: 0.85rem; line-height: 1.45; margin-top: 3px; }
        fieldset.post-field { border: 0; padding: 0; margin: 0 0 18px; }
        fieldset.post-field legend { font-weight: 600; padding: 0; margin-bottom: 8px; }
      `}</style>
      <div id="post-config" hidden>{JSON.stringify(POST_CONFIG)}</div>
      <form id="post-form" noValidate>
        <Field id="pf-company" label="Company name" required>
          <input id="pf-company" name="company" type="text" autoComplete="organization" required aria-describedby="pf-company-err" />
        </Field>
        <Field id="pf-title" label="Job title" required>
          <input id="pf-title" name="title" type="text" required aria-describedby="pf-title-err" />
        </Field>
        <Field
          id="pf-url"
          label="Direct ATS posting URL"
          required
          hint="The link candidates actually apply through — jobs.ashbyhq.com, boards.greenhouse.io, jobs.lever.co, a Workable or SmartRecruiters posting. Not a careers home page."
        >
          <input id="pf-url" name="url" type="url" inputMode="url" placeholder="https://jobs.ashbyhq.com/…" required aria-describedby="pf-url-hint pf-url-err" />
        </Field>
        <Field id="pf-mode" label="Work mode" required>
          <select id="pf-mode" name="mode" required aria-describedby="pf-mode-err">
            <option value="">Choose one…</option>
            {MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <Field id="pf-location" label="Location (if not fully remote)">
          <input id="pf-location" name="location" type="text" autoComplete="off" aria-describedby="pf-location-err" />
        </Field>
        <Field id="pf-email" label="Your email (optional)">
          <input id="pf-email" name="email" type="email" autoComplete="email" aria-describedby="pf-email-err" />
          <p className="post-hint" id="pf-email-note">Only used to ask a follow-up question about this role. It is not listed publicly.</p>
        </Field>
        <Field id="pf-notes" label="Anything else (optional)">
          <textarea id="pf-notes" name="notes" rows={3} aria-describedby="pf-notes-err" />
        </Field>
        <fieldset className="post-field">
          <legend>Listing type</legend>
          <div className="tier-choice">
            <label>
              <input type="radio" name="tier" value="free" defaultChecked />
              <span className="tier-copy">
                <b>Standard — free.</b>
                <span className="tier-note">Reviewed and listed on the board like every role here.</span>
              </span>
            </label>
            <label>
              <input type="radio" name="tier" value="featured" />
              <span className="tier-copy">
                <b>Featured — <span id="tier-price-label">{POST_CONFIG.featuredPriceLabel.replace('days', '\u00A0days')}</span>.</b>
                <span className="tier-note">Pinned to the top of the board with the Featured badge for 30 days. The same human review applies; it starts at the top once it passes.</span>
              </span>
            </label>
          </div>
        </fieldset>
        <div className="post-actions">
          <button type="submit" id="post-submit" className="btn-inline btn-inline-primary">Open email draft</button>
          <button type="button" id="post-copy" className="btn-inline">Copy draft text</button>
        </div>
        <p id="post-status" className="meta" role="status" aria-live="polite"></p>
      </form>
      <section aria-labelledby="post-next-title">
        <h2 id="post-next-title">What happens after you send it</h2>
        <ul>
          <li>The apply link is opened and checked the same way every listing on the board is checked, and the check is dated.</li>
          <li>Only engineering roles are listed — sales, recruiting, product and support titles never make the board.</li>
          <li>If it fits, the role appears on the next dataset pass with its own verification trail. If it doesn’t, you get a reply saying why.</li>
          <li>Featured listings take the same checks, then sit pinned at the top of the board with the Featured badge for 30 days.</li>
        </ul>
      </section>
      <p className="nav">
        Prefer to skip the form? Email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a> or DM{' '}
        <a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a> on X.
      </p>
      <p className="nav"><a href="/jobs/">Browse all roles</a></p>
      <noscript><p className="meta">Enable JavaScript to use the form — or email the details to asasingh112233@fo.wajo.ai.</p></noscript>
      <script src="/post-form.js" defer />
    </main>
  );
}
