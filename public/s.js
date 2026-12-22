(function () {
  var share = window.AgentJobsShortlistShare;
  var countEl = document.getElementById('shared-count');
  var listEl = document.getElementById('shared-list');
  var warningEl = document.getElementById('shared-warning');
  var emptyEl = document.getElementById('shared-empty');
  var emptyTitleEl = document.getElementById('shared-empty-title');
  var emptyBodyEl = document.getElementById('shared-empty-body');
  var renderSeq = 0;

  function showEmpty(countText, titleText, bodyText) {
    if (countEl) countEl.textContent = countText;
    if (warningEl) {
      warningEl.textContent = '';
      warningEl.hidden = true;
    }
    if (listEl) {
      listEl.textContent = '';
      listEl.hidden = true;
    }
    if (emptyTitleEl) emptyTitleEl.textContent = titleText;
    if (emptyBodyEl) emptyBodyEl.textContent = bodyText;
    if (emptyEl) emptyEl.hidden = false;
  }

  function renderRole(role) {
    var li = document.createElement('li');
    li.className = 'saved-item shared-item';

    var body = document.createElement('div');
    var hasSlug = share.isValidSlug(role.id);
    var heading;
    if (hasSlug) {
      heading = document.createElement('a');
      heading.className = 'shared-role-title';
      heading.href = '/jobs/' + encodeURIComponent(role.id);
      var strong = document.createElement('strong');
      strong.textContent = role.title || role.id;
      heading.appendChild(strong);
    } else {
      heading = document.createElement('strong');
      heading.className = 'shared-role-title';
      heading.textContent = role.title || role.id || 'Untitled role';
    }
    body.appendChild(heading);

    var metaParts = [];
    if (role.company) metaParts.push(role.company);
    if (role.location) metaParts.push(role.location);
    if (role.verifiedAt) metaParts.push('Verified ' + role.verifiedAt);
    if (metaParts.length) {
      var meta = document.createElement('p');
      meta.className = 'meta';
      meta.textContent = metaParts.join(' · ');
      body.appendChild(meta);
    }

    var nav = document.createElement('p');
    nav.className = 'nav';
    var applyHref = share.sanitizeUrl(role.applyUrl);
    var applyLink = document.createElement('a');
    applyLink.className = 'shared-apply-link';
    applyLink.href = applyHref;
    if (applyHref !== '#') {
      applyLink.target = '_blank';
      applyLink.rel = 'noopener noreferrer';
      applyLink.textContent = 'Apply';
    } else {
      applyLink.setAttribute('aria-disabled', 'true');
      applyLink.textContent = 'Apply link unavailable';
    }
    nav.appendChild(applyLink);

    if (hasSlug) {
      nav.appendChild(document.createTextNode(' · '));
      var detailLink = document.createElement('a');
      detailLink.className = 'shared-detail-link';
      detailLink.href = '/jobs/' + encodeURIComponent(role.id);
      detailLink.textContent = 'Role details';
      nav.appendChild(detailLink);
    }

    li.appendChild(body);
    li.appendChild(nav);
    return li;
  }

  function render() {
    var seq = ++renderSeq;
    if (!share) {
      showEmpty(
        'Unable to load shortlist decoder',
        'Could not load shared shortlist view',
        'Please refresh the page, or browse open roles on AgentJobs.'
      );
      return;
    }

    share.decodeShortlist(window.location.hash).then(function (result) {
      if (seq !== renderSeq) return;
      if (!result || !result.ok) {
        var reason = result && result.reason;
        if (reason === 'empty') {
          showEmpty(
            'No shortlist in this link',
            'No shared shortlist found',
            'This link does not include a shortlist snapshot yet. Create a link from your saved jobs or browse open roles.'
          );
        } else if (reason === 'unsupported') {
          showEmpty(
            'Cannot decode compressed link',
            'Browser cannot open this compressed link',
            'Your browser does not support built-in deflate decompression. Try opening this link in a current browser, or browse open roles.'
          );
        } else {
          showEmpty(
            'Unable to read this shared shortlist',
            'This share link is invalid or corrupted',
            'The link may have been truncated when copied. Ask the sender for a fresh link, or browse open roles to build your own.'
          );
        }
        return;
      }

      if (countEl) {
        var n = result.roles.length;
        countEl.textContent = (n === 1 ? '1 shared role' : n + ' shared roles') + ' · Snapshot stored in link';
      }
      if (warningEl) {
        if (result.truncated) {
          warningEl.textContent = 'Showing the first ' + share.MAX_ROLES + ' roles from this link.';
          warningEl.hidden = false;
        } else {
          warningEl.textContent = '';
          warningEl.hidden = true;
        }
      }
      if (emptyEl) emptyEl.hidden = true;
      if (!listEl) return;
      listEl.textContent = '';
      var frag = document.createDocumentFragment();
      for (var i = 0; i < result.roles.length; i++) {
        frag.appendChild(renderRole(result.roles[i]));
      }
      listEl.appendChild(frag);
      listEl.hidden = false;
    }).catch(function () {
      if (seq !== renderSeq) return;
      showEmpty(
        'Unable to read this shared shortlist',
        'This share link is invalid or corrupted',
        'The link may have been truncated when copied. Ask the sender for a fresh link, or browse open roles to build your own.'
      );
    });
  }

  window.addEventListener('hashchange', render);
  render();
})();
