(function () {
  var SAVED_KEY = 'agentjobs_saved_v1';
  var STATUS_KEY = 'agentjobs_saved_status_v1';
  var SEARCHES_KEY = 'agentjobs_saved_searches_v1';
  var SEARCH_NAME_MAX = 60;
  var DAY_MS = 86400000;
  var STATUSES = ['saved', 'applied', 'interview', 'offer', 'closed'];
  var STATUS_LABELS = {
    saved: 'Saved',
    applied: 'Applied',
    interview: 'Interview',
    offer: 'Offer',
    closed: 'Closed',
  };

  var countEl = document.getElementById('saved-count');
  var trackerEl = document.getElementById('saved-tracker');
  var activityEl = document.getElementById('saved-activity');
  var listEl = document.getElementById('saved-list');
  var emptyEl = document.getElementById('saved-empty');
  var clearBtn = document.getElementById('saved-clear');
  var shareBtn = document.getElementById('saved-share');
  var sharePanel = document.getElementById('saved-share-panel');
  var shareUrlInput = document.getElementById('saved-share-url');
  var shareCopyBtn = document.getElementById('saved-share-copy');
  var shareOpenLink = document.getElementById('saved-share-open');
  var shareWarningEl = document.getElementById('saved-share-warning');
  var shareStatusEl = document.getElementById('saved-share-status');
  var searchesListEl = document.getElementById('saved-searches-list');
  var searchesEmptyEl = document.getElementById('saved-searches-empty');
  var searchesCountEl = document.getElementById('saved-searches-count');
  var searchesClearBtn = document.getElementById('saved-searches-clear');
  var searchesStatusEl = document.getElementById('saved-searches-status');
  var recentEl = document.getElementById('recently-viewed');
  var recentListEl = document.getElementById('recently-viewed-list');
  var recentCountEl = document.getElementById('recently-viewed-count');
  var recentClearBtn = document.getElementById('recently-viewed-clear');
  var recentEmptyEl = document.getElementById('recently-viewed-empty');
  var recentStatusEl = document.getElementById('recently-viewed-status');
  var recentApi = window.AgentJobsRecentlyViewed || null;
  var jobsById = new Map();
  var matchedJobs = [];
  var jobsLoaded = false;
  var editingSearchId = null;
  var lastSearchUndo = null;
  var lastViewedUndo = null;

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function safeUrl(v) {
    try {
      var u = new URL(String(v || '').trim());
      return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
    } catch (e) {
      return '#';
    }
  }

  function readSavedIds() {
    try {
      var raw = JSON.parse(localStorage.getItem(SAVED_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(function (id) { return typeof id === 'string' && id; }) : [];
    } catch (e) {
      return [];
    }
  }

  function writeSavedIds(ids) {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify(ids));
    } catch (e) {}
  }

  function normalizeStatus(v) {
    return STATUSES.indexOf(v) !== -1 ? v : 'saved';
  }

  function nextStatus(current) {
    var idx = STATUSES.indexOf(current);
    if (idx === -1) return STATUSES[1];
    return STATUSES[(idx + 1) % STATUSES.length];
  }

  function readStatusMap() {
    try {
      var raw = JSON.parse(localStorage.getItem(STATUS_KEY) || '{}');
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
      return raw;
    } catch (e) {
      return {};
    }
  }

  function writeStatusMap(map) {
    try {
      localStorage.setItem(STATUS_KEY, JSON.stringify(map));
    } catch (e) {}
  }

  function getStatusEntry(map, id) {
    var entry = Object.prototype.hasOwnProperty.call(map, id) ? map[id] : null;
    if (!entry || typeof entry !== 'object') {
      return { status: 'saved', updatedAt: null };
    }
    return {
      status: normalizeStatus(entry.status),
      updatedAt: typeof entry.updatedAt === 'string' && entry.updatedAt ? entry.updatedAt : null,
    };
  }

  function statusAriaLabel(status) {
    return 'Status: ' + STATUS_LABELS[status] + '. Click to mark as ' + STATUS_LABELS[nextStatus(status)];
  }

  function formatActivity(maxMs) {
    if (maxMs === null) return 'No status activity yet';
    var diffDays = Math.floor((Date.now() - maxMs) / DAY_MS);
    if (diffDays < 0) diffDays = 0;
    return diffDays === 1
      ? '1 day since last activity'
      : diffDays + ' days since last activity';
  }

  function hideSharePanel() {
    if (sharePanel) sharePanel.hidden = true;
    if (shareUrlInput) shareUrlInput.value = '';
    if (shareWarningEl) {
      shareWarningEl.textContent = '';
      shareWarningEl.hidden = true;
    }
    if (shareStatusEl) {
      shareStatusEl.textContent = '';
      shareStatusEl.hidden = true;
    }
  }

  function setShareStatus(text) {
    if (!shareStatusEl) return;
    shareStatusEl.textContent = text;
    shareStatusEl.hidden = !text;
  }

  function getMatchedJobs() {
    var ids = readSavedIds();
    var matched = [];
    for (var i = 0; i < ids.length; i++) {
      var job = jobsById.get(ids[i]);
      if (job) matched.push(job);
    }
    return matched;
  }

  function updateSummary(matched, statusMap) {
    var counts = { saved: 0, applied: 0, interview: 0, offer: 0, closed: 0 };
    var maxMs = null;

    for (var i = 0; i < matched.length; i++) {
      var entry = getStatusEntry(statusMap, matched[i].id);
      counts[entry.status] += 1;
      if (entry.updatedAt) {
        var ms = Date.parse(entry.updatedAt);
        if (!isNaN(ms) && (maxMs === null || ms > maxMs)) maxMs = ms;
      }
    }

    if (trackerEl) {
      trackerEl.hidden = matched.length === 0;
      for (var s = 0; s < STATUSES.length; s++) {
        var stage = STATUSES[s];
        var stageEl = trackerEl.querySelector('[data-stage-count="' + stage + '"]');
        if (stageEl) stageEl.textContent = String(counts[stage]);
      }
    }
    if (activityEl) activityEl.textContent = formatActivity(maxMs);
  }

  function applyCardStatus(itemEl, btnEl, status) {
    if (itemEl) itemEl.setAttribute('data-status', status);
    if (btnEl) {
      btnEl.setAttribute('data-status', status);
      btnEl.setAttribute('aria-label', statusAriaLabel(status));
      var textEl = btnEl.querySelector('.saved-status-text');
      if (textEl) textEl.textContent = STATUS_LABELS[status];
      else btnEl.textContent = STATUS_LABELS[status];
    }
  }

  function syncStatusesInPlace() {
    var statusMap = readStatusMap();
    if (listEl) {
      var items = listEl.querySelectorAll('.saved-item');
      for (var i = 0; i < items.length; i++) {
        var id = items[i].getAttribute('data-job-id');
        if (!id) continue;
        var entry = getStatusEntry(statusMap, id);
        var btn = items[i].querySelector('[data-status-btn]');
        applyCardStatus(items[i], btn, entry.status);
      }
    }
    updateSummary(getMatchedJobs(), statusMap);
  }

  /* Saved searches: the board stores each named filter set as a URL hash. */
  function readSavedSearches() {
    try {
      var raw = JSON.parse(localStorage.getItem(SEARCHES_KEY) || '[]');
      if (!Array.isArray(raw)) return [];
      var out = [];
      for (var i = 0; i < raw.length; i++) {
        var s = raw[i];
        if (!s || typeof s !== 'object') continue;
        if (typeof s.id !== 'string' || !s.id || typeof s.name !== 'string' || !s.name.trim()) continue;
        if (typeof s.hash !== 'string' || s.hash.indexOf('#/') !== 0) continue;
        out.push({
          id: s.id,
          name: s.name.trim().slice(0, SEARCH_NAME_MAX),
          hash: s.hash,
          summary: typeof s.summary === 'string' ? s.summary : '',
          createdAt: typeof s.createdAt === 'string' ? s.createdAt : ''
        });
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  function writeSavedSearches(list) {
    try {
      localStorage.setItem(SEARCHES_KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function searchParamsFromHash(hash) {
    var h = String(hash || '');
    var qs = h.indexOf('#/?') === 0 ? h.slice(3) : '';
    return new URLSearchParams(qs);
  }

  var FX_TO_USD = { '$': 1, '€': 1.1, '£': 1.3, '₹': 0.012 };
  function salaryBandTopK(s) {
    var m = String(s || '').match(/^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$/i);
    if (!m) return null;
    var v = parseFloat(String(m[3]).replace(/,/g, ''));
    if (!isFinite(v)) return null;
    return m[4] ? v : v / 1000;
  }

  function salaryMinK(s) {
    if (!s) return null;
    var m = String(s).match(/^\s*([€£$₹])\s*([\d.,]+)\s*(k|K|m|M)?/);
    if (!m) return null;
    var n = parseFloat(m[2].replace(/,/g, ''));
    if (!isFinite(n)) return null;
    if (m[3] && /m/i.test(m[3])) n = n * 1000;
    else if (!m[3] && n > 1000) n = n / 1000;
    return n * (FX_TO_USD[m[1]] || 1);
  }

  var SEARCH_TOPICS = [
    ['evals', 'evals?|observability|traces|opentelemetry|answer quality|simulation'],
    ['infrastructure', 'infrastructure|platform|distributed|sandbox|kubernetes|cloud|ci/cd|devops|gpu'],
    ['developer-tools', 'coding agents?|sdk|developer tools?|developer relations|tooling|protocols|webmcp|mcp|webcontainers'],
    ['agent-systems', 'agents?|agentic|orchestration|context management|memory|harness|tool calling|rag'],
    ['models', 'model|inference|llm research|rl environments|training|scaling laws'],
    ['voice', 'voice|multimodal|creative|streaming'],
    ['applied-ai', 'applied ai|product|forward deployed|enterprise|customer|full.stack']
  ];
  function topicsForJob(job) {
    var searchable = [job.title].concat(job.tags || []).join(' ');
    var matches = [];
    for (var i = 0; i < SEARCH_TOPICS.length; i++) {
      if (new RegExp(SEARCH_TOPICS[i][1], 'i').test(searchable)) matches.push(SEARCH_TOPICS[i][0]);
    }
    return matches.length ? matches : ['agent-systems'];
  }

  function jobSeniority(job) {
    if (job.seniority) return job.seniority;
    var t = String(job.title || '');
    if (!/member of technical staff/i.test(t) && /\b(staff|principal|lead|manager|director|head|vp)\b/i.test(t)) {
      return 'Staff & Lead';
    }
    if (/\b(senior|sr\.?)\b/i.test(t)) return 'Senior';
    return 'Mid / Core';
  }

  var linkStatusMap = null;
  function classifyLinkStatus(status) {
    if (status === null || status === undefined || status === '') return 'unknown';
    if (typeof status === 'string' && /^timeout\b/i.test(status.trim())) return 'dead';
    var code = typeof status === 'number' ? status : (/^\d{3}$/.test(String(status).trim()) ? Number(status) : NaN);
    if (Number.isInteger(code)) {
      if (code >= 200 && code < 400) return 'ok';
      if (code === 404 || code === 410 || (code >= 500 && code < 600)) return 'dead';
      return 'unknown';
    }
    return 'unknown';
  }
  function isDeadLink(job) {
    if (!linkStatusMap) return false;
    var entry = linkStatusMap[job.applyUrl] || linkStatusMap[job.sourceUrl] || null;
    return Boolean(entry && typeof entry === 'object' && 'status' in entry && classifyLinkStatus(entry.status) === 'dead');
  }

  /* Agent-view parity with the redesigned home (public/home-v3.js
   * ajIsAgentRole): a saved search recorded in the AI-agent view must count
   * and run over the same subset here. Keep the patterns in sync. */
  var AGENT_VIEW_TITLE_RE = new RegExp([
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
  var AGENT_VIEW_TAG_RE = /agent|mcp|eval|llm|\brag\b|prompt|inference|retriev|generative|machine learn|deep learn|\bnlp\b|vision|embedd|infra/i;
  function inAgentView(job) {
    if (!job) return false;
    if (AGENT_VIEW_TITLE_RE.test(String(job.title || ''))) return true;
    var tags = Array.isArray(job.tags) ? job.tags : [];
    for (var ti = 0; ti < tags.length; ti++) if (AGENT_VIEW_TAG_RE.test(String(tags[ti] || ''))) return true;
    return false;
  }

  function jobMatchesSavedSearch(job, params) {
    if (!job) return false;
    if (job.status === 'closed') return false;
    if (job.expiresAt && new Date(job.expiresAt) <= new Date()) return false;
    if (isDeadLink(job)) return false;
    if (params.get('saved') === '1' && readSavedIds().indexOf(job.id) === -1) return false;
    var mode = params.get('mode') || '';
    if (mode && job.workMode !== mode) return false;
    var sen = params.get('sen') || '';
    if (sen && jobSeniority(job) !== sen) return false;
    var company = params.get('company') || '';
    if (company && job.company !== company) return false;
    var view = params.get('view') || '';
    if (view === 'agent' && !inAgentView(job)) return false;
    var loc = params.get('loc') || params.get('place') || '';
    if (loc && String(job.location || '').toLowerCase().indexOf(String(loc).toLowerCase()) === -1) return false;
    var category = params.get('category') || '';
    if (category && topicsForJob(job).indexOf(category) === -1) return false;
    var salTier = +(params.get('sal') || params.get('salary') || 0);
    /* The redesigned home serializes the unlisted-salary box as listed=1; the
     * legacy board used unsal=0. Honor both so a saved count always matches
     * what Run search shows. */
    var includeUnlisted = params.get('unsal') !== '0' && params.get('listed') !== '1';
    /* Same salary reading as the redesigned home's bandTop: only "$a - $b"
     * ranges have a top; anything else counts as unlisted there, so it must
     * here too, and the listed-only box drops blank salaries exactly as the
     * home does. */
    var top = salaryBandTopK(job.salary);
    if (salTier) {
      if (top === null) { if (!includeUnlisted) return false; }
      else if (top < salTier) return false;
    }
    if (!includeUnlisted && String(job.salary || '').trim() === '') return false;
    var q = String(params.get('q') || '').trim().toLowerCase();
    if (q) {
      /* Same haystack as the redesigned home's search: title, company and
       * tags, extended to the summary only when the hash carries deep=1 (the
       * "search full job descriptions" toggle). Multi-term queries are ANDed. */
      var haystack = [job.title, job.company, (Array.isArray(job.tags) ? job.tags.join(' ') : '')]
        .concat(params.get('deep') === '1' ? [job.summary] : []).join(' ').toLowerCase();
      if (haystack.indexOf(q) === -1) return false;
    }
    return true;
  }

  function countSearchMatches(hash) {
    var params = searchParamsFromHash(hash);
    var count = 0;
    jobsById.forEach(function (job) {
      if (jobMatchesSavedSearch(job, params)) count += 1;
    });
    return count;
  }

  function setSearchesStatus(message, undoKind) {
    if (!searchesStatusEl) return;
    if (!message) {
      searchesStatusEl.innerHTML = '';
      searchesStatusEl.hidden = true;
      return;
    }
    searchesStatusEl.innerHTML = esc(message) + (undoKind
      ? ' <button type="button" class="saved-search-undo" data-undo-search="' + esc(undoKind) + '">Undo</button>'
      : '');
    searchesStatusEl.hidden = false;
  }

  /* A search saved before the view was serialized counted the whole board;
   * its Run link goes to the same view so count and run always agree. */
  function runHref(hash) {
    var h = String(hash || '#/');
    if (h.indexOf('#/?') === 0) {
      var p = new URLSearchParams(h.slice(3));
      if (!p.get('view')) { p.set('view', 'all'); h = '#/?' + p.toString(); }
    }
    return '/' + h;
  }

  function renderSavedSearches(focusId) {
    var searches = readSavedSearches();
    if (editingSearchId && !searches.some(function (s) { return s.id === editingSearchId; })) {
      editingSearchId = null;
    }
    if (!searchesListEl) return;
    if (!searches.length) {
      searchesListEl.innerHTML = '';
      searchesListEl.hidden = true;
      if (searchesEmptyEl) searchesEmptyEl.hidden = false;
      if (searchesClearBtn) searchesClearBtn.hidden = true;
      if (searchesCountEl) searchesCountEl.textContent = '0 saved searches';
      return;
    }
    if (searchesEmptyEl) searchesEmptyEl.hidden = true;
    if (searchesClearBtn) searchesClearBtn.hidden = false;
    searchesListEl.hidden = false;
    var totalMatches = 0;
    var rows = searches.map(function (s) {
      var count = jobsLoaded ? countSearchMatches(s.hash) : null;
      if (count !== null) totalMatches += count;
      return { search: s, count: count };
    });
    if (searchesCountEl) {
      searchesCountEl.textContent = searches.length + (searches.length === 1 ? ' saved search' : ' saved searches') +
        (jobsLoaded
          ? ' · ' + totalMatches + (totalMatches === 1 ? ' matching role now' : ' matching roles now')
          : ' · checking matches…');
    }
    searchesListEl.innerHTML = rows.map(function (row) {
      var s = row.search;
      var summary = s.summary || searchParamsFromHash(s.hash).toString() || 'All roles';
      var matches = row.count === null
        ? 'Checking matching roles…'
        : '<strong class="tnum">' + row.count + '</strong> ' + (row.count === 1 ? 'matching role' : 'matching roles') + ' now';
      var matchesClass = row.count === 0 ? ' is-zero' : '';
      if (editingSearchId === s.id) {
        return '<li class="saved-search-item is-editing" data-search-id="' + esc(s.id) + '">' +
          '<form class="saved-search-rename" data-rename-form="' + esc(s.id) + '" novalidate>' +
            '<label class="saved-search-rename-label" for="search-rename-' + esc(s.id) + '">Rename saved search</label>' +
            '<input class="saved-search-rename-input" id="search-rename-' + esc(s.id) + '" data-rename-input="' + esc(s.id) + '" type="text" maxlength="' + SEARCH_NAME_MAX + '" value="' + esc(s.name) + '" autocomplete="off" />' +
            '<p class="saved-search-summary">' + esc(summary) + '</p>' +
            '<div class="saved-search-actions">' +
              '<button type="submit" class="btn-inline btn-inline-primary">Save name</button>' +
              '<button type="button" class="btn-inline" data-rename-cancel="' + esc(s.id) + '">Cancel</button>' +
            '</div>' +
          '</form>' +
        '</li>';
      }
      return '<li class="saved-search-item" data-search-id="' + esc(s.id) + '">' +
        '<div class="saved-search-info">' +
          '<h3 class="saved-search-name">' + esc(s.name) + '</h3>' +
          '<p class="saved-search-summary">' + esc(summary) + '</p>' +
          '<p class="saved-search-matches' + matchesClass + '">' + matches + '</p>' +
        '</div>' +
        '<div class="saved-search-actions">' +
          '<a class="btn-inline btn-inline-primary saved-search-run" href="' + esc(runHref(s.hash)) + '">Run search</a>' +
          '<button type="button" class="btn-inline" data-rename-search="' + esc(s.id) + '" aria-label="Rename saved search ' + esc(s.name) + '">Rename</button>' +
          '<button type="button" class="btn-inline saved-search-delete" data-delete-search="' + esc(s.id) + '" aria-label="Delete saved search ' + esc(s.name) + '">Delete</button>' +
        '</div>' +
      '</li>';
    }).join('\n');
    if (focusId) {
      var input = document.getElementById('search-rename-' + focusId);
      if (input) {
        input.focus();
        if (typeof input.select === 'function') input.select();
      }
    }
  }

  function submitSearchRename(form) {
    var id = form.getAttribute('data-rename-form');
    var input = form.querySelector('[data-rename-input]');
    var name = String(input && input.value || '').trim().replace(/\s+/g, ' ').slice(0, SEARCH_NAME_MAX);
    var searches = readSavedSearches();
    var target = null;
    for (var i = 0; i < searches.length; i++) {
      if (searches[i].id === id) { target = searches[i]; break; }
    }
    if (!target) {
      editingSearchId = null;
      renderSavedSearches();
      return;
    }
    if (!name) {
      setSearchesStatus('Enter a name for this saved search.');
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
      return;
    }
    var duplicate = searches.some(function (s) {
      return s.id !== id && s.name.toLowerCase() === name.toLowerCase();
    });
    if (duplicate) {
      setSearchesStatus('A saved search named “' + name + '” already exists.');
      if (input) {
        input.setAttribute('aria-invalid', 'true');
        input.focus();
      }
      return;
    }
    var oldName = target.name;
    target.name = name;
    writeSavedSearches(searches);
    editingSearchId = null;
    lastSearchUndo = null;
    renderSavedSearches();
    setSearchesStatus(name === oldName
      ? 'Saved search name unchanged.'
      : 'Renamed “' + oldName + '” to “' + name + '”.');
  }

  function deleteSavedSearch(id) {
    var searches = readSavedSearches();
    var index = -1;
    for (var i = 0; i < searches.length; i++) {
      if (searches[i].id === id) { index = i; break; }
    }
    if (index === -1) return;
    var removed = searches[index];
    writeSavedSearches(searches.slice(0, index).concat(searches.slice(index + 1)));
    editingSearchId = null;
    lastSearchUndo = { type: 'delete', search: removed, index: index };
    renderSavedSearches();
    setSearchesStatus('Deleted “' + removed.name + '”.', 'delete');
  }

  function undoSearchChange() {
    if (!lastSearchUndo) return;
    var undo = lastSearchUndo;
    lastSearchUndo = null;
    if (undo.type === 'delete') {
      var current = readSavedSearches();
      if (!current.some(function (s) { return s.id === undo.search.id; })) {
        var at = Math.max(0, Math.min(undo.index, current.length));
        current.splice(at, 0, undo.search);
        writeSavedSearches(current);
      }
      renderSavedSearches();
      setSearchesStatus('Restored “' + undo.search.name + '”.');
    } else if (undo.type === 'clear') {
      var remaining = readSavedSearches();
      var merged = undo.searches.slice();
      remaining.forEach(function (s) {
        if (!merged.some(function (x) { return x.id === s.id; })) merged.push(s);
      });
      writeSavedSearches(merged);
      editingSearchId = null;
      renderSavedSearches();
      setSearchesStatus('Restored ' + undo.searches.length + (undo.searches.length === 1 ? ' saved search.' : ' saved searches.'));
    }
  }

  function formatViewedWhen(iso, now) {
    var ms = Date.parse(iso);
    if (!isFinite(ms)) return '';
    var mins = Math.max(0, Math.floor((now - ms) / 60000));
    if (mins < 1) return 'just now';
    if (mins < 60) return mins + ' min ago';
    var hours = Math.floor(mins / 60);
    if (hours < 24) return hours + (hours === 1 ? ' hour ago' : ' hours ago');
    var days = Math.floor(hours / 24);
    return days + (days === 1 ? ' day ago' : ' days ago');
  }

  function setRecentlyViewedStatus(message, canUndo) {
    if (!recentStatusEl) return;
    if (!message) {
      recentStatusEl.innerHTML = '';
      recentStatusEl.hidden = true;
      return;
    }
    recentStatusEl.innerHTML = esc(message) + (canUndo
      ? ' <button type="button" class="recently-viewed-undo" data-undo-viewed="1">Undo</button>'
      : '');
    recentStatusEl.hidden = false;
  }

  function renderRecentlyViewed() {
    if (!recentEl || !recentApi || typeof recentApi.read !== 'function') return;
    var now = Date.now();
    var entries = recentApi.read(window.localStorage, now);
    if (!entries.length && !lastViewedUndo) {
      recentEl.hidden = true;
      if (recentListEl) recentListEl.innerHTML = '';
      if (recentEmptyEl) recentEmptyEl.hidden = true;
      if (recentClearBtn) recentClearBtn.hidden = true;
      return;
    }
    recentEl.hidden = false;
    if (recentClearBtn) recentClearBtn.hidden = entries.length === 0;
    if (recentListEl) {
      recentListEl.hidden = entries.length === 0;
      recentListEl.innerHTML = entries.map(function (entry) {
        var job = jobsById.get(entry.id) || null;
        var title = (job && job.title) || entry.title || entry.id;
        var company = (job && job.company) || entry.company || '';
        var bits = [company];
        if (job && job.location) bits.push(job.location);
        if (job && job.workMode && (!job.location || String(job.workMode).toLowerCase() !== String(job.location).toLowerCase())) {
          bits.push(job.workMode);
        }
        var closed = Boolean(job && job.status === 'closed');
        var when = formatViewedWhen(entry.viewedAt, now);
        var href = '/jobs/' + encodeURIComponent(entry.id);
        return '<li class="recently-viewed-item" data-recent-id="' + esc(entry.id) + '">' +
          '<div class="recently-viewed-card">' +
            '<a class="recently-viewed-title" href="' + esc(href) + '">' + esc(title) + '</a>' +
            '<p class="recently-viewed-company">' + esc(bits.filter(Boolean).join(' · ')) +
              (closed ? ' · <span class="recently-viewed-closed">Closed</span>' : '') + '</p>' +
            '<div class="recently-viewed-foot">' +
              '<span class="recently-viewed-time">Viewed <time datetime="' + esc(entry.viewedAt) + '">' + esc(when) + '</time></span>' +
              '<button type="button" class="recently-viewed-dismiss" data-dismiss-viewed="' + esc(entry.id) + '" aria-label="' + esc('Dismiss ' + title + ' from recently viewed') + '">Dismiss</button>' +
            '</div>' +
          '</div>' +
        '</li>';
      }).join('\n');
    }
    if (recentEmptyEl) recentEmptyEl.hidden = entries.length > 0;
    if (recentCountEl) {
      recentCountEl.textContent = entries.length
        ? entries.length + (entries.length === 1 ? ' role viewed in the last 7 days' : ' roles viewed in the last 7 days') + ' · kept in this browser'
        : 'No roles viewed in the last 7 days';
    }
  }

  function render() {
    var matched = getMatchedJobs();
    matchedJobs = matched;
    var statusMap = readStatusMap();
    renderSavedSearches();
    renderRecentlyViewed();

    if (countEl) {
      countEl.textContent = matched.length === 1
        ? '1 saved role'
        : matched.length + ' saved roles';
    }
    if (clearBtn) clearBtn.hidden = matched.length === 0;
    if (shareBtn) shareBtn.disabled = matched.length === 0;
    hideSharePanel();
    updateSummary(matched, statusMap);

    if (!matched.length) {
      if (listEl) {
        listEl.innerHTML = '';
        listEl.hidden = true;
      }
      if (emptyEl) emptyEl.hidden = false;
      return;
    }

    if (emptyEl) emptyEl.hidden = true;
    if (!listEl) return;
    listEl.hidden = false;
    listEl.innerHTML = matched.map(function (job) {
      var href = '/jobs/' + encodeURIComponent(job.id);
      var applyHref = safeUrl(job.applyUrl || job.sourceUrl);
      var metaParts = [job.company, job.location, job.workMode, job.salary].filter(Boolean);
      var status = getStatusEntry(statusMap, job.id).status;
      return '<li class="saved-item" data-job-id="' + esc(job.id) + '" data-status="' + esc(status) + '">' +
        '<div class="saved-item-head">' +
          '<div class="saved-item-info">' +
            '<a class="saved-item-title" href="' + esc(href) + '"><strong>' + esc(job.title) + '</strong></a>' +
            '<p class="saved-item-meta">' + esc(metaParts.join(' · ')) + '</p>' +
          '</div>' +
          '<button type="button" class="saved-status-btn" data-status-btn="' + esc(job.id) + '" data-status="' + esc(status) + '" aria-label="' + esc(statusAriaLabel(status)) + '">' +
            '<span class="saved-status-dot" aria-hidden="true"></span>' +
            '<span class="saved-status-text">' + esc(STATUS_LABELS[status]) + '</span>' +
          '</button>' +
        '</div>' +
        '<div class="saved-item-actions nav">' +
          '<a class="saved-apply-link" href="' + esc(applyHref) + '" target="_blank" rel="noopener noreferrer" data-apply-slug="' + esc(job.id) + '" data-apply-company="' + esc(job.company) + '">Apply</a>' +
          '<button type="button" class="saved-remove-btn" data-remove-saved="' + esc(job.id) + '" aria-label="' + esc('Remove ' + (job.title || 'role') + ' from saved') + '">Remove</button>' +
        '</div>' +
      '</li>';
    }).join('\n');
  }

  document.addEventListener('click', function (e) {
    var dismissViewedBtn = e.target && e.target.closest ? e.target.closest('[data-dismiss-viewed]') : null;
    if (dismissViewedBtn && recentApi) {
      var viewId = dismissViewedBtn.getAttribute('data-dismiss-viewed');
      if (!viewId) return;
      var viewedNow = Date.now();
      var previousViewed = recentApi.read(window.localStorage, viewedNow);
      var removedViewed = null;
      for (var vi = 0; vi < previousViewed.length; vi++) {
        if (previousViewed[vi].id === viewId) { removedViewed = previousViewed[vi]; break; }
      }
      if (!removedViewed) return;
      recentApi.dismiss(window.localStorage, viewId, viewedNow);
      lastViewedUndo = { entries: previousViewed };
      renderRecentlyViewed();
      var viewedJob = jobsById.get(viewId);
      var removedLabel = (viewedJob && viewedJob.title) || removedViewed.title || 'role';
      setRecentlyViewedStatus('Removed “' + removedLabel + '” from recently viewed.', true);
      return;
    }
    var undoViewedBtn = e.target && e.target.closest ? e.target.closest('[data-undo-viewed]') : null;
    if (undoViewedBtn && recentApi && lastViewedUndo) {
      var restoredViewed = recentApi.restore(window.localStorage, lastViewedUndo.entries, Date.now());
      lastViewedUndo = null;
      renderRecentlyViewed();
      setRecentlyViewedStatus('Restored ' + restoredViewed.length + (restoredViewed.length === 1 ? ' recently viewed role.' : ' recently viewed roles.'), false);
      return;
    }

    var renameBtn = e.target && e.target.closest ? e.target.closest('[data-rename-search]') : null;
    if (renameBtn) {
      editingSearchId = renameBtn.getAttribute('data-rename-search');
      lastSearchUndo = null;
      setSearchesStatus('');
      renderSavedSearches(editingSearchId);
      return;
    }
    var renameCancel = e.target && e.target.closest ? e.target.closest('[data-rename-cancel]') : null;
    if (renameCancel) {
      editingSearchId = null;
      renderSavedSearches();
      return;
    }
    var deleteBtn = e.target && e.target.closest ? e.target.closest('[data-delete-search]') : null;
    if (deleteBtn) {
      deleteSavedSearch(deleteBtn.getAttribute('data-delete-search'));
      return;
    }
    var undoBtn = e.target && e.target.closest ? e.target.closest('[data-undo-search]') : null;
    if (undoBtn) {
      undoSearchChange();
      return;
    }

    var statusBtn = e.target && e.target.closest ? e.target.closest('[data-status-btn]') : null;
    if (statusBtn) {
      var statusId = statusBtn.getAttribute('data-status-btn');
      if (!statusId) return;
      var statusMap = readStatusMap();
      var next = nextStatus(getStatusEntry(statusMap, statusId).status);
      statusMap[statusId] = { status: next, updatedAt: new Date().toISOString() };
      writeStatusMap(statusMap);
      var itemEl = statusBtn.closest ? statusBtn.closest('.saved-item') : null;
      applyCardStatus(itemEl, statusBtn, next);
      updateSummary(getMatchedJobs(), statusMap);
      return;
    }

    var btn = e.target && e.target.closest ? e.target.closest('[data-remove-saved]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-remove-saved');
    var nextIds = readSavedIds().filter(function (x) { return x !== id; });
    writeSavedIds(nextIds);
    render();
  });

  document.addEventListener('submit', function (e) {
    var form = e.target && e.target.closest ? e.target.closest('[data-rename-form]') : null;
    if (!form) return;
    e.preventDefault();
    submitSearchRename(form);
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      writeSavedIds([]);
      render();
    });
  }

  if (searchesClearBtn) {
    searchesClearBtn.addEventListener('click', function () {
      var searches = readSavedSearches();
      if (!searches.length) return;
      writeSavedSearches([]);
      lastSearchUndo = { type: 'clear', searches: searches };
      editingSearchId = null;
      renderSavedSearches();
      setSearchesStatus('Cleared ' + searches.length + (searches.length === 1 ? ' saved search.' : ' saved searches.'), 'clear');
    });
  }

  if (recentClearBtn && recentApi) {
    recentClearBtn.addEventListener('click', function () {
      var viewedNow = Date.now();
      var previousViewed = recentApi.read(window.localStorage, viewedNow);
      if (!previousViewed.length) return;
      recentApi.clear(window.localStorage);
      lastViewedUndo = { entries: previousViewed };
      renderRecentlyViewed();
      setRecentlyViewedStatus('Cleared ' + previousViewed.length + (previousViewed.length === 1 ? ' recently viewed role.' : ' recently viewed roles.'), true);
    });
  }

  if (shareBtn) {
    shareBtn.addEventListener('click', function () {
      if (!matchedJobs.length) {
        hideSharePanel();
        setShareStatus('Save at least one role to create a share link.');
        return;
      }
      var share = window.AgentJobsShortlistShare;
      if (!share || typeof share.encodeShortlist !== 'function') {
        setShareStatus('Share link encoder is unavailable. Please refresh the page.');
        return;
      }
      shareBtn.disabled = true;
      share.encodeShortlist(matchedJobs, { origin: window.location.origin })
        .then(function (result) {
          shareBtn.disabled = matchedJobs.length === 0;
          if (shareUrlInput) shareUrlInput.value = result.url;
          if (shareOpenLink) shareOpenLink.href = '/s#' + result.payload;
          if (sharePanel) sharePanel.hidden = false;
          if (shareWarningEl) {
            if (result.warnings && result.warnings.length) {
              shareWarningEl.textContent = result.warnings.join(' ');
              shareWarningEl.hidden = false;
            } else {
              shareWarningEl.textContent = '';
              shareWarningEl.hidden = true;
            }
          }
          setShareStatus(
            'Share link ready for ' + result.roleCount + (result.roleCount === 1 ? ' role.' : ' roles.')
          );
        })
        .catch(function () {
          shareBtn.disabled = matchedJobs.length === 0;
          setShareStatus('Unable to create a share link right now.');
        });
    });
  }

  if (shareCopyBtn && shareUrlInput) {
    shareCopyBtn.addEventListener('click', function () {
      var text = shareUrlInput.value;
      if (!text) return;
      function fallbackCopy() {
        try {
          shareUrlInput.focus();
          shareUrlInput.select();
          var ok = document.execCommand && document.execCommand('copy');
          setShareStatus(ok ? 'Copied share link to clipboard.' : 'Select and copy the link above.');
        } catch (e) {
          setShareStatus('Select and copy the link above.');
        }
      }
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text)
          .then(function () { setShareStatus('Copied share link to clipboard.'); })
          .catch(fallbackCopy);
      } else {
        fallbackCopy();
      }
    });
  }

  window.addEventListener('storage', function (e) {
    if (e.key === null) {
      lastSearchUndo = null;
      editingSearchId = null;
      lastViewedUndo = null;
      render();
      setRecentlyViewedStatus('', false);
      renderRecentlyViewed();
      return;
    }
    if (e.key === SAVED_KEY) {
      render();
    } else if (e.key === STATUS_KEY) {
      syncStatusesInPlace();
    } else if (e.key === SEARCHES_KEY) {
      lastSearchUndo = null;
      editingSearchId = null;
      renderSavedSearches();
    } else if (recentApi && e.key === recentApi.KEY) {
      lastViewedUndo = null;
      setRecentlyViewedStatus('', false);
      renderRecentlyViewed();
    }
  });

  function loadLinkStatus() {
    return fetch('/data/link_status.json', { cache: 'no-store' })
      .then(function (r) {
        if (!r || !r.ok) throw new Error('HTTP');
        return r.json();
      })
      .then(function (payload) {
        if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Array.isArray(payload.jobs)) return;
        linkStatusMap = payload;
      })
      .catch(function () {});
  }

  renderSavedSearches();
  renderRecentlyViewed();
  var jobsPromise = fetch('/data/jobs.json', { cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (d) {
      var list = (d && Array.isArray(d.jobs)) ? d.jobs : [];
      jobsById = new Map(list.map(function (j) { return [j.id, j]; }));
      jobsLoaded = true;
      render();
    });
  Promise.all([jobsPromise, loadLinkStatus()]).then(function () {
    if (jobsLoaded) {
      renderSavedSearches();
      renderRecentlyViewed();
    }
  }).catch(function () {
    if (countEl) countEl.textContent = 'Unable to load saved jobs right now.';
  });
})();

/* PWA: register the offline shell here as well so /saved works offline. */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}
