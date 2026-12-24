/* AgentJobs walk-in — WebGL layer (progressive enhancement only).
   The HTML/CSS page is the complete experience; this module may only ADD.
   Activation requires a positively verified rendered frame (readPixels).
   Any error -> goFlat() -> the default page stays. */
const DATA = {"stats":{"roles":"2,866","companies":"85","hand":"48","asOf":"24 Dec 2026"},
"worlds":[
 {"id":"w-agents","n":"WORLD 01","label":"Agent systems","count":"138","href":"https://agent-jobs.pages.dev/jobs/agent-systems/","color":0xffa14d,"roles":[["Anthropic","Staff Research Engineer, Multi-Agent Scaling","$500,000 – $850,000","https://agent-jobs.pages.dev/jobs/anthropic-staff-research-engineer-multi-agent-scaling"],["OpenAI","Software Engineer, Cloud Agents","$347K – $445K","https://agent-jobs.pages.dev/jobs/openai-software-engineer-cloud-agents"]]},
 {"id":"w-mcp","n":"WORLD 02","label":"MCP · protocol floor","count":"9","href":"https://agent-jobs.pages.dev/jobs/mcp-engineer/","color":0xb48cff,"roles":[["Notion","Staff Software Engineer, AI Agents","$299,000 – $352,000","https://agent-jobs.pages.dev/jobs/notion-staff-software-engineer-ai-agents"],["Replit","Staff Software Engineer, Agent Platform","$250K – $365K","https://agent-jobs.pages.dev/jobs/replit-staff-software-engineer-agent-platform"]]},
 {"id":"w-evals","n":"WORLD 03","label":"Evals & observability","count":"65","href":"https://agent-jobs.pages.dev/jobs/evals/","color":0x4de3b2,"roles":[["Cartesia","Researcher, Evals","$220K – $350K","https://agent-jobs.pages.dev/jobs/cartesia-researcher-evals-sf"],["Perplexity","MTS, Answer Quality & Evals","$200K – $350K","https://agent-jobs.pages.dev/jobs/perplexity-mts-answer-quality-evals"]]},
 {"id":"w-infra","n":"WORLD 04","label":"Platform & infrastructure","count":"426","href":"https://agent-jobs.pages.dev/jobs/infrastructure/","color":0x6ea8ff,"roles":[["OpenAI","Software Engineer, Data Infrastructure","$266K – $445K","https://agent-jobs.pages.dev/jobs/openai-f763c6b3-5167-4a67-b691-4c3fa2c44156"],["Dropbox","Staff Infra SWE, Tigris Agent Cloud","","https://agent-jobs.pages.dev/jobs/dropbox-8469714"]]},
 {"id":"w-remote","n":"WORLD 05","label":"Remote","count":"612","href":"https://agent-jobs.pages.dev/jobs/remote/","color":0xffa07a,"roles":[["Linear","Senior / Staff Product Engineer","$240K – $320K","https://agent-jobs.pages.dev/jobs/linear-12f8f208-0b9c-4569-bb3d-41c8a197029e"],["Deepgram","Research Staff, LLMs","$149K – $338K","https://agent-jobs.pages.dev/jobs/deepgram-research-staff-llms-remote"]]}]};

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
})();

