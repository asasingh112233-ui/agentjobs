/* Verified-within freshness filter on /jobs (client-side, hash-state).
   The page ships data-v="YYYY-MM-DD" on every list item and the counts in the
   filter bar; this script filters the server-rendered list in place. */
(function () {
  var bar = document.getElementById('freshbar');
  if (!bar) return;
  var items = Array.prototype.slice.call(document.querySelectorAll('main li[data-v]'));
  var countEl = document.getElementById('freshcount');
  var buttons = Array.prototype.slice.call(bar.querySelectorAll('a[data-days]'));
  if (!items.length || !buttons.length) return;

  function apply(days) {
    var cutoff = null;
    if (days > 0) cutoff = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
    var shown = 0;
    for (var i = 0; i < items.length; i++) {
      var show = !cutoff || (items[i].getAttribute('data-v') || '') >= cutoff;
      if (show) {
        items[i].removeAttribute('hidden');
        shown++;
      } else {
        items[i].setAttribute('hidden', '');
      }
    }
    for (var b = 0; b < buttons.length; b++) {
      var on = String(buttons[b].getAttribute('data-days')) === String(days);
      buttons[b].classList.toggle('fresh-active', on);
      if (on) buttons[b].setAttribute('aria-current', 'true');
      else buttons[b].removeAttribute('aria-current');
    }
    if (countEl) {
      countEl.textContent = shown === items.length
        ? ''
        : 'Showing ' + shown + ' of ' + items.length + ' listed roles verified in the last ' + days + ' days.';
    }
  }

  function fromHash() {
    var m = /^#(\d+)d$/.exec(location.hash || '');
    var days = m ? parseInt(m[1], 10) : 0;
    return [7, 14, 30].indexOf(days) !== -1 ? days : 0;
  }

  apply(fromHash());
  window.addEventListener('hashchange', function () { apply(fromHash()); });
  bar.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-days]') : null;
    if (!a) return;
    e.preventDefault();
    if (a.getAttribute('data-days') === '0') {
      history.pushState(null, '', location.pathname + location.search);
      apply(0);
    } else {
      location.hash = a.getAttribute('data-days') + 'd';
    }
  });
})();
