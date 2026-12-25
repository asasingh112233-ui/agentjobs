/* /companies sort switch. The page is already server-rendered in the default
   order ("Most agent roles open"), so this only adds the A–Z alternative and
   keeps ?sort=az shareable without a reload. */
(function () {
  var list = document.getElementById('companies-list');
  var bar = document.getElementById('companies-sort');
  if (!list || !bar) return;
  var buttons = Array.prototype.slice.call(bar.querySelectorAll('[data-companies-sort]'));
  var status = document.getElementById('companies-sort-status');
  var items = Array.prototype.slice.call(list.children);
  var LABELS = { open: 'Sorted by most agent roles open', az: 'Sorted A\u2013Z' };

  function nameOf(li) { return String(li.getAttribute('data-name') || ''); }

  function sortItems(mode) {
    items.sort(function (a, b) {
      if (mode === 'az') return nameOf(a).localeCompare(nameOf(b));
      return (Number(b.getAttribute('data-open')) - Number(a.getAttribute('data-open')))
        || (Number(b.getAttribute('data-total')) - Number(a.getAttribute('data-total')))
        || nameOf(a).localeCompare(nameOf(b));
    });
    var frag = document.createDocumentFragment();
    items.forEach(function (li) { frag.appendChild(li); });
    list.appendChild(frag);
  }

  function modeFromUrl() {
    try {
      return new URLSearchParams(location.search).get('sort') === 'az' ? 'az' : 'open';
    } catch (e) {
      return 'open';
    }
  }

  function apply(mode, updateUrl) {
    var normalized = mode === 'az' ? 'az' : 'open';
    sortItems(normalized);
    buttons.forEach(function (b) {
      var on = b.getAttribute('data-companies-sort') === normalized;
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.classList.toggle('is-active', on);
    });
    if (status) status.textContent = LABELS[normalized];
    list.setAttribute('data-sort', normalized);
    if (updateUrl) {
      var url = new URL(location.href);
      if (normalized === 'open') url.searchParams.delete('sort');
      else url.searchParams.set('sort', normalized);
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }

  buttons.forEach(function (b) {
    b.addEventListener('click', function () {
      apply(b.getAttribute('data-companies-sort'), true);
    });
  });

  apply(modeFromUrl(), false);
  bar.hidden = false;
})();
