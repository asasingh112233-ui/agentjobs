/**
 * Inline base sheet for content pages. Kept byte-identical to the previous
 * generator (scripts/generate_pages.py) so the rendered pages do not drift.
 */
export const JOB_CSS = `
  :root { --bg:#0b0d12; --ink:#edece8; --dim:rgba(237,236,232,.62); --accent:#3fb97e; --serif:'Newsreader',Georgia,serif; --sans:'IBM Plex Sans',system-ui,sans-serif; }
  * { box-sizing:border-box; margin:0; }
  body { background:var(--bg); color:var(--ink); font-family:var(--sans); max-width:760px; margin:0 auto; padding:40px 24px; line-height:1.6; }
  .eyebrow { color:var(--accent); font-size:12px; letter-spacing:.14em; text-transform:uppercase; }
  a { color:var(--ink); }
  h1 { font-family:var(--serif); font-size:34px; font-weight:500; margin:10px 0 14px; line-height:1.2; }
  .meta { color:var(--dim); font-size:14px; margin-bottom:18px; }
  .meta a { color:var(--dim); text-decoration:underline; }
  .tag { display:inline-block; border:1px solid rgba(237,236,232,.18); border-radius:6px; padding:3px 10px; font-size:12px; color:var(--dim); margin:0 6px 6px 0; }
  p.summary { margin-bottom:28px; }
  a.btn { display:inline-block; background:var(--accent); color:#06281a; font-weight:600; font-size:14px; padding:12px 24px; border-radius:8px; text-decoration:none; }
  a.btn:hover { filter:brightness(1.08); }
  .apply-dock { margin-top:26px; }
  .apply-trust { color:var(--dim); font-size:13px; margin-top:10px; }
  @media (max-width:640px) {
    .apply-dock { position:sticky; bottom:0; z-index:5; margin:22px -24px -40px; padding:12px 24px calc(14px + env(safe-area-inset-bottom,0px)); background:linear-gradient(to top,rgba(11,13,18,.98) 62%,rgba(11,13,18,0)); border-top:1px solid rgba(237,236,232,.12); }
    .apply-dock a.btn { display:block; width:100%; text-align:center; padding:14px 20px; }
    .apply-trust { margin-top:8px; text-align:center; font-size:12px; }
  }
  .verified { color:var(--dim); font-size:13px; margin-top:18px; }
  .verified a { color:var(--dim); text-decoration:underline; }
  hr { border:0; border-top:1px solid rgba(237,236,232,.12); margin:34px 0 18px; }
  .nav { color:var(--dim); font-size:13px; display:flex; flex-wrap:wrap; gap:14px; justify-content:space-between; }
  .nav a { color:var(--dim); text-decoration:underline; }
`;

export const INDEX_CSS_EXTRA = `
  ul { list-style:none; padding:0; margin:0; display:grid; gap:14px; }
  @media (min-width:760px) { ul { grid-template-columns:repeat(2,minmax(0,1fr)); } }
  li { margin:0; min-width:0; }
  .job-card { display:flex; flex-direction:column; gap:8px; padding:16px 18px; border:1px solid rgba(237,236,232,.14); border-radius:12px; background:rgba(255,255,255,.02); }
  .card-lead { display:flex; align-items:center; justify-content:space-between; gap:10px; }
  .salary-lead { font-size:20px; font-weight:600; letter-spacing:-.01em; color:var(--ink); font-variant-numeric:tabular-nums; }
  .salary-lead.muted { color:var(--dim); font-weight:500; font-size:16px; }
  .mode-pill { font-size:11px; letter-spacing:.08em; text-transform:uppercase; padding:3px 9px; border-radius:999px; border:1px solid rgba(63,185,126,.5); color:var(--accent); white-space:nowrap; }
  .mode-pill.is-hybrid, .mode-pill.is-onsite { border-color:rgba(237,236,232,.25); color:var(--dim); }
  .card-title { font-size:17px; font-weight:500; line-height:1.3; }
  .card-title a { text-decoration:none; }
  .card-sub { color:var(--dim); font-size:13px; }
  .card-check { color:var(--accent); font-size:12px; }
`;
