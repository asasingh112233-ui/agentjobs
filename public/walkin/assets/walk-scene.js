/* AgentJobs walk-in 3.0 — WebGL layer (progressive enhancement only).
   The HTML/CSS page is the complete experience; this module may only ADD.
   Activation requires a positively verified rendered frame (readPixels).
   Any error -> goFlat() -> the default page stays. */
const DATA = {"stats":{"roles":"2,866","companies":"85","hand":"48","asOf":"24 Dec 2026"},
"worlds":[
 {"id":"w-agents","n":"WORLD 01","label":"Agent systems","count":"138","href":"https://agent-jobs.pages.dev/jobs/agent-systems/","color":0xffa14d,"roles":[["Anthropic","Staff Research Engineer, Multi-Agent Scaling","$500,000 – $850,000","https://agent-jobs.pages.dev/jobs/anthropic-staff-research-engineer-multi-agent-scaling"],["OpenAI","Software Engineer, Cloud Agents","$347K – $445K","https://agent-jobs.pages.dev/jobs/openai-software-engineer-cloud-agents"]]},
 {"id":"w-mcp","n":"WORLD 02","label":"MCP · protocol floor","count":"9","href":"https://agent-jobs.pages.dev/jobs/mcp-engineer/","color":0xb48cff,"roles":[["Notion","Staff Software Engineer, AI Agents","$299,000 – $352,000","https://agent-jobs.pages.dev/jobs/notion-staff-software-engineer-ai-agents"],["Replit","Staff Software Engineer, Agent Platform","$250K – $365K","https://agent-jobs.pages.dev/jobs/replit-staff-software-engineer-agent-platform"]]},
 {"id":"w-evals","n":"WORLD 03","label":"Evals & observability","count":"65","href":"https://agent-jobs.pages.dev/jobs/evals/","color":0x4de3b2,"roles":[["Cartesia","Researcher, Evals","$220K – $350K","https://agent-jobs.pages.dev/jobs/cartesia-researcher-evals-sf"],["Perplexity","MTS, Answer Quality & Evals","$200K – $350K","https://agent-jobs.pages.dev/jobs/perplexity-mts-answer-quality-evals"]]},
 {"id":"w-infra","n":"WORLD 04","label":"Platform & infrastructure","count":"426","href":"https://agent-jobs.pages.dev/jobs/infrastructure/","color":0x6ea8ff,"roles":[["OpenAI","Software Engineer, Data Infrastructure","$266K – $445K","https://agent-jobs.pages.dev/jobs/openai-f763c6b3-5167-4a67-b691-4c3fa2c44156"],["Dropbox","Staff Infra SWE, Tigris Agent Cloud","","https://agent-jobs.pages.dev/jobs/dropbox-8469714"]]},
 {"id":"w-remote","n":"WORLD 05","label":"Remote","count":"612","href":"https://agent-jobs.pages.dev/jobs/remote/","color":0xffa07a,"roles":[["Linear","Senior / Staff Product Engineer","$240K – $320K","https://agent-jobs.pages.dev/jobs/linear-12f8f208-0b9c-4569-bb3d-41c8a197029e"],["Deepgram","Research Staff, LLMs","$149K – $338K","https://agent-jobs.pages.dev/jobs/deepgram-research-staff-llms-remote"]]}],
"hall":[["OpenAI",285],["Palantir",224],["Databricks",223],["Elastic",215],["MongoDB",201],["Cloudflare",194],["Anthropic",178],["Coinbase",122],["Robinhood",106],["Stripe",104],["Perplexity",92],["Bosch Group",87]]};

const FAILP = new URLSearchParams(location.search).get('fail');
const MQ = window.matchMedia('(prefers-reduced-motion: reduce)');
let rm = MQ.matches;
if (FAILP === 'reduce') { rm = true; document.body.classList.add('rm'); }
const goFlat = () => { document.body.classList.remove('scene-ok'); };

