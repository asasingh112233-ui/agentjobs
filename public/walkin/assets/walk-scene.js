import * as THREE from './three.module.min.js';

const DATA = {"stats": {"roles": "2,866", "companies": "85", "asOf": "24 Dec 2026"}, "bays": [{"name": "Agent systems", "count": 138, "href": "https://agent-jobs.pages.dev/jobs/agent-systems/"}, {"name": "MCP · Model Context Protocol", "count": 9, "href": "https://agent-jobs.pages.dev/jobs/mcp-engineer/"}, {"name": "Evals & observability", "count": 65, "href": "https://agent-jobs.pages.dev/jobs/evals/"}, {"name": "Platform & infrastructure", "count": 426, "href": "https://agent-jobs.pages.dev/jobs/infrastructure/"}, {"name": "Remote", "count": 612, "href": "https://agent-jobs.pages.dev/jobs/remote/"}], "roles": [{"id": "dropbox-8469714", "title": "Staff Infrastructure Software Engineer, Tigris Agent Cloud", "company": "Dropbox", "place": "Remote - US: All locations"}, {"id": "perplexity-f3814af2-55a3-49a5-b0cb-67199a2a45fb", "title": "Member of Technical Staff (Software Engineer, Enterprise Agent Evals & Efficiency)", "company": "Perplexity", "place": "San Francisco"}, {"id": "mistral-research-engineer-code-agents-infra", "title": "Research Engineer, Code Agents Infra", "company": "Mistral AI", "place": "Palo Alto, CA"}, {"id": "ramp-research-engineer-agentic-systems", "title": "Research Engineer, Agentic Systems", "company": "Ramp", "place": "Remote (US)"}, {"id": "firecrawl-research-engineer-evals", "title": "Research Engineer - Evals", "company": "Firecrawl", "place": "San Francisco, CA / Toronto, ON"}, {"id": "anthropic-staff-research-engineer-multi-agent-scaling", "title": "Staff Research Engineer, Multi-Agent Scaling", "company": "Anthropic", "place": "San Francisco, CA / New York City, NY / Seattle, WA"}]};
const FAILP = new URLSearchParams(location.search).get('fail');

const RM = window.matchMedia('(prefers-reduced-motion: reduce)');
const SMALLQ = '(max-width: 819px),(orientation: portrait) and (max-width: 1100px),(orientation: landscape) and (max-height: 500px)';
const isSmall = () => window.matchMedia(SMALLQ).matches;

/* geometry constants */
const R = 18, RIN = 12.2, H = 6.2;
const TH0 = 2.1, ARC = 4.2;
const BAY_TH  = [1.78, 1.13, 0.48, -0.17, -0.82];
const CARD_TH = [1.45, 0.80, 0.15, -0.50, -1.15, -1.55];
const GATE_TH = 2.35, BILL_TH = -2.5;

/* camera timing per stop (fraction of the walk) */
const tOf = th => (TH0 - th) / ARC;
const BAY_T = BAY_TH.map(tOf);
const CARD_T = CARD_TH.map(tOf);

