import {markets,otherNames,groupBoard} from './atlas-core.mjs';
import {rings} from './atlas-geometry.mjs';
const deg=Math.PI/180, format=n=>new Intl.NumberFormat('en-US').format(n);
const bound=(v,a,b)=>Math.max(a,Math.min(b,v)), wrap=v=>(v+540)%360-180;
const sphereLines=[];
for(let lon=-180;lon<180;lon+=30){
 const line=[];for(let lat=-90;lat<=90;lat+=3)line.push([lon,lat]);sphereLines.push(line);
}
for(let lat=-60;lat<=60;lat+=30){
 const line=[];for(let lon=-180;lon<=180;lon+=3)line.push([lon,lat]);sphereLines.push(line);
}
const shape=rings.map(r=>r.map(([lon,lat])=>[lon*deg,lat*deg]));
const grids=sphereLines.map(r=>r.map(([lon,lat])=>[lon*deg,lat*deg]));
function el(tag,cls,text){
 const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;
}
function roleHref(id,base){
 return /^[a-z0-9][a-z0-9._-]*$/i.test(id)?base+encodeURIComponent(id):null;
}
function safeHttp(raw){
 try{const u=new URL(raw);return ['http:','https:'].includes(u.protocol)?u.href:null}catch{return null}
}
export function mountAtlas(root,{source=root.dataset.atlasSource||'/data/jobs.json',roleBase=root.dataset.roleBase||'/jobs/',payload=null,loadBoard=null}={}){
 if(root.dataset.atlasMounted)return;root.dataset.atlasMounted='true';
 root.classList.add('aj-atlas');
 root.setAttribute('aria-labelledby','aj-atlas-title');
 // Static markup only; all data-derived text uses textContent.
 root.innerHTML=`<div class="aj-atlas-wrap">
   <div class="aj-atlas-heading"><h2 id="aj-atlas-title">The hiring atlas</h2><p>Trace the opportunities on our board, market by market. Drag the globe or select a place to find verified listings.</p></div>
   <p class="aj-atlas-status" aria-live="polite" role="status">Loading the live AgentJobs dataset…</p>
   <div class="aj-atlas-fallback" hidden><p>Atlas data is temporarily unavailable. The job board is still ready to browse.</p><a href="/jobs/">Browse the job board</a> <button type="button" class="aj-atlas-retry">Try again</button></div>
   <div class="aj-atlas-body" hidden>
    <div class="aj-atlas-instrument">
      <div class="aj-atlas-globe-header"><span>Atlas projection</span><span>Listing-provided locations</span></div>
      <div class="aj-atlas-canvasbox"><canvas class="aj-atlas-canvas" aria-hidden="true"></canvas><p class="aj-atlas-tooltip" hidden></p></div>
      <div class="aj-atlas-controls" aria-label="Globe orientation">
        <button type="button" class="aj-atlas-orient" data-direction="-1" aria-label="Turn globe west">←</button>
        <button type="button" class="aj-atlas-orient" data-direction="1" aria-label="Turn globe east">→</button>
        <button type="button" class="aj-atlas-orient" data-direction="north" aria-label="Tilt globe north">↑</button>
        <button type="button" class="aj-atlas-orient" data-direction="south" aria-label="Tilt globe south">↓</button>
        <button type="button" class="aj-atlas-orient aj-atlas-reset">Reset view</button>
      </div>
      <p class="aj-atlas-map-note">Markers are approximate market centers, not office addresses. Marker size reflects mapped listing count.</p>
    </div>
    <div class="aj-atlas-explore">
      <div class="aj-atlas-coverage"><strong class="aj-atlas-mapped"></strong><span class="aj-atlas-coverage-copy"></span></div>
      <div class="aj-atlas-place-field"><label for="aj-atlas-place">Choose a market or work mode</label><select id="aj-atlas-place" class="aj-atlas-place"></select></div>
      <div class="aj-atlas-countries" role="list" aria-label="Top mapped markets"></div>
      <div class="aj-atlas-buckets" aria-label="Listings kept off the globe"></div>
    </div>
   </div>
   <div class="aj-atlas-results" hidden>
     <div class="aj-atlas-results-head"><h3></h3><p aria-live="polite"></p></div>
     <div class="aj-atlas-rows"></div><button type="button" class="aj-atlas-more">Show more roles</button>
   </div>
   <details class="aj-atlas-method" hidden><summary>How the atlas counts locations</summary>
     <p>Each unique job is counted once. We map recognized single-market location labels. Remote listings are kept separate, including geographically restricted remote roles; the original location remains visible. Multi-location and regional listings, and labels we cannot confidently map, stay off the globe. This avoids overstating country counts.</p>
     <p>Geography: Natural Earth 1:110m, public domain. Market markers are approximate, not company headquarters or office positions.</p>
   </details>
 </div>`;
 const find=s=>root.querySelector(s), status=find('.aj-atlas-status'), body=find('.aj-atlas-body'), results=find('.aj-atlas-results'), canvas=find('canvas'), ctx=canvas.getContext('2d'), bbox=find('.aj-atlas-canvasbox'), picker=find('select');
 let board=null,selected=null,limit=6,lon=-55,lat=20,w=0,h=0,raf=0,points=[],pointer=null,dragged=false;
 const tooltip=find('.aj-atlas-tooltip');
 function requestDraw(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()});}
 function projector(centerX,centerY,R){
  const l0=lon*deg,p0=lat*deg,c0=Math.cos(p0),s0=Math.sin(p0);
  return ([l,p])=>{
   const d=l-l0,cp=Math.cos(p),sp=Math.sin(p),cd=Math.cos(d);
   return {x:centerX+R*cp*Math.sin(d),y:centerY-R*(sp*c0-cp*cd*s0),z:sp*s0+cp*cd*c0};
  };
 }
 function strokeLines(lines,project,color,width){
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
  for(const line of lines){
   let prev=null;
   for(const coords of line){
    const p=project(coords);
    if(p.z>=0){
     if(prev&&prev.z>=0)ctx.lineTo(p.x,p.y);
     else if(prev){const t=-prev.z/(p.z-prev.z);ctx.moveTo(prev.x+t*(p.x-prev.x),prev.y+t*(p.y-prev.y));ctx.lineTo(p.x,p.y);}
     else ctx.moveTo(p.x,p.y);
    }else if(prev&&prev.z>=0){
     const t=prev.z/(prev.z-p.z);ctx.lineTo(prev.x+t*(p.x-prev.x),prev.y+t*(p.y-prev.y));
    }
    prev=p;
   }
  }
  ctx.stroke();
 }
 function draw(){
  if(!ctx||!board||!w||!h)return;
  const pixel=Math.min(2,window.devicePixelRatio||1);ctx.setTransform(pixel,0,0,pixel,0,0);
  ctx.clearRect(0,0,w,h);
  const X=w/2,Y=h/2,R=Math.max(1,Math.min(w,h)/2-19),project=projector(X,Y,R);
  ctx.save();ctx.beginPath();ctx.arc(X,Y,R,0,Math.PI*2);ctx.clip();
  // Light sphere/soft relief is canvas-only. No asset calls or continuously spinning animation.
  const gradient=ctx.createRadialGradient(X-R*.35,Y-R*.35,R*.12,X,Y,R*1.12);
  gradient.addColorStop(0,'#fafbf5');gradient.addColorStop(1,'#d6e5de');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h);
  strokeLines(grids,project,'#c1d0c7',.65);
  strokeLines(shape,project,'#6e8c87',.83);
  points=[];
  // Painter order from back-small to front-big; selected marker painted last.
  const all=board.mapped.map(([key,jobs])=>({key,market:markets[key],n:jobs.length})).map(item=>({...item,...project([item.market.lon*deg,item.market.lat*deg])})).filter(item=>item.z>.03);
  all.sort((a,b)=>(a.key===selected)-(b.key===selected)||a.n-b.n);
  const max=board.mapped[0]?.[1].length||1;
  for(const item of all){
   const radius=3.7+Math.sqrt(item.n/max)*12;const active=item.key===selected;
   item.radius=radius;
   ctx.beginPath();ctx.arc(item.x,item.y,radius+3,0,Math.PI*2);
   ctx.fillStyle=active?'#a0d8c5':'#c4dfcb';ctx.globalAlpha=.9;ctx.fill();ctx.globalAlpha=1;
   ctx.beginPath();ctx.arc(item.x,item.y,radius,0,Math.PI*2);ctx.fillStyle=active?'#09575b':'#1d7f88';ctx.fill();ctx.lineWidth=1.3;ctx.strokeStyle='#fbfcf7';ctx.stroke();
   if(active){ctx.beginPath();ctx.arc(item.x,item.y,radius+6,0,Math.PI*2);ctx.strokeStyle='#09575b';ctx.lineWidth=1.2;ctx.stroke();}
   points.push(item);
  }
  ctx.restore();
  ctx.beginPath();ctx.arc(X,Y,R,0,Math.PI*2);ctx.lineWidth=1;ctx.strokeStyle='#8aa59e';ctx.stroke();
  ctx.beginPath();ctx.arc(X,Y,R+8,Math.PI*.83,Math.PI*1.47);ctx.strokeStyle='#829e95';ctx.lineWidth=.8;ctx.stroke();
  // North/south ticks subtly signal a geographic instrument, rather than an animated hero graphic.
  ctx.strokeStyle='#526f66';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(X,Y-R-11);ctx.lineTo(X,Y-R-5);ctx.moveTo(X,Y+R+5);ctx.lineTo(X,Y+R+11);ctx.stroke();
 }
 function resize(){
  const rect=bbox.getBoundingClientRect();if(!rect.width||!rect.height)return;
  w=rect.width;h=rect.height;const pixel=Math.min(2,window.devicePixelRatio||1);canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel);requestDraw();
 }
 const observer=new ResizeObserver(resize);observer.observe(bbox);
 function reset(){lon=-55;lat=20;requestDraw()}
 function hit(event){const rect=canvas.getBoundingClientRect(),x=event.clientX-rect.left,y=event.clientY-rect.top;return [...points].reverse().find(p=>Math.hypot(x-p.x,y-p.y)<=Math.max(p.radius+5,12))}
 function hideTooltip(){tooltip.hidden=true}
 function showTooltip(event){const found=hit(event);if(!found){hideTooltip();canvas.style.cursor='grab';return}canvas.style.cursor='pointer';tooltip.textContent=found.market.name+' ('+format(found.n)+' roles)';tooltip.hidden=false;tooltip.style.left=bound(found.x+15,8,w-145)+'px';tooltip.style.top=bound(found.y-27,8,h-45)+'px'}
 canvas.addEventListener('pointerdown',event=>{if(event.button!==0)return;pointer={x:event.clientX,y:event.clientY,lon,lat,id:event.pointerId};dragged=false;canvas.setPointerCapture(event.pointerId);hideTooltip()});
 canvas.addEventListener('pointermove',event=>{
  if(!pointer){if(event.pointerType==='mouse')showTooltip(event);return}
  const dx=event.clientX-pointer.x,dy=event.clientY-pointer.y;
  if(Math.abs(dx)+Math.abs(dy)>8)dragged=true;
  if(dragged){lon=wrap(pointer.lon-dx*.7);lat=bound(pointer.lat+dy*.45,-75,75);requestDraw()}
 });
 canvas.addEventListener('pointerup',event=>{if(!pointer)return;if(!dragged){const p=hit(event);if(p)select(p.key,false)}pointer=null;hideTooltip();canvas.style.cursor='grab'});
 canvas.addEventListener('pointercancel',()=>{pointer=null;hideTooltip()});
 canvas.addEventListener('pointerleave',hideTooltip);
 root.querySelectorAll('[data-direction]').forEach(button=>button.addEventListener('click',()=>{
  const d=button.dataset.direction;if(d==='north'||d==='south')lat=bound(lat+(d==='north'?20:-20),-75,75);else lon=wrap(lon+Number(d)*45);requestDraw()
 }));
 find('.aj-atlas-reset').addEventListener('click',reset);
 picker.addEventListener('change',()=>select(picker.value,true));
 function makeSelect(){
  picker.replaceChildren();
  const placeGroup=el('optgroup');placeGroup.label='Mapped markets';
  for(const [key,jobs] of board.mapped){const o=el('option','',markets[key].name+' ('+format(jobs.length)+')');o.value=key;placeGroup.append(o)}
  picker.append(placeGroup);
  const otherGroup=el('optgroup');otherGroup.label='Kept off the globe';
  for(const [key,name] of Object.entries(otherNames)){const o=el('option','',name+' ('+format(board.groups.get(key).length)+')');o.value=key;otherGroup.append(o)}
  picker.append(otherGroup);
 }
 function makeButtons(){
  const cc=find('.aj-atlas-countries'),bb=find('.aj-atlas-buckets');cc.replaceChildren();bb.replaceChildren();
  for(const [k,jobs] of board.mapped.slice(0,6)){
   const holder=el('div','aj-atlas-country-item');holder.setAttribute('role','listitem');
   const button=el('button','aj-atlas-country');button.type='button';button.dataset.market=k;
   const name=el('span','',markets[k].name),count=el('strong','',format(jobs.length));
   button.append(name,count);button.addEventListener('click',()=>select(k,true));holder.append(button);cc.append(holder);
  }
  for(const [k,name] of Object.entries(otherNames)){
   const button=el('button','aj-atlas-bucket');button.type='button';button.dataset.market=k;
   button.append(el('span','',name),el('strong','',format(board.groups.get(k).length)));
   button.addEventListener('click',()=>select(k,false));bb.append(button);
  }
 }
 function renderRows(){
  if(!board||!selected)return;
  const jobs=board.groups.get(selected)||[],title=markets[selected]?.name||otherNames[selected];
  find('.aj-atlas-results-head h3').textContent=title;
  const sorted=[...jobs].sort((a,b)=>String(b.verifiedAt||'').localeCompare(String(a.verifiedAt||''))||String(a.title||'').localeCompare(String(b.title||'')));
  find('.aj-atlas-results-head p').textContent=format(jobs.length)+' listed roles'+(jobs.length?'; showing '+format(Math.min(limit,jobs.length)):'');
  const rows=find('.aj-atlas-rows');rows.replaceChildren();
  if(!jobs.length){rows.append(el('p','aj-atlas-no-results','No current listings in this group.'));find('.aj-atlas-more').hidden=true;return}
  for(const job of sorted.slice(0,limit)){
   const row=el('article','aj-atlas-role'),copy=el('div','aj-atlas-role-copy'),heading=el('h4','',job.title||'Untitled role'),meta=el('p','',[job.company?'At '+job.company:null,job.location?'in '+job.location:null,job.workMode?'('+job.workMode.replace(/^Onsite$/,'On-site')+')':null].filter(Boolean).join(' '));
   copy.append(heading,meta);row.append(copy);
   const href=roleHref(job.id,roleBase)||safeHttp(job.applyUrl),link=href?el('a','aj-atlas-role-link','View role'):el('span','aj-atlas-role-link','No link');
   if(href){link.href=href;link.setAttribute('aria-label','View '+(job.title||'role')+' at '+(job.company||'company'))}
   row.append(link);rows.append(row);
  }
  const more=find('.aj-atlas-more');more.hidden=limit>=jobs.length;
  more.textContent='Show '+Math.min(6,jobs.length-limit)+' more roles';
 }
 function select(k,recenter){
  if(!board?.groups.has(k))return;
  selected=k;limit=6;picker.value=k;
  root.querySelectorAll('[data-market]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.market===k)));
  if(recenter&&markets[k]){lon=markets[k].lon;lat=bound(markets[k].lat,-65,65)}
  renderRows();requestDraw();
 }
 find('.aj-atlas-more').addEventListener('click',()=>{limit+=6;renderRows()});
 async function load(){
  status.textContent='Loading the live AgentJobs dataset…';find('.aj-atlas-fallback').hidden=true;body.hidden=true;results.hidden=true;find('.aj-atlas-method').hidden=true;
  try{
   let incoming=payload;
   if(!incoming&&typeof loadBoard==='function'){incoming=await loadBoard()}
   if(!incoming){const response=await fetch(source,{cache:'no-cache',credentials:'same-origin'});if(!response.ok)throw new Error('HTTP '+response.status);incoming=await response.json()}
   board=groupBoard(incoming);let n=board.uniqueCount;
   status.textContent=format(n)+' unique listings in the board.'+(board.date?' Dataset '+board.date+'.':'');
   find('.aj-atlas-mapped').textContent=format(board.mappedCount)+' / '+format(n);
   find('.aj-atlas-coverage-copy').textContent='Mapped single-market roles across '+format(board.mapped.length)+' markets';
   makeSelect();makeButtons();body.hidden=false;results.hidden=false;find('.aj-atlas-method').hidden=false;
   select(board.mapped[0]?.[0]||'remote',true);resize();
  }catch(e){status.textContent='The atlas could not load its dataset.';find('.aj-atlas-fallback').hidden=false;console.warn('AgentJobs atlas:',e)}
 }
 find('.aj-atlas-retry').addEventListener('click',load);
 let lazyObserver=null;
 if(typeof IntersectionObserver==='function'&&!payload){lazyObserver=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){lazyObserver.disconnect();load()}},{rootMargin:'300px'});lazyObserver.observe(root)}else load();
 return {destroy(){observer.disconnect();lazyObserver?.disconnect();cancelAnimationFrame(raf);root.replaceChildren();delete root.dataset.atlasMounted},getState:()=>({selected,board,lon,lat})};
}
document.querySelectorAll('[data-agentjobs-atlas]').forEach(root=>mountAtlas(root));
