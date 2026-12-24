import json, re, sys, time, hashlib
from urllib.request import urlopen, Request
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else "https://walkin-preview.agent-jobs.pages.dev/walkin/"
BASE = URL.split("/walkin/")[0]
SHOTS = "/workspace/agentjobs-verify/qa_shots/"
LOCAL = "/workspace/agentjobs-verify/"
res = []
def ok(name, cond, detail=""):
    res.append(("PASS" if cond else "FAIL", name, str(detail)[:300]))

CONTRAST_JS = """
() => {
  const lum = (rgb) => {
    const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
  };
  const parse = (s) => (s.match(/[\\d.]+/g) || []).map(Number);
  const eff = (el) => {
    let e = el;
    const stack = [];
    while (e && e !== document.documentElement) {
      const c = parse(getComputedStyle(e).backgroundColor);
      if (c.length && (c.length < 4 || c[3] > 0)) stack.push([c, c.length > 3 ? c[3] : 1]);
      e = e.parentElement;
    }
    stack.push([parse(getComputedStyle(document.body).backgroundColor), 1]);
    let out = [0, 0, 0];
    for (let i = stack.length - 1; i >= 0; i--) {
      const [c, a] = stack[i];
      out = c.slice(0, 3).map((v, j) => v * a + out[j] * (1 - a));
    }
    return out;
  };
  const check = (sel) => {
    const el = document.querySelector(sel);
    if (!el) return [sel, 'missing'];
    const cs = getComputedStyle(el);
    const fg = parse(cs.color).slice(0, 3);
    const bg = eff(el);
    const ratio = (Math.max(lum(fg), lum(bg)) + 0.05) / (Math.min(lum(fg), lum(bg)) + 0.05);
    return [sel, cs.backgroundColor, cs.color, Math.round(ratio * 10) / 10];
  };
  const sels = ['#save-search', '#digest-go', '.explorer select', '.jc-trust', '.plaque span', '.consent', '.medbar span', '.kicker', '.lede', '.wlinks a'];
  return sels.map(check);
}
"""

BOARD = json.loads(urlopen(Request(BASE + "/walkin/data/board.json?v=" + str(time.time()), headers={"User-Agent": "Mozilla/5.0"})).read())
WORLDS = {w["id"]: w for w in BOARD["worlds"]}

# ---- live canonical pages: the truth the worlds must match ----
CANON = {
    "w-agents": "https://agent-jobs.pages.dev/jobs/agent-systems/",
    "w-mcp": "https://agent-jobs.pages.dev/jobs/mcp-engineer/",
    "w-evals": "https://agent-jobs.pages.dev/jobs/evals/",
    "w-infra": "https://agent-jobs.pages.dev/jobs/infrastructure/",
    "w-remote": "https://agent-jobs.pages.dev/jobs/remote/",
}
canon_count = {}
try:
    for wid, u in CANON.items():
        html = urlopen(Request(u, headers={"User-Agent": "Mozilla/5.0"})).read().decode("utf-8", "ignore")
        m = re.search(r"([\d,]+)\s+verified roles", html)
        canon_count[wid] = int(m.group(1).replace(",", "")) if m else None
    ok("canonical pages read", all(canon_count.get(w) for w in CANON), str(canon_count))
except Exception as e:
    ok("canonical pages read", False, repr(e)[:200])
for wid in CANON:
    ok("world count == canonical page (%s)" % wid, WORLDS[wid]["count"] == canon_count.get(wid),
       "board=%s canonical=%s" % (WORLDS[wid]["count"], canon_count.get(wid)))