const STOPS = [
  {t0:0,    t1:0.056, kicker:'AGENTJOBS · WALK-IN PREVIEW', title:'The AI agent career hub', sub: DATA.stats.roles+' verified open roles · '+DATA.stats.companies+' companies · free, no signup', links:[['Browse all roles','https://agent-jobs.pages.dev/jobs/','primary']]},
  {t0:0.056,t1:0.185, kicker:'PATH 01 · THE OUTER WALL', title:DATA.bays[0].name, sub:DATA.bays[0].count+' verified roles', links:[['See '+DATA.bays[0].count+' roles',DATA.bays[0].href,'primary']]},
  {t0:0.185,t1:0.315, kicker:'PATH 02 · THE OUTER WALL', title:DATA.bays[1].name, sub:DATA.bays[1].count+' verified roles', links:[['See '+DATA.bays[1].count+' roles',DATA.bays[1].href,'primary']]},
  {t0:0.315,t1:0.445, kicker:'PATH 03 · THE OUTER WALL', title:DATA.bays[2].name, sub:DATA.bays[2].count+' verified roles', links:[['See '+DATA.bays[2].count+' roles',DATA.bays[2].href,'primary']]},
  {t0:0.445,t1:0.615, kicker:'PATH 04 · THE OUTER WALL', title:DATA.bays[3].name, sub:DATA.bays[3].count+' verified roles', links:[['See '+DATA.bays[3].count+' roles',DATA.bays[3].href,'primary']]},
  {t0:0.615,t1:0.745, kicker:'PATH 05 · THE OUTER WALL', title:DATA.bays[4].name, sub:DATA.bays[4].count+' verified roles', links:[['See '+DATA.bays[4].count+' roles',DATA.bays[4].href,'primary']]},
  {t0:0.745,t1:0.845, kicker:'THE JOB FLOOR', title:'This week, verified', sub:'Real roles from the live boards. Every placard opens the original listing.', links:[['All '+DATA.stats.roles+' roles','https://agent-jobs.pages.dev/jobs/','primary']]},
  {t0:0.845,t1:1.02,  kicker:'READY TO BUILD AGENTS?', title:'No login. No fees.', sub:'Free forever, re-verified daily against the original postings.', links:[['Browse all roles','https://agent-jobs.pages.dev/jobs/','primary'],['Remote only','https://agent-jobs.pages.dev/jobs/remote/','ghost']]}
];

/* ---------- renderer / scene ---------- */
const canvas = document.getElementById('scene');
let renderer;
const glProbe = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
/* Progressive enhancement: the default page is the complete CSS/HTML fallback.
   goFlat only guarantees we are back on it (failback); activate() is the ONLY
   switch to the 3D walk and runs after a positively verified rendered frame. */
