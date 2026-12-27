/*! AgentJobs Role Fit — browser-local evidence coverage; no dependencies. */
(function (root) {
  'use strict';
  const TECH = Object.freeze([
    'JavaScript','TypeScript','Python','Rust','Golang','Java','Kotlin','Scala','Swift','C++','C#','.NET',
    'Ruby','PHP','SQL','PostgreSQL','MySQL','SQLite','MongoDB','Redis','Elasticsearch','Kafka','Spark',
    'React','Next.js','Node.js','Vue.js','Angular','Svelte','Django','FastAPI','Flask','Rails','GraphQL',
    'REST API','gRPC','AWS','Azure','GCP','Cloudflare','Docker','Kubernetes','Terraform','Linux','Git',
    'CI/CD','OAuth','OpenTelemetry','PyTorch','TensorFlow','JAX','CUDA','NumPy','Pandas','scikit-learn',
    'Hugging Face','vLLM','LangChain','LangGraph','LlamaIndex','CrewAI','AutoGen','MCP','RAG','LLMs',
    'Agent Evals','LLM Evals','Tool Calling','Tool Use','Agent Traces','Observability','Agent Memory',
    'Model Routing','Inference Runtime','Model Serving','Distributed Systems','Agent Orchestration',
    'Vector Search','Vector Database','WebMCP','WebContainers','Qdrant','Gradio','Firecracker',
    'ReAct','RLHF','LoRA','SFT','DPO','KV Cache'
  ]);
  const clean = s => typeof s === 'string' ? s.normalize('NFKC').replace(/\s+/g,' ').trim() : '';
  const fold = s => clean(s).toLowerCase();
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const token = '[\\p{L}\\p{N}_+#]';
  function literal(text, term) {
    // A token boundary prevents SQL matching PostgreSQL, Java matching JavaScript,
    // and C matching C++/C#. Case-insensitive, whitespace-normalised, no synonym inference.
    const t=clean(term); if (!t || t.length>110) return false;
    const re = new RegExp('(?:^|[^'+token.slice(1,-1)+'])'+esc(t)+'(?=$|[^'+token.slice(1,-1)+'])','iu');
    return re.test(clean(text));
  }
  function safeSource(s) {
    try {
      const u=new URL(s);
      return u.protocol==='https:'&&!u.username&&!u.password ? u.href : null;
    } catch (_) { return null; }
  }
  function usefulSentences(text) {
    const s=typeof text==='string'?text.normalize('NFKC').slice(0,30000).trim():'';
    if (!s) return [];
    // Only role-oriented statements, not generic employer introduction, can
    // contribute a technical term. Where uncertain, the feature prefers no claim.
    const sentences=s.split(/(?<=[.!?])\s+|[\n\r]+|\s+•\s+/u).map(clean);
    const action=/^(?:role description|what you(?:['’]ll| will) do|responsibilities|requirements|qualifications|(?:build|develop|design|implement|maintain|deploy|operate|write|work|architect|analy[sz]e|debug|own|improve|integrate|partner|create|deliver|manage|support|optimi[sz]e)\b)/i;
    const roleCue=/\b(?:you(?:['’]ll| will| would| have| bring| are| can)|(?:experience|proficiency|familiarity|expertise) (?:with|in|of)|(?:required|preferred) skills|(?:responsible|responsibility) for|as (?:an?|the) (?:staff |senior |principal |junior |lead )?(?:engineer|developer|architect|researcher|manager)|(?:this|the) role (?:involves|requires|will|is|includes)|(?:we are|we're) (?:looking for|seeking))\b/i;
    const boiler=/^(?:about\s+|who we are|our mission|we are (?:a|an)|company overview|equal opportunity|benefits|we believe|join (?:us|our team)|we're (?:a|an)\b)/i;
    return sentences.filter(v=>v.length>20&&!boiler.test(v)&&(action.test(v)||roleCue.test(v)));
  }
  function evidenceSnippet(sentence,term) {
    if(sentence.length<=246)return sentence;
    const at=sentence.toLowerCase().indexOf(term.toLowerCase());
    const start=Math.max(0,at-70);
    const end=Math.min(sentence.length,start+244);
    return (start?'…':'')+sentence.slice(start,end)+(end<sentence.length?'…':'');
  }
  function deriveTerms(role) {
    if (!role || typeof role!=='object') return [];
    const out=new Map();
    const put=(value,source,evidence)=>{
      const term=clean(value);const k=fold(term);
      if (!term || term.length>100 || /[<>\u0000-\u001f]/u.test(term) || out.has(k)) return;
      out.set(k,{term,source,evidence});
    };
    if (Array.isArray(role.tags)) for (const raw of role.tags.slice(0,128)) {
      const tag=clean(raw);
      // All terms shown as they appear in the listing. Split a slash tag only if
      // both halves are explicitly known languages. Never split CI/CD, e.g.
      const split = tag.split('/').map(clean);
      const names=new Set(['python','rust','go','golang','typescript','javascript','java','kotlin','c++','c#','scala','swift','ruby','php']);
      if (split.length===2&&split.every(x=>names.has(fold(x)))) {
        split.forEach(x=>put(x,'Listing tag',tag));
      } else put(tag,'Listing tag',tag);
    }
    const desc=typeof role.description==='string'&&role.description.trim()?role.description:role.summary;
    const sentences=usefulSentences(desc);
    for (const term of TECH) {
      if (fold(term)===fold(role.company)) continue; // Employer name alone is not a skill.
      const sentence=sentences.find(s=>literal(s,term));
      if (sentence) put(term,'Role description / summary',evidenceSnippet(sentence,term));
    }
    // Stable order; all candidates are sourced.
    return [...out.values()];
  }
  function checkResume(terms,resume) {
    const s=clean(resume).slice(0,50000);
    return terms.map(t=>({...t,mentioned:literal(s,t.term)}));
  }
  function roleId(params) {const ids=params.getAll('role');return ids.length===1&&ids[0]&&ids[0].length<=300?ids[0]:null;}
  function build(doc, mount, role, terms) {
    const el=(tag, props={}, children=[])=>{
      const e=doc.createElement(tag);
      for(const [k,v] of Object.entries(props)){
        if(k==='text') e.textContent=v;
        else if(k==='class')e.className=v;
        else if(k==='hidden')e.hidden=v;
        else e.setAttribute(k,v);
      }
      for(const c of children)e.append(typeof c==='string'?doc.createTextNode(c):c);
      return e;
    };
    const add=(...e)=>mount.append(...e);
    const heading=el('h1',{class:'rf-heading',text:'Compare your resume with this role'});
    const gen=el('a',{href:'/resume-checker',text:'General resume checker'});
    const nav=el('nav',{class:'rf-nav','aria-label':'Role fit navigation'},[
      el('a',{href:'/',text:'AgentJobs'}),gen
    ]);
    add(nav, heading);
    if (!role) {
      add(el('p',{class:'rf-message',text:'This listing is no longer in the current catalogue, or the role link is invalid. No resume was processed.'}),el('p',{},[el('a',{href:'/jobs/',text:'Browse current listings'})]));
      return;
    }
    const roleTitle=clean(role.title)||'Role';
    const company=clean(role.company);
    const source=safeSource(role.sourceUrl)||safeSource(role.applyUrl);
    const rolePath='/jobs/'+encodeURIComponent(role.id);
    const info=el('section',{class:'rf-role','aria-label':'Selected role'},[
      el('p',{class:'rf-kicker',text:'SELECTED ROLE'}),
      el('h2',{text:roleTitle}),
      el('p',{class:'rf-meta',text:[company,clean(role.location),clean(role.workMode)].filter(Boolean).join(' · ')}),
      ...(/^\d{4}-\d{2}-\d{2}$/.test(clean(role.verifiedAt))?[el('p',{class:'rf-verified',text:'Listing checked '+role.verifiedAt})]:[]),
      el('div',{class:'rf-links'},[
        el('a',{href:rolePath,text:'Role details'}),
        ...(source?[el('a',{href:source,target:'_blank',rel:'noopener noreferrer',text:'Original listing','aria-label':'Original listing (opens in new tab)'})]:[])
      ])
    ]);
    add(info);
    if (!terms.length) {
      add(el('section',{class:'rf-sparse'},[
        el('h2',{text:'Not enough role-specific information'}),
        el('p',{text:'This listing has no usable tags or clearly role-specific technical terms in the available text. We cannot provide a meaningful comparison. Read the original listing, or try the general checker.'}),
        el('div',{class:'rf-links'},[...(source?[el('a',{href:source,target:'_blank',rel:'noopener noreferrer',text:'Read the original listing','aria-label':'Read the original listing (opens in new tab)'})]:[]),el('a',{href:'/resume-checker',text:'Open general resume checker'})])
      ]));
      return;
    }
    const form=el('form',{id:'rf-form',novalidate:''});
    const intro=el('p',{class:'rf-note',text:'Compare against '+terms.length+' exact terms from this listing. Matching is case-insensitive and literal. It does not infer proficiency, hiring likelihood, an ATS score, or a complete list of job requirements.'});
    const consent=el('input',{type:'checkbox',id:'rf-consent'});
    const consentLabel=el('label',{for:'rf-consent',class:'rf-consent'},[consent,el('span',{text:'I consent to paste resume text for this local check. It stays in this browser tab; nothing is uploaded or saved by this feature.'})]);
    const textarea=el('textarea',{id:'rf-resume',rows:'8',maxlength:'50000',autocomplete:'off',spellcheck:'false',placeholder:'Paste your resume text after checking the consent box.',disabled:'','aria-describedby':'rf-privacy'});
    const privacy=el('p',{id:'rf-privacy',class:'rf-hint',text:'Remove details you do not want to share with your screen or clipboard. We do not store the pasted text; clearing, revoking consent, or leaving this page removes it from this feature.'});
    const label=el('label',{for:'rf-resume',class:'rf-label',text:'Resume text'});
    const submit=el('button',{type:'submit',class:'rf-primary',text:'Compare terms',disabled:''});
    const reset=el('button',{type:'button',class:'rf-secondary',text:'Clear resume',disabled:''});
    const status=el('p',{id:'rf-status',class:'rf-status',role:'status','aria-live':'polite'});
    form.append(consentLabel,label,textarea,privacy,el('div',{class:'rf-controls'},[submit,reset]),status);
    const result=el('section',{id:'rf-results',class:'rf-results','aria-labelledby':'rf-results-title',tabindex:'-1',hidden:true});
    const h=el('h2',{id:'rf-results-title',text:'What your resume mentions'});
    const count=el('p',{class:'rf-summary'});
    const help=el('p',{class:'rf-note',text:'A missing term is not a missing skill. If a term reflects work you have done, add a truthful example with your contribution and outcome. Otherwise, leave it out.'});
    const list=el('ul',{class:'rf-terms'});
    result.append(h,count,help,list);
    const preview=el('details',{class:'rf-source'});
    const previewList=el('ul',{class:'rf-preview'});
    for(const t of terms) previewList.append(el('li',{},[
      el('strong',{text:t.term}),el('span',{class:'rf-source-type',text:t.source}),
      el('p',{text:t.evidence})
    ]));
    preview.append(el('summary',{text:'See all '+terms.length+' terms and their listing evidence'}),previewList);
    add(intro,form,result,preview);
    // Block form transmission even with Enter or scripted submission.
    function hideResult() {result.hidden=true;list.replaceChildren();count.textContent='';}
    function clear(revoke=false) {
      textarea.value='';hideResult();status.textContent='';
      if(revoke) consent.checked=false;
      update();
    }
    function update() {
      textarea.disabled=!consent.checked;
      submit.disabled=!consent.checked||textarea.value.trim().length<30;
      reset.disabled=!textarea.value;
    }
    consent.addEventListener('change',()=>{if(!consent.checked)clear(true);else {status.textContent='Local comparison enabled.';update();textarea.focus();}});
    textarea.addEventListener('input',()=>{hideResult();status.textContent='';update();});
    reset.addEventListener('click',()=>{clear();status.textContent='Resume cleared.';textarea.focus();});
    form.addEventListener('submit',e=>{
      e.preventDefault();
      if(!consent.checked||textarea.value.trim().length<30){status.textContent='Consent and at least 30 characters of resume text are needed.';return;}
      const rows=checkResume(terms,textarea.value);
      list.replaceChildren(...rows.map(({term,source,evidence,mentioned})=>
        el('li',{class:'rf-row'},[
          el('div',{class:'rf-termline'},[el('strong',{text:term}),el('span',{class:mentioned?'rf-badge rf-mentioned':'rf-badge rf-unmentioned',text:mentioned?'Mentioned':'Not mentioned'})]),
          el('p',{class:'rf-source-type',text:source}),el('p',{class:'rf-evidence',text:evidence})
        ])
      ));
      count.textContent=rows.filter(x=>x.mentioned).length+' mentioned · '+rows.filter(x=>!x.mentioned).length+' not mentioned · '+rows.length+' listing terms checked';
      result.hidden=false;status.textContent='Comparison complete. '+count.textContent;result.focus();
    });
    if(doc.defaultView) {
      doc.defaultView.addEventListener('pagehide',()=>clear(true));
      doc.defaultView.addEventListener('pageshow',e=>{if(e.persisted)clear(true);});
    }
    // Clear any browser-restored form values every initial mount.
    clear(true);
  }
  async function init(doc, win) {
    const mount=doc.getElementById('role-fit');
    if(!mount||!new URLSearchParams(win.location.search).has('role'))return;
    const params=new URLSearchParams(win.location.search), id=roleId(params);
    const generic=doc.getElementById('resume-generic');
    if(generic) generic.hidden=true;
    mount.hidden=false;
    mount.setAttribute('aria-busy','true');
    mount.textContent='Loading role details…';
    try {
      if (!id) {mount.replaceChildren();build(doc,mount,null,[]);return;}
      // The only network request. Public catalogue, before resume input is rendered.
      const response=await win.fetch('/data/jobs.json',{credentials:'omit',referrerPolicy:'no-referrer'});
      if (!response.ok) throw new Error('catalogue unavailable');
      const data=await response.json();
      const jobs=Array.isArray(data)?data:data.jobs;
      if (!Array.isArray(jobs)) throw new Error('malformed catalogue');
      const role=jobs.find(r=>r && r.id===id);
      mount.replaceChildren();build(doc,mount,role,deriveTerms(role));
    } catch (_) {
      mount.replaceChildren();
      const h=doc.createElement('h1');h.textContent='Role comparison unavailable';
      const p=doc.createElement('p');p.textContent='The public catalogue could not be loaded. No resume was processed. Try again later or use the general resume checker.';
      const a=doc.createElement('a');a.href='/resume-checker';a.textContent='Open general resume checker';
      mount.append(h,p,a);
    } finally {mount.removeAttribute('aria-busy');}
  }
  const api={literal,safeSource,deriveTerms,checkResume,roleId,usefulSentences,hasTerms:role=>deriveTerms(role).length>0};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(root && root.document) {
    // Public listing-only eligibility helper for the modal; no resume state exposed.
    root.AgentJobsRoleFit=Object.freeze({hasTerms:api.hasTerms});
    if(root.document.readyState==='loading') root.document.addEventListener('DOMContentLoaded',()=>init(root.document,root));
    else init(root.document,root);
  }
})(typeof window!=='undefined'?window:null);
