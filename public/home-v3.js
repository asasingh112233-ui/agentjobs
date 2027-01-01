/* AgentJobs homepage client — rebuilt from the approved preview design.
 * Interactions mirror the preview: board tabs, chips, selects, search (with
 * deep-description toggle), sort, show-more paging, saved roles, details
 * dialog, toasts, device-screen rotation, chart reveal animations, and live
 * dataset labels. All data comes from the canonical /data/jobs.json the
 * /jobs/ pages are built from; the ROLE-CLASS block below is the canonical
 * classifier shared with lib/role-class.mjs (drift-tested). */
(function () {
  'use strict';

  /* Legacy deep links: /#/post used to route to the old in-board post form.
   * The form now lives on its own page, so hand the URL over and keep every
   * old share working. */
  try {
    if (/^#\/post/.test(window.location.hash)) {
      window.location.replace('/post');
      return;
    }
  } catch (e) {}

  /* ROLE-CLASS:CANON-BEGIN */
const AJ_SEED_LAST_VERIFIED = '2026-12-10';

/* Explicit AI/agent signals only; generic engineering titles stay out. */
const AJ_AGENT_TITLE_RE = new RegExp([
  '\\bagentic\\b', '\\bagents?\\b', 'multi[- ]agent',
  '\\bmcp\\b', 'model context protocol',
  '\\bevals?\\b', '\\bevaluations?\\b',
  '\\bllms?\\b', 'large language models?', 'llmops', '\\bllm\\s?ops\\b',
  '\\bprompt\\b',
  'generative ai', '\\bgenai\\b', '\\bgen\\s?ai\\b',
  'ai engineer', 'ai infra', 'ai infrastructure', 'ai platform', 'ai research',
  'ai scientist', 'applied ai', 'ai safety', 'ai alignment', 'ai tooling',
  'ai systems', 'ai solutions?', 'ai training', 'ai automation', 'ai/ml',
  '[,(]\\s*ai(/ml)?\\s*$',
  'gpu (infra|infrastructure|cluster|fleet|serving)',
  '\\bchatgpt\\b', '\\bgpt-?\\d', '\\bgpt\\b', '\bclaude\\b', '\bgemini\\b',
  '\bcopilot\\b', '\bopenai\\b', '\banthropic\\b', 'sagemaker', '\bbedrock\\b',
  'vertex\\s?ai', 'hugging ?face', 'together ai', '\bfireworks ai\\b',
  'machine learning', '\\bml\\b', 'ml engineer', 'mlops', 'deep learning',
  '\\binference\\b',
  'fine[- ]?tun', 'rlhf', 'post[- ]?train', 'pre[- ]?train',
  '\\brag\\b', 'retrieval[- ]augmented', '\\bembeddings?\\b', 'vector (database|search|store)',
  'research engineer', 'research scientist', 'research software engineer',
  'computer vision',
  '\\bnlp\\b', 'natural language processing',
  'model (serving|deployment|optimization|training|quality|hosting)',
].join('|'), 'i');

/* Tag rule only ever fires on the hand-verified seed (ATS records ship empty tags). */
const AJ_AGENT_TAG_RE = /agent|mcp|eval|llm|\brag\b|prompt|inference|retriev|generative|machine learn|deep learn|\bnlp\b|vision|embedd|infra/i;

function ajIsHandVerified(job) {
  const seen = String((job && (job.firstSeenAt || job.verifiedAt)) || '');
  const day = seen.slice(0, 10);
  return day !== '' && day <= AJ_SEED_LAST_VERIFIED;
}

function ajIsAgentRole(job) {
  if (!job) return false;
  if (AJ_AGENT_TITLE_RE.test(String(job.title || ''))) return true;
  const tags = Array.isArray(job.tags) ? job.tags : [];
  return tags.some((t) => AJ_AGENT_TAG_RE.test(String(t || '')));
}

/* 0 = hand-verified seed, 1 = agent-classified ATS roles, 2 = everything else. */
function ajRoleTier(job) {
  if (ajIsHandVerified(job)) return 0;
  if (ajIsAgentRole(job)) return 1;
  return 2;
}

/* Stable relevance order: tiers ascend, original array order kept inside a tier. */
function ajRankStable(jobs) {
  return jobs
    .map((j, i) => ({ j, i }))
    .sort((a, b) => (ajRoleTier(a.j) - ajRoleTier(b.j)) || (a.i - b.i))
    .map((x) => x.j);
}
/* ROLE-CLASS:CANON-END */

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var JOBS = [];
  var IDX = new Map();
  var LOGOS = {};
  var TOPICS = [];
  var SAVED_KEY = 'agentjobs_saved_v1';
  var DARK_LOGO_SLUGS = { livekit: 1, robinhood: 1, 'hugging-face': 1, deepgram: 1, langchain: 1 };
  var PAGE = 24;

  var state = { view: 'agent', q: '', mode: '', sen: '', topic: '', company: '', place: '', salary: 0, unsal: true, sort: 'rel', deep: false, shown: PAGE };
  // Full-text JD search (lazy): the sharded description index loads only when
  // the deep toggle is first switched on. Kept from the legacy board.
  var JD_MAP = null, JD_COUNT = 0, jdLoadPromise = null, jdError = false;
  var saved;
  try { saved = new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')); } catch (e) { saved = new Set(); }
  function persistSaved() { try { localStorage.setItem(SAVED_KEY, JSON.stringify(Array.from(saved))); } catch (e) {} }

  var modeKey = function (j) { return String((j && j.workMode) || '').toLowerCase().replace(/[^a-z]/g, ''); };
  var MODE_LABEL = function (m) {
    var k = modeKey({ workMode: m });
    if (k === 'remote') return 'Remote';
    if (k === 'hybrid') return 'Hybrid';
    return 'On-site';
  };
  function bandTop(salary) {
    var m = String(salary || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
    if (!m) return null;
    var toNum = function (x, k) { var v = parseFloat(String(x).replace(/,/g, '')); return k ? v * 1000 : v; };
    return toNum(m[3], m[4]);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function safeUrl(u) {
    var s = String(u || '');
    return /^(https?:\/\/|\/)/i.test(s) ? s : '#';
  }
  function slugOf(name) { return String(name || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, ''); }
  function fmtDay(iso) {
    var t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z');
    if (!isNaN(t)) return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(t));
    return String(iso || '').slice(0, 10);
  }
  function topicSlugs(j) {
    var hay = [String(j.title || '')].concat(Array.isArray(j.tags) ? j.tags.map(String) : []).join(' ');
    var out = [];
    for (var i = 0; i < TOPICS.length; i++) {
      var t = TOPICS[i];
      if (t.type === 'tag') {
        var tags = (j.tags || []).map(function (x) { return String(x).toLowerCase(); });
        if (tags.indexOf(String(t.value).toLowerCase()) !== -1) out.push(t.slug);
      } else if (t.pattern) {
        try { if (new RegExp(t.pattern, 'i').test(hay)) out.push(t.slug); } catch (e) {}
      }
    }
    return out;
  }

  var ARROW = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  var EXT = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 17L17 7M8 7h9v9"/></svg>';
  var STAR = function (filled) { return '<svg width="18" height="18" viewBox="0 0 24 24" fill="' + (filled ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.8z"/></svg>'; };

  function logoHtml(company, size) {
    var slug = slugOf(company);
    var entry = LOGOS[slug];
    var dark = (entry && entry.bg === 'dark') || DARK_LOGO_SLUGS[slug];
    var st = dark ? ' style="background:#141414;border-color:#141414"' : '';
    var initials = String(company || '').trim().split(/\s+/).map(function (w) { return w[0]; }).join('').slice(0, 2).toUpperCase();
    var src = entry && entry.src ? safeUrl(entry.src) : '';
    if (!src) return '<span class="logo' + (size ? ' ' + size : '') + '"' + st + '>' + esc(initials) + '</span>';
    return '<span class="logo' + (size ? ' ' + size : '') + '"' + st + '><img src="' + esc(src) + '" alt="" loading="lazy" decoding="async" onerror="this.remove()"></span>';
  }

  function cardHtml(j) {
    var id = String(j.id || '');
    var hand = ajIsHandVerified(j);
    var tags = Array.isArray(j.tags) && j.tags.length
      ? '<div class="tags">' + j.tags.map(function (t, i) { return '<span class="tag t' + (i % 3) + '">' + esc(t) + '</span>'; }).join('') + '</div>'
      : '';
    return '<article class="card sq" data-id="' + esc(id) + '">'
      + '<div class="card-top">' + logoHtml(j.company)
      + '<div><div class="co">' + esc(j.company) + '</div>'
      + '<div class="meta mono">' + esc(j.sourceName) + ' \u00b7 ' + esc(String(j.verifiedAt || '').slice(0, 10)) + '</div></div>'
      + '<span class="badge">' + (hand ? '\u2713 Hand-verified' : '\u2713 Verified') + '</span></div>'
      + '<h3>' + esc(j.title) + '</h3>'
      + (j.summary ? '<p>' + esc(j.summary) + '</p>' : '')
      + tags
      + '<div class="facts"><span>' + MODE_LABEL(j.workMode) + '</span><span>' + esc(j.location) + '</span>'
      + (j.seniority ? '<span>' + esc(j.seniority) + '</span>' : '')
      + '<span class="sal">' + esc(j.salary || 'Salary unlisted') + '</span></div>'
      + '<div class="card-actions">'
      + '<button class="star" aria-pressed="' + (saved.has(id) ? 'true' : 'false') + '" aria-label="' + (saved.has(id) ? 'Unsave ' : 'Save ') + esc(j.title) + '" data-star="' + esc(id) + '">' + STAR(saved.has(id)) + '</button>'
      + '<button class="btn btn-line btn-sm" data-details="' + esc(id) + '">Details</button>'
      + '<a class="btn btn-dark btn-sm" href="' + esc(safeUrl(j.applyUrl)) + '" target="_blank" rel="noopener noreferrer">Apply ' + EXT + '</a>'
      + '</div></article>';
  }

  function baseList() {
    var list = JOBS;
    if (state.view === 'agent') list = list.filter(ajIsAgentRole);
    if (state.view === 'saved') list = list.filter(function (j) { return saved.has(String(j.id)); });
    return list;
  }
  function sorted(list) {
    var a = list.slice();
    if (state.sort === 'rel') {
      return a.map(function (j, i) { return { j: j, i: i }; })
        .sort(function (x, y) { return (ajRoleTier(x.j) - ajRoleTier(y.j)) || (x.i - y.i); })
        .map(function (x) { return x.j; });
    }
    if (state.sort === 'new') a.sort(function (x, y) { return String(y.firstSeenAt || y.verifiedAt || '').localeCompare(String(x.firstSeenAt || x.verifiedAt || '')); });
    if (state.sort === 'sal') a.sort(function (x, y) { return ((bandTop(y.salary) == null ? -1 : bandTop(y.salary)) - (bandTop(x.salary) == null ? -1 : bandTop(x.salary))); });
    if (state.sort === 'az') a.sort(function (x, y) { return String(x.company || '').localeCompare(String(y.company || '')); });
    return a;
  }
  function filtered() {
    var list = baseList();
    var q = state.q.trim().toLowerCase();
    if (q) list = list.filter(function (j) {
      var hay = [String(j.title || ''), String(j.company || ''), (Array.isArray(j.tags) ? j.tags.join(' ') : '')]
        .concat(state.deep ? [String(j.summary || '')] : []).join(' ').toLowerCase();
      if (hay.indexOf(q) !== -1) return true;
      if (state.deep && JD_MAP) {
        var doc = JD_MAP.get(String(j.id));
        if (doc && hay.indexOf(q) === -1) {
          var words = q.split(/[^a-z0-9+#.]+/).filter(Boolean);
          var all = words.length > 0;
          for (var wi = 0; wi < words.length; wi++) {
            if (doc.indexOf(' ' + words[wi] + ' ') === -1) { all = false; break; }
          }
          if (all) return true;
        }
      }
      return false;
    });
    if (state.mode) { var mk = state.mode.toLowerCase().replace(/[^a-z]/g, ''); list = list.filter(function (j) { return modeKey(j) === mk; }); }
    if (state.sen) list = list.filter(function (j) { if (state.sen === '__none') return !String(j.seniority || '').trim(); return String(j.seniority || '') === state.sen; });
    if (state.topic) list = list.filter(function (j) { return topicSlugs(j).indexOf(state.topic) !== -1; });
    if (state.company) list = list.filter(function (j) { return String(j.company || '').trim() === state.company; });
    if (state.place) list = list.filter(function (j) { return String(j.location || '').toLowerCase().indexOf(state.place.toLowerCase()) !== -1; });
    if (state.salary > 0) list = list.filter(function (j) {
      var t = bandTop(j.salary);
      /* The unlisted-salary box means what it says at every threshold, not
       * just at Any: checked, a role with no listed salary stays in (its card
       * already says “Salary unlisted”); unchecked, only listed bands count. */
      if (t === null) return state.unsal;
      return t / 1000 >= state.salary;
    });
    if (!state.unsal) list = list.filter(function (j) { return String(j.salary || '').trim() !== ''; });
    return sorted(list);
  }

  var cardsEl, shownEl, leftEl, metaTotal;
  function renderList() {
    if (!JOBS.length || !cardsEl) return;
    var list = filtered();
    var shown = list.slice(0, state.shown);
    cardsEl.innerHTML = shown.map(cardHtml).join('');
    if (shownEl) shownEl.textContent = String(list.length).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var left = list.length - shown.length;
    var moreBtn = $('[data-more]');
    if (moreBtn) moreBtn.style.display = left > 0 ? '' : 'none';
    if (leftEl) leftEl.textContent = left + ' left';
    var emptyBox = $('[data-empty]');
    if (emptyBox) {
      emptyBox.hidden = list.length !== 0;
      var msg = emptyBox.querySelector('.empty');
      if (msg) msg.textContent = state.savedOnly
        ? 'No saved roles yet. Tap the star on any role to keep it here.'
        : 'No verified roles match those filters right now.';
    }
    // tab counts
    var agentN = state.view === 'agent' ? baseList().length : JOBS.filter(ajIsAgentRole).length;
    var segBtns = $$('.seg [data-view]');
    segBtns.forEach(function (b) {
      var v = b.getAttribute('data-view');
      b.setAttribute('aria-pressed', v === state.view ? 'true' : 'false');
      if (v === 'agent') { var m = $('span.mono', b); if (m) m.textContent = String(agentN); }
      if (v === 'saved') { var ms = $('span.mono', b); if (ms) ms.textContent = String(saved.size); }
    });
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('[data-toast]');
    if (!el) return;
    $('[data-toast-msg]', el).textContent = msg;
    el.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { el.hidden = true; }, 2600);
  }

  function findJob(id) {
    for (var i = 0; i < JOBS.length; i++) if (String(JOBS[i].id) === String(id)) return JOBS[i];
    return null;
  }

  function dlgHtml(j) {
    var hand = ajIsHandVerified(j);
    var tags = Array.isArray(j.tags) && j.tags.length
      ? '<div class="tags">' + j.tags.map(function (t, i) { return '<span class="tag t' + (i % 3) + '">' + esc(t) + '</span>'; }).join('') + '</div>' : '';
    var hist = (j.verificationHistory || []).map(function (e) { return '<span class="tag t0">' + esc(e) + '</span>'; }).join('');
    return '<button class="x" aria-label="Close" data-dlg-x="1"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>'
      + '<div class="card-top" style="padding-right:48px">' + logoHtml(j.company)
      + '<div><div class="co" style="font-weight:500">' + esc(j.company) + '</div>'
      + '<div class="mono" style="font-size:12px;color:var(--ink-3)">' + esc(j.sourceName) + '</div></div></div>'
      + '<h2>' + esc(j.title) + '</h2>'
      + '<div class="note"><span aria-hidden="true">\u2713</span><span>Apply link checked on <b>' + esc(fmtDay(j.verifiedAt)) + '</b>, straight to ' + esc(j.sourceName) + '.' + (hand ? ' Hand-verified.' : '') + '</span></div>'
      + (j.summary ? '<p style="margin:0;color:var(--ink-2);line-height:1.7">' + esc(j.summary) + '</p>' : '')
      + tags
      + '<dl class="dl">'
      + '<dt>Work mode</dt><dd>' + MODE_LABEL(j.workMode) + '</dd>'
      + '<dt>Location</dt><dd>' + esc(j.location) + '</dd>'
      + (j.seniority ? '<dt>Level</dt><dd>' + esc(j.seniority) + '</dd>' : '')
      + '<dt>Salary</dt><dd>' + esc(j.salary || 'Salary unlisted') + '</dd>'
      + '<dt>First seen</dt><dd>' + esc(fmtDay(j.firstSeenAt)) + '</dd>'
      + '<dt>Verified</dt><dd><div class="hist">' + hist + '</div></dd>'
      + '</dl>'
      + '<div class="card-actions">'
      + '<button class="star" aria-pressed="' + (saved.has(String(j.id)) ? 'true' : 'false') + '" aria-label="' + (saved.has(String(j.id)) ? 'Unsave ' : 'Save ') + esc(j.title) + '" data-star="' + esc(String(j.id)) + '" data-in-dialog="1">' + STAR(saved.has(String(j.id))) + '</button>'
      + '<a class="btn btn-dark" href="' + esc(safeUrl(j.applyUrl)) + '" target="_blank" rel="noopener noreferrer">Apply on ' + esc(j.sourceName) + ' ' + EXT + '</a>'
      + (window.AgentJobsRoleFit && window.AgentJobsRoleFit.hasTerms(j)
        ? '<a class="btn btn-line" href="/resume-checker?role=' + encodeURIComponent(String(j.id)) + '">Compare resume</a>'
        : '<a class="btn btn-line" href="/resume-checker">General resume check</a>')
      + '</div>';
  }
  var dlg = null;
  function openDetails(id) {
    var j = findJob(id);
    if (!j || !dlg) return;
    $('[data-dlg-body]', dlg).innerHTML = dlgHtml(j);
    if (!dlg.open) dlg.showModal();
  }
  function closeDetails() { if (dlg && dlg.open) { dlg.close(); var body = $('[data-dlg-body]', dlg); if (body) body.innerHTML = ''; } }

  function setFilters(patch, scroll) {
    Object.assign(state, patch);
    if (scroll) {
      var jobs = $('#jobs');
      if (jobs) jobs.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    syncControls();
    renderList();
  }
  function syncControls() {
    $$('[data-mode]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-mode') === state.mode ? 'true' : 'false'); });
    $$('[data-sen]').forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-sen') === state.sen ? 'true' : 'false'); });
    $$('[data-quick]').forEach(function (b) {
      var kv = (b.getAttribute('data-quick') || '').split(':');
      b.setAttribute('aria-pressed', String(state[kv[0]]) === kv[1] ? 'true' : 'false');
    });
    var q = $('[data-q]'); if (q && q.value !== state.q) q.value = state.q;
    var sort = $('[data-sort]'); if (sort) sort.value = state.sort;
    var topic = $('[data-topic]'); if (topic) topic.value = state.topic;
    var company = $('[data-company]'); if (company) company.value = state.company;
    var place = $('[data-place]'); if (place) place.value = state.place;
    var sal = $('[data-salary]'); if (sal) sal.value = String(state.salary);
    var unsal = $('[data-unsal]'); if (unsal) unsal.checked = state.unsal;
    var deep = $('[data-deep]'); if (deep) deep.checked = state.deep;
    var reset = $('[data-reset]');
    if (reset) {
      var dirty = state.q || state.mode || state.sen || state.topic || state.company || state.place || state.salary > 0 || !state.unsal || state.deep;
      reset.disabled = !dirty;
      reset.style.borderColor = dirty ? '' : 'var(--line-2)';
    }
  }

  function recomputeLiveLabels() {
    if (!JOBS.length) return;
    var meta = JOBS._meta || {};
    var updated = meta.updatedAt || '';
    var last = JOBS.reduce(function (m, j) { var v = String(j.verifiedAt || ''); return v > m ? v : m; }, '');
    var words = '';
    if (last) {
      var t = Date.parse(last.slice(0, 10) + 'T00:00:00Z');
      if (!isNaN(t)) {
        var d = Math.floor((Date.now() - t) / 86400000);
        if (d <= 0) words = 'today';
        else if (d === 1) words = 'yesterday';
        else words = d + ' days ago';
      }
    }
    var stamp = updated ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(updated)) : '';
    var live = $('.live.mono span:last-child');
    if (live && stamp && words) live.innerHTML = 'Dataset ' + esc(stamp) + '<br>Last verification check ran ' + esc(words) + '.';
    var rm = $('.result-meta .mono');
    if (rm && stamp) rm.textContent = 'Dataset verified ' + stamp;
  }

  /* Device screen: rotate the highlighted role every 3.2s, pause on hover. */
  var screenCols = [];
  var screenOrder = [];
  var screenPos = 0;
  function rebuildScreen() {
    var screen = $('.screen-ui');
    if (!screen || !JOBS.length) return;
    screenCols = [['Remote', '#d9efe2'], ['Hybrid', '#e7e1ef']].map(function (pair) {
      var list = JOBS.filter(function (j) { return modeKey(j) === pair[0].toLowerCase(); }).slice(0, 3);
      return { m: pair[0], c: pair[1], list: list };
    });
    screenOrder = [];
    screenCols.forEach(function (c) { c.list.forEach(function (j) { screenOrder.push(JOBS.indexOf(j)); }); });
    showScreenJob(0);
    if (reduceMotion || screenOrder.length < 2) return;
    var paused = false;
    var mainEl = $('main', screen);
    if (mainEl) {
      mainEl.addEventListener('mouseenter', function () { paused = true; });
      mainEl.addEventListener('mouseleave', function () { paused = false; });
    }
    window.setInterval(function () {
      if (paused) return;
      var cur = screenOrder.indexOf(screenPos);
      screenPos = screenOrder[(Math.max(0, cur) + 1) % screenOrder.length];
      showScreenJob(screenPos);
    }, 3200);
  }
  function showScreenJob(globalIdx) {
    var screen = $('.screen-ui');
    if (!screen) return;
    $$('.screen-ui [data-col]').forEach(function (card) {
      var j = screenCols[Number(card.getAttribute('data-col'))] && screenCols[Number(card.getAttribute('data-col'))].list[Number(card.getAttribute('data-si'))];
      var active = j && JOBS.indexOf(j) === globalIdx;
      card.style.borderColor = active ? '#141414' : '#e8e4dc';
      card.style.boxShadow = active ? '0 6px 16px -10px rgba(0,0,0,.4)' : 'none';
    });
    var job = JOBS[globalIdx];
    var panel = $('.screen-ui [data-detail]');
    if (panel && job) {
      var tags = (Array.isArray(job.tags) && job.tags.length)
        ? '<div><div style="font-weight:600;font-size:16px;margin-bottom:10px">Stack</div><div style="display:flex;flex-wrap:wrap;gap:6px">'
          + job.tags.slice(0, 5).map(function (t, i) { return '<span class="mono" style="font-size:12px;padding:4px 9px;border-radius:7px;background:' + ['#e3f1ef', '#ece7f2', '#f1ebe0'][i % 3] + '">' + esc(t) + '</span>'; }).join('') + '</div></div>'
        : '';
      var hist = (job.verificationHistory || []).slice(0, 4).map(function (e) {
        var s = String(e || '');
        var re = s.toLowerCase().indexOf('re-verified') !== -1;
        var dm = s.match(/\d{4}-\d{2}-\d{2}/);
        return '<div style="display:flex;justify-content:space-between;padding:8px 0;border-bottom:1px solid #f0ede7;font-size:14px">'
          + '<span style="display:flex;align-items:center;gap:10px"><span style="width:8px;height:8px;border-radius:9px;background:' + (re ? '#cfe7d9' : '#2fae74') + '"></span>' + (re ? 'Re-verified' : 'Link checked') + '</span>'
          + '<span style="color:#6b675f">' + esc(dm ? fmtDay(dm[0]) : s) + '</span></div>';
      }).join('');
      panel.innerHTML = '<div style="display:flex;gap:14px;align-items:center">'
        + '<span style="transform:scale(1.25);transform-origin:left center;margin-right:10px">' + logoHtml(job.company) + '</span>'
        + '<div style="min-width:0"><div style="font-weight:600;font-size:17px;line-height:1.5">' + esc(job.company) + '</div>'
        + '<div style="font-size:13px;color:#66625b">' + esc(job.sourceName) + ' \u00b7 ' + MODE_LABEL(job.workMode) + '</div></div>'
        + '<span style="margin-left:auto;background:#141414;color:#fff;border-radius:999px;padding:7px 16px;font-size:13px">Apply</span></div>'
        + '<div style="font-size:20px;font-weight:500;line-height:1.4;letter-spacing:-0.01em">' + esc(job.title) + '</div>'
        + '<div style="background:#dfeaf7;border-radius:12px;padding:12px 14px;font-size:14px;color:#1f3550;display:flex;gap:10px"><span style="font-size:16px">\u2713</span>'
        + '<span>Apply link checked on <b style="font-weight:600">' + esc(fmtDay(job.verifiedAt)) + '</b>, straight to ' + esc(job.sourceName) + '</span></div>'
        + tags
        + '<div><div style="font-weight:600;font-size:16px;margin-bottom:6px">Verification</div>' + hist + '</div>';
    }
  }

  function revealCharts() {
    var bars = $('[data-bars]');
    if (bars) {
      $$('.bar span[data-b]', bars).forEach(function (s) {
        s.style.flexBasis = s.getAttribute('data-b') + '%';
      });
    }
    var radar = $('[data-radar] .radar');
    if (radar) {
      $$('.shape', radar).forEach(function (g) {
        g.style.transform = 'scale(1)';
        g.style.opacity = '1';
      });
    }
  }

  /* Saved searches share the localStorage contract the /saved page already
   * reads: agentjobs_saved_searches_v1, entries {id, name, hash, summary,
   * createdAt}. The hash params match the legacy board (q, mode, sen,
   * category, company, place, salary, listed) so a search saved here runs
   * from /saved unchanged. */
  var SEARCHES_KEY = 'agentjobs_saved_searches_v1';
  function savedClear() { return { view: 'saved', q: '', mode: '', sen: '', topic: '', company: '', place: '', salary: 0, unsal: true, shown: PAGE }; }
  function readSearches() { try { var raw = JSON.parse(localStorage.getItem(SEARCHES_KEY) || '[]'); return Array.isArray(raw) ? raw : []; } catch (e) { return []; } }
  function writeSearches(list) { try { localStorage.setItem(SEARCHES_KEY, JSON.stringify(list)); } catch (e) {} }
  function searchHash() {
    var p = new URLSearchParams();
    if (state.q) p.set('q', state.q);
    if (state.mode) p.set('mode', state.mode);
    if (state.sen && state.sen !== '__none') p.set('sen', state.sen);
    if (state.topic) p.set('category', state.topic);
    if (state.company) p.set('company', state.company);
    if (state.place) p.set('place', state.place);
    if (state.salary > 0) p.set('salary', String(state.salary));
    if (!state.unsal) p.set('listed', '1');
    /* The view is part of the search: a query saved from the full board must
     * not silently run inside the AI-agent subset (or the other way round). */
    if (state.view === 'agent' || state.view === 'all') p.set('view', state.view);
    if (state.deep) p.set('deep', '1');
    var qs = p.toString();
    return qs ? '#/?' + qs : '#/';
  }
  function searchSummary() {
    var bits = [];
    if (state.q) bits.push('"' + state.q + '"');
    if (state.company) bits.push('at ' + state.company);
    if (state.mode) bits.push(state.mode.toLowerCase());
    if (state.topic) bits.push(state.topic);
    if (state.sen && state.sen !== '__none') bits.push(state.sen);
    if (state.salary > 0) bits.push('$' + state.salary + 'k+');
    if (state.place) bits.push(state.place);
    if (!state.unsal) bits.push('listed salary only');
    return bits.length ? bits.join(' \u00b7 ') : 'All roles';
  }
  function saveSearch() {
    var hash = searchHash();
    var list = readSearches();
    for (var i = 0; i < list.length; i++) if (String(list[i].hash || '') === hash) { toast('This search is already saved \u00b7 find it on the Saved page'); return; }
    var summary = searchSummary();
    list.unshift({
      id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      name: summary.slice(0, 40),
      hash: hash,
      summary: summary,
      createdAt: new Date().toISOString(),
    });
    writeSearches(list);
    toast('Search saved \u00b7 rename or delete it on the Saved page');
  }
  /* Restoring a saved search lands on /#/?q=... — apply it before the first
   * render, and the same filters survive a reload. */
  function applyHashFilters() {
    var h = window.location.hash || '';
    if (h.indexOf('#/?') !== 0) return false;
    var p = new URLSearchParams(h.slice(3));
    var q = p.get('q'); if (q) state.q = q;
    var mode = p.get('mode'); if (mode) state.mode = mode;
    var sen = p.get('sen'); if (sen) state.sen = sen;
    var cat = p.get('category'); if (cat) state.topic = cat;
    var co = p.get('company'); if (co) state.company = co;
    var pl = p.get('place'); if (pl) state.place = pl;
    var sal = parseInt(p.get('salary') || '0', 10); if (sal > 0) state.salary = sal;
    if (p.get('listed') === '1') state.unsal = false;
    var vw = p.get('view'); if (vw === 'agent' || vw === 'all') state.view = vw;
    if (p.get('deep') === '1') state.deep = true;
    return true;
  }
  function toggleMenu() {
    var hdr = document.querySelector('.hdr');
    var burger = document.querySelector('[data-menu-toggle]');
    if (!hdr || !burger) return;
    var open = hdr.classList.toggle('open');
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function closeMenu() {
    var hdr = document.querySelector('.hdr');
    var burger = document.querySelector('[data-menu-toggle]');
    if (hdr && hdr.classList.contains('open')) { hdr.classList.remove('open'); if (burger) burger.setAttribute('aria-expanded', 'false'); }
  }

  function wire() {
    dlg = $('[data-detail-dlg]');
    cardsEl = $('[data-cards]');
    shownEl = $('[data-shown]');
    leftEl = $('[data-left]');
    if (dlg) {
      dlg.addEventListener('close', function () { var b = $('[data-dlg-body]', dlg); if (b) b.innerHTML = ''; });
      dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
    }
    document.addEventListener('click', function (e) {
      var t = e.target;
      var el = t && t.closest ? t.closest('[data-details],[data-star],[data-view],[data-mode],[data-sen],[data-quick],[data-nav-view],[data-nav-remote],[data-nav-saved],[data-nav-new],[data-more],[data-reset],[data-toast-x],[data-dlg-x],[data-save-search],[data-menu-toggle]') : null;
      if (!el) return;
      if (el.hasAttribute('data-details')) { openDetails(el.getAttribute('data-details')); return; }
      if (el.hasAttribute('data-dlg-x')) { closeDetails(); return; }
      if (el.hasAttribute('data-star')) {
        var id = el.getAttribute('data-star');
        var had = saved.has(id);
        if (had) { saved.delete(id); toast('Removed from saved roles'); }
        else { saved.add(id); toast('Saved \u00b7 find it under Saved'); }
        persistSaved();
        renderList();
        var inDlg = el.getAttribute('data-in-dialog');
        if (inDlg && dlg && dlg.open) {
          var cur = $('[data-dlg-body] [data-star]');
          if (cur) {
            cur.setAttribute('aria-pressed', saved.has(id) ? 'true' : 'false');
            cur.innerHTML = STAR(saved.has(id));
          }
        }
        return;
      }
      if (el.hasAttribute('data-view')) { var segView = el.getAttribute('data-view'); setFilters(segView === 'saved' ? savedClear() : { view: segView, shown: PAGE }); return; }
      if (el.hasAttribute('data-mode')) { setFilters({ mode: el.getAttribute('data-mode'), shown: PAGE }); return; }
      if (el.hasAttribute('data-sen')) { setFilters({ sen: el.getAttribute('data-sen'), shown: PAGE }); return; }
      if (el.hasAttribute('data-quick')) {
        var kv = el.getAttribute('data-quick').split(':');
        var patch = { view: 'agent', shown: PAGE };
        patch[kv[0]] = kv[0] === 'salary' ? (Number(kv[1]) || 0) : kv[1];
        setFilters(patch, true);
        return;
      }
      if (el.hasAttribute('data-nav-view')) { setFilters({ view: 'all', mode: '', shown: PAGE }, true); return; }
      if (el.hasAttribute('data-nav-remote')) { setFilters({ view: 'all', mode: 'Remote', shown: PAGE }, true); return; }
      if (el.hasAttribute('data-nav-saved')) { setFilters(savedClear(), true); return; }
      if (el.hasAttribute('data-nav-new')) { setFilters({ view: 'all', sort: 'new', shown: PAGE }, true); return; }
      if (el.hasAttribute('data-save-search')) { saveSearch(); return; }
      if (el.hasAttribute('data-menu-toggle')) { toggleMenu(); return; }
      if (el.hasAttribute('data-more')) { state.shown += PAGE; renderList(); return; }
      if (el.hasAttribute('data-reset')) {
        state = { view: state.view, q: '', mode: '', sen: '', topic: '', company: '', place: '', salary: 0, unsal: true, sort: state.sort, deep: false, shown: PAGE };
        if (coFilter) coFilter.value = '';
        applyCoFilter();
        syncControls(); renderList(); return;
      }
      if (el.hasAttribute('data-toast-x')) { var tl = $('[data-toast]'); if (tl) tl.hidden = true; return; }
    });
    var qi = $('[data-q]');
    if (qi) qi.addEventListener('input', function () { state.q = qi.value; state.shown = PAGE; syncControls(); renderList(); });
    /* Company list filter: a plain text input that narrows the native select's
     * existing options. The select keeps its own keyboard nav, reset handling
     * and saved/URL state; the filter is view-only sugar and holds no state. */
    var coFilter = $('[data-company-filter]');
    var coSel = $('[data-company]');
    var applyCoFilter = function () {
      if (!coFilter || !coSel) return;
      var v = coFilter.value.trim().toLowerCase();
      for (var i = 1; i < coSel.options.length; i++) {
        coSel.options[i].hidden = !!v && coSel.options[i].text.toLowerCase().indexOf(v) === -1;
      }
    };
    if (coFilter) {
      coFilter.addEventListener('input', applyCoFilter);
      coFilter.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { coFilter.value = ''; applyCoFilter(); }
      });
    }
    var bind = function (sel, key, parse) {
      var el2 = $(sel);
      if (!el2) return;
      el2.addEventListener('change', function () {
        var v = el2.value;
        state[key] = parse ? parse(v) : v;
        state.shown = PAGE;
        syncControls(); renderList();
      });
    };
    bind('[data-sort]', 'sort');
    bind('[data-topic]', 'topic');
    bind('[data-company]', 'company');
    bind('[data-place]', 'place');
    bind('[data-salary]', 'salary', function (v) { return Number(v) || 0; });
    var uEl = $('[data-unsal]'); if (uEl) uEl.addEventListener('change', function () { state.unsal = uEl.checked; state.shown = PAGE; syncControls(); renderList(); });
    var dEl = $('[data-deep]'); if (dEl) dEl.addEventListener('change', function () {
      state.deep = dEl.checked; state.shown = PAGE; syncControls(); renderList();
      if (state.deep && !JD_MAP) loadJdIndex(function () { renderList(); });
      updateJdStatus();
    });
    document.addEventListener('click', function (e) {
      var t = e.target;
      var inNav = t && t.closest ? t.closest('.hdr .nav button, .hdr .nav a') : null;
      if (inNav && !inNav.hasAttribute('data-menu-toggle')) closeMenu();
    }, true);
    document.addEventListener('keydown', function (e) {
      if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !document.activeElement.isContentEditable) {
        e.preventDefault();
        if (qi) { qi.focus(); qi.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' }); }
      }
    });
    window.addEventListener('scroll', function () {
      var h = $('.hdr');
      if (h) h.className = 'hdr' + (window.scrollY > 8 ? ' scrolled' : '');
    }, { passive: true });
    // reveal animations
    if ('IntersectionObserver' in window && !reduceMotion) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (en) { if (en.isIntersecting) { revealCharts(); io.disconnect(); } });
      }, { threshold: 0.25 });
      var barsEl = $('[data-bars]');
      var radarBox = $('[data-radar] .radar-box');
      if (barsEl) io.observe(barsEl);
      if (radarBox) io.observe(radarBox);
    } else {
      revealCharts();
    }
    // screen scale
    var screen = $('.screen');
    var ui = $('.screen-ui');
    if (screen && ui && 'ResizeObserver' in window) {
      var ro = new ResizeObserver(function () { ui.style.transform = 'scale(' + (screen.clientWidth / 1080) + ')'; });
      ro.observe(screen);
    }
  }

  function loadJdIndex(done) {
    if (JD_MAP) { if (done) done(); return; }
    if (jdLoadPromise) { jdLoadPromise.then(function () { if (done) done(); }); return; }
    jdLoadPromise = fetch('./data/jd-index.json').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (manifest) {
      if (!manifest || !Array.isArray(manifest.shards) || !Array.isArray(manifest.vocab) && typeof manifest.vocab !== 'string') throw new Error('Invalid JD manifest');
      var vocab = typeof manifest.vocab === 'string' ? manifest.vocab.split(' ') : manifest.vocab;
      return Promise.all(manifest.shards.map(function (shard) {
        var file = typeof shard === 'string' ? shard : shard.file;
        return fetch('./data/' + file).then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        });
      })).then(function (shards) {
        var map = new Map();
        shards.forEach(function (part) {
          if (!part || !Array.isArray(part.ids) || !Array.isArray(part.docs)) return;
          for (var k = 0; k < part.ids.length; k++) {
            var encoded = part.docs[k];
            if (typeof encoded !== 'string' || !encoded) continue;
            var toks = [];
            var parts = encoded.split(',');
            var prev = 0;
            for (var x = 0; x < parts.length; x++) {
              prev += parseInt(parts[x], 36) || 0;
              if (vocab[prev]) toks.push(vocab[prev]);
            }
            if (toks.length) map.set(String(part.ids[k]), ' ' + toks.join(' ') + ' ');
          }
        });
        if (!map.size) throw new Error('Empty JD index');
        JD_MAP = map; JD_COUNT = map.size; jdError = false;
        updateJdStatus();
        if (done) done();
      });
    }).catch(function () {
      jdLoadPromise = null; JD_MAP = null; jdError = true;
      state.deep = false;
      var dEl2 = $('[data-deep]'); if (dEl2) dEl2.checked = false;
      updateJdStatus();
      renderList();
    });
    return jdLoadPromise;
  }
  function updateJdStatus() {
    var el = $('[data-jd-status]');
    if (!el) return;
    if (jdError) { el.textContent = "Couldn't load full job descriptions. Try again."; return; }
    if (state.deep && JD_MAP) { el.textContent = 'On \u2014 searching ' + String(JD_COUNT).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + ' full job descriptions.'; return; }
    if (state.deep && jdLoadPromise) { el.textContent = 'Loading full job descriptions\u2026'; return; }
    el.textContent = 'Off \u2014 searching titles, companies and tags.';
  }
  (function boot() {
    var hadHash = applyHashFilters();
    Promise.all([
      fetch('/data/jobs.json').then(function (r) { return r.json(); }),
      fetch('/data/company-logos.json').then(function (r) { return r.json(); }),
      fetch('/data/topics.json').then(function (r) { return r.json(); }).catch(function () { return []; }),
    ]).then(function (res) {
      var jd = res[0]; LOGOS = res[1] || {}; TOPICS = res[2] || [];
      JOBS = (jd.jobs || []).filter(function (j) { return j.status !== 'closed'; });
      JOBS._meta = jd;
      JOBS.forEach(function (j, i) { IDX.set(String(j.id), i); });
      wire();
      if (hadHash) syncControls();
      recomputeLiveLabels();
      rebuildScreen();
      renderList();
    }).catch(function () {
      wire(); // controls still wire; filtering waits on data
    });
  })();
})();