with sync_playwright() as pw:
    b = pw.chromium.launch(headless=True)

    # ---------- desktop ----------
    ctx = b.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx.new_page()
    pg.goto(URL, wait_until="networkidle", timeout=60000)
    pg.wait_for_timeout(1500)

    # 1 single primary green CTA, ghosts 1px
    prim = pg.evaluate("() => [...document.querySelectorAll('.btn.primary')].map(b => [b.textContent.trim(), getComputedStyle(b).backgroundColor, getComputedStyle(b).borderWidth])")
    ok("1: one primary green CTA", len(prim) == 1 and "Walk the floor" in prim[0][0], str(prim))
    ghost = pg.evaluate("() => [...document.querySelectorAll('.btn.ghost')].map(b => getComputedStyle(b).borderWidth)")
    ok("1: ghost buttons 1px", ghost and all(g == "1px" for g in ghost), str(ghost[:5]))

    # 5 serif + italic, no monospace
    fonts = pg.evaluate("""() => {
      const out = [];
      document.querySelectorAll('section.world').forEach(s => {
        const h = s.querySelector('h2'); const em = s.querySelector('h2 em');
        const mono = [...s.querySelectorAll('*')].find(e => /mono/i.test(getComputedStyle(e).fontFamily));
        out.push([s.id, !!h && /serif|Georgia/i.test(getComputedStyle(h).fontFamily), !!em && getComputedStyle(em).fontStyle === 'italic', !!mono]);
      });
      return out;
    }""")
    ok("5: serif + italic in every world, no monospace", all(r[1] and r[2] and not r[3] for r in fonts), str(fonts))

    # 3 dropdowns
    dd = pg.evaluate("""() => [...document.querySelectorAll('.explorer select')].map(s => {
      const cs = getComputedStyle(s); return [cs.borderTopWidth, cs.backgroundColor];
    })""")
    ok("3: dropdowns 1px border, lighter surface", len(dd) == 3 and all(d[0] == "1px" and "56" in d[1] for d in dd), str(dd))

    # 4 rail floating dots only
    rail = pg.evaluate("""() => [...document.querySelectorAll('.jmap a')].map(a => {
      let vis = 0; a.childNodes.forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) vis += 1; });
      return [vis, !!a.querySelector('i'), !!a.querySelector('.sr-only')];
    })""")
    ok("4: rail is floating dots only", rail and all(r[0] == 0 and r[1] and r[2] for r in rail), str(rail[:6]))

    # 11 counts from board JSON, no hardcoded re-checked wording
    hero = pg.inner_text(".hero .stats")
    ok("11: hero counts live", "2,866" in hero and "85" in hero, hero[:160])
    ok("11: no re-checked wording in hero", "re-checked" not in hero, hero[:160])
    body_txt = pg.inner_text("body")
    ok("11: no hardcoded written counts", ("Nine openings" not in body_txt and "Four hundred" not in body_txt), "")

    # kickers + medbars == canonical + board.json
    for wid, num in [("w-agents", "138"), ("w-mcp", "9"), ("w-evals", "65"), ("w-infra", "426"), ("w-remote", "612")]:
        kick = pg.inner_text("section#%s .kicker" % wid).lower()
        ok("kicker shows %s (%s)" % (num, wid), ("%s verified roles" % num) in kick, kick[:90])
    for wid in CANON:
        w = WORLDS[wid]
        med = pg.inner_text("section#%s .medbar" % wid)
        hu = lambda x: int(x + 0.5)
        exp = "US$ posted (%d bands) · $%dK–$%dK" % (w["postedBands"], hu(w["rangeLow"] / 1000), hu(w["rangeHigh"] / 1000))
        ok("14: medbar matches board (%s)" % wid, ("$%dK" % hu(w["median"] / 1000)) in med and exp in med and "median posted pay" in med.lower(), med[:140] + " | exp: " + exp)

    # 2 microtext contrast (computed, real art behind)
    gh = pg.evaluate(CONTRAST_JS)
    for row in gh:
        if row[1] == "missing":
            ok("2: contrast " + row[0], False, "missing")
        else:
            ok("2: contrast " + row[0], row[3] >= 4.5, "ratio=%s" % row[3])
    # 2 worst-case art: white behind the scrim must still pass for every text class
    scrim = pg.evaluate("""() => {
      const s = document.querySelector('#w-mcp .scene .scrim');
      if (!s) return null;
      const cs = getComputedStyle(s).backgroundImage;
      const alphas = [...cs.matchAll(/rgba\\(([^)]+)\\)/g)].map(m => parseFloat(m[1].split(',')[3]));
      return { present: true, maxAlpha: Math.max(...alphas) };
    }""")
    ok("2: constant dark scrim present", bool(scrim and scrim["maxAlpha"] >= 0.85), str(scrim))
    if scrim and scrim["maxAlpha"] >= 0.85:
        import math
        def lum(rgb):
            def f(c):
                c /= 255
                return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
            return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2])
        a = scrim["maxAlpha"]
        bgw = [a * 5 + (1 - a) * 255, a * 7 + (1 - a) * 255, a * 13 + (1 - a) * 255]
        lb = lum(bgw)
        for name, fg in [("ink", (237, 236, 232)), ("faint", (160, 170, 190)), ("green-2", (120, 220, 110))]:
            lf = lum(fg)
            r = (max(lf, lb) + 0.05) / (min(lf, lb) + 0.05)
            ok("2: worst-case white art behind scrim: %s" % name, r >= 4.5, "ratio=%.1f" % r)

    # 12 command dock: evals / mcp / $200k+
    def dock_test(q):
        pg.fill("#dock", q)
        pg.wait_for_timeout(450)
        vis = pg.evaluate("""(q) => {
          const worlds = [...document.querySelectorAll('section.world')];
          const visw = worlds.filter(w => !w.classList.contains('is-off')).map(w => w.id);
          const off = [...document.querySelectorAll('.jobcard.is-off')];
          const allHidden = off.every(c => getComputedStyle(c).display === 'none');
          const cnt = document.getElementById('dock-count').textContent;
          return { visw, allHidden, cnt, offCount: off.length };
        }""", q)
        pg.keyboard.press("Escape")
        pg.wait_for_timeout(300)
        return vis
    v = dock_test("mcp")
    ok("12: dock 'mcp' keeps MCP world", "w-mcp" in v["visw"] and len(v["visw"]) <= 2 and v["allHidden"], str(v)[:200])
    v = dock_test("evals")
    ok("12: dock 'evals' keeps Evals world", "w-evals" in v["visw"] and v["allHidden"], str(v)[:200])
    v = dock_test("$200k+")
    ok("12: dock '$200k+' pay filter matches", "floor roles match" in v["cnt"] and not v["cnt"].startswith("No floor role"), str(v)[:200])

    # 15 trust rows on every card
    trust = pg.evaluate("""() => [...document.querySelectorAll('.jobcard')].map(c => {
      const t = c.querySelector('.jc-trust'); const a = c.querySelector('.jc-src');
      return [!!t, !!a, (t ? t.textContent : '').slice(0, 60), c.getAttribute('data-firstseen')];
    })""")
    ok("15: every card carries a trust row + original source link", trust and all(t[0] and t[1] for t in trust), "%d cards" % len(trust))
    ok("15: trust rows honest (hand date only on seed cards)", trust and all(
        (("Hand-checked" in t[2]) == (t[3] <= "2026-12-10")) and ("original posting" in t[2] or t[1]) for t in trust),
        str([t[2][:24] for t in trust][:4]))

    # 13 ribbon strictly from ingest date
    rib = pg.evaluate("""() => {
      const cards = [...document.querySelectorAll('.jobcard')];
      const withNew = cards.filter(c => c.getAttribute('data-firstseen') >= '2026-12-17');
      const without = cards.filter(c => c.getAttribute('data-firstseen') < '2026-12-17');
      const hasRibbon = c => !!c.querySelector('.jc-new');
      return { withNew: withNew.map(hasRibbon), without: without.map(hasRibbon) };
    }""")
    ok("13: ribbon == ingest date only", all(rib["withNew"]) and not any(rib["without"]), str(rib)[:200])

    # 9 plaques: hover + keyboard focus, top 3 with pay or not-disclosed + verified date
    pl = pg.locator(".plaque").first
    pl.hover(); pg.wait_for_timeout(600)
    hc = pg.evaluate("() => { const h = document.querySelector('.plaque .hovercard'); return h ? h.textContent : null; }")
    ok("9: plaque hover card top 3", bool(hc) and "top 3" in hc, (hc or "")[:160])
    ok("9: plaque card verified dates", bool(hc) and "verified" in hc, "")
    ok("9: plaque card pay band or not disclosed", bool(hc) and ("$" in hc or "not disclosed" in hc), (hc or "")[:160])
    focus_card = pg.evaluate("""() => {
      const p = document.querySelector('.plaque'); p.focus();
      return new Promise(r => setTimeout(() => {
        const h = p.querySelector('.hovercard');
        r(h ? getComputedStyle(h).opacity : null);
      }, 500));
    }""")
    ok("9: plaque focus-within shows card", focus_card == "1", str(focus_card))

    # 16 save search + persistence + /saved link + rail on return
    pg.fill("#dock", "mcp"); pg.wait_for_timeout(400)
    pg.click("#save-search"); pg.wait_for_timeout(300)
    saved = pg.evaluate("() => JSON.parse(localStorage.getItem('agentjobs_saved_searches_v1')||'[]')")
    ok("16: save search writes localStorage", len(saved) >= 1, "entries=%d" % len(saved))
    ok("16: /saved link present", pg.evaluate("() => !!document.querySelector('a.saved-link[href*=\"/saved\"]')"), "")
    pg.evaluate("() => { const c = document.querySelector('.jobcard a.jc-link'); if (c) c.click(); }")
    pg.wait_for_timeout(1500)
    pg.goto(URL, wait_until="networkidle"); pg.wait_for_timeout(1500)
    saved2 = pg.evaluate("() => JSON.parse(localStorage.getItem('agentjobs_saved_searches_v1')||'[]').length")
    rv = pg.evaluate("() => ({ hidden: document.getElementById('rv').hidden, cards: document.querySelectorAll('#rv-cards .rv-card').length })")
    ok("16: save-search persists across reload", saved2 >= 1, "entries=%d" % saved2)
    ok("16: recently-viewed rail on return", (not rv["hidden"]) and rv["cards"] >= 1, str(rv))

    # 10 begin again
    pg.evaluate("() => window.scrollTo(0, document.body.scrollHeight)")
    pg.wait_for_timeout(800)
    pg.click("#begin-again")
    pg.wait_for_timeout(2500)
    sy = pg.evaluate("() => window.scrollY")
    ok("10: begin-again loops to the gateway", sy < 200, "scrollY=%d" % sy)

    # 17 no ambient toggle, no audio
    audio = pg.evaluate("() => [...document.querySelectorAll('audio, button[id*=ambien], button[id*=sound], [aria-label*=ambient i]')].length")
    ok("17: no ambient/audio toggle exists (blocked honestly)", audio == 0, "found=%d" % audio)

    # 20 JSON-LD
    jld = pg.evaluate("() => { const e = document.querySelector('script[type=\"application/ld+json\"]'); return e ? JSON.parse(e.textContent) : null; }")
    items = (jld or {}).get("mainEntity", {}).get("itemListElement", [])
    ok("20: JSON-LD lists 15 linked roles", len(items) == 15 and all(str(i.get("url", "")).startswith("https://agent-jobs.pages.dev/jobs/") for i in items), "items=%d" % len(items))

    # 7 motion audit: every transition 0.4-0.7s + cubic-bezier(.22,1,.36,1)
    motion = pg.evaluate("""() => {
      const bad = [];
      for (const sheet of document.styleSheets) {
        let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
        for (const r of rules) {
          const t = r.cssText || '';
          const m = t.match(/transition:\\s*([^;}]+)/g) || [];
          for (const d of m) {
            if (/transition:\\s*none/.test(d)) continue;
            const dur = [...d.matchAll(/([\\d.]+)s/g)].map(x => parseFloat(x[1]));
            if (!dur.length || dur.some(x => x < 0.4 - 1e-9 || x > 0.7 + 1e-9) || !d.replace(/\s+/g, '').replace(/0\./g, '.').includes('cubic-bezier(.22,1,.36,1)')) bad.push(d.slice(0, 160));
          }
        }
      }
      const kb = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } })
        .filter(r => /animation:\s*kb\b/.test(r.cssText || '')).map(r => r.cssText);
      return { bad, kb };
    }""")
    ok("7: all UI transitions 400-700ms cubic-bezier(.22,1,.36,1)", len(motion["bad"]) == 0, str(motion["bad"][:4]))
    kbtxt = " ".join(motion["kb"])
    kbcalc = pg.evaluate("""() => { const s = document.querySelector('#w-agents .scene'); const a = s ? getComputedStyle(s) : null; return a ? { name: a.animationName, dur: a.animationDuration, dir: a.animationDirection, iter: a.animationIterationCount, ease: a.animationTimingFunction } : null; }""")
    ok("7: Ken Burns 20s alternate with spec easing",
       kbcalc and kbcalc["name"] == "kb" and kbcalc["dur"] == "20s" and kbcalc["dir"] == "alternate" and kbcalc["iter"] == "infinite" and "0.22" in kbcalc["ease"],
       str(kbcalc))
    kf = pg.evaluate("""() => {
      for (const sheet of document.styleSheets) {
        let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
        for (const r of rules) if (r instanceof CSSKeyframesRule && r.name === 'kb') return r.cssText;
      }
      return null;
    }""")
    ok("7: kb keyframes scale 1 -> 1.08", bool(kf) and "scale(1)" in kf and "scale(1.08)" in kf, (kf or "")[:120])
    pg.goto(URL, wait_until="domcontentloaded")
    pg.wait_for_timeout(700)
    fade = pg.evaluate("""() => {
      const inners = [...document.querySelectorAll('.inner.jsr')];
      const below = inners.filter(i => i.getBoundingClientRect().top > innerHeight);
      const it = below[0];
      const rule = [...document.styleSheets].flatMap(s => { try { return [...s.cssRules]; } catch (e) { return []; } })
        .find(r => (r.cssText || '').includes('.inner.jsr'));
      return { belowCount: below.length, pre: it ? { y: getComputedStyle(it).transform, op: getComputedStyle(it).opacity } : null,
               rule: rule ? rule.cssText.slice(0, 160) : null };
    }""")
    ok("7: fade-up 24px rule", bool(fade["rule"]) and "24px" in fade["rule"] and "opacity" in fade["rule"], fade["rule"] or "no rule")
    ok("7: below-fold section pre-reveal state", fade["belowCount"] >= 3 and fade["pre"] and "24" in fade["pre"]["y"] and float(fade["pre"]["op"]) < 0.5, str(fade["pre"]))
    pg.evaluate("() => window.scrollTo({top: 0, behavior: 'instant'})")
    pg.wait_for_timeout(500)
    base = pg.evaluate("() => [...document.querySelectorAll('.inner.jsr.in')].length")
    for step in range(4):
        pg.evaluate("() => window.scrollBy({top: 900, behavior: 'instant'})")
        pg.wait_for_timeout(450)
    revealed = pg.evaluate("() => [...document.querySelectorAll('.inner.jsr.in')].length")
    ok("7: fade-up reveals on intersect", revealed > base, "revealed=%d (base %d)" % (revealed, base))

    pg.screenshot(path=SHOTS + "hero.png")
    for wid in ["w-agents", "w-mcp", "w-evals", "w-infra", "w-remote"]:
        pg.evaluate("id => document.getElementById(id).scrollIntoView({block:'start'})", wid)
        pg.wait_for_timeout(900)
        pg.screenshot(path=SHOTS + wid + ".png")
    # mid-transition capture (MCP washout regression shot)
    y1 = pg.evaluate("() => document.getElementById('w-agents').getBoundingClientRect().top + window.scrollY")
    y2 = pg.evaluate("() => document.getElementById('w-mcp').getBoundingClientRect().top + window.scrollY")
    pg.evaluate("y => window.scrollTo({top: y, behavior: 'instant'})", (y1 + y2) / 2)
    pg.wait_for_timeout(180)
    pg.screenshot(path=SHOTS + "mcp-midtransition.png")
    pg.wait_for_timeout(700)

    # keyboard walkthrough (fresh load)
    pg.goto(URL, wait_until="domcontentloaded")
    pg.wait_for_timeout(1500)
    focused = []
    for i in range(80):
        pg.keyboard.press("Tab")
        fe = pg.evaluate("() => { const a = document.activeElement; return a ? (a.tagName + ' ' + (a.id || a.className || '').slice(0, 30) + ' ' + (a.getAttribute('href') || '').slice(0, 48) + ' :: ' + getComputedStyle(a).outlineStyle) : 'none'; }")
        focused.append(fe)
    ok("19: tab focus reaches dock", any("INPUT" in f and "dock" in f for f in focused),
       "dock at stop %s of %d" % ([i for i, f in enumerate(focused) if "INPUT" in f and "dock" in f], len(focused)))
    ok("19: focus rings visible", all("::none" not in f for f in focused), "")
    worldlinks = [f for f in focused if any(("jobs/" + t) in f for t in ["agent-systems", "mcp-engineer", "evals", "infrastructure", "remote"])]
    ok("19: Enter-agent-systems style world links reachable by keyboard", len(worldlinks) >= 4, "world links=%d" % len(worldlinks))
    pg.evaluate("() => { [...document.querySelectorAll('.jobcard')][0].querySelector('a.jc-link').focus(); }")
    pg.keyboard.press("Enter")
    pg.wait_for_timeout(2500)
    ok("Enter on card opens role page", "/jobs/" in pg.url, pg.url[:100])
    pg.goto(URL, wait_until="domcontentloaded"); pg.wait_for_timeout(1500)

    # 8 sticky counter crossing centre
    pg.evaluate("() => window.scrollTo({top: document.getElementById('w-mcp').getBoundingClientRect().top + window.scrollY, behavior: 'instant'})")
    pg.wait_for_timeout(1500)
    cn = pg.inner_text("#chapnow")
    ok("8: chapter counter ticks to 02", cn.strip() == "02", "chapnow=%s" % cn)

    # digest validation (UI level)
    pg.goto(URL, wait_until="domcontentloaded"); pg.wait_for_timeout(1200)
    pg.click("#digest-go"); pg.wait_for_timeout(400)
    st = pg.inner_text("#digest-status")
    ok("digest rejects empty", "email address first" in st.lower(), st[:80])
    ctx.close()

    # ---------- reduced motion ----------
    ctx_rm = b.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    pg = ctx_rm.new_page()
    pg.goto(URL, wait_until="domcontentloaded"); pg.wait_for_timeout(1500)
    rm = pg.evaluate("""() => ({
      rm: document.body.classList.contains('rm'),
      mq: matchMedia('(prefers-reduced-motion: reduce)').matches,
      t: getComputedStyle(document.querySelector('.inner') || document.body).transitionDuration,
      kb: getComputedStyle(document.querySelector('#w-agents .scene')).animationName
    })""")
    ok("19: reduced-motion disables transitions + Ken Burns", rm["rm"] and rm["mq"] and (rm["t"] in ("0s", "") ) and rm["kb"] in ("none",), str(rm))
    ctx_rm.close()

    # ---------- WebGL off (fallback) ----------
    b_nw = pw.chromium.launch(headless=True, args=["--disable-webgl", "--disable-webgl2"])
    ctx_nw = b_nw.new_context(viewport={"width": 1440, "height": 900})
    pg = ctx_nw.new_page()
    pg.goto(URL, wait_until="domcontentloaded"); pg.wait_for_timeout(2000)
    nw = pg.evaluate("() => ({ sceneOk: document.body.classList.contains('scene-ok'), heroVisible: !!document.querySelector('.hero h1') })")
    ok("WebGL-off fallback page works", (not nw["sceneOk"]) and nw["heroVisible"], str(nw)[:180])
    ctx_nw.close(); b_nw.close()

    # ---------- mobile throttled (labelled emulation) ----------
    ctx_m = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, device_scale_factor=3,
                          user_agent="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36")
    pg = ctx_m.new_page()
    cdp = ctx_m.new_cdp_session(pg)
    cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    cdp.send("Network.emulateNetworkConditions", {"offline": False, "downloadThroughput": int(1.6 * 1024 * 1024 / 8), "uploadThroughput": int(750 * 1024 / 8), "latency": 150})
    pg.goto(URL, wait_until="load", timeout=90000)
    pg.wait_for_timeout(800)
    perf = pg.evaluate("() => { const p = performance.getEntriesByType('paint'); const fcp = p.find(e => e.name === 'first-contentful-paint'); const nav = performance.getEntriesByType('navigation')[0]; return { fcp: fcp ? Math.round(fcp.startTime) : null, load: nav ? Math.round(nav.loadEventEnd) : null }; }")
    ok("18: FCP measured under mid-tier emulation (4x CPU, Fast 3G)", perf["fcp"] is not None, "EMULATED Pixel 7-class, FCP=%sms load=%sms" % (perf["fcp"], perf["load"]))
    ok("18: FCP under 2s (emulated)", perf["fcp"] is not None and perf["fcp"] < 2000, "FCP=%sms" % perf["fcp"])
    imgs = pg.evaluate("() => [...document.images].map(i => ({ src: i.currentSrc.split('/').pop(), loading: i.loading }))")
    ok("18: hero is WebP eager; no below-fold raster imgs", any("campus-night.webp" in i["src"] and i["loading"] == "eager" for i in imgs) and len(imgs) <= 2, str(imgs))
    cue = pg.evaluate("() => { const c = document.querySelector('.cue'); return c ? getComputedStyle(c).display : 'absent'; }")
    ok("scroll cue hidden on mobile", cue in ("absent", "none"), "cue display=%s" % cue)
    pg.screenshot(path=SHOTS + "mobile-hero.png")
    ctx_m.close()
    b.close()

