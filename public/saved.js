(function () {
  var SAVED_KEY = 'agentjobs_saved_v1';
  var countEl = document.getElementById('saved-count');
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

  function render() {
    var ids = readSavedIds();
    var matched = [];
    for (var i = 0; i < ids.length; i++) {
      var job = jobsById.get(ids[i]);
      if (job) matched.push(job);
    }

    if (countEl) {
      countEl.textContent = matched.length === 1
        ? '1 saved role'
        : matched.length + ' saved roles';
    }
    if (clearBtn) clearBtn.hidden = matched.length === 0;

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
      return '<li class="saved-item" data-job-id="' + esc(job.id) + '">' +
        '<div>' +
          '<a href="' + esc(href) + '"><strong>' + esc(job.title) + '</strong></a>' +
          '<p class="meta">' + esc(metaParts.join(' · ')) + '</p>' +
        '</div>' +
        '<p class="nav">' +
          '<a href="' + esc(applyHref) + '" target="_blank" rel="noopener noreferrer" data-apply-slug="' + esc(job.id) + '" data-apply-company="' + esc(job.company) + '">Apply</a>' +
          ' · <button type="button" class="saved-remove-btn" data-remove-saved="' + esc(job.id) + '">Remove</button>' +
        '</p>' +
      '</li>';
    }).join('\n');
  }

  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-remove-saved]') : null;
    if (!btn) return;
    var id = btn.getAttribute('data-remove-saved');
    var next = readSavedIds().filter(function (x) { return x !== id; });
    writeSavedIds(next);
    render();
  });

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      writeSavedIds([]);
      render();
    });
  }

  window.addEventListener('storage', function (e) {
    if (e.key === SAVED_KEY) render();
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
