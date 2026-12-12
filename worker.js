// Same Question — two strangers, one question, answers unlock together.
// Single-file Cloudflare Worker + one SQLite-backed Durable Object. No deps.

const QUESTIONS = [
  "What's the best thing that happened to you this week?",
  "What are you pretending not to know?",
  "What did you want to be when you were ten?",
  "What's something you've never told anyone?",
  "What would you do tomorrow if nobody would ever find out?",
  "What made you cry recently, good way or bad?",
  "Who do you miss right now?",
  "What's the most useful thing you learned too late?",
  "What are you most afraid of losing?",
  "What's a small thing that made you smile today?",
  "What's the hardest thing you're carrying right now?",
  "What would your ten-year-old self think of you now?",
  "What do you do when nobody is watching?",
  "What's one risk you're glad you took?",
  "What's the kindest thing a stranger ever did for you?",
  "If today repeated forever, what would you change first?",
  "What advice do you keep giving but never follow?",
  "What's the best meal you've ever had, and who was there?",
  "What's something you're proud of that nobody knows about?",
  "What do you wish you'd said to someone, but didn't?",
  "What's the most beautiful place you've ever stood?",
  "What are you saving up for: money or courage?",
  "Which song takes you straight back to being a teenager?",
  "What's the dumbest way you've ever hurt yourself?",
  "What's something everyone does that you secretly don't get?",
  "What would you tell yourself exactly one year ago?",
  "What's a habit you're trying to build right now?",
  "What's the furthest you've ever been from home?",
  "What's the best thing you've bought for under 500 rupees or 5 dollars?",
  "What do people misunderstand about you?",
  "What's a skill you'd love to have but will probably never learn?",
  "What made you laugh hardest this month?",
  "What's the worst job you've ever had?",
  "If you could ask one person one question, living or dead, what would you ask?",
  "What's something you used to hate that you now love?",
  "What's your weirdest talent?",
  "What would you do with one completely free day?",
  "What's the last risk you didn't take?",
  "What are you looking forward to right now?",
  "What's the best piece of advice you ever ignored?",
];

function qForNow() {
  return QUESTIONS[Math.floor(Date.now() / 86400000) % QUESTIONS.length];
}

const JSONH = { "content-type": "application/json", "cache-control": "no-store" };
const jres = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: JSONH });
const page = (h) => new Response(h, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
const clampText = (v, max) => String(v == null ? "" : v).slice(0, max);

async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (p === "/wall") return page(wallHtml());
    if (p.startsWith("/api/")) {
      return env.MAIN.get(env.MAIN.idFromName("main")).fetch(request);
    }
    return page(homeHtml());
  },
};

