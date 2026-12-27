import Script from 'next/script';
import { SITE } from '../../../lib/data';

export const metadata = {
  title: 'Post a role | AgentJobs',
  description: 'List an AI or engineering role on AgentJobs free. One short form, direct-ATS link required, every listing reviewed by a human before it goes up.',
  alternates: { canonical: SITE + '/post' },
};

const MODES = ['Remote', 'Hybrid', 'On-site'];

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
        goes live after its apply link checks out. Nothing is auto-published.
      </p>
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
        <div className="post-actions">
          <button type="submit" className="btn-inline btn-inline-primary">Open email draft</button>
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
        </ul>
      </section>
      <p className="nav">
        Prefer to skip the form? Email <a href="mailto:asasingh112233@fo.wajo.ai">asasingh112233@fo.wajo.ai</a> or DM{' '}
        <a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a> on X.
      </p>
      <p className="nav"><a href="/jobs/">Browse all roles</a></p>
      <noscript><p className="meta">Enable JavaScript to use the form — or email the details to asasingh112233@fo.wajo.ai.</p></noscript>
      <Script src="/post-form.js" strategy="afterInteractive" />
    </main>
  );
}
