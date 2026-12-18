/* AgentJobs — "the symbiote" effect. Loaded on demand by the loader in
   app.js (orb click or typing "venom"). One canvas, no deps, no network. */
(function () {
  "use strict";
  if (window.SymbioteEgg) return;
  var COOLDOWN_MS = 60000;
  var active = null;

  function takeover() {
    if (active) return;
    var reduced = window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    reduced ? endCard() : runTakeover();
  }

  function runTakeover() {
    var canvas = document.createElement("canvas");
    canvas.id = "symbiote-canvas";
    document.documentElement.appendChild(canvas);
    var ctx = canvas.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    function resize() {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    var body = document.body;
    body.style.filter = "grayscale(1) brightness(.3)";
    body.style.transition = "filter 1.2s ease";

    var W = window.innerWidth, H = window.innerHeight;
    var cx = W / 2, cy = H / 2;
    var tendrils = [];
    var rand = Math.random;
    function edgeSpawn() {
      var side = Math.floor(rand() * 4);
      var p = rand();
      if (side === 0) return { x: p * W, y: -10, ax: 0, ay: 1 };
      if (side === 1) return { x: p * W, y: H + 10, ax: 0, ay: -1 };
      if (side === 2) return { x: -10, y: p * H, ax: 1, ay: 0 };
      return { x: W + 10, y: p * H, ax: -1, ay: 0 };
    }
    function spawnTendril(t) {
      var s = edgeSpawn();
      tendrils.push({
        born: t,
        sx: s.x, sy: s.y, ax: s.ax, ay: s.ay,
        speed: (W + H) * 0.11 * (0.55 + rand() * 0.5),
        wob: 24 + rand() * 46, freq: 0.9 + rand() * 1.6,
        phase: rand() * 6.28, drag: 0.10 + rand() * 0.22
      });
    }

    var glints = [];
    var t0 = performance.now();
    var raf, faceShown = false, cardShown = false;

    function frame(now) {
      var t = (now - t0) / 1000;
      if (t < 2.6 && tendrils.length < 34 && rand() < 0.22) spawnTendril(t);
      ctx.fillStyle = "rgba(4,4,8,0.035)";
      ctx.fillRect(0, 0, W, H);
      var i, tr, seg, px, py, j;
      for (i = 0; i < tendrils.length; i++) {
        tr = tendrils[i];
        var prog = Math.min(1, (t - tr.born) * tr.speed / Math.max(W, H));
        var steps = 16;
        for (j = 0; j <= steps * prog; j++) {
          seg = j / steps;
          var k = 1 - Math.pow(1 - seg * prog, 2.2) * (1 - tr.drag);
          var ease = 0.55 + 0.45 * Math.min(1, t / 4);
          px = tr.sx + (cx - tr.sx) * k * ease;
          py = tr.sy + (cy - tr.sy) * k * ease;
          var wig = Math.sin(seg * tr.freq * 6.28 + tr.phase + t * 1.4) *
            tr.wob * (1 - prog * 0.5) * (1 - seg);
          px += tr.ay * wig; py += tr.ax * wig;
          var r = Math.max(2.5, (16 - 11 * seg) * (1 - prog * 0.15));
          ctx.fillStyle = "rgba(7,7,11,0.95)";
          ctx.beginPath();
          ctx.arc(px, py, r, 0, 6.283);
          ctx.fill();
          if (rand() < 0.02) glints.push({ x: px, y: py, born: t });
        }
      }
      for (i = glints.length - 1; i >= 0; i--) {
        var g = glints[i];
        var a = Math.max(0, 0.5 - (t - g.born) * 0.5);
        if (a <= 0) { glints.splice(i, 1); continue; }
        ctx.fillStyle = "rgba(237,236,232," + a.toFixed(3) + ")";
        ctx.fillRect(g.x, g.y, 1.6, 1.6);
      }
      if (t > 4.2) { faceShown = true; }
      if (faceShown) drawFace(ctx, W, H, t);
      if (t > 7.2 && !cardShown) { cardShown = true; endCard(); return; }
      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    function skip() { endCard(); }
    canvas.addEventListener("click", skip);

    active = {
      cleanup: function () {
        cancelAnimationFrame(raf);
        window.removeEventListener("resize", resize);
        canvas.removeEventListener("click", skip);
        cleanupAll();
      }
    };
  }

  function drawFace(ctx, W, H, t) {
    var cx = W / 2, cy = H * 0.46;
    var sway = Math.sin(t * 1.1) * 4;
    var s = Math.max(0.72, Math.min(W, H) / 900);
    var eyeW = 150 * s * 1.2, eyeH = 210 * s * 1.2;
    var gap = eyeW * 1.35;
    ctx.save();
    ctx.shadowColor = "rgba(237,236,232,0.35)";
    ctx.shadowBlur = 18;
    var eyes = [[cx - gap, -0.16], [cx + gap, 0.16]];
    for (var i = 0; i < eyes.length; i++) {
      ctx.save();
      ctx.translate(eyes[i][0] + sway, cy);
      ctx.rotate(eyes[i][1]);
      ctx.fillStyle = "#f4f2ec";
      ctx.beginPath();
      ctx.moveTo(0, -eyeH / 2);
      ctx.bezierCurveTo(eyeW / 2, -eyeH / 3, eyeW / 2.6, eyeH / 2, 0, eyeH / 2);
      ctx.bezierCurveTo(-eyeW / 2.6, eyeH / 2, -eyeW / 2, -eyeH / 3, 0, -eyeH / 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.shadowBlur = 10;
    ctx.strokeStyle = "#f4f2ec";
    ctx.lineWidth = 3 * s;
    ctx.lineJoin = "round";
    var mw = eyeW * 2.6, mx = cx - mw / 2 + sway, my = cy + eyeH * 0.95;
    var teeth = 9;
    ctx.beginPath();
    ctx.moveTo(mx, my);
    for (var j = 1; j <= teeth; j++) {
      ctx.lineTo(mx + mw * j / teeth, my + ((j % 2) ? mw * 0.07 : 0));
    }
    ctx.stroke();
    ctx.restore();
  }

  function endCard() {
    var card = document.createElement("div");
    card.id = "symbiote-card";
    card.innerHTML =
      "<h2>CLAIMED.</h2>" +
      "<p>the symbiote read the job board. it's staying.</p>" +
      '<div class="row">' +
      '<button class="go" type="button">browse jobs</button>' +
      '<button class="free" type="button">release it</button>' +
      "</div>";
    document.documentElement.appendChild(card);
    card.querySelector(".go").addEventListener("click", function () {
      cleanupAll();
      window.location.assign("/jobs/");
    });
    card.querySelector(".free").addEventListener("click", cleanupAll);
    active = { cleanup: cleanupAll };
  }

  function cleanupAll() {
    if (!active) return;
    active = null;
    var body = document.body;
    body.style.filter = "";
    body.style.transition = "";
    var c = document.getElementById("symbiote-canvas");
    if (c && c.parentNode) c.parentNode.removeChild(c);
    var card = document.getElementById("symbiote-card");
    if (card && card.parentNode) card.parentNode.removeChild(card);
    try {
      window.dispatchEvent(new CustomEvent("symbiote:released"));
    } catch (e) { /* older browsers */ }
  }

  window.SymbioteEgg = {
    start: takeover,
    isActive: function () { return !!active; }
  };
})();
