export const metadata = {
  title: 'AgentJobs — AI Agent Jobs',
  other: { 'color-scheme': 'dark' },
};

export default function Page() {
  return (
    <>

<header >
  <div className="brand">
    <div className="logo">AJ</div>
    <div ><b >AgentJobs</b><span >Verified AI agent engineering roles</span></div>
  </div>
  <div className="search"><input id="q" aria-label="Search roles" type="search" placeholder="Search role, company, stack" autocomplete="off" /></div>
  <div className="chips" id="chips"></div>
</header>
<main >
  <div className="meta" id="meta"></div>
  <div id="list"></div>
  <div className="foot">Sourced from company career pages and verified by hand · <a href="https://agent-jobs.pages.dev" target="_blank" rel="noopener">agent-jobs.pages.dev</a><br  />by <a href="https://x.com/AIAgentUseCase" target="_blank" rel="noopener">@AIAgentUseCase</a></div>
</main>
    </>
  );
}