# ---- 20: sitemap + OG provenance (live) ----
try:
    sm = urlopen(Request(BASE + "/sitemap.xml", headers={"User-Agent": "Mozilla/5.0"})).read().decode()
    ok("20: sitemap lists /walkin/", "walkin" in sm, "")
except Exception as e:
    ok("20: sitemap lists /walkin/", False, repr(e)[:120])
try:
    import os
    mism = []
    for f in ["gateway.png", "agent systems.png", "mcp.png", "evals.png", "infrastructure.png", "remote.png"]:
        local = open(LOCAL + "public/walkin/og/" + f, "rb").read()
        live = urlopen(Request(BASE + "/walkin/og/" + f.replace(" ", "%20") + "?v=" + str(time.time()), headers={"User-Agent": "Mozilla/5.0"})).read()
        if hashlib.md5(local).hexdigest() != hashlib.md5(live).hexdigest():
            mism.append(f)
    ok("20: OG posters live == locally regenerated (counts baked from corrected board)", not mism, "mismatch: %s" % mism)
except Exception as e:
    ok("20: OG posters live == locally regenerated", False, repr(e)[:150])

for status, name, detail in res:
    print(status, "|", name, "|", detail)
fails = sum(1 for r in res if r[0] == "FAIL")
print("SUMMARY: %d pass, %d fail, %d total" % (len(res) - fails, fails, len(res)))
