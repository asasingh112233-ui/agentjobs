const tg = window.Telegram && window.Telegram.WebApp ? window.Telegram.WebApp : null;
if (tg) { tg.ready(); tg.expand(); try { tg.setHeaderColor('#0b0d12'); tg.setBackgroundColor('#0b0d12'); } catch(e){} }
const FILTERS = [
  {id:'all', label:'All'},
  {id:'remote', label:'Remote'},
  {id:'featured', label:'Featured'},
  {id:'research', label:'Research'},
  {id:'evals', label:'Evals'},
  {id:'agents', label:'Agent infra'},
];
let JOBS = [], mode = 'all', query = '';
const $list = document.getElementById('list');

function norm(s){ return (s||'').toString().toLowerCase(); }
function matches(j){
  if (mode==='remote' && norm(j.workMode).indexOf('remote')<0 && norm(j.location).indexOf('remote')<0) return false;
  if (mode==='featured' && !j.featured) return false;
  if (mode==='research'){ const t=(j.tags||[]).concat([j.title]).join(' ').toLowerCase(); if(t.indexOf('research')<0) return false; }
  if (mode==='evals'){ const t=(j.tags||[]).concat([j.title]).join(' ').toLowerCase(); if(t.indexOf('eval')<0) return false; }
  if (mode==='agents'){ const t=(j.tags||[]).concat([j.title]).join(' ').toLowerCase(); if(!/agent|tool.?use|harness/.test(t)) return false; }
  if (query){ const hay=[j.title,j.company,(j.tags||[]).join(' '),j.location,j.summary].join(' ').toLowerCase();
    return query.split(/\s+/).every(w=>hay.indexOf(w)>=0); }
  return true;
}
function esc(s){ return (s||'').replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function safeUrl(u){
  u = (u||'').toString().trim();
  if (!/^https?:\/\//i.test(u)) return '';
  try { const p = new URL(u, location.origin); return (p.protocol==='https:'||p.protocol==='http:') ? p.href : ''; }
  catch(e){ return ''; }
}
function open(url){
  const safe = safeUrl(url);
  if (!safe) return;
  if (tg && tg.openLink) tg.openLink(safe); else window.open(safe,'_blank','noopener');
  try { tg && tg.HapticFeedback && tg.HapticFeedback.impactOccurred('light'); } catch(e){}
}
function render(){
  const jobs = JOBS.filter(matches);
  document.getElementById('meta').textContent = jobs.length + ' of ' + JOBS.length + ' verified roles';
  if (!jobs.length){ $list.innerHTML = '<div class="empty">Nothing matches — try a shorter search.</div>'; return; }
  $list.innerHTML = jobs.map(j => {
    const flags = (j.featured ? '<span class="feat">FEATURED</span>' : '') + (norm(j.workMode).indexOf('remote')>=0 ? '<span class="flag">REMOTE</span>' : '');
    return '<div class="card">' +
      '<div class="row"><span class="co">' + esc(j.company) + '</span>' + flags + '</div>' +
      '<div class="title">' + esc(j.title) + '</div>' +
      '<div class="sub"><span>' + esc(j.location) + '</span>' + (j.salary ? '<span class="pay">' + esc(j.salary) + '</span>' : '') + '</div>' +
      ((j.tags&&j.tags.length) ? '<div class="tags">' + j.tags.slice(0,4).map(t=>'<span class="tag">'+esc(t)+'</span>').join('') + '</div>' : '') +
      '<a class="apply" href="' + esc(j.applyUrl) + '" data-url="' + esc(j.applyUrl) + '">Apply on ' + esc(j.sourceName||'careers') + '</a>' +
    '</div>';
  }).join('');
}
$list.addEventListener('click', e => {
  const a = e.target.closest('a.apply'); if (!a) return;
  e.preventDefault(); open(a.dataset.url);
});
const chipsEl = document.getElementById('chips');
chipsEl.innerHTML = FILTERS.map(f=>'<button class="chip'+(f.id==='all'?' on':'')+'" data-id="'+f.id+'">'+f.label+'</button>').join('');
chipsEl.addEventListener('click', e => {
  const b = e.target.closest('.chip'); if(!b) return;
  mode = b.dataset.id;
  chipsEl.querySelectorAll('.chip').forEach(c=>c.classList.toggle('on', c===b));
  render();
  try { tg && tg.HapticFeedback && tg.HapticFeedback.selectionChanged(); } catch(e){}
});
let deb; document.getElementById('q').addEventListener('input', e => {
  clearTimeout(deb); deb = setTimeout(()=>{ query = norm(e.target.value).trim(); render(); }, 120);
});
fetch('data/jobs.json?v=' + Date.now()).then(r=>r.json()).then(d=>{
  JOBS = d.jobs || []; JOBS.sort((a,b)=>(b.featured?1:0)-(a.featured?1:0));
  document.title = 'AgentJobs — ' + JOBS.length + ' AI agent jobs';
  render();
}).catch(()=>{ $list.innerHTML = '<div class="empty">Could not load jobs. Tap to retry.</div>'; $list.querySelector('.empty').onclick = ()=>location.reload(); });
