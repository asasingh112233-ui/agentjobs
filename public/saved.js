(function () {
  var SAVED_KEY = 'agentjobs_saved_v1';
  var countEl = document.getElementById('saved-count');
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
  var jobsById = new Map();
  var matchedJobs = [];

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

  function render() {
    var ids = readSavedIds();
    var matched = [];
    for (var i = 0; i < ids.length; i++) {
      var job = jobsById.get(ids[i]);
      if (job) matched.push(job);
    }
    matchedJobs = matched;

    if (countEl) {
      countEl.textContent = matched.length === 1
        ? '1 saved role'
        : matched.length + ' saved roles';
    }
    if (clearBtn) clearBtn.hidden = matched.length === 0;
    if (shareBtn) shareBtn.disabled = matched.length === 0;
    hideSharePanel();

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