/* ---- micro-interactions: run whenever JS runs at all (even without WebGL) ---- */
if (FAILP !== 'js') (function micro() {
  try {
    /* journey map: highlight the world in view */
    const links = new Map();
    document.querySelectorAll('.jmap a[href^="#"]').forEach(a => links.set(a.getAttribute('href').slice(1), a));
    if (links.size && 'IntersectionObserver' in window) {
      const io = new IntersectionObserver(es => {
        es.forEach(e => { const a = links.get(e.target.id); if (!a) return;
          if (e.isIntersecting) { document.querySelectorAll('.jmap a').forEach(x => x.removeAttribute('data-active')); a.setAttribute('data-active',''); }
        });
      }, { rootMargin: '-42% 0px -42% 0px' });
      links.forEach((a, id) => { const s = document.getElementById(id); if (s) io.observe(s); });
    }
  } catch (e) { /* decorative only */ }
  try {
    /* cursor-responsive depth: CSS vars, transform-only, disabled for reduced motion */
    if (!rm && window.matchMedia('(pointer: fine)').matches) {
      let mx = 0, my = 0, raf = 0;
      addEventListener('pointermove', e => {
        mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1;
        if (!raf) raf = requestAnimationFrame(() => { raf = 0;
          document.body.style.setProperty('--mx', mx.toFixed(3));
          document.body.style.setProperty('--my', my.toFixed(3)); });
      }, { passive: true });
    }
  } catch (e) { /* decorative only */ }
  try {
    /* progressive reveal: sections drift in as they enter view (JS adds the
       hidden state itself, so a page with no JS shows everything) */
    if ('IntersectionObserver' in window && !rm) {
      const io2 = new IntersectionObserver(es => {
        es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io2.unobserve(e.target); } });
      }, { threshold: 0.12 });
      document.querySelectorAll('.inner').forEach(el => { el.classList.add('jsr'); io2.observe(el); });
    }
  } catch (e) { /* decorative only */ }
  try {
    /* career explorer: picks a world + arrangement + pay tier and routes to a
       REAL board page. It never claims a filter exists where it does not. */
    const form = document.getElementById('ex-form');
    if (form) {
      form.hidden = false;
      const F = document.getElementById('ex-focus'), W = document.getElementById('ex-where'), P = document.getElementById('ex-pay');
      const GO = document.getElementById('ex-go'), NOTE = document.getElementById('ex-note');
      const R = { agents:'https://agent-jobs.pages.dev/jobs/agent-systems/', mcp:'https://agent-jobs.pages.dev/jobs/mcp-engineer/', evals:'https://agent-jobs.pages.dev/jobs/evals/', infra:'https://agent-jobs.pages.dev/jobs/infrastructure/', remote:'https://agent-jobs.pages.dev/jobs/remote/', pay:'https://agent-jobs.pages.dev/jobs/200k/', all:'https://agent-jobs.pages.dev/jobs/' };
      const FNAME = { agents:'agent systems', mcp:'MCP', evals:'evals', infra:'infrastructure' };
      const upd = () => {
        const f = F.value, w = W.value, s = P.value;
        let href = R.all, msg = '';
        const dots = [];
        if (f !== 'any') dots.push('w-' + f);
        if (w === 'remote') dots.push('w-remote');
        if (s === '200k') { href = R.pay; msg = 'the $200K+ page lists high-pay roles board-wide; it does not cross-filter by category yet.'; }
        else if (w === 'remote' && f !== 'any') { href = R.remote; msg = 'remote roles span every category; the board does not cross-filter remote by category yet, so this opens the full remote floor.'; }
        else if (w === 'remote') { href = R.remote; msg = 'all 612 verified remote roles.'; }
        else if (w === 'onsite' && f !== 'any') { href = R[f]; msg = 'the board does not split onsite/hybrid yet, so this opens every ' + FNAME[f] + ' role.'; }
        else if (w === 'onsite') { href = R.all; msg = 'the board does not split onsite/hybrid yet, so this opens the full floor of 2,866 roles.'; }
        else if (f !== 'any') { href = R[f]; msg = 'every verified ' + FNAME[f] + ' role on the board.'; }
        GO.href = href;
        if (msg) { NOTE.hidden = false; NOTE.textContent = msg; } else { NOTE.hidden = true; NOTE.textContent = ''; }
        document.querySelectorAll('.jmap a[href^="#w-"]').forEach(a => a.classList.toggle('hint', dots.indexOf(a.getAttribute('href').slice(1)) > -1));
      };
      [F, W, P].forEach(el => el.addEventListener('change', upd));
      upd();
    }
  } catch (e) { /* decorative only */ }
})();