const goFlat = () => { document.body.classList.remove('scene-ok'); };
if (FAILP === 'js') goFlat(); /* stay on the default CSS/HTML page */
else if (FAILP === 'webgl') goFlat();
else if (!glProbe) goFlat();
else try {
  renderer = new THREE.WebGLRenderer({canvas, antialias:true});
} catch (e) {
  goFlat();
}
if (FAILP === 'throw') throw new Error('walkin: simulated mid-boot crash');
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); renderer = null; goFlat(); });
let scene, camera;
const redraws = [];
const pickables = [];
if (renderer) {
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0d12);
  scene.fog = new THREE.Fog(0x0b0d12, 10, 44);
  camera = new THREE.PerspectiveCamera(56, 1, 0.05, 100);

  const gradCanvas = (w, h, stops, radial) => {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d');
    let g;
    if (radial) { g = ctx.createRadialGradient(w/2, h*0.55, w*0.1, w/2, h*0.55, w*0.75); }
    else { g = ctx.createLinearGradient(0, 0, 0, h); }
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    return cv;
  };
  const texFrom = (cv) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };

  /* walls */
  const outerTex = texFrom(gradCanvas(4, 256, [[0,'#0d1015'],[0.2,'#141821'],[0.55,'#12151d'],[0.85,'#0e1117'],[1,'#0a0c11']]));
  const outer = new THREE.Mesh(new THREE.CylinderGeometry(R, R, H, 160, 1, true), new THREE.MeshBasicMaterial({map:outerTex, side:THREE.BackSide}));
  outer.position.y = H/2; scene.add(outer);
  const innerTex = texFrom(gradCanvas(4, 256, [[0,'#0c0f14'],[0.3,'#131720'],[0.8,'#11141c'],[1,'#0a0c11']]));
  const inner = new THREE.Mesh(new THREE.CylinderGeometry(RIN, RIN, H, 120, 1, true), new THREE.MeshBasicMaterial({map:innerTex, side:THREE.FrontSide}));
  inner.position.y = H/2; scene.add(inner);
  const floorTex = texFrom(gradCanvas(1024, 1024, [[0,'#12151b'],[0.55,'#0e1117'],[1,'#0a0d12']], true));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(R, 160), new THREE.MeshBasicMaterial({map:floorTex}));
  floor.rotation.x = -Math.PI/2; scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.CircleGeometry(R, 160), new THREE.MeshBasicMaterial({color:0x101319, side:THREE.BackSide}));
  ceil.rotation.x = Math.PI/2; ceil.position.y = H; scene.add(ceil);

  /* panel factory */
  const letterSpace = (ctx, v) => { try { ctx.letterSpacing = v; } catch (e) {} };
  const wrap = (ctx, text, maxW, maxLines) => {
    const words = text.split(' '); const lines = []; let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else { cur = t; }
      if (lines.length === maxLines) { lines[maxLines-1] = lines[maxLines-1] + '…'; return lines; }
    }
    lines.push(cur); return lines;
  };

  const glowTex = (rgb) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512;
    const ctx = cv.getContext('2d');
    const g = ctx.createRadialGradient(128, 200, 10, 128, 200, 200);
    g.addColorStop(0, 'rgba('+rgb+',0.5)'); g.addColorStop(0.5, 'rgba('+rgb+',0.14)'); g.addColorStop(1, 'rgba('+rgb+',0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 512);
    return texFrom(cv);
  };
  const bayGlow = glowTex('63,185,126');
  const cardGlow = glowTex('237,236,232');

  const makeGlow = (tex, w, h, yOff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map:tex, transparent:true, depthWrite:false}));
    m.position.y = yOff; return m;
  };

  const accent = '#3fb97e', ink = '#edece8', dim = 'rgba(237,236,232,.62)';

  /* career path bays (outer wall) */
  DATA.bays.forEach((bay, i) => {
    const group = new THREE.Group();
    group.position.set((R-0.04)*Math.cos(BAY_TH[i]), 2.05, (R-0.04)*Math.sin(BAY_TH[i]));
    group.lookAt(0, 2.05, 0);
    const glow = makeGlow(bayGlow, 4.8, 3.1, 0.15); glow.position.z = -0.06; group.add(glow);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 632;
    const draw = () => {
      const ctx = cv.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 632);
      g.addColorStop(0, '#11151c'); g.addColorStop(1, '#0c1016');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 632);
      ctx.strokeStyle = 'rgba(63,185,126,.5)'; ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, 1008, 616);
      ctx.strokeStyle = 'rgba(237,236,232,.12)'; ctx.lineWidth = 1;
      ctx.strokeRect(22, 22, 980, 588);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = accent; letterSpace(ctx, '8px');
      ctx.font = '500 30px "IBM Plex Sans", sans-serif';
      ctx.fillText(('PATH 0' + (i+1) + ' · AGENTJOBS').toUpperCase(), 52, 108);
      letterSpace(ctx, '0px');
      ctx.fillStyle = ink;
      const parts = bay.name.split(' · ');
      let size = 104; ctx.font = '600 ' + size + 'px "Newsreader", Georgia, serif';
      let lines = wrap(ctx, parts[0], 880, 2);
      while (lines.some(l => ctx.measureText(l).width > 880) && size > 40) {
        size -= 8; ctx.font = '600 ' + size + 'px "Newsreader", Georgia, serif';
        lines = wrap(ctx, parts[0], 900, 2);
      }
      let ty = lines.length === 1 ? 250 : 205;
      for (const ln of lines) { ctx.fillText(ln, 52, ty); ty += Math.round(size * 1.1); }
      if (parts[1]) { const sz2 = lines.length === 1 ? 56 : 44; ctx.font = '500 ' + sz2 + 'px "Newsreader", Georgia, serif'; ctx.fillStyle = dim; ctx.fillText(parts[1], 52, ty + 20); }
      ctx.fillStyle = dim; ctx.font = '400 42px "IBM Plex Sans", sans-serif';
      ctx.fillText(bay.count + ' verified roles', 52, 470);
      ctx.fillStyle = accent; ctx.font = '500 32px "IBM Plex Sans", sans-serif';
      ctx.fillText('TAP TO OPEN →', 52, 560);
    };
    draw();
    const tex = texFrom(cv); redraws.push(() => { draw(); tex.needsUpdate = true; });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.1), new THREE.MeshBasicMaterial({map:tex}));
    panel.position.z = 0.06; panel.userData = {href: bay.href, kind: 'bay'};
    group.add(panel); pickables.push(panel);
    scene.add(group);
  });

  /* job floor placards (inner pillar) */
  DATA.roles.forEach((role, i) => {
    const group = new THREE.Group();
    group.position.set((RIN+0.04)*Math.cos(CARD_TH[i]), 2.0, (RIN+0.04)*Math.sin(CARD_TH[i]));
    group.lookAt(group.position.x*2, 2.0, group.position.z*2);
    const glow = makeGlow(cardGlow, 3.0, 2.2, 0.1); glow.position.z = -0.06; group.add(glow);
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 640;
    const draw = () => {
      const ctx = cv.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 640);
      g.addColorStop(0, '#12161e'); g.addColorStop(1, '#0d1017');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1024, 640);
      ctx.strokeStyle = 'rgba(237,236,232,.18)'; ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, 1012, 628);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = accent; letterSpace(ctx, '6px');
      ctx.font = '500 30px "IBM Plex Sans", sans-serif';
      ctx.fillText(role.company.toUpperCase(), 48, 96);
      letterSpace(ctx, '0px');
      ctx.fillStyle = ink;
      let tsize = 58, lh = 74;
      ctx.font = '500 ' + tsize + 'px "Newsreader", Georgia, serif';
      let lines = wrap(ctx, role.title, 880, 3);
      while (lines.some(l => ctx.measureText(l).width > 880) && tsize > 34) {
        tsize -= 4; lh = Math.round(tsize * 1.28);
        ctx.font = '500 ' + tsize + 'px "Newsreader", Georgia, serif';
        lines = wrap(ctx, role.title, 920, 3);
      }
      let y = 210;
      const lh2 = lh;
      for (const ln of lines) { ctx.fillText(ln, 48, y); y += lh2; }
      ctx.fillStyle = dim; ctx.font = '400 30px "IBM Plex Sans", sans-serif';
      ctx.fillText(role.place, 48, 500);
      ctx.fillStyle = accent; ctx.font = '500 32px "IBM Plex Sans", sans-serif';
      ctx.fillText('VIEW ROLE →', 48, 572);
    };
    draw();
    const tex = texFrom(cv); redraws.push(() => { draw(); tex.needsUpdate = true; });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 1.25), new THREE.MeshBasicMaterial({map:tex}));
    panel.position.z = 0.06; panel.userData = {href: 'https://agent-jobs.pages.dev/jobs/' + role.id, kind: 'card'};
    group.add(panel); pickables.push(panel);
    scene.add(group);
  });

  /* entrance gate */
  {
    const pyMat = new THREE.MeshBasicMaterial({color: 0x171b22});
    const stripMat = new THREE.MeshBasicMaterial({color: 0x3fb97e});
    [13.8, 16.4].forEach((rr) => {
      const py = new THREE.Mesh(new THREE.BoxGeometry(0.6, 5.4, 0.6), pyMat);
      py.position.set(rr*Math.cos(GATE_TH), 2.7, rr*Math.sin(GATE_TH));
      scene.add(py);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.62, 5.4, 0.08), stripMat);
      strip.position.set(rr*Math.cos(GATE_TH), 2.7, rr*Math.sin(GATE_TH));
      strip.rotation.y = -GATE_TH + Math.PI/2;
      scene.add(strip);
    });
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.5, 0.6), pyMat);
    beam.position.set(15.1*Math.cos(GATE_TH), 5.6, 15.1*Math.sin(GATE_TH));
    beam.rotation.y = -GATE_TH;
    scene.add(beam);
  }

  /* end billboard */
  {
    const endTh = TH0 - ARC;
    const pos = new THREE.Vector3((RCAMF()+0.4)*Math.cos(BILL_TH), 2.5, (RCAMF()+0.4)*Math.sin(BILL_TH));
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1024;
    const draw = () => {
      const ctx = cv.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, 1024);
      g.addColorStop(0, '#10141b'); g.addColorStop(1, '#0b0e14');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 2048, 1024);
      ctx.strokeStyle = 'rgba(63,185,126,.5)'; ctx.lineWidth = 5;
      ctx.strokeRect(12, 12, 2024, 1000);
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = accent; letterSpace(ctx, '14px');
      ctx.font = '500 46px "IBM Plex Sans", sans-serif';
      ctx.fillText('THE AI AGENT CAREER HUB', 1024, 220);
      letterSpace(ctx, '0px');
      ctx.fillStyle = ink;
      let bs = 210;
      const bl = [DATA.stats.roles + ' roles.', 'No login. No fees.'];
      ctx.font = '600 ' + bs + 'px "Newsreader", Georgia, serif';
      while (bl.some(l => ctx.measureText(l).width > 1560) && bs > 110) {
        bs -= 12; ctx.font = '600 ' + bs + 'px "Newsreader", Georgia, serif';
      }
      const y1 = 500, y2 = y1 + Math.round(bs * 1.14);
      ctx.fillText(bl[0], 1024, y1);
      ctx.fillText(bl[1], 1024, y2);
      ctx.fillStyle = accent; ctx.font = '500 54px "IBM Plex Sans", sans-serif';
      ctx.fillText('agent-jobs.pages.dev', 1024, 900);
    };
    draw();
    const tex = texFrom(cv); redraws.push(() => { draw(); tex.needsUpdate = true; });
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(8, 4), new THREE.MeshBasicMaterial({map:tex}));
    panel.position.copy(pos);
    const camEnd = new THREE.Vector3(RCAMF()*Math.cos(endTh), 2.5, RCAMF()*Math.sin(endTh));
    panel.lookAt(camEnd);
    const glow = makeGlow(bayGlow, 11, 6, 0);
    glow.position.copy(pos).add(camEnd.clone().sub(pos).normalize().multiplyScalar(-0.2));
    glow.lookAt(camEnd);
    scene.add(panel); scene.add(glow);
  }
}