export class Main {
  constructor(state, env) {
    this.ctx = state;
    try { this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong")); } catch (e) {}
  }

  async fetch(request) {
    const url = new URL(request.url);
    const p = url.pathname;
    if (p === "/api/pair") return this.pair(await readBody(request));
    if (p === "/api/answer") return this.answer(await readBody(request));
    if (p === "/api/wallchoice") return this.wallChoice(await readBody(request));
    if (p === "/api/leave") return this.leave(await readBody(request));
    if (p === "/api/state") return this.state(url);
    if (p === "/api/wall.json") return this.wallJson();
    if (p === "/api/ws") return this.wsConnect(url);
    return jres({ ok: false });
  }

  async wsConnect(url) {
    const room = clampText(url.searchParams.get("room"), 32);
    const ticket = clampText(url.searchParams.get("ticket"), 64);
    const [rooms, r] = await this.loadRoom(room);
    if (!r || (ticket !== r.a && ticket !== r.b)) return jres({ ok: false }, 403);
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [room]);
    pair[1].serializeAttachment({ room, ticket });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  broadcast(room) {
    for (const ws of this.ctx.getWebSockets(room)) {
      try { ws.send(JSON.stringify({ e: "u" })); } catch (e) {}
    }
  }

  closeRoom(room) {
    for (const ws of this.ctx.getWebSockets(room)) {
      try { ws.close(1000, "expired"); } catch (e) {}
    }
  }

  async prune(rooms, wall) {
    const now = Date.now();
    let dirty = false;
    for (const k of Object.keys(rooms)) {
      if (now - rooms[k].created > 4 * 3600e3) { delete rooms[k]; dirty = true; this.closeRoom(k); }
    }
    if (wall && wall.length > 300) { wall = wall.slice(-300); dirty = true; }
    if (dirty && rooms) await this.ctx.storage.put("rooms", rooms);
    if (dirty && wall) await this.ctx.storage.put("wall", wall);
    return [rooms, wall];
  }

  async pair({ ticket }) {
    ticket = clampText(ticket, 64);
    if (!ticket) return jres({ ok: false }, 400);
    const now = Date.now();
    const rooms0 = (await this.ctx.storage.get("rooms")) || {};
    for (const k of Object.keys(rooms0)) {
      if (rooms0[k].a === ticket || rooms0[k].b === ticket) return jres({ status: "paired", room: k });
    }
    let waiting = (await this.ctx.storage.get("waiting")) || null;
    if (waiting && now - waiting.ts > 120e3) waiting = null;
    if (waiting && waiting.ticket !== ticket) {
      const rooms = (await this.ctx.storage.get("rooms")) || {};
      const room = crypto.randomUUID().slice(0, 8);
      rooms[room] = {
        q: qForNow(), a: waiting.ticket, b: ticket,
        aAns: null, bAns: null, aWall: null, bWall: null,
        posted: false, aSeen: now, bSeen: now, created: now,
      };
      await this.ctx.storage.put("rooms", rooms);
      await this.ctx.storage.delete("waiting");
      this.broadcast(room);
      return jres({ status: "paired", room });
    }
    if (waiting && waiting.ticket === ticket) return jres({ status: "waiting" });
    await this.ctx.storage.put("waiting", { ticket, ts: now });
    return jres({ status: "waiting" });
  }

  async loadRoom(room) {
    const rooms = (await this.ctx.storage.get("rooms")) || {};
    return [rooms, rooms[room] || null];
  }

  async answer({ ticket, room, text }) {
    room = clampText(room, 32); ticket = clampText(ticket, 64);
    const [rooms, r] = await this.loadRoom(room);
    if (!r) return jres({ ok: false, status: "gone" }, 404);
    const side = ticket === r.a ? "a" : ticket === r.b ? "b" : null;
    if (!side) return jres({ ok: false }, 403);
    r[side + "Ans"] = clampText(text, 600).trim() || null;
    r[side + "Seen"] = Date.now();
    await this.ctx.storage.put("rooms", rooms);
    this.broadcast(room);
    return jres({ ok: true });
  }

  async wallChoice({ ticket, room, yes }) {
    room = clampText(room, 32); ticket = clampText(ticket, 64);
    const [rooms, r] = await this.loadRoom(room);
    if (!r) return jres({ ok: false }, 404);
    const side = ticket === r.a ? "a" : ticket === r.b ? "b" : null;
    if (!side) return jres({ ok: false }, 403);
    r[side + "Wall"] = !!yes;
    r[side + "Seen"] = Date.now();
    await this.ctx.storage.put("rooms", rooms);
    this.broadcast(room);
    return jres({ ok: true });
  }

  async leave({ ticket, room }) {
    room = clampText(room, 32); ticket = clampText(ticket, 64);
    const [rooms, r] = await this.loadRoom(room);
    if (!r) return jres({ ok: true });
    const side = ticket === r.a ? "a" : ticket === r.b ? "b" : null;
    if (!side) return jres({ ok: true });
    r[side + "Seen"] = 0;
    await this.ctx.storage.put("rooms", rooms);
    this.broadcast(room);
    return jres({ ok: true });
  }

  async state(url) {
    const room = clampText(url.searchParams.get("room"), 32);
    const ticket = clampText(url.searchParams.get("ticket"), 64);
    const [rooms, r] = await this.loadRoom(room);
    if (!r) return jres({ status: "gone" });
    const side = ticket === r.a ? "a" : ticket === r.b ? "b" : null;
    if (!side) return jres({ status: "gone" });
    const other = side === "a" ? "b" : "a";
    const now = Date.now();
    r[side + "Seen"] = now;
    await this.ctx.storage.put("rooms", rooms);
    const revealed = !!(r.aAns && r.bAns);
    if (revealed && r.aWall && r.bWall && !r.posted) {
      const wall = (await this.ctx.storage.get("wall")) || [];
      wall.push({ q: r.q, a: r.aAns, b: r.bAns, d: now });
      await this.ctx.storage.put("wall", wall.slice(-300));
      r.posted = true;
      this.broadcast(room);
      await this.ctx.storage.put("rooms", rooms);
    }
    const partnerGone = r[other + "Seen"] === 0 || now - r[other + "Seen"] > 90e3;
    return jres({
      status: "room",
      question: r.q,
      submitted: !!r[side + "Ans"],
      partnerSubmitted: !!r[other + "Ans"],
      revealed,
      myAnswer: revealed ? r[side + "Ans"] : null,
      theirAnswer: revealed ? r[other + "Ans"] : null,
      myWall: r[side + "Wall"],
      partnerWall: revealed ? r[other + "Wall"] : null,
      posted: r.posted,
      partnerGone,
    });
  }

  async wallJson() {
    let wall = (await this.ctx.storage.get("wall")) || [];
    // one-time cleanup: drop test entries from launch-night QA
    const clean = wall.filter(e => !(e && e.a === "from A" && e.b === "from B"));
    if (clean.length !== wall.length) { wall = clean; await this.ctx.storage.put("wall", wall); }
    return jres({ entries: wall.slice(-100).reverse() });
  }
}

function shell(inner, extraHead = "") {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Same Question — two strangers, one question</title>
<meta name="description" content="You and a random stranger get the same question. You each answer blind. When you both lock in, both answers unlock together.">
${extraHead}
<style>
  :root{
    --bg:#FAF3E4; --ink:#33261A; --muted:#7A6A58; --accent:#F2C14E; --card:#FFFDF6;
  }
  *{box-sizing:border-box; margin:0; padding:0}
  html,body{height:100%}
  body{
    background:var(--bg); color:var(--ink);
    font-family:ui-sans-serif,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;
    -webkit-font-smoothing:antialiased; display:flex; flex-direction:column; min-height:100vh;
  }
  a{color:inherit}
  .top{display:flex; justify-content:space-between; align-items:center; padding:14px 20px; font-size:13px; color:var(--muted)}
  .top a{text-decoration:underline; text-underline-offset:3px}
  main{flex:1; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; padding:24px 20px 48px; max-width:620px; margin:0 auto; width:100%}
  .tile{width:64px;height:64px;border-radius:16px;background:var(--accent);border:2.5px solid var(--ink);box-shadow:0 4px 0 var(--ink);display:flex;align-items:center;justify-content:center;margin-bottom:14px}
  .appname{font-weight:800; font-size:15px; letter-spacing:.02em; margin-bottom:34px}
  h1{font-size:clamp(2.3rem,8vw,4rem); font-weight:800; letter-spacing:-.03em; line-height:1.05; margin-bottom:18px}
  .lede{color:var(--muted); font-size:16.5px; line-height:1.65; max-width:44ch; margin:0 auto 30px}
  .btn{
    display:inline-block; background:var(--accent); color:var(--ink); border:2.5px solid var(--ink);
    box-shadow:0 5px 0 var(--ink); border-radius:14px; padding:16px 34px; font-size:17px; font-weight:800;
    cursor:pointer; transition:transform .06s ease, box-shadow .06s ease; font-family:inherit; text-decoration:none;
  }
  .btn:hover{transform:translateY(2px); box-shadow:0 3px 0 var(--ink)}
  .btn:active{transform:translateY(5px); box-shadow:0 0 0 var(--ink)}
  .btn.small{padding:11px 20px; font-size:14.5px}
  .btn.ghost{background:var(--card)}
  .foot{padding:18px; text-align:center; color:var(--muted); font-size:13px}
  .foot a{text-decoration:underline; text-underline-offset:3px}
  .dots::after{content:""; animation:dots 1.4s steps(4,end) infinite}
  @keyframes dots{0%{content:""}25%{content:"."}50%{content:".."}75%{content:"..."}}
  .qcard{background:var(--card); border:2.5px solid var(--ink); border-radius:18px; box-shadow:0 5px 0 var(--ink); padding:28px 24px; margin:8px 0 22px; width:100%}
  .qlabel{font-size:12px; letter-spacing:.14em; text-transform:uppercase; color:var(--muted); font-weight:700; margin-bottom:10px}
  .qtext{font-size:clamp(1.3rem,4.5vw,1.7rem); font-weight:800; line-height:1.3}
  textarea{
    width:100%; min-height:130px; resize:vertical; background:var(--card); border:2.5px solid var(--ink);
    border-radius:14px; padding:14px; font:inherit; font-size:16px; color:var(--ink); box-shadow:0 4px 0 var(--ink);
  }
  textarea:focus{outline:3px solid var(--accent)}
  .count{font-size:12px; color:var(--muted); margin-top:8px; text-align:right}
  .note{font-size:13.5px; color:var(--muted); margin-top:14px; line-height:1.5}
  .answers{display:grid; grid-template-columns:1fr; gap:14px; width:100%}
  @media(min-width:560px){.answers{grid-template-columns:1fr 1fr}}
  .ans{background:var(--card); border:2.5px solid var(--ink); border-radius:16px; box-shadow:0 4px 0 var(--ink); padding:18px; text-align:left; font-size:15.5px; line-height:1.55; white-space:pre-wrap; word-break:break-word}
  .ans .who{display:block; font-size:11px; letter-spacing:.12em; text-transform:uppercase; font-weight:800; color:var(--muted); margin-bottom:8px}
  .ans.theirs{background:#FDEBDD}
  .row{display:flex; gap:12px; justify-content:center; flex-wrap:wrap; margin-top:22px}
  .hidden{display:none !important}
  .big{font-size:clamp(1.6rem,5vw,2.2rem); font-weight:800; letter-spacing:-.02em; margin-bottom:12px}
  .wallitem{background:var(--card); border:2.5px solid var(--ink); border-radius:18px; box-shadow:0 5px 0 var(--ink); padding:22px; width:100%; text-align:left; margin-bottom:18px}
  .wallitem .q{font-weight:800; font-size:16px; margin-bottom:12px; line-height:1.35}
  .wallitem .pair{display:grid; grid-template-columns:1fr; gap:10px}
  @media(min-width:560px){.wallitem .pair{grid-template-columns:1fr 1fr}}
  .wallitem .a{background:var(--bg); border:2px solid var(--ink); border-radius:12px; padding:12px 14px; font-size:14.5px; line-height:1.5; white-space:pre-wrap; word-break:break-word}
  .wallitem .date{font-size:11px; color:var(--muted); margin-top:10px; letter-spacing:.08em; text-transform:uppercase}
</style>
</head>
<body>
<div class="top"><span>no names. no sign-up. no chat.</span><a href="/wall">the wall</a></div>
${inner}
</body>
</html>`;
}

const LOGO = `<div class="tile"><svg width="34" height="34" viewBox="0 0 34 34" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><rect x="3" y="4" width="20" height="14" rx="4" fill="#FFFDF6" stroke="#33261A" stroke-width="2.4"/><circle cx="9.5" cy="11" r="1.6" fill="#33261A"/><circle cx="14.5" cy="11" r="1.6" fill="#33261A"/><circle cx="19.5" cy="11" r="1.6" fill="#33261A"/><rect x="14" y="16" width="17" height="12" rx="4" fill="#F6A6B8" stroke="#33261A" stroke-width="2.4"/><path d="M18 28l-2.5 3.5V28" fill="#F6A6B8" stroke="#33261A" stroke-width="2.4" stroke-linejoin="round"/></svg></div>`;

function homeHtml() {
  const inner = `
<main>
  <section id="s-landing">
    ${LOGO}
    <div class="appname">Same Question</div>
    <h1>One question.<br>Two strangers.</h1>
    <p class="lede">You and a random stranger get the same question. You each answer blind. When you both lock in, both answers unlock together. No names, no sign-up, no chat.</p>
    <button class="btn" id="go">Get Paired</button>
    <p class="note">Today's question changes every day at midnight UTC. Nobody sees anything until both of you commit.</p>
  </section>

  <section id="s-queue" class="hidden">
    <div class="big">Looking for a stranger<span class="dots"></span></div>
    <p class="lede" id="qtimer">0 seconds</p>
    <button class="btn ghost small" id="cancelq">Never mind</button>
  </section>

  <section id="s-writing" class="hidden">
    <div class="qcard"><div class="qlabel">Today's question</div><div class="qtext" id="question"></div></div>
    <textarea id="answer" maxlength="600" placeholder="Write it honestly. Nobody sees it yet."></textarea>
    <div class="count"><span id="ccount">0</span>/600</div>
    <div class="row"><button class="btn" id="lock">Lock it in</button></div>
    <p class="note">Blind box: your answer stays sealed until your stranger locks in too. Then both open together.</p>
  </section>

  <section id="s-waiting" class="hidden">
    <div class="big">Locked in<span class="dots"></span></div>
    <p class="lede">Waiting for your stranger to lock their answer.</p>
    <div class="qcard"><div class="qlabel">Sealed until you both commit</div><div class="qtext" id="qecho"></div></div>
  </section>

  <section id="s-reveal" class="hidden">
    <div class="qcard"><div class="qlabel">The question</div><div class="qtext" id="qecho2"></div></div>
    <div class="answers">
      <div class="ans"><span class="who">Yours</span><span id="mine"></span></div>
      <div class="ans theirs"><span class="who">Theirs</span><span id="theirs"></span></div>
    </div>
    <div class="row" id="wallrow">
      <button class="btn" id="postwall">Post it to the wall</button>
      <button class="btn ghost" id="keep">Keep it between us</button>
    </div>
    <p class="note" id="wallnote">It goes up only if you both choose to post.</p>
  </section>

  <section id="s-posted" class="hidden">
    <div class="big">You're on the wall.</div>
    <p class="lede">Your two answers are up there, anonymous, for anyone wandering in.</p>
    <div class="row">
      <a class="btn small" href="/wall">See the wall</a>
      <button class="btn ghost small" id="again1">Pair with someone new</button>
    </div>
  </section>

  <section id="s-kept" class="hidden">
    <div class="big">Kept between the two of you.</div>
    <p class="lede">Nothing went anywhere. Sometimes that's the right ending.</p>
    <div class="row"><button class="btn ghost small" id="again2">Pair with someone new</button></div>
  </section>

  <section id="s-notboth" class="hidden">
    <div class="big">It stayed between the two of you.</div>
    <p class="lede">The wall needs both of you to say yes. Nothing was posted.</p>
    <div class="row"><button class="btn ghost small" id="again3">Pair with someone new</button></div>
  </section>

  <section id="s-gone" class="hidden">
    <div class="big">Your stranger slipped away.</div>
    <p class="lede">Happens to the best of pairs. Your answer was never shown to anyone.</p>
    <div class="row"><button class="btn" id="again4">Find another stranger</button></div>
  </section>
</main>
<div class="foot">a one-night spinoff inspired by <a href="https://twostrangers.pages.dev" rel="noopener">TwoStrangers</a></div>
<script>
(function(){
  var S = {
    landing: document.getElementById('s-landing'),
    queue: document.getElementById('s-queue'),
    writing: document.getElementById('s-writing'),
    waiting: document.getElementById('s-waiting'),
    reveal: document.getElementById('s-reveal'),
    posted: document.getElementById('s-posted'),
    kept: document.getElementById('s-kept'),
    notboth: document.getElementById('s-notboth'),
    gone: document.getElementById('s-gone')
  };
  var room = null, mode = 'landing', timer = null, startedAt = 0, stopped = false, ws = null, wsClosing = false;
  function show(name){ for (var k in S) S[k].classList.add('hidden'); if (S[name]) S[name].classList.remove('hidden'); mode = name; }
  function ticket(){ var t = sessionStorage.getItem('sq_t'); if (!t){ t = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()) + Date.now()); sessionStorage.setItem('sq_t', t); } return t; }
  function post(path, body){ return fetch(path, { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body) }).then(function(r){ return r.json(); }); }
  function stopAll(){ stopped = true; if (timer){ clearInterval(timer); timer = null; } if (ws){ wsClosing = true; try { ws.close(); } catch(e){} ws = null; } }
  function startLoop(fn, ms){ stopLoop(); stopped = false; timer = setInterval(fn, ms); fn(); }
  function stopLoop(){ if (timer){ clearInterval(timer); timer = null; } }
  function reset(){ room = null; stopAll(); show('landing'); }

  document.getElementById('go').onclick = startQueue;
  document.getElementById('cancelq').onclick = function(){ stopAll(); reset(); };
  ['again1','again2','again3','again4'].forEach(function(id){ var el = document.getElementById(id); if (el) el.onclick = startQueue; });

  function startQueue(){
    show('queue'); startedAt = Date.now();
    startLoop(function(){
      document.getElementById('qtimer').textContent = Math.round((Date.now()-startedAt)/1000) + ' seconds';
      post('/api/pair', { ticket: ticket() }).then(function(d){
        if (stopped) return;
        if (d.status === 'paired'){ room = d.room; stopLoop(); openRoom(); }
      }).catch(function(){});
    }, 2500);
  }

  function openRoom(){
    fetch('/api/state?room=' + encodeURIComponent(room) + '&ticket=' + encodeURIComponent(ticket())).then(function(r){ return r.json(); }).then(function(d){
      if (stopped || d.status !== 'room'){ return; }
      document.getElementById('question').textContent = d.question;
      show('writing');
    });
  }

  var ta = document.getElementById('answer');
  ta.addEventListener('input', function(){ document.getElementById('ccount').textContent = ta.value.length; });
  document.getElementById('lock').onclick = function(){
    var v = ta.value.trim();
    if (!v) return;
    post('/api/answer', { ticket: ticket(), room: room, text: v }).then(function(){
      document.getElementById('qecho').textContent = document.getElementById('question').textContent;
      document.getElementById('qecho2').textContent = document.getElementById('question').textContent;
      show('waiting');
      connectWS();
    });
  };

  function connectWS(){
    try {
      wsClosing = false;
      ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/api/ws?room=' + encodeURIComponent(room) + '&ticket=' + encodeURIComponent(ticket()));
      ws.onopen = function(){ if (!stopped) startLoop(poll, 60000); };
      ws.onmessage = function(ev){ if (stopped) return; if (String(ev.data).indexOf('"e":"u"') !== -1) poll(); };
      ws.onclose = function(){ if (!wsClosing && !stopped) startLoop(poll, 3000); };
      ws.onerror = ws.onclose;
    } catch (e) { startLoop(poll, 3000); }
  }

  function poll(){
    fetch('/api/state?room=' + encodeURIComponent(room) + '&ticket=' + encodeURIComponent(ticket())).then(function(r){ return r.json(); }).then(function(d){
      if (stopped || d.status !== 'room') return;
      if (d.partnerGone){ stopAll(); show(d.revealed ? 'notboth' : 'gone'); return; }
      if (d.revealed){
        document.getElementById('mine').textContent = d.myAnswer;
        document.getElementById('theirs').textContent = d.theirAnswer;
        if (d.posted){ stopAll(); show('posted'); return; }
        if (mode !== 'reveal'){ show('reveal'); }
        if (d.myWall === true && d.partnerWall === false){ stopAll(); show('notboth'); return; }
        if (d.myWall === true && d.partnerWall !== true){
          document.getElementById('wallrow').classList.add('hidden');
          document.getElementById('wallnote').textContent = 'waiting to see if they will post it too...';
        }
        if (d.myWall === false || d.partnerWall === false){ if (d.partnerWall === false && d.myWall !== false){ stopAll(); show('notboth'); } }
      } else if (d.partnerSubmitted && !d.submitted){ /* keep waiting */ }
    }).catch(function(){});
  }

  document.getElementById('postwall').onclick = function(){
    post('/api/wallchoice', { ticket: ticket(), room: room, yes: true }).then(function(){
      document.getElementById('wallrow').classList.add('hidden');
      document.getElementById('wallnote').textContent = 'waiting to see if they will post it too...';
    });
  };
  document.getElementById('keep').onclick = function(){
    post('/api/wallchoice', { ticket: ticket(), room: room, yes: false }).then(function(){ stopAll(); show('kept'); });
  };
})();
</script>`;
  return shell(inner);
}

function esc(s) {
  return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function wallHtml() {
  const inner = `
