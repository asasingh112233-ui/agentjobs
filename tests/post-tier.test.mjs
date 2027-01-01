import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// /post listing-type selector: native radio semantics kept, compact card
// layout with a normal 18px radio — the shared .post-field input sizing
// (width 100% / min-height 48px) must not stretch the tier radios.
describe('/post listing-type selector', () => {
  const raw = readFileSync('out/post.html', 'utf-8');
  const flat = raw.replace(/\s+/g, '');

  it('keeps two native tier radios with Standard preselected and Featured priced', () => {
    expect((raw.match(/type="radio" name="tier"/g) || []).length).toBe(2);
    expect(flat).toContain('name="tier"checked=""value="free"');
    expect(flat).toContain('value="featured"');
    expect(raw).toContain('Standard, free.');
    expect(raw).toContain('Featured, ');
    expect(flat).toContain('$49·30days');
  });

  it('sizes the radio normally instead of inheriting the field sizing', () => {
    expect(flat).toContain('.tier-choiceinput{width:18px;height:18px;max-width:18px;min-height:0;padding:0;');
    expect(flat).toContain('accent-color:#1e7a4f');
  });

  it('lays the two choices out compactly: side-by-side desktop, stacked mobile', () => {
    expect(flat).toContain('.tier-choice{display:grid;gap:10px;}');
    expect(flat).toContain('@media(min-width:660px){.tier-choice{grid-template-columns:1fr1fr;}}');
    expect(flat).toContain('align-items:flex-start');
  });

  it('marks selection and keyboard focus with the green accent tokens', () => {
    expect(flat).toContain('.tier-choicelabel:has(input:checked){border-color:#1e7a4f');
    expect(flat).toContain('background:#eef6f0');
    expect(flat).toContain('.tier-choicelabel:has(input:focus-visible){outline:2pxsolid#1e7a4f');
  });

  it('keeps the description line and the form script untouched', () => {
    expect(flat).toContain('.tier-note{display:block;color:#6b6b66');
    expect(raw).toContain('Reviewed and listed on the board like every role here.');
    expect(raw).toContain('Sits pinned at the top of the board with the Featured badge for 30 days.');
    expect(raw).toContain('/post-form.js');
  });
});