function RCAMF(){ return isSmall() ? 15.8 : 15.1; }
function BASE_YAW(){ return isSmall() ? -0.42 : -0.30; }

/* ---------- camera pose ---------- */
const gauss = (x, c, s) => Math.exp(-Math.pow((x-c)/s, 2));
const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t*t*(3-2*t); };

function pose(p, introE) {
  const th = TH0 + (1-introE)*0.16 - p*ARC;
  const rc = RCAMF() - (1-introE)*0.35;
  let yaw = BASE_YAW(), pitch = -0.10;
  BAY_T.forEach((t) => { const w = gauss(p, t, 0.045); yaw += 0.55*w; pitch += 0.05*w; });
  CARD_T.forEach((t) => { yaw += -0.45*gauss(p, t, 0.035); });
  if (p > 0.9) {
    const k = smooth((p-0.9)/0.1);
    yaw = yaw*(1-k) + (-0.02)*k;
    pitch = pitch*(1-k) + 0.02*k;
  }
  const px = rc*Math.cos(th), py = 1.92, pz = rc*Math.sin(th);
  const tx = Math.sin(th), tz = -Math.cos(th);
  const nx = Math.cos(th), nz = Math.sin(th);
  const dx = Math.cos(yaw)*tx + Math.sin(yaw)*nx;
  const dz = Math.cos(yaw)*tz + Math.sin(yaw)*nz;
  camera.position.set(px, py, pz);
  camera.lookAt(px + dx, py + pitch, pz + dz);
}

