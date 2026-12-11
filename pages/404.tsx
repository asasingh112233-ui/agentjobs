import Head from 'next/head';

const CSS = `  :root { --bg:#0b0d12; --ink:#edece8; --dim:rgba(237,236,232,.62); --accent:#3fb97e; --serif:'Newsreader',Georgia,serif; --sans:'IBM Plex Sans',system-ui,sans-serif; }
  * { box-sizing:border-box; margin:0; }
  body { background:var(--bg); color:var(--ink); font-family:var(--sans); min-height:100vh; display:flex; align-items:center; justify-content:center; text-align:center; padding:24px; }
  .eyebrow { color:var(--accent); font-size:12px; letter-spacing:.14em; text-transform:uppercase; }
  h1 { font-family:var(--serif); font-size:40px; font-weight:500; margin:12px 0 8px; }
  p { color:var(--dim); font-size:15px; max-width:420px; margin:0 auto 28px; }
  a.btn { display:inline-block; background:var(--accent); color:#06281a; font-weight:600; font-size:14px; padding:12px 24px; border-radius:8px; text-decoration:none; }
  a.btn:hover { filter:brightness(1.08); }`;

export default function NotFound() {
  return (
    <>
      <Head>
        <title>Page not found — AgentJobs</title>
        <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <link rel="stylesheet" href="agentjobs-v2.css" />
      </Head>
      <main>
        <p className="eyebrow">404</p>
        <h1>That page isn&apos;t in the ledger</h1>
        <p>
          The jobs ledger, though, is very much in the ledger. Fifty verified
          agent-engineering roles are waiting.
        </p>
        <a className="btn" href="./">Browse open roles</a>
      </main>
      <script src="/analytics.js" defer />
    </>
  );
}