// /post page: Pomelo-review rework — homepage look, tier-first order, live
// URL check, preview, trust numbers computed from data, and the thank-you
// screen after the draft is handed to the mail client.
describe('/post page rework', () => {
  const raw = readFileSync('out/post.html', 'utf-8');
  const flat = raw.replace(/\s+/g, '');

  it('matches the homepage look: serif heading, warm off-white page, no floating theme toggle', () => {
    expect(raw).toContain('Post a role, free');
    expect(flat).toContain('font-family:"CrimsonPro"');
    expect(flat).toContain('body.aj-static{background:#f4f1ec');
    expect(flat).toContain('.theme-toggle-float{display:none');
  });

  it('says upfront that submitting opens an email draft and nothing auto-publishes', () => {
    expect(raw).toContain('opens a draft in your own email app');
    expect(raw).toContain('Nothing is listed until the check passes.');
  });

  it('labels the submit button honestly', () => {
    expect(raw).toContain('Send for review');
    expect(raw).toContain('Opens your email app. You send the email from there.');
  });

  it('puts Listing type first in the form', () => {
    expect(raw.indexOf('Listing type')).toBeLessThan(raw.indexOf('Company name'));
    expect(raw.indexOf('Listing type')).toBeGreaterThan(-1);
  });

  it('shows the Featured payment note instead of a dead checkout promise', () => {
    expect(raw).toContain('Online checkout is currently unavailable. You may send an enquiry about a featured listing; we will confirm availability before asking for payment. Standard listings remain free.');
  });

  it('shows the ATS hint as a row of hiring-system chips plus a short warning line', () => {
    expect(raw).toContain('Ashby');
    expect(raw).toContain('Greenhouse');
    expect(raw).toContain('Lever');
    expect(raw).toContain('Workable');
    expect(raw).toContain('SmartRecruiters');
    expect(raw).toContain('not a careers home page');
  });

  it('marks email as recommended with the follow-up reason', () => {
    expect(raw).toContain('Your email (recommended)');
    expect(raw).toContain('the only way we can tell you');
  });

  it('gives Notes a placeholder', () => {
    expect(raw).toContain('placeholder="Salary range, team, stack"');
  });

  it('shows what happens next as three numbered steps above the form', () => {
    expect(raw).toContain('What happens after you send it');
    expect(raw.indexOf('What happens after you send it')).toBeLessThan(raw.indexOf('<form id="post-form"'));
    expect(flat).toContain('<b>Check.</b>');
    expect(flat).toContain('<b>Review.</b>');
    expect(flat).toContain('<b>Live.</b>');
  });

  it('shows trust numbers computed from the dataset with the verification age and a How-we-verify link', () => {
    expect(raw).toContain('roles from');
    expect(raw).toContain('Last verification check');
    expect(raw).toContain('href="/how-we-verify"');
    expect(raw).toContain('Companies already hiring on the board. They did not post through this form.');
  });

  it('ships the thank-you screen with Browse all roles and Post another', () => {
    expect(raw).toMatch(/id="post-thanks"[^>]*hidden/);
    expect(raw).toContain('Browse all roles');
    expect(raw).toContain('Post another');
  });

  it('keeps the email and X skip-the-form route within easy reach above the form', () => {
    expect(raw.indexOf('Prefer to skip the form?')).toBeLessThan(raw.indexOf('<form id="post-form"'));
    expect(raw).toContain('mailto:asasingh112233@fo.wajo.ai');
    expect(raw).toContain('https://x.com/AIAgentUseCase');
  });

  it('keeps the employer draft behavior: the form script still composes the same email draft', () => {
    const js = readFileSync('public/post-form.js', 'utf-8');
    expect(js).toContain("var INBOX = 'asasingh112233@fo.wajo.ai';");
    expect(js).toContain('mailto:');
    expect(js).toContain("subject = tier === 'featured'");
    expect(js).toContain("'AgentJobs job submission: '");
    expect(js).toContain("'[AgentJobs FEATURED listing] '");
    expect(js).toContain('bodyText(d, tier)');
  });

  it('keeps the form script wired to the live URL check, location toggle and thank-you screen', () => {
    const js = readFileSync('public/post-form.js', 'utf-8');
    expect(js).toContain('classifyUrl');
    expect(js).toContain('pf-url-check');
    expect(js).toContain('pf-location-wrap');
    expect(js).toContain('showThanks');
    expect(js).toContain('post-again');
    expect(js).toContain("btn.textContent = 'Send for review'");
  });
});

// Featured payment safety: the form must never trust user-controlled query
// params (payment_status / payment_id / status) as payment proof. The only
// payment confirmation lives server-side (provider webhook -> database), so
// no client path may display "Payment confirmed" or inject a payment ref
// into the review email based on the address bar.
describe('/post featured payment safety', () => {
  const js = readFileSync('public/post-form.js', 'utf-8');
  const refund = readFileSync('app/(legal)/refund/page.js', 'utf-8');

  it('reads no payment state from the query string and claims no payment', () => {
    expect(js).not.toContain("get('payment_id')");
    expect(js).not.toContain("get('payment_status')");
    expect(js).not.toContain("get('status')");
    expect(js).not.toContain('PAID_OK');
    expect(js).not.toContain('Payment confirmed');
    expect(js).not.toContain('Payment ref');
  });

  it('keeps checkout behind a configured payment link and the email review path otherwise', () => {
    expect(js).toContain('safeUrl(CONFIG.dodoPaymentLinkUrl)');
    expect(js).toContain("'Continue to Featured checkout'");
    expect(js).toContain("'Send Featured for review'");
    expect(js).toContain('No direct checkout link is active yet');
    expect(js).toContain("'[AgentJobs FEATURED listing] '");
    expect(js).toContain('restoreStashedDraft');
  });

  it('names the refund provider neutrally on the receipt, 7-day policy unchanged', () => {
    expect(refund).not.toContain('Paddle');
    expect(refund).not.toContain('Dodo');
    expect(refund).toContain('through our payment provider');
    expect(refund).toContain('within 7 days of purchase');
    expect(refund).toContain('no questions asked');
  });
});