/* ---------- scroll ---------- */
let p = 0, target = 0;
const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
const onScroll = () => { target = Math.min(1, Math.max(0, window.scrollY / maxScroll())); };
window.addEventListener('scroll', onScroll, {passive:true});

/* ---------- overlays ---------- */
const capEl = document.getElementById('caption');
const capKicker = document.getElementById('capKicker');
const capTitle = document.getElementById('capTitle');
const capSub = document.getElementById('capSub');
const capLinks = document.getElementById('capLinks');
let activeStop = -1;
function setStop(i) {
  activeStop = i;
  const s = STOPS[i];
  capKicker.textContent = s.kicker;
  capTitle.textContent = s.title;
  capSub.textContent = s.sub;
  capLinks.innerHTML = '';
  for (const [label, href, cls] of s.links) {
    const a = document.createElement('a');
    a.href = href; a.textContent = label; a.className = cls || 'ghost';
    capLinks.appendChild(a);
  }
}
const visOf = (s, x) => {
  const e = 0.022;
  const a = s.t0 <= 0 ? 1 : smooth((x - s.t0)/e);
  const b = s.t1 >= 1 ? 1 : 1 - smooth((x - (s.t1 - e))/e);
  return Math.max(0, Math.min(a, b));
};
function updateOverlays(x) {
  let best = -1, bv = 0;
  STOPS.forEach((s, i) => { const v = visOf(s, x); if (v > bv) { bv = v; best = i; } });
  if (best !== activeStop && best !== -1) setStop(best);
  capEl.style.opacity = Math.min(1, bv*1.5);
  capEl.classList.toggle('on', bv > 0.4);
  dots.forEach((d, i) => d.classList.toggle('on', Math.abs(x - DOT_T[i]) < 0.06));
}

