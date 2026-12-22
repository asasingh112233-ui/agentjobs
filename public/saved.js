(function () {
  var SAVED_KEY = 'agentjobs_saved_v1';
  var STATUS_KEY = 'agentjobs_saved_status_v1';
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
  var jobsById = new Map();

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

  function render() {
    var matched = getMatchedJobs();
    var statusMap = readStatusMap();

    if (countEl) {
      countEl.textContent = matched.length === 1
        ? '1 saved role'
        : matched.length + ' saved roles';
    }
    if (clearBtn) clearBtn.hidden = matched.length === 0;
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

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      writeSavedIds([]);
      render();
    });
  }

  window.addEventListener('storage', function (e) {
    if (e.key === SAVED_KEY) {
      render();
    } else if (e.key === STATUS_KEY) {
      syncStatusesInPlace();
    }
  });

  fetch('/data/jobs.json', { cache: 'no-store' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (d) {
      var list = (d && Array.isArray(d.jobs)) ? d.jobs : [];
      jobsById = new Map(list.map(function (j) { return [j.id, j]; }));
      render();
    })
    .catch(function () {
      if (countEl) countEl.textContent = 'Unable to load saved jobs right now.';
    });
})();