<main>
  <section style="width:100%">
    ${LOGO}
    <div class="appname">Same Question</div>
    <h1 style="font-size:clamp(1.9rem,6vw,3rem)">The Wall</h1>
    <p class="lede">Anonymous answer pairs, posted only when both strangers agreed. One question a day.</p>
    <div id="walllist" style="width:100%; margin-top:26px"></div>
    <div class="row"><a class="btn ghost small" href="/">Get paired</a></div>
  </section>
</main>
<div class="foot">a one-night spinoff inspired by <a href="https://twostrangers.pages.dev" rel="noopener">TwoStrangers</a></div>
<script>
(function(){
  function esc(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\"/g,'&quot;'); }
  function render(list){
    var el = document.getElementById('walllist');
    if (!list.length){ el.innerHTML = '<p class="lede" style="margin-top:6px">The wall is empty. Be the first pair tonight.</p>'; return; }
    el.innerHTML = list.map(function(e){
      return '<div class="wallitem"><div class="q">' + esc(e.q) + '</div><div class="pair"><div class="a">' + esc(e.a) + '</div><div class="a">' + esc(e.b) + '</div></div><div class="date">' + new Date(e.d).toISOString().slice(0,10) + '</div></div>';
    }).join('');
  }
  function load(){ fetch('/api/wall.json').then(function(r){ return r.json(); }).then(function(d){ render(d.entries || []); }); }
  load();
  setInterval(load, 30000);
})();
</script>`;
  return shell(inner);
}