/* rail */
const DOT_T = [...BAY_T, 0.80, 0.95];
const rail = document.getElementById('rail');
const dots = DOT_T.map((t, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', 'Go to stop ' + (i+1) + ' of ' + DOT_T.length);
  b.addEventListener('click', () => {
    window.scrollTo({top: t*maxScroll(), behavior: RM.matches ? 'auto' : 'smooth'});
  });
  rail.appendChild(b);
  return b;
});

/* skip */
document.getElementById('skip').addEventListener('click', () => {
  window.scrollTo({top: maxScroll(), behavior: RM.matches ? 'auto' : 'smooth'});
});

/* ---------- picking ---------- */
if (renderer) {
  const ray = new THREE.Raycaster();
  const ptr = new THREE.Vector2();
  let hovered = null;
  const toNDC = (e) => {
    ptr.x = (e.clientX / window.innerWidth) * 2 - 1;
    ptr.y = -(e.clientY / window.innerHeight) * 2 + 1;
  };
  canvas.addEventListener('pointermove', (e) => {
    toNDC(e);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    hovered = hit ? hit.object : null;
    canvas.style.cursor = hovered ? 'pointer' : '';
  });
  canvas.addEventListener('click', (e) => {
    toNDC(e);
    ray.setFromCamera(ptr, camera);
    const hit = ray.intersectObjects(pickables, false)[0];
    if (hit) window.open(hit.object.userData.href, '_blank', 'noopener');
  });
}

/* ---------- loop ---------- */
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => { redraws.forEach((f) => f()); });
}

function resize() {
  if (!renderer) return;
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w/h;
  camera.fov = w >= h ? 56 : 70;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();
onScroll();

/* Positive verification: sample the just-rendered drawing buffer. The 3D walk
   activates ONLY after the frame provably contains rendered content. A
   sampling error counts as NOT verified. If it never verifies, we stop and
   leave the default CSS/HTML page untouched. */
let framesDone = 0, verified = false;
function frameVerified() {
  try {
    const gl = renderer.getContext();
    const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const px = new Uint8Array(4);
    const seen = new Set();
    for (const [fx, fy] of [[0.5,0.5],[0.28,0.3],[0.72,0.3],[0.5,0.72]]) {
      gl.readPixels(Math.floor(w*fx), Math.floor(h*fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      seen.add(px[0]+','+px[1]+','+px[2]+','+px[3]);
    }
    return seen.size > 1;
  } catch (e) { return false; }
}

function frame(t) {
  requestAnimationFrame(frame);
  if (!renderer) return;
  try {
    p = RM.matches ? target : p + (target - p)*0.09;
    pose(p, 1);
    renderer.render(scene, camera);
    if (!verified) {
      framesDone++;
      if (frameVerified()) {
        verified = true;
        document.body.classList.add('scene-ok');
        window.__wvOk = true;
        p = target = Math.min(1, Math.max(0, window.scrollY / maxScroll()));
      } else if (framesDone > 90) {
        renderer = null; /* stay on the default page */
        return;
      }
    }
    updateOverlays(p);
  } catch (e) {
    /* any render/overlay failure falls back to the default CSS/HTML page */
    renderer = null;
    goFlat();
  }
}
requestAnimationFrame(frame);
