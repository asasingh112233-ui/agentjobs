/* Recently viewed roles: rolling 7-day history kept in localStorage.
   Shared by the job-page recorder (/viewed.js) and the /saved rail. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.AgentJobsRecentlyViewed = api;
})(typeof self !== 'undefined' ? self : this, function () {
  var KEY = 'agentjobs_recently_viewed_v1';
  var WINDOW_DAYS = 7;
  var WINDOW_MS = WINDOW_DAYS * 86400000;
  var MAX_ENTRIES = 24;
  var CLOCK_SKEW_MS = 5 * 60000;

  function nowMs(value) {
    return typeof value === 'number' && isFinite(value) ? value : Date.now();
  }

  function text(value, max) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim().slice(0, max);
  }

  function normalize(raw, now) {
    if (!Array.isArray(raw)) return [];
    var nowValue = nowMs(now);
    var cutoff = nowValue - WINDOW_MS;
    var ceiling = nowValue + CLOCK_SKEW_MS;
    var candidates = [];
    for (var i = 0; i < raw.length; i++) {
      var item = raw[i];
      if (!item || typeof item !== 'object') continue;
      var id = typeof item.id === 'string' ? item.id.trim() : '';
      if (!id) continue;
      var ms = Date.parse(String(item.viewedAt || ''));
      if (!isFinite(ms) || ms < cutoff || ms > ceiling) continue;
      candidates.push({
        id: id.slice(0, 200),
        title: text(item.title, 200),
        company: text(item.company, 120),
        viewedAt: new Date(ms).toISOString(),
        ms: ms
      });
    }
    candidates.sort(function (a, b) { return b.ms - a.ms; });
    var seen = {};
    var out = [];
    for (var j = 0; j < candidates.length && out.length < MAX_ENTRIES; j++) {
      var c = candidates[j];
      if (seen[c.id]) continue;
      seen[c.id] = true;
      out.push({ id: c.id, title: c.title, company: c.company, viewedAt: c.viewedAt });
    }
    return out;
  }

  function read(storage, now) {
    if (!storage) return [];
    try {
      var raw = JSON.parse(storage.getItem(KEY) || '[]');
      return normalize(raw, now);
    } catch (e) {
      return [];
    }
  }

  function write(storage, list) {
    if (!storage) return;
    try {
      storage.setItem(KEY, JSON.stringify(list));
    } catch (e) {}
  }

  function recordView(storage, view, now) {
    var nowValue = nowMs(now);
    var entries = read(storage, nowValue);
    if (!view || typeof view !== 'object') return entries;
    var id = text(view.id, 200);
    if (!id) return entries;
    var next = entries.filter(function (e) { return e.id !== id; });
    next.unshift({
      id: id,
      title: text(view.title, 200),
      company: text(view.company, 120),
      viewedAt: new Date(nowValue).toISOString()
    });
    // Keep only timestamps within the rolling window (a future-dated entry is ignored).
    next = normalize(next, nowValue);
    write(storage, next);
    return next;
  }

  function dismiss(storage, id, now) {
    var target = text(id, 200);
    var next = read(storage, now).filter(function (e) { return e.id !== target; });
    write(storage, next);
    return next;
  }

  function clear(storage) {
    write(storage, []);
    return [];
  }

  function restore(storage, entries, now) {
    var next = normalize(entries, now);
    write(storage, next);
    return next;
  }

  return {
    KEY: KEY,
    WINDOW_DAYS: WINDOW_DAYS,
    WINDOW_MS: WINDOW_MS,
    MAX_ENTRIES: MAX_ENTRIES,
    normalize: normalize,
    read: read,
    recordView: recordView,
    dismiss: dismiss,
    clear: clear,
    restore: restore
  };
});