/* ---- the 3D walk: only with WebGL, only after positive verification ---- */
if (FAILP === 'js' || FAILP === 'webgl') { /* stay on the default CSS/HTML page */ }
else (async function scene3d() {
  const canvas = document.getElementById('scene');
  if (!canvas) return;
  const glProbe = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  if (!glProbe) return;
  let THREE;
  try { THREE = await import('./three.module.min.js'); } catch (e) { return; }
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(innerWidth, innerHeight);
  } catch (e) { return; }
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); renderer = null; goFlat(); });

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x05070d, 12, 95);
  const cam = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.1, 220);
  scene.add(new THREE.HemisphereLight(0x93a7c9, 0x05070d, 0.85));
  const key = new THREE.DirectionalLight(0xffffff, 0.7); key.position.set(6, 12, 6); scene.add(key);

  const SEP = 24, GATE_Z = -8, CH0 = -20;
  const chambers = [];
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x161c2a, roughness: 0.55, metalness: 0.35 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(240, 320), new THREE.MeshStandardMaterial({ color: 0x0b0f18, roughness: 0.32, metalness: 0.75 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = -120; scene.add(floor);
  const grid = new THREE.GridHelper(320, 80, 0x2a3550, 0x1a2236);
  grid.position.set(0, 0.02, -120); grid.material.transparent = true; grid.material.opacity = 0.22; scene.add(grid);

  function panelTexture(w, roles) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 320;
    const g = c.getContext('2d');
    g.fillStyle = 'rgba(7,10,18,0.92)'; g.fillRect(0, 0, 512, 320);
    const col = '#' + w.color.toString(16).padStart(6, '0');
    g.strokeStyle = col; g.lineWidth = 3; g.strokeRect(4, 4, 504, 312);
    g.fillStyle = col; g.font = '600 22px monospace'; g.fillText(w.n + ' · ' + w.count + ' VERIFIED ROLES', 26, 46);
    g.fillStyle = '#e8e6f2'; g.font = '500 26px Georgia, serif'; g.fillText(w.label.toUpperCase(), 26, 84);
    let y = 150;
    for (const [co, title, sal] of roles) {
      g.fillStyle = col; g.font = '600 20px monospace'; g.fillText(co.toUpperCase(), 26, y);
      g.fillStyle = '#cfccdf'; g.font = '400 21px Georgia, serif';
      const t = title.length > 38 ? title.slice(0, 37) + '…' : title; g.fillText(t, 26, y + 28);
      if (sal) { g.fillStyle = '#8b93a8'; g.font = '400 18px monospace'; g.fillText(sal, 26, y + 52); }
      y += 86;
    }
    const tx = new THREE.CanvasTexture(c); tx.anisotropy = 4; return tx;
  }
  const panels = [];
  const mirrorMats = [];
  function glowStrip(w, x, y, z, sx, sy, sz) {
    const col = new THREE.Color(w.color).multiplyScalar(0.92);
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8 }));
    m.position.set(x, y, z); scene.add(m);
    const mm = new THREE.Mesh(m.geometry, new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.12 }));
    mm.position.set(x, -y, z); mm.scale.y = -1; scene.add(mm); mirrorMats.push(mm.material);
    return m;
  }
  DATA.worlds.forEach((w, i) => {
    const z = CH0 - i * SEP;
    const light = new THREE.PointLight(w.color, 34, 40, 1.8); light.position.set(0, 5.2, z); scene.add(light);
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
      const tx = panelTexture(w, w.roles);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4), new THREE.MeshBasicMaterial({ map: tx, transparent: true }));
      p.position.set(px, 3.4, z - (k === 0 ? 5 : -5));
      p.rotation.y = px < 0 ? 0.42 : -0.42;
      p.userData = { href: w.roles[k][3] };
      scene.add(p); panels.push(p);
    });
    chambers.push({ w, z, light });
  });

  /* the glass gateway: two slabs that part as you begin to scroll */
  const glassMat = new THREE.MeshPhysicalMaterial({ color: 0xaacdf2, transparent: true, opacity: 0.26, roughness: 0.06, metalness: 0, side: THREE.DoubleSide, depthWrite: false });
  const doorL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 9, 5.6), glassMat);
  const doorR = doorL.clone();
  doorL.position.set(-2.3, 4.5, GATE_Z); doorR.position.set(2.3, 4.5, GATE_Z);
  scene.add(doorL, doorR);
  glowStrip({ color: 0x9fd4ff }, -4.6, 5, GATE_Z - 0.2, 0.14, 8.6, 0.22);
  glowStrip({ color: 0x9fd4ff }, 4.6, 5, GATE_Z - 0.2, 0.14, 8.6, 0.22);

  /* atmosphere: drifting motes */
  const moteGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(300 * 3);
  for (let i = 0; i < 300; i++) { pos[i*3] = (Math.random()-0.5)*36; pos[i*3+1] = Math.random()*10; pos[i*3+2] = -Math.random()*140; }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: 0x9fb4dd, size: 0.09, transparent: true, opacity: 0.5 }));
  scene.add(motes);

  /* end portal */
  const portal = new THREE.Mesh(new THREE.PlaneGeometry(12, 9), new THREE.MeshBasicMaterial({ color: 0xbfd4ff, transparent: true, opacity: 0.2 }));
  portal.position.set(0, 4.5, CH0 - 4 * SEP - 16); scene.add(portal);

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
  let target = Math.min(1, Math.max(0, scrollY / maxScroll())), p = 0;
  addEventListener('scroll', () => { target = Math.min(1, Math.max(0, scrollY / maxScroll())); }, { passive: true });
  addEventListener('resize', () => { cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  const cA = new THREE.Color(0x05070d), cB = new THREE.Color(), fogBase = new THREE.Color(0x05070d);
  let framesDone = 0, verified = false, mx = 0;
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
      p = rm ? target : p + (target - p) * 0.085;
      /* gateway opens over the first 8% of the walk */
      const open = Math.min(1, Math.max(0, p / 0.08));
      doorL.rotation.y = -open * 1.35; doorR.rotation.y = open * 1.35;
      doorL.position.x = -2.3 - open * 2.6; doorR.position.x = 2.3 + open * 2.6;
      const camZ = 5 - p * (Math.abs(CH0 - 4 * SEP) + 34);
      const sway = rm ? 0 : mx * 0.5;
      cam.position.set(sway, 3.9 + Math.sin(p * 9) * 0.12, camZ);
      cam.rotation.y = -sway * 0.06;
      cam.lookAt(sway * 2, 4.2, camZ - 12);
      /* world color drives fog + light */
      const ft = Math.min(4.999, Math.max(0, (p * 5.2) - 0.05));
      const i0 = Math.floor(ft), fr = ft - i0;
      const w0 = DATA.worlds[Math.min(4, i0)], w1 = DATA.worlds[Math.min(4, i0 + 1)];
      cB.setHex(w0.color).lerp(new THREE.Color(w1.color), fr);
      scene.fog.color.copy(fogBase).lerp(cB, 0.13);
      chambers.forEach((ch, i) => { ch.light.intensity = 34 * Math.max(0.10, 1 - Math.abs(ch.z - cam.position.z) / 34); });
      panels.forEach(pn => { pn.material.opacity = Math.min(1, Math.max(0, (-13 - camZ) / 7)); });
      motes.rotation.y = p * 0.6;
      if (!verified) {
        framesDone++;
        if (frameVerified()) {
          verified = true;
          document.body.classList.add('scene-ok');
          p = target = Math.min(1, Math.max(0, scrollY / maxScroll()));
        } else if (framesDone > 90) { renderer = null; return; }
      }
      renderer.render(scene, cam);
    } catch (e) {
      /* any render failure falls back to the default CSS/HTML page */
      renderer = null; goFlat();
    }
  }
  requestAnimationFrame(frame);
})();