/* ---- the 3D walk: one continuous journey, outdoors -> through the doors -> five worlds -> the hall ---- */
if (FAILP === 'js' || FAILP === 'webgl') { /* stay on the default CSS/HTML page */ }
else (async function scene3d() {
  const canvas = document.getElementById('scene');
  document.title = 'DBG:in-scene';
  if (!canvas) { document.title='DBG:no-canvas'; return; }
  const glProbe = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  if (!glProbe) return;
  let THREE;
  try { THREE = await import('./three.module.min.js'); } catch (e) { document.title='DBG:three-FAIL '+(e&&e.message||''); return; }
  document.title = 'DBG:three-ok';
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(innerWidth, innerHeight);
    document.title = 'DBG:renderer-ok';
  } catch (e) { document.title='DBG:renderer-FAIL '+(e&&e.message||''); return; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); renderer = null; goFlat(); });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x05070d, 40, 250);
  const cam = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.1, 320);
  scene.add(new THREE.HemisphereLight(0x93a7c9, 0x05070d, 1.0));
  const key = new THREE.DirectionalLight(0xdde6ff, 0.5); key.position.set(6, 14, 10); scene.add(key);
  const dusk = new THREE.DirectionalLight(0xffa15e, 0.35); dusk.position.set(-10, 6, 40); scene.add(dusk);

  /* deterministic rand so the set rebuilds identically */
  function mulberry(seed) { return function() { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  /* ---- layout: ONE path. camera walks +70 -> 0 (outside), 0 -> -190 (inside) ---- */
  const START_Z = 70, GATE_Z = 0, CH0 = -26, SEP = 26, HALL_Z = -160, PATH_END = -190;
  const camAt = (p) => p < 0.17 ? START_Z * (1 - p / 0.17) : -((p - 0.17) / 0.83) * 190;
  const fade = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x141b2b, roughness: 0.5, metalness: 0.4 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 360), new THREE.MeshStandardMaterial({ color: 0x0a0e17, roughness: 0.3, metalness: 0.8 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = -110; scene.add(floor);
  const grid = new THREE.GridHelper(360, 90, 0x2c3a5e, 0x1b2440);
  grid.position.set(0, 0.02, -110); grid.material.transparent = true; grid.material.opacity = 0.25; scene.add(grid);
  const extGround = new THREE.Mesh(new THREE.PlaneGeometry(320, 240), new THREE.MeshStandardMaterial({ color: 0x080b12, roughness: 0.7, metalness: 0.2 }));
  extGround.rotation.x = -Math.PI / 2; extGround.position.set(0, -0.04, 90); scene.add(extGround);

  /* ======== EXTERIOR: original campus plate + real facade geometry ======== */
  const loader = new THREE.TextureLoader();
  try {
    const plate = await loader.loadAsync('./assets/img/campus-night.jpg');
    plate.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(340, 148), new THREE.MeshBasicMaterial({ map: plate, fog: false, depthWrite: false }));
    sky.position.set(0, 58, -86); scene.add(sky);
  } catch (e) { document.title = 'DBG:tex-FAIL ' + (e && e.message || ''); }

  const facade = new THREE.Group(); scene.add(facade);
  const atriumCv = document.createElement('canvas'); atriumCv.width = 256; atriumCv.height = 128;
  try {
    const g = atriumCv.getContext('2d');
    const rg = g.createRadialGradient(128, 92, 8, 128, 92, 120);
    rg.addColorStop(0, 'rgba(255,196,130,0.95)'); rg.addColorStop(0.5, 'rgba(255,152,84,0.42)'); rg.addColorStop(1, 'rgba(255,152,84,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 256, 128);
  } catch (e) { /* plain glow fallback */ }
  const atriumTex = new THREE.CanvasTexture(atriumCv);
  const glowPlane = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshBasicMaterial({ map: atriumTex, transparent: true, depthWrite: false, opacity: 0.9 }));
  glowPlane.position.set(0, 6.4, GATE_Z - 2.2); facade.add(glowPlane);
  const glassWall = new THREE.Mesh(new THREE.PlaneGeometry(26, 13), new THREE.MeshPhysicalMaterial({ color: 0x8fb8e8, transparent: true, opacity: 0.15, roughness: 0.15, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false }));
  glassWall.position.set(0, 6.4, GATE_Z - 1.7); facade.add(glassWall);
  const mullMat = new THREE.MeshStandardMaterial({ color: 0x0e1420, roughness: 0.4, metalness: 0.6 });
  for (let i = -6; i <= 6; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.09, 13, 0.09), mullMat); m.position.set(i * 2, 6.4, GATE_Z - 1.6); facade.add(m); }
  [0.4, 4.5, 8.6, 12.6].forEach(y => { const m = new THREE.Mesh(new THREE.BoxGeometry(26, 0.09, 0.09), mullMat); m.position.set(0, y, GATE_Z - 1.6); facade.add(m); });
  /* flanking wings with individually lit windows */
  [-1, 1].forEach(side => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(20, 15, 9), new THREE.MeshStandardMaterial({ color: 0x10151f, roughness: 0.55, metalness: 0.45 }));
    wing.position.set(side * 25, 7.5, GATE_Z - 3); facade.add(wing);
    const wins = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.05, 1.5), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, side: THREE.DoubleSide }), 64);
    const dummy = new THREE.Object3D(); const cc = new THREE.Color(); const rnd = mulberry(side * 17 + 5); let n = 0;
    for (let row = 0; row < 8; row++) for (let col = 0; col < 8; col++) {
      if (rnd() < 0.24) continue;
      dummy.position.set(side * 25, 2.2 + row * 1.72, GATE_Z + 1.58);
      dummy.rotation.set(0, Math.PI, 0);
      dummy.updateMatrix(); wins.setMatrixAt(n, dummy.matrix);
      cc.setHSL(0.07 + rnd() * 0.05, 0.65, 0.45 + rnd() * 0.3); wins.setColorAt(n, cc); n++;
    }
    wins.count = n; facade.add(wins);
  });
  /* roofline light beams */
  const beams = [];
  [-18, -8, 8, 18].forEach((x, i) => {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 30), new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    b.position.set(x, 18, GATE_Z + 8); facade.add(b); beams.push(b);
  });
  /* approach: light poles + reflecting pool */
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.4, metalness: 0.7 });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xffd9a8 });
  for (let k = 0; k < 5; k++) { const zz = 16 + k * 12; [-7, 7].forEach(x => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 4.2, 6), poleMat); pole.position.set(x, 2.1, zz); scene.add(pole);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), headMat); head.position.set(x, 4.4, zz); scene.add(head);
  }); }
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(15, 46), new THREE.MeshStandardMaterial({ color: 0x0b101c, roughness: 0.06, metalness: 0.95 }));
  pool.rotation.x = -Math.PI / 2; pool.position.set(0, 0.012, 26); scene.add(pool);
  const poolGlow = new THREE.Mesh(new THREE.PlaneGeometry(22, 30), new THREE.MeshBasicMaterial({ map: atriumTex, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }));
  poolGlow.rotation.x = -Math.PI / 2; poolGlow.scale.y = -0.4; poolGlow.position.set(0, 0.03, 13); scene.add(poolGlow);

  /* the glass gateway doors part as the walk begins */
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xaacdf2, transparent: true, opacity: 0.26, roughness: 0.06, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 9, 5.6), glassMat);
  const doorR = doorL.clone();
  doorL.position.set(-2.3, 4.5, GATE_Z); doorR.position.set(2.3, 4.5, GATE_Z);
  scene.add(doorL, doorR);
  const doorGlowMat = new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false });
  [-4.6, 4.6].forEach(x => { const s = new THREE.Mesh(new THREE.BoxGeometry(0.14, 8.6, 0.22), doorGlowMat); s.position.set(x, 5, GATE_Z - 0.2); scene.add(s); });

  /* ======== INTERIOR: continuous corridor through the five worlds ======== */
  const corridorWall = new THREE.BoxGeometry(1.1, 9, 310);
  [-10.2, 10.2].forEach(x => { const w = new THREE.Mesh(corridorWall, wallMat); w.position.set(x, 4.5, -100); scene.add(w); });
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(22, 310), wallMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 9.1, -100); scene.add(ceil);

  const panels = []; const mirrorMats = [];
  function panelTexture(w, roles) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 320;
    const g = c.getContext('2d');
    const col = '#' + w.color.toString(16).padStart(6, '0');
    const grd = g.createLinearGradient(0, 0, 0, 320);
    grd.addColorStop(0, 'rgba(10,14,24,0.96)'); grd.addColorStop(1, 'rgba(7,10,18,0.9)');
    g.fillStyle = grd; g.fillRect(0, 0, 512, 320);
    g.globalAlpha = 0.22; g.strokeStyle = col; g.lineWidth = 10; g.strokeRect(8, 8, 496, 304); g.globalAlpha = 1;
    g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(5, 5, 502, 310);
    g.fillStyle = col; g.font = '600 22px monospace'; g.fillText(w.n + ' · ' + w.count + ' VERIFIED ROLES', 26, 46);
    g.fillStyle = '#f2f0fa'; g.font = '500 27px Georgia, serif'; g.fillText(w.label.toUpperCase(), 26, 86);
    let y = 150;
    for (const [co, title, sal] of roles) {
      g.fillStyle = col; g.font = '600 20px monospace'; g.fillText(co.toUpperCase(), 26, y);
      g.fillStyle = '#dde0ec'; g.font = '400 21px Georgia, serif';
      const t = title.length > 38 ? title.slice(0, 37) + '…' : title; g.fillText(t, 26, y + 28);
      if (sal) { g.fillStyle = '#9aa2b8'; g.font = '400 18px monospace'; g.fillText(sal, 26, y + 52); }
      y += 86;
    }
    const tx = new THREE.CanvasTexture(c); tx.anisotropy = 4; return tx;
  }
  function glowStrip(w, x, y, z, sx, sy, sz) {
    const col = new THREE.Color(w.color).multiplyScalar(0.95);
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 }));
    m.position.set(x, y, z); scene.add(m);
    const mm = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.13 }));
    mm.position.set(x, -y, z); mm.scale.y = -1; scene.add(mm); mirrorMats.push(mm.material);
    return m;
  }
  function reflectionBlob(colorHex, z, size) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d');
    const rg = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    rg.addColorStop(0, 'rgba(255,255,255,0.5)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 128, 128);
    const tx = new THREE.CanvasTexture(c);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: tx, color: colorHex, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.05, z); scene.add(m);
    return m;
  }
  /* --- centrepiece 1: interconnected neural network (Agent systems) --- */
  function neuralNet(z, color) {
    const grp = new THREE.Group(); grp.position.set(0, 4.7, z); scene.add(grp);
    const rnd = mulberry(7);
    const nodeGeo = new THREE.OctahedronGeometry(0.34);
    const nodeMat = new THREE.MeshBasicMaterial({ color: color });
    const nodes = []; const pts = [];
    for (let i = 0; i < 14; i++) {
      const v = new THREE.Vector3((rnd() - 0.5) * 9, (rnd() - 0.5) * 4.4, (rnd() - 0.5) * 5);
      pts.push(v);
      const m = new THREE.Mesh(nodeGeo, nodeMat); m.position.copy(v); grp.add(m); nodes.push(m);
    }
    const ep = []; const edges = [];
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      if (pts[i].distanceTo(pts[j]) < 3.6 && edges.length < 24) { edges.push([pts[i], pts[j]]); ep.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z); }
    }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3));
    grp.add(new THREE.LineSegments(eg, new THREE.LineBasicMaterial({ color: color, transparent: true, opacity: 0.38 })));
    const sp = new Float32Array(40 * 3);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const signals = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffe3c2, size: 0.17, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }));
    grp.add(signals);
    return { grp, nodes, edges, sp, sg, sig: Array.from({ length: 40 }, (_, k) => [edges[k % edges.length], (k * 0.19) % 1]) };
  }
  /* --- centrepiece 2: holographic tool network (MCP) --- */
  function toolRing(z, color) {
    const grp = new THREE.Group(); grp.position.set(0, 4.4, z); scene.add(grp);
    grp.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: 0xd9c8ff, wireframe: true })));
    grp.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.35 })));
    const rnd = mulberry(11);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.32 }));
      box.position.set(Math.cos(a) * 3.4, (rnd() - 0.5) * 1.7, Math.sin(a) * 3.4);
      box.rotation.set(rnd() * 0.6, rnd() * 1.2, rnd() * 0.6);
      grp.add(box);
      const len = box.position.length();
      const beam = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, len), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.position.copy(box.position).multiplyScalar(0.5);
      beam.lookAt(box.position.x, box.position.y, box.position.z);
      grp.add(beam);
    }
    return { grp };
  }
  /* --- centrepiece 3: glowing observability lab (Evals) --- */
  function chartTex(kind, cssColor) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(8,12,20,0.94)'; g.fillRect(0, 0, 256, 160);
    g.strokeStyle = cssColor; g.lineWidth = 2; g.strokeRect(3, 3, 250, 154);
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 1;
    for (let yy = 40; yy < 150; yy += 36) { g.beginPath(); g.moveTo(12, yy); g.lineTo(244, yy); g.stroke(); }
    g.strokeStyle = cssColor; g.fillStyle = cssColor; g.lineWidth = 2.4;
    if (kind === 'line') { g.beginPath(); const rr = mulberry(3); for (let x = 0; x <= 232; x += 16) { const yv = 120 - rr() * 80; x === 0 ? g.moveTo(14 + x, yv) : g.lineTo(14 + x, yv); } g.stroke(); }
    else if (kind === 'bars') { const rr = mulberry(9); for (let i = 0; i < 9; i++) { const hv = 30 + rr() * 85; g.globalAlpha = 0.75; g.fillRect(20 + i * 25, 145 - hv, 14, hv); } g.globalAlpha = 1; }
    else { g.beginPath(); g.arc(128, 80, 40, 0, Math.PI * 1.7); g.stroke(); g.beginPath(); g.arc(128, 80, 40, Math.PI * 1.7, Math.PI * 2); g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1; g.font = '600 17px monospace'; g.fillText('PASS 94%', 88, 140); }
    return new THREE.CanvasTexture(c);
  }
  function evalsLab(z, color) {
    const grp = new THREE.Group(); scene.add(grp);
    const css = '#' + color.toString(16).padStart(6, '0');
    const kinds = ['line', 'bars', 'donut'];
    for (let i = 0; i < 7; i++) {
      const frac = i / 6 - 0.5;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.95, 1.25), new THREE.MeshBasicMaterial({ map: chartTex(kinds[i % 3], css), transparent: true }));
      scr.position.set(frac * 9.4, 2.2 + (i % 3) * 1.5, z - 2 + Math.abs(frac) * 1.6);
      scr.rotation.y = -frac * 0.5;
      grp.add(scr);
    }
    const wave = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 1.2), new THREE.MeshBasicMaterial({ map: chartTex('line', css), transparent: true }));
    wave.position.set(0, 6.3, z - 1); grp.add(wave);
    return { grp };
  }
  /* --- centrepiece 4: server cathedral (Infrastructure) --- */
  function servers(z, color) {
    const grp = new THREE.Group(); scene.add(grp);
    const stackMat = new THREE.MeshStandardMaterial({ color: 0x0f1522, roughness: 0.35, metalness: 0.7 });
    const ledMat = new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
    for (let s = 0; s < 6; s++) { const zz = z - 3.2 + s * 1.35;
      [-3.7, 3.7].forEach(x => {
        const st = new THREE.Mesh(new THREE.BoxGeometry(1.0, 3.0, 0.7), stackMat); st.position.set(x, 1.5, zz); grp.add(st);
        for (let r2 = 0; r2 < 6; r2++) { const led = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.07), ledMat); led.position.set(x, 0.45 + r2 * 0.46, zz + 0.37); grp.add(led); }
      });
    }
    const mono = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.4, 0.9), new THREE.MeshStandardMaterial({ color: 0x131a2a, roughness: 0.3, metalness: 0.75, emissive: color, emissiveIntensity: 0.2 }));
    mono.position.set(0, 2.7, z + 2.4); grp.add(mono);
    return { grp, ledMat };
  }
  /* --- centrepiece 5: illuminated globe (Remote) --- */
  function globe(z, color) {
    const grp = new THREE.Group(); grp.position.set(0, 4.6, z); scene.add(grp);
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(1.6, 24, 18), new THREE.MeshStandardMaterial({ color: 0x0d1322, roughness: 0.4, metalness: 0.6 })));
    grp.add(new THREE.Mesh(new THREE.SphereGeometry(1.63, 24, 18), new THREE.MeshBasicMaterial({ color: color, wireframe: true, transparent: true, opacity: 0.24 })));
    const lp = new Float32Array(320 * 3); const rnd = mulberry(23);
    for (let i = 0; i < 320; i++) {
      const th = Math.acos(2 * rnd() - 1), ph = rnd() * Math.PI * 2, r2 = 1.67;
      lp[i * 3] = r2 * Math.sin(th) * Math.cos(ph); lp[i * 3 + 1] = r2 * Math.cos(th); lp[i * 3 + 2] = r2 * Math.sin(th) * Math.sin(ph);
    }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3));
    grp.add(new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffc9a3, size: 0.05, transparent: true, opacity: 0.9 })));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.02, 8, 64), new THREE.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.5 }));
    ring.rotation.x = Math.PI / 2.6; grp.add(ring);
    return { grp };
  }

  /* assemble the five worlds along the path */
  const chambers = [];
  const anim = {};
  DATA.worlds.forEach((w, i) => {
    const z = CH0 - i * SEP;
    const light = new THREE.PointLight(w.color, 42, 40, 1.8); light.position.set(0, 5.2, z); scene.add(light);
    const wallGeo = new THREE.BoxGeometry(1.2, 9, 20);
    const wl = new THREE.Mesh(wallGeo, wallMat); wl.position.set(-9.5, 4.5, z); scene.add(wl);
    const wr = new THREE.Mesh(wallGeo, wallMat); wr.position.set(9.5, 4.5, z); scene.add(wr);
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(20.2, 1.2, 20), wallMat); lintel.position.set(0, 9.6, z); scene.add(lintel);
    glowStrip(w, -9.0, 5.3, z, 0.06, 0.26, 18);
    glowStrip(w, 9.0, 5.3, z, 0.06, 0.26, 18);
    glowStrip(w, -9.0, 0.55, z, 0.05, 0.18, 18);
    glowStrip(w, 9.0, 0.55, z, 0.05, 0.18, 18);
    glowStrip(w, 0, 9.35, z, 18, 0.12, 18);
    [-3.4, 3.4].forEach((px, k) => {
      const pn = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4), new THREE.MeshBasicMaterial({ map: panelTexture(w, w.roles), transparent: true, opacity: 0 }));
      pn.position.set(px, 3.4, z - (k === 0 ? 5 : -5));
      pn.rotation.y = px < 0 ? 0.42 : -0.42;
      pn.userData = { href: w.roles[k][3], cz: z, by: 3.4, ph: k * 2.1 };
      scene.add(pn); panels.push(pn);
    });
    reflectionBlob(w.color, z, 12);
    if (i === 0) anim.net = neuralNet(z, w.color);
    else if (i === 1) anim.ring = toolRing(z, w.color);
    else if (i === 2) anim.lab = evalsLab(z, w.color);
    else if (i === 3) anim.srv = servers(z, w.color);
    else anim.globe = globe(z, w.color);
    chambers.push({ w, z, light });
  });

  /* ======== THE HIRING HALL ======== */
  const signs = [];
  function wordmarkTexture(name, count) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(9,12,20,0.94)'; g.fillRect(0, 0, 512, 160);
    g.strokeStyle = 'rgba(217,192,138,0.55)'; g.lineWidth = 3; g.strokeRect(4, 4, 504, 152);
    g.fillStyle = '#eef1f8'; g.font = '600 54px Georgia, serif'; g.fillText(name, 28, 78);
    g.fillStyle = '#d9c08a'; g.font = '600 22px monospace'; g.fillText(count + ' OPEN ROLES · VERIFIED', 28, 122);
    return new THREE.CanvasTexture(c);
  }
  DATA.hall.forEach((co, i) => {
    const col = i % 4, row = Math.floor(i / 4);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.44), new THREE.MeshBasicMaterial({ map: wordmarkTexture(co[0], co[1]), transparent: true }));
    sign.position.set(-7.5 + col * 5, 6.6 - row * 2.05, HALL_Z - 12 + (row % 2) * 1.1);
    sign.rotation.y = (col - 1.5) * -0.05;
    sign.userData.by = sign.position.y;
    scene.add(sign); signs.push(sign);
  });
  const hallCv = document.createElement('canvas'); hallCv.width = 1024; hallCv.height = 384;
  try {
    const g = hallCv.getContext('2d');
    g.fillStyle = 'rgba(8,11,19,0.98)'; g.fillRect(0, 0, 1024, 384);
    const rg = g.createRadialGradient(512, 170, 30, 512, 170, 340);
    rg.addColorStop(0, 'rgba(255,205,140,0.28)'); rg.addColorStop(1, 'rgba(255,205,140,0)');
    g.fillStyle = rg; g.fillRect(0, 0, 1024, 384);
    g.fillStyle = '#f5efe2'; g.font = '600 92px Georgia, serif'; g.textAlign = 'center';
    g.fillText('YOUR NEXT ROLE', 512, 150); g.fillText('IS A DOOR AWAY', 512, 260);
    g.fillStyle = '#d9c08a'; g.font = '500 34px monospace';
    g.fillText('agent-jobs.pages.dev', 512, 336);
  } catch (e) { /* skip */ }
  const hallWall = new THREE.Mesh(new THREE.PlaneGeometry(22, 8.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(hallCv), transparent: true }));
  hallWall.position.set(0, 4.6, PATH_END - 6); scene.add(hallWall);
  const hallLight = new THREE.PointLight(0xffd9a8, 30, 34, 1.7); hallLight.position.set(0, 6, HALL_Z - 8); scene.add(hallLight);
  const chandMat = new THREE.MeshBasicMaterial({ color: 0xffd9a8 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; const s = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), chandMat); s.position.set(Math.cos(a) * 3.2, 8.1, HALL_Z - 8 + Math.sin(a) * 3.2); scene.add(s); }

  /* drifting motes through the whole walk */
  const moteGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(300 * 3);
  for (let i = 0; i < 300; i++) { pos[i * 3] = (Math.random() - 0.5) * 22; pos[i * 3 + 1] = Math.random() * 9; pos[i * 3 + 2] = 40 - Math.random() * 230; }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: 0x9fb4dd, size: 0.09, transparent: true, opacity: 0.5 }));
  scene.add(motes);

  /* raycast: hover + click on floating panels */
  const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2(); let hovered = null;
  addEventListener('pointermove', e => {
    if (!renderer) return;
    ndc.x = (e.clientX / innerWidth) * 2 - 1; ndc.y = -(e.clientY / innerHeight) * 2 + 1;
    ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(panels, false)[0];
    if (hit && hit.object.material.opacity < 0.3) return;
    if (hit && hit.object !== hovered) { hovered = hit.object; document.body.classList.add('panel-hover'); }
    else if (!hit && hovered) { hovered = null; document.body.classList.remove('panel-hover'); }
  }, { passive: true });
  addEventListener('click', e => {
    if (!renderer || !hovered) return;
    if (e.target.closest('a, button')) return;
    window.open(hovered.userData.href, '_blank', 'noopener');
  });

  /* scroll drive (reversible) */
  const maxScroll = () => Math.max(1, document.documentElement.scrollHeight - innerHeight);
  let target = Math.min(1, Math.max(0, scrollY / maxScroll())), p = target;
  addEventListener('scroll', () => { target = Math.min(1, Math.max(0, scrollY / maxScroll())); }, { passive: true });
  addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  const fogBase = new THREE.Color(0x05070d), cB = new THREE.Color();
  const worldCols = DATA.worlds.map(w => new THREE.Color(w.color));
  const camLook = new THREE.Vector3();
  let framesDone = 0, verified = false, mx = 0, t0 = performance.now();
  addEventListener('pointermove', e => { mx = (e.clientX / innerWidth) * 2 - 1; }, { passive: true });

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

  function frame() {
    requestAnimationFrame(frame);
    if (!renderer) return;
    try {
      const t = (performance.now() - t0) / 1000;
      p = rm ? target : p + (target - p) * 0.085;
      /* the doors part as the walk begins */
      const open = Math.min(1, Math.max(0, (p - 0.02) / 0.07));
      doorL.rotation.y = -open * 1.35; doorR.rotation.y = open * 1.35;
      doorL.position.x = -2.3 - open * 2.6; doorR.position.x = 2.3 + open * 2.6;
      const z = camAt(p);
      const out = Math.min(1, p / 0.17);
      const fovT = 66 - out * 8;
      if (Math.abs(cam.fov - fovT) > 0.01) { cam.fov = fovT; cam.updateProjectionMatrix(); }
      const sway = rm ? 0 : mx * (1.7 - out * 1.2);
      const lookY = 10.5 - out * 6.2;
      cam.position.set(sway, 4.2 + Math.sin(p * 8) * 0.1, z);
      camLook.set(sway * 1.8, lookY, z - 14);
      cam.lookAt(camLook);
      cam.rotateZ(rm ? 0 : Math.sin(p * Math.PI * 6) * 0.012);
      /* fog breathes: wide outdoors, tight indoors */
      scene.fog.near = 40 - out * 28;
      scene.fog.far = 250 - out * 150;
      /* world tint drives fog + light */
      const ft = Math.min(4.999, Math.max(0, (p - 0.17) * 6.1));
      const i0 = Math.floor(ft), fr = ft - i0;
      cB.copy(worldCols[Math.min(4, i0)]).lerp(worldCols[Math.min(4, i0 + 1)], fr);
      scene.fog.color.copy(fogBase).lerp(cB, 0.16);
      chambers.forEach(ch => { ch.light.intensity = 42 * Math.max(0.1, 1 - Math.abs(ch.z - z) / 34); });
      panels.forEach(pn => {
        const d = Math.abs(pn.userData.cz - z);
        pn.material.opacity = Math.max(0, Math.min(1, d < 7 ? 1 : 1 - (d - 7) / 6));
        pn.position.y = pn.userData.by + Math.sin(t * 1.3 + pn.userData.ph) * 0.09;
      });
      /* exterior life, tied to scroll */
      beams.forEach((b, i) => { b.material.opacity = Math.max(0, (p < 0.3 ? 0.05 + 0.035 * Math.sin(p * 34 + i * 1.7) : 0)); });
      glowPlane.material.opacity = 0.82 + 0.12 * Math.sin(p * 24);
      /* centrepieces */
      if (anim.net) {
        anim.net.nodes.forEach((n, i) => { n.scale.setScalar(1 + 0.18 * Math.sin(t * 2.2 + i * 1.1)); });
        anim.net.sig.forEach((s, k) => {
          const e = s[0]; if (!e) return;
          const tt = (t * 0.22 + s[1]) % 1;
          anim.net.sp[k * 3] = e[0].x + (e[1].x - e[0].x) * tt;
          anim.net.sp[k * 3 + 1] = e[0].y + (e[1].y - e[0].y) * tt;
          anim.net.sp[k * 3 + 2] = e[0].z + (e[1].z - e[0].z) * tt;
        });
        anim.net.sg.attributes.position.needsUpdate = true;
      }
      if (anim.ring) anim.ring.grp.rotation.y = t * 0.3;
      if (anim.srv) anim.srv.ledMat.opacity = 0.55 + 0.35 * Math.sin(p * 60);
      if (anim.globe) anim.globe.grp.rotation.y = t * 0.15;
      signs.forEach((s, i) => { s.position.y = s.userData.by + Math.sin(t * 0.8 + i * 0.7) * 0.05; });
      motes.rotation.y = p * 0.6;
      if (!verified) {
        framesDone++;
        if (frameVerified()) {
          verified = true;
          document.body.classList.add('scene-ok');
          document.title = 'DBG:scene-ok';
          p = target = Math.min(1, Math.max(0, scrollY / maxScroll()));
        } else if (framesDone > 90) { document.title = 'DBG:flat-uniform'; renderer = null; return; }
      }
      renderer.render(scene, cam);
    } catch (e) {
      /* any render failure falls back to the default CSS/HTML page */
      renderer = null; goFlat();
      if (!window.__dbgFrame) { window.__dbgFrame = 1; document.title = 'DBG:frame-ERR ' + (e && e.message || ''); }
    }
  }
  requestAnimationFrame(frame);
})();
