const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

let JOBS = [];
let META = {};
let LINK_STATUS = {};
let activeMode = '';
let activeSen = '';
let selectedTier = 'free';
let lastFocusedBeforeModal = null;
let modalCloseTimer = null;
let modalOpenRaf = 0;
let isInitialRoute = true;
let lastRouteWasPost = false;
let formSubmitInFlight = false;

const numFmt = new Intl.NumberFormat('en-US');
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const dateTimeFmt = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const relTimeFmt = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto', style: 'narrow' });

const prefersReducedMotion = () =>
  Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function readConfig() {
  let cfg = {
    stripePaymentLinkUrl: '',
    featuredPriceLabel: '$49 · 30 days',
    lastVerifiedAt: '2026-12-07T16:25:00Z'
  };
  try {
    const el = $('#agentjobs-config');
    if (el && el.textContent) cfg = { ...cfg, ...JSON.parse(el.textContent) };
  } catch {}
  if (window.AGENTJOBS_CONFIG && typeof window.AGENTJOBS_CONFIG === 'object') {
    cfg = { ...cfg, ...window.AGENTJOBS_CONFIG };
  }
  return cfg;
}
const CONFIG = readConfig();

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const safeUrl = (v) => {
  try {
    const u = new URL(String(v || '').trim());
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '#';
  } catch { return '#'; }
};

function formatDateLabel(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const ms = Date.parse(s + 'T00:00:00Z');
    return Number.isFinite(ms) ? dateFmt.format(new Date(ms)) : s;
  }
  const ms = Date.parse(s);
  return Number.isFinite(ms) ? dateFmt.format(new Date(ms)) : s;
}

// Keep in sync with classifyLinkStatus() in scripts/check_apply_links.mjs.
function classifyLinkStatus(status) {
  if (status === null || status === undefined || status === '') return 'unknown';
  if (typeof status === 'string' && /^timeout\b/i.test(status.trim())) return 'dead';
  const code = typeof status === 'number' ? status : (/^\d{3}$/.test(String(status).trim()) ? Number(status) : NaN);
  if (Number.isInteger(code)) {
    if (code >= 200 && code < 400) return 'ok';
    if (code === 404 || code === 410 || (code >= 500 && code < 600)) return 'dead';
    return 'unknown';
  }
  return 'unknown';
}

function isExpired(j, now = new Date()) {
  return Boolean(j && j.expiresAt && new Date(j.expiresAt) <= now);
}

function getLinkStatusEntry(j) {
  if (!j || !LINK_STATUS || typeof LINK_STATUS !== 'object') return null;
  const entry = LINK_STATUS[j.applyUrl] || LINK_STATUS[j.sourceUrl] || null;
  return (entry && typeof entry === 'object' && 'status' in entry) ? entry : null;
}

function isDeadLink(j) {
  const entry = getLinkStatusEntry(j);
  return Boolean(entry && classifyLinkStatus(entry.status) === 'dead');
}

function linkStatusCheckedAt(entry) {
  return entry ? String(entry.checked_at || entry.checkedAt || '') : '';
}

function linkStatusBadgeHtml(j) {
  const entry = getLinkStatusEntry(j);
  if (!entry) return '';
  const checkedRaw = linkStatusCheckedAt(entry);
  const checkedLabel = formatDateLabel(checkedRaw);
  const kind = classifyLinkStatus(entry.status);
  const statusLabel = String(entry.status ?? 'unknown');
  if (kind === 'dead') {
    const dateSuffix = checkedLabel ? ` · checked ${esc(checkedLabel)}` : '';
    const title = checkedLabel
      ? `Apply link returned ${statusLabel} on ${checkedLabel}`
      : `Apply link returned ${statusLabel}`;
    return `<span class="link-status-badge is-dead tnum" role="status" title="${esc(title)}">${svgIcon('alert', 12)}<span>Dead link (${esc(statusLabel)})${dateSuffix}</span></span>`;
  }
  if (!checkedLabel) return '';
  if (kind === 'ok') {
    return `<span class="link-status-badge is-ok tnum" title="Apply link returned HTTP ${esc(statusLabel)} on ${esc(checkedLabel)}">${svgIcon('check', 12)}<span>link checked ${esc(checkedLabel)}</span></span>`;
  }
  return `<span class="link-status-badge is-unknown tnum" title="Apply link check returned ${esc(statusLabel)} on ${esc(checkedLabel)}"><span>link checked ${esc(checkedLabel)}</span></span>`;
}

function applyLinkStatus(map) {
  const next = {};
  if (map && typeof map === 'object' && !Array.isArray(map) && !Array.isArray(map.jobs)) {
    for (const [url, entry] of Object.entries(map)) {
      if (entry && typeof entry === 'object' && 'status' in entry) next[url] = entry;
    }
  }
  LINK_STATUS = next;
  if (JOBS.length > 0) render(false);
}

function formatBrandNbsp(name) {
  return String(name || '')
    .replace(/\b(Scale|Mistral|Together|Arize|Fireworks|Relevance|Acme)\s+AI\b/g, '$1\u00A0AI')
    .replace(/\bHugging\s+Face\b/g, 'Hugging\u00A0Face');
}

/* Unified 16px stroke=1.5 inline SVG icon helpers */
function svgIcon(name, size = 16, extraClass = '') {
  const cls = extraClass ? ` class="icon ${extraClass}"` : ' class="icon"';
  const attrs = `${cls} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"`;
  switch (name) {
    case 'check':
      return `<svg${attrs}><path d="M20 6 9 17l-5-5"/></svg>`;
    case 'map-pin':
      return `<svg${attrs}><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>`;
    case 'arrow-up-right':
      return `<svg${attrs}><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>`;
    case 'star':
      return `<svg${attrs}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;
    case 'link':
      return `<svg${attrs}><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>`;
    case 'x-share':
      return `<svg${attrs}><path d="M4 4l16 16"/><path d="M20 4 4 20"/></svg>`;
    case 'linkedin':
      return `<svg${attrs}><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/></svg>`;
    case 'search':
      return `<svg${attrs}><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>`;
    case 'alert':
      return `<svg${attrs}><circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/></svg>`;
    case 'close':
      return `<svg${attrs}><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;
    default:
      return '';
  }
}

const money = (s) => {
  if (!s) return null;
  const m = String(s).match(/[\d.,]+/g);
  if (!m) return null;
  const nums = m.map((x) => {
    let v = parseFloat(x.replace(/,/g, ''));
    if (/K/i.test(s)) v *= 1e3;
    if (/M/i.test(s)) v *= 1e6;
    return v;
  }).filter((n) => Number.isFinite(n));
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
};

// Approximate FX to USD, for salary-tier filtering only (static rates, refreshed by hand occasionally): EUR 1.1, GBP 1.3, INR 0.012.
const FX_TO_USD = { '$': 1, '€': 1.1, '£': 1.3, '₹': 0.012 };
function salaryMinK(s) {
  if (!s) return null;
  const m = String(s).match(/^\s*([€£$₹])\s*([\d.,]+)\s*(k|K|m|M)?/);
  if (!m) return null;
  let n = parseFloat(m[2].replace(/,/g, ''));
  if (!isFinite(n)) return null;
  if (m[3] && /m/i.test(m[3])) n = n * 1000;
  else if (!m[3] && n > 1000) n = n / 1000;
  return n * (FX_TO_USD[m[1]] || 1);
}

const initials = (c) => (c || '?').split(/[\s-]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

function getSeniority(title) {
  const t = String(title || '');
  if (!/member of technical staff/i.test(t) && /\b(staff|principal|lead|manager|director|head|vp)\b/i.test(t)) {
    return 'Staff & Lead';
  }
  if (/\b(senior|sr\.?)\b/i.test(t)) return 'Senior';
  return 'Mid / Core';
}

function formatSenLabel(sen) {
  if (sen === 'Mid / Core') return 'Mid / Core';
  if (sen === 'Staff & Lead') return 'Staff & Lead';
  return sen || 'Mid / Core';
}

function modeClass(mode) {
  const m = String(mode || '').toLowerCase();
  if (m === 'remote') return 'mode-remote';
  if (m === 'hybrid') return 'mode-hybrid';
  return 'mode-onsite';
}

function jobShareUrl(j) {
  const base = location.origin && location.origin !== 'null'
    ? location.origin
    : 'https://agent-jobs.pages.dev';
  return base.replace(/\/$/, '') + '/jobs/' + encodeURIComponent(j.id);
}

function shareLinksHtml(j) {
  const url = jobShareUrl(j);
  const text = `${j.title} at ${j.company} (${j.workMode} · ${j.location}) — verified AI agent role on AgentJobs`;
  const xHref = `https://x.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  const liHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`;
  return `
    <div class="share-group" role="group" aria-label="Share job">
      <a class="share-btn" href="${esc(xHref)}" target="_blank" rel="noopener noreferrer" aria-label="Share ${esc(j.title)} on X" title="Share on X">${svgIcon('x-share', 16)}</a>
      <a class="share-btn" href="${esc(liHref)}" target="_blank" rel="noopener noreferrer" aria-label="Share ${esc(j.title)} on LinkedIn" title="Share on LinkedIn">${svgIcon('linkedin', 16)}</a>
      <button type="button" class="share-btn copy-btn" data-copy-url="${esc(url)}" aria-label="Copy link for ${esc(j.title)}" title="Copy job link">${svgIcon('link', 16)}<span>Copy</span></button>
    </div>`;
}

/* Stacked Status Toast (interruptible CSS transition) */
function removeToastNode(el) {
  if (!el || el.dataset.leaving) return;
  el.dataset.leaving = '1';
  if (prefersReducedMotion()) {
    if (el.parentNode) el.remove();
    return;
  }
  el.classList.add('is-leaving');
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (el.parentNode) el.remove();
  };
  el.addEventListener('transitionend', (ev) => {
    if (ev.target === el) finish();
  }, { once: true });
  setTimeout(finish, 200);
}

function showToast({ message, undoLabel, onUndo, duration = 4200 }) {
  const stack = $('#toast-stack');
  if (!stack) return;
  Array.from(stack.children).forEach((child) => {
    const msgEl = child.querySelector('.toast-msg');
    if (msgEl && msgEl.textContent === message) child.remove();
  });
  while (stack.children.length >= 3) {
    stack.firstElementChild.remove();
  }
  const el = document.createElement('div');
  el.className = prefersReducedMotion() ? 'toast-item' : 'toast-item is-entering';
  el.setAttribute('role', 'status');
  el.innerHTML = `
    <span class="toast-icon">${svgIcon('check', 16)}</span>
    <span class="toast-msg">${esc(message)}</span>
    ${undoLabel ? `<button type="button" class="toast-undo">${esc(undoLabel)}</button>` : ''}
    <button type="button" class="toast-close" aria-label="Dismiss notification">${svgIcon('close', 16)}</button>
  `;
  const dismiss = () => removeToastNode(el);
  const timer = setTimeout(dismiss, duration);
  el.querySelector('.toast-close').addEventListener('click', () => {
    clearTimeout(timer);
    dismiss();
  });
  const undoBtn = el.querySelector('.toast-undo');
  if (undoBtn && typeof onUndo === 'function') {
    undoBtn.addEventListener('click', () => {
      clearTimeout(timer);
      onUndo();
      dismiss();
    });
  }
  stack.appendChild(el);
  if (!prefersReducedMotion()) {
    requestAnimationFrame(() => {
      el.classList.remove('is-entering');
    });
  }
}

/* Saved-jobs shortlist (localStorage) */
const SAVED_KEY = 'agentjobs_saved_v1';
let savedOnly = false;
function savedSet() {
  try { return new Set(JSON.parse(localStorage.getItem(SAVED_KEY) || '[]')); } catch { return new Set(); }
}
function writeSaved(set) {
  try { localStorage.setItem(SAVED_KEY, JSON.stringify([...set])); } catch {}
}
function saveBtnHtml(j) {
  const on = savedSet().has(j.id);
  const target = `${j.title} at ${j.company}`;
  const label = on ? `Remove ${target} from saved` : `Save ${target}`;
  return `<button type="button" class="save-btn${on ? ' is-saved' : ''}" data-save-id="${esc(j.id)}" data-save-label="${esc(target)}" aria-pressed="${on}" aria-label="${esc(label)}" title="${on ? 'Remove from saved' : 'Save job'}">${svgIcon('star', 16)}</button>`;
}
function refreshSavedUi() {
  const set = savedSet();
  $$('[data-save-id]').forEach((b) => {
    const on = set.has(b.dataset.saveId);
    const target = b.dataset.saveLabel || 'job';
    const label = on ? `Remove ${target} from saved` : `Save ${target}`;
    b.classList.toggle('is-saved', on);
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-label', label);
    b.title = on ? 'Remove from saved' : 'Save job';
  });
  const n = $('#saved-n');
  if (n) n.textContent = String(set.size);
}
function updateSavedChipState() {
  const b = $('#saved-toggle');
  if (b) {
    b.classList.toggle('is-active', savedOnly);
    b.setAttribute('aria-pressed', String(savedOnly));
  }
}
function initSavedUi() {
  const countEl = $('#count');
  if (countEl && !$('#saved-toggle')) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = 'saved-toggle';
    b.className = 'saved-chip';
    b.title = 'Show only saved jobs';
    b.setAttribute('aria-pressed', String(savedOnly));
    b.innerHTML = `${svgIcon('star', 14)}<span>Saved\u00A0(<span class="tnum" id="saved-n">0</span>)</span>`;
    countEl.insertAdjacentElement('afterend', b);
    b.addEventListener('click', () => {
      savedOnly = !savedOnly;
      updateSavedChipState();
      render(true);
      showToast({ message: savedOnly ? 'Showing saved jobs only' : 'Showing all jobs' });
    });
  }
  updateSavedChipState();
  refreshSavedUi();
}
function toggleSaved(id) {
  const set = savedSet();
  if (set.has(id)) {
    set.delete(id);
    writeSaved(set);
    showToast({ message: 'Removed from saved', undoLabel: 'Undo', onUndo: () => {
      const s2 = savedSet(); s2.add(id); writeSaved(s2); refreshSavedUi(); updateSavedChipState();
    } });
  } else {
    set.add(id);
    writeSaved(set);
    showToast({ message: 'Saved to your shortlist' });
  }
  refreshSavedUi();
}

function captureFilterState() {
  return {
    savedOnly,
    q: $('#q').value,
    mode: activeMode,
    sen: activeSen,
    company: $('#fcompany').value,
    loc: $('#floc').value,
    salary: $('#fsalary').value,
    unsal: $('#finclunsal').checked,
    sort: $('#sort').value
  };
}

function restoreFilterState(state) {
  if (!state) return;
  savedOnly = Boolean(state.savedOnly);
  updateSavedChipState();
  $('#q').value = state.q || '';
  activeMode = state.mode || '';
  activeSen = state.sen || '';
  $('#fcompany').value = state.company || '';
  $('#floc').value = state.loc || '';
  $('#fsalary').value = state.salary || '';
  $('#finclunsal').checked = state.unsal !== false;
  $('#sort').value = state.sort || '0';
  syncSegGroup('#mode-pills', 'mode', activeMode);
  syncSegGroup('#sen-pills', 'sen', activeSen);
  render(true);
}

function hasActiveFilters() {
  return Boolean(
    savedOnly ||
    $('#q').value.trim() ||
    activeMode ||
    activeSen ||
    $('#fcompany').value ||
    $('#floc').value ||
    $('#fsalary').value ||
    !$('#finclunsal').checked ||
    $('#sort').value !== '0'
  );
}

function buildFilterHash() {
  const params = new URLSearchParams();
  const qVal = $('#q').value.trim();
  const company = $('#fcompany').value;
  const loc = $('#floc').value;
  const sort = $('#sort').value;
  const sal = $('#fsalary').value;
  if (qVal) params.set('q', qVal);
  if (activeMode) params.set('mode', activeMode);
  if (activeSen) params.set('sen', activeSen);
  if (company) params.set('company', company);
  if (loc) params.set('loc', loc);
  if (sort && sort !== '0') params.set('sort', sort);
  if (sal) params.set('sal', sal);
  const qs = params.toString();
  return qs ? `#/?${qs}` : '#/';
}

function syncUrlFromFilters() {
  const h = location.hash;
  if (h.startsWith('#/post') || h.startsWith('#/job/')) return;
  const targetHash = buildFilterHash();
  if (targetHash === '#/' && ['#overview', '#about', '#jobs-board', '#curator'].includes(h)) return;
  if (h !== targetHash) {
    history.replaceState(null, '', location.pathname + location.search + targetHash);
  }
}

function hydrateFiltersFromUrl() {
  const h = location.hash;
  let qs = '';
  if (h.startsWith('#/?')) qs = h.slice(3);
  else if (location.search && (!h || h === '#/')) qs = location.search.slice(1);
  const params = new URLSearchParams(qs);
  const qVal = params.get('q') || '';
  const modeVal = params.get('mode') || '';
  const senVal = params.get('sen') || '';
  const compVal = params.get('company') || '';
  const locVal = params.get('loc') || '';
  const sortVal = params.get('sort') || '0';
  const salVal = params.get('sal') || '';

  $('#q').value = qVal;
  activeMode = ['Remote', 'Hybrid', 'On-site'].includes(modeVal) ? modeVal : '';
  activeSen = ['Mid / Core', 'Senior', 'Staff & Lead'].includes(senVal) ? senVal : '';
  const coSelect = $('#fcompany');
  coSelect.value = Array.from(coSelect.options).some((o) => o.value === compVal) ? compVal : '';
  const locSelect = $('#floc');
  locSelect.value = Array.from(locSelect.options).some((o) => o.value === locVal) ? locVal : '';
  const sortSelect = $('#sort');
  sortSelect.value = ['0', '1', '2'].includes(sortVal) ? sortVal : '0';
  const salSelect = $('#fsalary');
  salSelect.value = ['100', '150', '200'].includes(salVal) ? salVal : '';

  syncSegGroup('#mode-pills', 'mode', activeMode);
  syncSegGroup('#sen-pills', 'sen', activeSen);
}

function setControlsDisabled(disabled) {
  ['#q', '#sort', '#fcompany', '#floc', '#fsalary'].forEach((sel) => {
    const el = $(sel);
    if (el) el.disabled = disabled;
  });
  $$('#mode-pills .pill, #sen-pills .pill').forEach((btn) => {
    btn.disabled = disabled;
  });
  if ($('#finclunsal')) $('#finclunsal').disabled = disabled;
  if (disabled && $('#clear')) $('#clear').disabled = true;
}

function renderEmptyState(isError) {
  if (isError) {
    return `
      <div class="empty-state" role="status">
        <div>${svgIcon('alert', 20)}</div>
        <h3 class="empty-title">Could Not Load Job Listings</h3>
        <p class="empty-desc">The verified dataset could not be reached right now — reload the listings or open the JSON feed directly</p>
        <div class="empty-actions">
          <button type="button" class="btn-primary" id="empty-retry">Reload Job Listings</button>
          <a class="btn-secondary" href="./data/jobs.json">Open JSON Dataset</a>
        </div>
      </div>`;
  }
  const activeParts = [];
  const qVal = $('#q').value.trim();
  if (qVal) activeParts.push(`“${esc(qVal)}”`);
  if (activeMode) activeParts.push(esc(activeMode));
  if (activeSen) activeParts.push(esc(formatSenLabel(activeSen)));
  if ($('#fcompany').value) activeParts.push(esc(formatBrandNbsp($('#fcompany').value)));
  if ($('#floc').value) activeParts.push(esc($('#floc').value));
  if ($('#fsalary').value) activeParts.push(esc($('#fsalary').selectedOptions[0].textContent));
  const detail = activeParts.length
    ? `Active filters (${activeParts.join(' · ')}) returned zero verified roles`
    : 'No verified roles match those filters right now';
  const suggest = JOBS.filter((j) => j.status !== 'closed')
    .sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured))
      || String(b.verifiedAt || '').localeCompare(String(a.verifiedAt || '')))
    .slice(0, 3);
  const suggestHtml = suggest.length ? `
      <div class="empty-suggest">
        <p class="empty-suggest-title">Popular right now</p>
        ${suggest.map((j) => `<a class="empty-suggest-link" href="#/job/${encodeURIComponent(j.id)}">${esc(j.title)}</a><span class="empty-suggest-co">${esc(j.company)}</span>`).join('')}
      </div>` : '';
  return `
    <div class="empty-state" role="status">
      <div>${svgIcon('search', 20)}</div>
      <h3 class="empty-title">No Matching Roles Found</h3>
      <p class="empty-desc">${detail}</p>${suggestHtml}
      <div class="empty-actions">
        <button type="button" class="btn-primary" id="empty-reset">Reset All Filters</button>
      </div>
    </div>`;
}

function applyData(d) {
    JOBS = (d.jobs || []).map((j) => ({ ...j, seniority: j.seniority || getSeniority(j.title) }));
    META = d;

  setControlsDisabled(false);

  const companies = [...new Set(JOBS.map((j) => String(j.company || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const remoteCount = JOBS.filter((j) => j.workMode === 'Remote').length;
  const hybridCount = JOBS.filter((j) => j.workMode === 'Hybrid').length;
  const onsiteCount = JOBS.filter((j) => j.workMode === 'On-site').length;

  $('#stat-roles').textContent = numFmt.format(JOBS.length);
  $('#stat-companies').textContent = numFmt.format(companies.length);
  $('#stat-remote').textContent = numFmt.format(remoteCount);
  $('#hero-updated').textContent = META.updatedAt ? formatDateLabel(META.updatedAt) : 'verified';
  $('#hero-browse-btn').textContent = `Browse ${numFmt.format(JOBS.length)}\u00A0Open Roles`;

  updateVerificationTicker();

  const modeCounts = { '': JOBS.length, 'Remote': remoteCount, 'Hybrid': hybridCount, 'On-site': onsiteCount };
  $$('#mode-pills .pill').forEach((btn) => {
    const m = btn.dataset.mode;
    const label = m || 'All';
    btn.innerHTML = `${esc(label)} <span class="pcnt tnum">${numFmt.format(modeCounts[m] ?? 0)}</span>`;
  });

  const senCounts = {
    '': JOBS.length,
    'Mid / Core': JOBS.filter((j) => j.seniority === 'Mid / Core').length,
    'Senior': JOBS.filter((j) => j.seniority === 'Senior').length,
    'Staff & Lead': JOBS.filter((j) => j.seniority === 'Staff & Lead').length
  };
  const senLabels = {
    '': 'All Levels',
    'Mid / Core': 'Mid / Core',
    'Senior': 'Senior',
    'Staff & Lead': 'Staff & Lead'
  };
  $$('#sen-pills .pill').forEach((btn) => {
    const s = btn.dataset.sen;
    const label = senLabels[s] || s;
    btn.innerHTML = `${esc(label)} <span class="pcnt tnum">${numFmt.format(senCounts[s] ?? 0)}</span>`;
  });

  const coCounts = {};
  JOBS.forEach((j) => { coCounts[j.company] = (coCounts[j.company] || 0) + 1; });
  $('#fcompany').innerHTML = `<option value="">All Companies (${numFmt.format(companies.length)})</option>` +
    companies.map((c) => `<option value="${esc(c)}">${esc(c)} (${numFmt.format(coCounts[c])})</option>`).join('');

  const locs = [...new Set(JOBS.map((j) => j.location))].sort((a, b) => a.localeCompare(b));
  $('#floc').innerHTML = `<option value="">All Locations (${numFmt.format(locs.length)})</option>` +
    locs.map((l) => `<option value="${esc(l)}">${esc(l)}</option>`).join('');

  $('#updated').textContent = META.updatedAt ? `Dataset verified ${formatDateLabel(META.updatedAt)}` : '';

  hydrateFiltersFromUrl();
  render(false);
  $('#list').setAttribute('aria-busy', 'false');

  const ld = JOBS.map((j) => ({
    '@type': 'JobPosting',
    'title': j.title,
    'hiringOrganization': { '@type': 'Organization', 'name': j.company, 'sameAs': j.companyUrl },
    'jobLocationType': j.workMode === 'Remote' ? 'TELECOMMUTE' : undefined,
    'applicantLocationRequirements': { '@type': 'Country', 'name': j.location },
    'employmentType': (j.employmentType || 'FULL_TIME').toUpperCase().replace(/\s+/g, '_'),
    'datePosted': j.verifiedAt,
    'description': j.summary,
    'directApply': true,
    'url': j.applyUrl,
    'identifier': { '@type': 'PropertyValue', 'name': j.company, 'value': j.id }
  }));
  const priorSchema = document.getElementById('agentjobs-job-schema');
  if (priorSchema) priorSchema.remove();
  function schemaNode(value, prop) {
    const node = document.createElement('div');
    if (prop) node.setAttribute('itemprop', prop);
    if (value['@type']) {
      node.setAttribute('itemscope', '');
      node.setAttribute('itemtype', 'https://schema.org/' + value['@type']);
    }
    for (const [key, raw] of Object.entries(value)) {
      if (key.startsWith('@') || raw == null) continue;
      for (const item of Array.isArray(raw) ? raw : [raw]) {
        if (item && typeof item === 'object') node.appendChild(schemaNode(item, key));
        else {
          const meta = document.createElement('meta');
          meta.setAttribute('itemprop', key);
          meta.setAttribute('content', String(item));
          node.appendChild(meta);
        }
      }
    }
    return node;
  }
  const schema = schemaNode({ '@type': 'ItemList', itemListElement: ld });
  schema.id = 'agentjobs-job-schema';
  schema.hidden = true;
  document.body.appendChild(schema);
}

/* Stale-while-revalidate dataset boot: paint from the localStorage copy instantly,
   revalidate jobs.json in the background, re-render only when the dataset changed. */
const JOBS_CACHE_KEY = 'agentjobs-jobs-cache-v1';
function readJobsCache() {
  try {
    const raw = localStorage.getItem(JOBS_CACHE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (d && Array.isArray(d.jobs) && d.jobs.length && d.updatedAt) return d;
  } catch (e) {}
  return null;
}
function writeJobsCache(d) {
  try { localStorage.setItem(JOBS_CACHE_KEY, JSON.stringify(d)); } catch (e) {}
}
async function loadLinkStatus() {
  try {
    const r = await fetch('./data/link_status.json', { cache: 'no-store' });
    if (!r || !r.ok || typeof r.json !== 'function') return false;
    const payload = await r.json();
    if (!payload || typeof payload !== 'object' || Array.isArray(payload) || Array.isArray(payload.jobs)) return false;
    applyLinkStatus(payload);
    return true;
  } catch {
    return false;
  }
}

async function boot() {
  initSavedUi();
  const cached = readJobsCache();
  if (cached) {
    applyData(cached);
  }
  const linkStatusPromise = loadLinkStatus();
  let fresh = null;
  try {
    const r = await fetch('./data/jobs.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    fresh = await r.json();
    writeJobsCache(fresh);
  } catch (e) {
    JOBS = [];
    META = {};
    $('#stat-roles').textContent = '—';
    $('#stat-companies').textContent = '—';
    $('#stat-remote').textContent = '—';
    $('#hero-updated').textContent = 'unavailable';
    $('#hero-browse-btn').textContent = 'Browse Open Roles';
    $('#last-verified-text').textContent = 'Last verification check · dataset unreachable';
    $('#updated').textContent = '';
    $('#featured-section').hidden = true;
    setControlsDisabled(true);
    $('#list').setAttribute('aria-busy', 'false');
    $('#list').innerHTML = renderEmptyState(true);
    $('#count').textContent = 'Dataset unavailable';
    const retryBtn = $('#empty-retry');
    if (retryBtn) {
      retryBtn.addEventListener('click', () => {
        retryBtn.disabled = true;
        retryBtn.textContent = 'Retrying…';
        $('#list').setAttribute('aria-busy', 'true');
        boot().then(route);
      });
    }
    return;
  }
  const linkStatusLoaded = await linkStatusPromise;
  if (cached && fresh && String(cached.updatedAt) === String(fresh.updatedAt) && (cached.jobs || []).length === (fresh.jobs || []).length) {
    if (linkStatusLoaded) render(false);
    return;
  }
  applyData(fresh);
}

function visible() {
  const q = $('#q').value.trim().toLowerCase();
  const company = $('#fcompany').value;
  const loc = $('#floc').value;
  const showAllExpired = new URLSearchParams(location.search).has('show-all');

  let out = JOBS.filter((j) => {
    // Reuse the expired-role gate pattern: expired roles are hidden unless ?show-all,
    // while dead links from link_status.json are kept visible and flagged instead of dropped.
    if (!showAllExpired && isExpired(j)) return false;
    if (savedOnly && !savedSet().has(j.id)) return false;
    if (activeMode && j.workMode !== activeMode) return false;
    if (activeSen && j.seniority !== activeSen) return false;
    if (company && j.company !== company) return false;
    if (loc && j.location !== loc) return false;
    const salTier = +($('#fsalary').value || 0);
    if (salTier) {
      const mn = salaryMinK(j.salary);
      if (mn === null) { if (!$('#finclunsal').checked) return false; }
      else if (mn < salTier) return false;
    }
    if (q) {
      const hay = `${j.title} ${j.company} ${(j.tags || []).join(' ')} ${j.location} ${j.workMode} ${j.sourceName} ${j.summary || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sort = +$('#sort').value;
  out = [...out];
  if (sort === 1) out.sort((a, b) => (money(b.salary) || 0) - (money(a.salary) || 0));
  if (sort === 2) out.sort((a, b) => a.company.localeCompare(b.company));
  out.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  out.sort((a, b) => Number(a.status === 'closed' || isDeadLink(a)) - Number(b.status === 'closed' || isDeadLink(b)));
  return out;
}

function renderTagsLine(tags) {
  const list = (tags || []).slice(0, 4);
  const extra = (tags || []).length - list.length;
  const parts = list.map((t) => `<span translate="no">${esc(t)}</span>`);
  if (extra > 0) parts.push(`<span class="tnum">+${numFmt.format(extra)}</span>`);
  return parts.join('<span class="ledger-tag-sep" aria-hidden="true">·</span>');
}

function featuredCard(j) {
  const applyHref = safeUrl(j.applyUrl || j.sourceUrl);
  const jobHref = `#/job/${encodeURIComponent(j.id)}`;
  const senLabel = formatSenLabel(j.seniority);
  const dateLabel = formatDateLabel(j.verifiedAt || '');
  const dead = isDeadLink(j);
  const linkBadge = linkStatusBadgeHtml(j);
  return `
  <article class="featured-card${dead ? ' is-dead-link' : ''}" data-featured="true"${dead ? ' data-link-dead="true"' : ''} aria-label="${esc(j.title)} at ${esc(j.company)}${j.featured ? ' (Featured)' : ''}">
    <div class="ledger-company-line">
      <button type="button" class="co-filter-btn" data-filter-company="${esc(j.company)}" aria-label="Filter by ${esc(j.company)}" title="Filter by ${esc(j.company)}" translate="no">${esc(formatBrandNbsp(j.company))}</button>
      <span class="featured-badge">${svgIcon('star', 16)}<span>Featured</span></span>
      <span class="ledger-source"><span translate="no">${esc(j.sourceName || 'ATS')}</span> · ${esc(dateLabel)}</span>
      ${linkBadge}
    </div>
    <h3 class="ledger-title"><a class="job-link" href="${jobHref}" title="${esc(j.title)}">${esc(j.title)}</a></h3>
    <p class="ledger-summary">${esc(j.summary || '')}</p>
    <div class="ledger-meta">
      <span class="mode-indicator ${modeClass(j.workMode)}">${esc(j.workMode)}</span>
      <span class="info-item">${svgIcon('map-pin', 16)}<span>${esc(j.location)}</span></span>
      <span class="sen-label">${esc(senLabel)}</span>
    </div>
    <div class="ledger-tags">${renderTagsLine(j.tags)}</div>
    <div class="action-row" style="justify-content:space-between;margin-top:auto;padding-top:var(--sp-1);border-top:1px solid var(--border)">
      <span class="salary-text${j.salary ? '' : ' muted'}">${esc(j.salary || 'Salary unlisted')}</span>
      <div class="action-row">
        ${shareLinksHtml(j)}
        ${saveBtnHtml(j)}
        <a class="btn-details" href="${jobHref}" aria-label="Details for ${esc(j.title)} at ${esc(j.company)}">Details</a>
        <a class="btn-apply" href="${esc(applyHref)}" data-apply-slug="${esc(j.id)}" data-apply-company="${esc(j.company)}" aria-label="Apply to ${esc(j.title)} at ${esc(j.company)} (opens in new tab)" target="_blank" rel="noopener noreferrer">
          <span>Apply</span>
          ${svgIcon('arrow-up-right', 16)}
        </a>
      </div>
    </div>
  </article>`;
}

function coTile(j) {
  let h = 0;
  for (const c of String(j.company || '')) h = (h * 31 + c.codePointAt(0)) % 997;
  const init = String(j.company || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return `<span class="co-tile ct${h % 12}" aria-hidden="true">${esc(init)}</span>`;
}

function ledgerRow(j) {
  const applyHref = safeUrl(j.applyUrl || j.sourceUrl);
  const jobHref = `#/job/${encodeURIComponent(j.id)}`;
  const senLabel = formatSenLabel(j.seniority);
  const dateLabel = formatDateLabel(j.verifiedAt || '');
  const dead = isDeadLink(j);
  const linkBadge = linkStatusBadgeHtml(j);
  return `
  <article class="ledger-row${dead ? ' is-dead-link' : ''}"${dead ? ' data-link-dead="true"' : ''} aria-label="${esc(j.title)} at ${esc(j.company)}">
    <div class="ledger-main">
      ${coTile(j)}
      <div class="ledger-company-line">
        <span class="co-name" translate="no">${esc(formatBrandNbsp(j.company))}</span>
        <button type="button" class="co-filter-btn" data-filter-company="${esc(j.company)}" aria-label="Filter by ${esc(j.company)}" title="Filter by ${esc(j.company)}" translate="no">${esc(formatBrandNbsp(j.company))}</button>
        <span class="ledger-source"><span translate="no">${esc(j.sourceName || 'ATS')}</span> · ${esc(dateLabel)}</span>
        ${dead ? linkBadge : `<span class="verified-inline" title="Apply link checked ${esc(dateLabel)}">${svgIcon('check', 16)}<span>Verified</span></span>${linkBadge}`}
      </div>
      <h3 class="ledger-title"><a class="job-link" href="${jobHref}" title="${esc(j.title)}">${esc(j.title)}</a></h3>
      <p class="ledger-summary">${esc(j.summary || '')}</p>
      <div class="ledger-tags">${renderTagsLine(j.tags)}</div>
    </div>
    <div class="ledger-meta">
      <span class="mode-indicator ${modeClass(j.workMode)}">${esc(j.workMode)}</span>
      <span class="info-item">${svgIcon('map-pin', 16)}<span>${esc(j.location)}</span></span>
      <span class="sen-label">${esc(senLabel)}</span>
    </div>
    <div class="ledger-actions">
      <span class="salary-text${j.salary ? '' : ' muted'}">${esc(j.salary || 'Salary unlisted')}</span>
      <div class="action-row">
        <a class="btn-details" href="${jobHref}" aria-label="Details for ${esc(j.title)} at ${esc(j.company)}">Details</a>
        <a class="btn-apply" href="${esc(applyHref)}" data-apply-slug="${esc(j.id)}" data-apply-company="${esc(j.company)}" aria-label="Apply to ${esc(j.title)} at ${esc(j.company)} (opens in new tab)" target="_blank" rel="noopener noreferrer">
          <span>Apply</span>
          ${svgIcon('arrow-up-right', 16)}
        </a>
      </div>
      ${shareLinksHtml(j)}
      ${saveBtnHtml(j)}
    </div>
  </article>`;
}

function updateCountDisplay(matched, total) {
  const el = $('#count');
  if (!el) return;
  el.innerHTML = matched === total
    ? `Showing <strong class="tnum">${numFmt.format(total)}</strong>\u00A0verified roles`
    : `Showing <strong class="tnum">${numFmt.format(matched)}</strong> of <strong class="tnum">${numFmt.format(total)}</strong>\u00A0roles`;
}

function render(syncUrl = true) {
  const qVal = $('#q').value;
  $('#q-clear').classList.toggle('visible', qVal.length > 0);
  if ($('#q-box')) $('#q-box').classList.toggle('has-value', qVal.length > 0);
  $('#clear').disabled = !hasActiveFilters();

  const out = visible();
  const featured = out.filter((j) => Boolean(j.featured));
  const standard = out.filter((j) => !j.featured);

  const featuredSec = $('#featured-section');
  const featuredList = $('#featured-list');
  if (featured.length > 0) {
    featuredList.innerHTML = featured.map(featuredCard).join('');
    featuredSec.hidden = false;
  } else {
    featuredList.innerHTML = '';
    featuredSec.hidden = true;
  }

  if (out.length === 0) {
    $('#list').innerHTML = renderEmptyState(false);
    const emptyBtn = $('#empty-reset');
    if (emptyBtn) emptyBtn.addEventListener('click', () => {
      resetFilters(true);
      const qEl = $('#q');
      if (qEl && !qEl.disabled) qEl.focus();
    });
  } else {
    $('#list').innerHTML = standard.map(ledgerRow).join('');
  }

  updateCountDisplay(out.length, JOBS.length);
  refreshSavedUi();
  if (syncUrl && JOBS.length > 0) syncUrlFromFilters();
}

/* View transitions on discrete filter changes (search keystrokes stay plain renders) */
function renderWithViewTransition(syncUrl = true) {
  if (!document.startViewTransition || prefersReducedMotion()) { render(syncUrl); return; }
  document.startViewTransition(() => render(syncUrl));
}

function syncSegGroup(groupSelector, attrName, value) {
  $$(groupSelector + ' .pill').forEach((b) => {
    const match = (b.dataset[attrName] || '') === value;
    b.classList.toggle('active', match);
    b.setAttribute('aria-pressed', match ? 'true' : 'false');
  });
}

function resetFilters(withToast = false) {
  const prev = captureFilterState();
  const hadFilters = hasActiveFilters();
  savedOnly = false;
  updateSavedChipState();
  $('#q').value = '';
  activeMode = '';
  activeSen = '';
  $('#fcompany').value = '';
  $('#floc').value = '';
  $('#fsalary').value = '';
  $('#finclunsal').checked = true;
  $('#sort').value = '0';
  syncSegGroup('#mode-pills', 'mode', '');
  syncSegGroup('#sen-pills', 'sen', '');
  render(true);
  if (withToast && hadFilters) {
    showToast({
      message: 'Filters reset',
      undoLabel: 'Undo',
      onUndo: () => restoreFilterState(prev)
    });
  }
}

function setBackgroundInert(isInert) {
  [$('header.site'), $('main#main'), $('footer.site'), $('#symbiote-orb')].forEach((el) => {
    if (!el) return;
    el.inert = Boolean(isInert);
  });
}

function hideOverlay() {
  const ov = $('#overlay');
  if (!ov) return;
  if (modalOpenRaf) {
    cancelAnimationFrame(modalOpenRaf);
    modalOpenRaf = 0;
  }
  const wasActive = ov.classList.contains('open') || ov.classList.contains('is-visible');
  if (!wasActive) return;
  ov.classList.remove('open');
  setBackgroundInert(false);
  document.body.style.overflow = '';
  if (prefersReducedMotion()) {
    ov.classList.remove('is-visible', 'is-closing');
    return;
  }
  ov.classList.add('is-closing');
  clearTimeout(modalCloseTimer);
  const cleanup = () => {
    ov.classList.remove('is-visible', 'is-closing');
  };
  modalCloseTimer = setTimeout(cleanup, 180);
  const sheetEl = ov.querySelector('.sheet');
  if (sheetEl) {
    sheetEl.addEventListener('transitionend', () => {
      clearTimeout(modalCloseTimer);
      cleanup();
    }, { once: true });
  }
}

function sheet(j, { skipAnim = false } = {}) {
  lastFocusedBeforeModal = document.activeElement;
  clearTimeout(modalCloseTimer);
  if (modalOpenRaf) {
    cancelAnimationFrame(modalOpenRaf);
    modalOpenRaf = 0;
  }
  const applyHref = safeUrl(j.applyUrl || j.sourceUrl);
  const srcHref = safeUrl(j.sourceUrl || j.applyUrl);
  const senLabel = formatSenLabel(j.seniority);
  const dateLabel = formatDateLabel(j.verifiedAt || '');
  const linkEntry = getLinkStatusEntry(j);
  const dead = Boolean(linkEntry && classifyLinkStatus(linkEntry.status) === 'dead');
  const checkedLabel = formatDateLabel(linkStatusCheckedAt(linkEntry));
  const verifiedLineHtml = dead
    ? `<div class="verified-line is-dead tnum" role="status">
      <span class="live-dot" aria-hidden="true"></span>
      <span>Apply link returned ${esc(String(linkEntry.status))}${checkedLabel ? ` on ${esc(checkedLabel)}` : ''} — this role may be closed</span>
    </div>`
    : `<div class="verified-line tnum">
      <span class="live-dot" aria-hidden="true"></span>
      <span>Apply link ${checkedLabel ? `checked ${esc(checkedLabel)}` : `verified ${esc(dateLabel)}`} · sourced directly from <span translate="no">${esc(j.sourceName || 'company ATS')}</span></span>
    </div>`;
  $('#sheet-body').innerHTML = `
    <div style="display:flex;align-items:center;gap:var(--sp-2)">
      <span class="sheet-logo" aria-hidden="true" translate="no">${esc(initials(j.company))}</span>
      <div style="min-width:0">
        <div class="co-line">
          <strong style="color:var(--text);font-weight:500" translate="no">${esc(formatBrandNbsp(j.company))}</strong>
          ${j.featured ? `<span class="featured-badge">${svgIcon('star', 16)}<span>Featured</span></span>` : ''}
          <span class="mode-indicator ${modeClass(j.workMode)}">${esc(j.workMode)}</span>
          <span class="sen-label">${esc(senLabel)}</span>
        </div>
      </div>
    </div>
    <h2 id="sheet-title">${esc(j.title)}</h2>
    <div class="co-line">
      <span>${esc(j.employmentType || 'Full-time')}</span>
      <span aria-hidden="true">·</span>
      <span class="info-item">${svgIcon('map-pin', 16)}<span>${esc(j.location)}</span></span>
      <span aria-hidden="true">·</span>
      <span>via <span translate="no">${esc(j.sourceName || 'company site')}</span></span>
    </div>
    <div class="sal-big tnum ${j.salary ? '' : 'muted'}">${esc(j.salary || 'Salary not listed')}</div>
    <p class="summary">${esc(j.summary || '')}</p>
    <div class="sheet-tags">${(j.tags || []).map((t) => `<span class="sheet-tag" translate="no">${esc(t)}</span>`).join('')}</div>
    <div class="apply-row">
      <a class="btn-primary btn-lg" href="${esc(applyHref)}" data-apply-slug="${esc(j.id)}" data-apply-company="${esc(j.company)}" aria-label="Apply to ${esc(j.title)} on ${esc(j.sourceName || 'Company Site')} (opens in new tab)" target="_blank" rel="noopener noreferrer">
        <span>Apply on <span translate="no">${esc(j.sourceName || 'Company Site')}</span></span>
        ${svgIcon('arrow-up-right', 16)}
      </a>
      <a class="btn-secondary" href="${esc(srcHref)}" aria-label="Original posting for ${esc(j.title)} at ${esc(j.company)} (opens in new tab)" target="_blank" rel="noopener noreferrer">Original Posting</a>
    </div>
    <div class="share-row">
      <span style="font-size:var(--text-xs);color:var(--muted)">Share This Role</span>
      ${shareLinksHtml(j)}
    </div>
    ${verifiedLineHtml}`;

  setBackgroundInert(true);
  document.body.style.overflow = 'hidden';
  const ov = $('#overlay');
  ov.classList.remove('is-closing');
  if (skipAnim || prefersReducedMotion()) {
    ov.classList.add('no-anim', 'is-visible', 'open');
    modalOpenRaf = requestAnimationFrame(() => {
      modalOpenRaf = 0;
      ov.classList.remove('no-anim');
      $('#closex').focus();
    });
  } else {
    ov.classList.remove('no-anim');
    ov.classList.add('is-visible');
    modalOpenRaf = requestAnimationFrame(() => {
      modalOpenRaf = 0;
      ov.classList.add('open');
      $('#closex').focus();
    });
  }
}

function closeModal() {
  const ov = $('#overlay');
  if (ov.classList.contains('open') || ov.classList.contains('is-visible')) {
    location.hash = buildFilterHash();
  }
}

function isPostFormDirty() {
  if ($('#view-post').hidden || formSubmitInFlight) return false;
  return ['p-title', 'p-company', 'p-loc', 'p-sal', 'p-tags', 'p-url', 'p-sum']
    .some((id) => $('#' + id) && $('#' + id).value.trim() !== '');
}

function route() {
  const h = location.hash;
  if (lastRouteWasPost && !h.startsWith('#/post') && isPostFormDirty()) {
    const leave = window.confirm('Leave this page? Your unsaved role details will be cleared.');
    if (!leave) {
      history.replaceState(null, '', location.pathname + location.search + '#/post');
      return;
    }
  }

  const wasOpen = $('#overlay').classList.contains('open') || $('#overlay').classList.contains('is-visible');
  hideOverlay();

  if (h.startsWith('#/job/')) {
    const id = decodeURIComponent(h.slice(6));
    const j = JOBS.find((x) => x.id === id);
    if (j) {
      $('#view-post').hidden = true;
      $('#view-list').hidden = false;
      lastRouteWasPost = false;
      sheet(j, { skipAnim: isInitialRoute });
      isInitialRoute = false;
      return;
    }
    if (JOBS.length > 0) {
      history.replaceState(null, '', location.pathname + location.search + buildFilterHash());
      showToast({ message: 'Role not found — showing all verified roles' });
    }
  }

  const restoreFocusTarget = wasOpen ? lastFocusedBeforeModal : null;
  const restoreFocusHref = restoreFocusTarget && restoreFocusTarget.getAttribute ? restoreFocusTarget.getAttribute('href') : null;
  if (wasOpen) lastFocusedBeforeModal = null;

  const isPost = h.startsWith('#/post');
  lastRouteWasPost = isPost;
  if (isPost && $('#toast-stack')) $('#toast-stack').innerHTML = '';
  $('#view-post').hidden = !isPost;
  $('#view-list').hidden = isPost;
  document.title = isPost
    ? 'Post a Role — AgentJobs'
    : 'AgentJobs — Verified AI Agent Engineering Jobs';

  if (!isPost && JOBS.length > 0 && (h === '' || h === '#/' || h.startsWith('#/?'))) {
    hydrateFiltersFromUrl();
    render(false);
  }

  if (restoreFocusTarget) {
    if (restoreFocusTarget.isConnected && typeof restoreFocusTarget.focus === 'function') {
      restoreFocusTarget.focus();
    } else if (restoreFocusHref) {
      const replacement = $$('#featured-list a[href], #list a[href]').find((a) => a.getAttribute('href') === restoreFocusHref);
      if (replacement) replacement.focus();
      else if ($('#q') && !$('#q').disabled) $('#q').focus();
    } else if ($('#q') && !$('#q').disabled) {
      $('#q').focus();
    }
  }

  isInitialRoute = false;

  if (h === '#overview' || h === '#about' || h === '#jobs-board' || h === '#curator') {
    const target = $(h);
    if (target) target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    updateScrollProgress();
    return;
  }
  window.scrollTo(0, 0);
  updateScrollProgress();
}

/* Segmented controls with keyboard arrows */
function wireSegControl(groupSelector, attrName, onSelect) {
  const pills = $$(groupSelector + ' .pill');
  pills.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      const val = btn.dataset[attrName] || '';
      onSelect(val);
      syncSegGroup(groupSelector, attrName, val);
      renderWithViewTransition(true);
    });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = pills[(idx + 1) % pills.length];
        next.focus();
        next.click();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault();
        const prev = pills[(idx - 1 + pills.length) % pills.length];
        prev.focus();
        prev.click();
      } else if (e.key === 'Home') {
        e.preventDefault();
        pills[0].focus();
        pills[0].click();
      } else if (e.key === 'End') {
        e.preventDefault();
        pills[pills.length - 1].focus();
        pills[pills.length - 1].click();
      }
    });
  });
}

$('#q').addEventListener('input', () => render(true));
$('#q').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  e.preventDefault();
  render(true);
  const isCoarse = Boolean(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
  if (isCoarse) {
    $('#q').blur();
  } else {
    const firstTarget = $('#featured-list .job-link, #list .job-link, #empty-reset');
    if (firstTarget) firstTarget.focus();
  }
});
$('#q-clear').addEventListener('click', () => { $('#q').value = ''; $('#q').focus(); render(true); });
['fcompany', 'floc', 'sort', 'fsalary'].forEach((id) => $('#' + id).addEventListener('change', () => renderWithViewTransition(true)));
$('#finclunsal').addEventListener('change', () => renderWithViewTransition(true));
$('#clear').addEventListener('click', () => {
  resetFilters(true);
  if ($('#clear').disabled && $('#q') && !$('#q').disabled) $('#q').focus();
});

wireSegControl('#mode-pills', 'mode', (v) => { activeMode = v; });
wireSegControl('#sen-pills', 'sen', (v) => { activeSen = v; });

document.addEventListener('click', async (e) => {
  const navLink = e.target.closest('a[href^="#"]');
  if (navLink && isPostFormDirty()) {
    const href = navLink.getAttribute('href') || '';
    if (!href.startsWith('#/post')) {
      const leave = window.confirm('Leave this page? Your unsaved role details will be cleared.');
      if (!leave) {
        e.preventDefault();
        return;
      }
    }
  }

  const applyBtn = e.target.closest('[data-apply-slug]');
  if (applyBtn && !window.__ajApplyTracked && document.querySelector('meta[name="aj-posthog"]') && window.posthog && typeof window.posthog.capture === 'function') {
    window.posthog.capture('job_apply_clicked', {
      job_slug: applyBtn.getAttribute('data-apply-slug') || '',
      company: applyBtn.getAttribute('data-apply-company') || ''
    });
  }

  const saveBtn = e.target.closest('[data-save-id]');
  if (saveBtn) {
    toggleSaved(saveBtn.dataset.saveId);
    return;
  }

  const coBtn = e.target.closest('[data-filter-company]');
  if (coBtn) {
    const prev = captureFilterState();
    const coName = coBtn.dataset.filterCompany;
    $('#fcompany').value = coName;
    renderWithViewTransition(true);
    showToast({
      message: `Filtered to ${coName}`,
      undoLabel: 'Undo',
      onUndo: () => restoreFilterState(prev)
    });
    return;
  }
  const copyBtn = e.target.closest('.copy-btn');
  if (copyBtn) {
    const url = copyBtn.dataset.copyUrl;
    const origHtml = copyBtn.innerHTML;
    const origLabel = copyBtn.getAttribute('aria-label');
    try {
      await navigator.clipboard.writeText(url);
      copyBtn.classList.add('copied');
      copyBtn.innerHTML = `${svgIcon('check', 16)}<span>Copied</span>`;
      if (origLabel) copyBtn.setAttribute('aria-label', origLabel.replace(/^Copy /, 'Copied '));
      showToast({ message: 'Job link copied' });
      setTimeout(() => {
        copyBtn.innerHTML = origHtml;
        if (origLabel) copyBtn.setAttribute('aria-label', origLabel);
        copyBtn.classList.remove('copied');
      }, 1600);
    } catch {
      showToast({ message: 'Could not copy link automatically — copy the URL from your browser address bar' });
    }
  }
});

$('#closex').addEventListener('click', closeModal);
$('#overlay').addEventListener('click', (e) => { if (e.target === $('#overlay')) closeModal(); });
document.addEventListener('keydown', (e) => {
  const isOverlayOpen = $('#overlay').classList.contains('open') || $('#overlay').classList.contains('is-visible');
  if (!isOverlayOpen) {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(e.target && e.target.isContentEditable);
    if (!isTyping && !e.altKey) {
      const isSlash = e.key === '/' && !e.metaKey && !e.ctrlKey;
      const isCmdK = e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey);
      if (isCmdK) {
        e.preventDefault();
        togglePalette();
        return;
      }
      if (isSlash) {
        const qEl = $('#q');
        if (qEl && !$('#view-list').hidden) {
          e.preventDefault();
          qEl.focus();
          qEl.select();
        }
        return;
      }
    }
    return;
  }
  if (e.key === 'Escape') {
    e.preventDefault();
    closeModal();
    return;
  }
  if (e.key === 'Tab') {
    const sheetEl = $('#overlay .sheet');
    const focusables = $$('#overlay .sheet a[href], #overlay .sheet button:not([disabled]), #overlay .sheet [tabindex]:not([tabindex="-1"])');
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (sheetEl && !sheetEl.contains(document.activeElement)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
window.addEventListener('hashchange', route);
window.addEventListener('beforeunload', (e) => {
  if (isPostFormDirty()) {
    e.preventDefault();
    e.returnValue = '';
  }
});

function renderTierPrice(label) {
  const raw = String(label || '$49 · 30 days').trim();
  const parts = raw.split(/\s*[·/]\s*/);
  const amt = parts[0] || '$49';
  const period = parts.slice(1).join(' · ').replace(/(\d+)\s+days\b/gi, '$1\u00A0days');
  return period
    ? `<span class="price-amt">${esc(amt)}</span><span class="price-period">/ ${esc(period)}</span>`
    : `<span class="price-amt">${esc(amt)}</span>`;
}

function syncTierUI(tier) {
  selectedTier = tier === 'featured' ? 'featured' : 'free';
  $('#p-tier').value = selectedTier;
  $('#tier-card-free').classList.toggle('selected', selectedTier === 'free');
  $('#tier-card-featured').classList.toggle('selected', selectedTier === 'featured');
  const freeBtn = $('#choose-free-btn');
  const featBtn = $('#choose-featured-btn');
  freeBtn.textContent = selectedTier === 'free' ? 'Using Free Listing' : 'Choose Free Listing';
  featBtn.textContent = selectedTier === 'featured' ? 'Using Featured Listing' : 'Choose Featured Listing';
  freeBtn.className = 'btn-secondary tier-btn';
  featBtn.className = (selectedTier === 'featured' ? 'btn-secondary' : 'btn-primary') + ' tier-btn';
  freeBtn.setAttribute('aria-pressed', selectedTier === 'free' ? 'true' : 'false');
  featBtn.setAttribute('aria-pressed', selectedTier === 'featured' ? 'true' : 'false');
  $('#pj-submit-btn').textContent = selectedTier === 'featured'
    ? 'Email Featured Listing for Review'
    : 'Email Free Listing for Review';

  const priceText = CONFIG.featuredPriceLabel || '$49 · 30 days';
  $('#featured-price-display').innerHTML = renderTierPrice(priceText);

  const payHref = safeUrl(CONFIG.stripePaymentLinkUrl);
  const hasPayLink = payHref !== '#';
  const payBtn = $('#stripe-pay-btn');
  const payStatus = $('#stripe-link-status');
  if (hasPayLink) {
    payBtn.href = payHref;
    payBtn.hidden = false;
    payStatus.textContent = 'Direct checkout link ready';
  } else {
    payBtn.hidden = true;
    payBtn.href = '#/post';
    payStatus.textContent = 'Direct checkout link is not active yet — submit the form below to request Featured placement by email';
  }
}

$('#choose-free-btn').addEventListener('click', () => syncTierUI('free'));
$('#choose-featured-btn').addEventListener('click', () => syncTierUI('featured'));
$('#p-tier').addEventListener('change', (e) => syncTierUI(e.target.value));
syncTierUI('free');

function setFieldError(id, msg) {
  const input = $('#' + id);
  const errEl = $('#err-' + id);
  if (!input || !errEl) return;
  if (msg) {
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', 'err-' + id);
    errEl.textContent = msg;
    errEl.hidden = false;
  } else {
    input.removeAttribute('aria-invalid');
    input.removeAttribute('aria-describedby');
    errEl.textContent = '';
    errEl.hidden = true;
  }
}

['p-title', 'p-company', 'p-loc', 'p-url', 'p-sum'].forEach((id) => {
  const el = $('#' + id);
  if (el) el.addEventListener('input', () => setFieldError(id, ''));
});

$('#pjform').addEventListener('submit', (e) => {
  e.preventDefault();
  const v = (id) => $('#' + id).value.trim();

  const checks = [
    ['p-title', v('p-title') ? '' : 'Enter a role title (e.g., Staff Engineer, Agents)'],
    ['p-company', v('p-company') ? '' : 'Enter your company name'],
    ['p-loc', v('p-loc') ? '' : 'Enter a location or remote region'],
    ['p-url', !v('p-url')
      ? 'Enter the direct ATS apply URL'
      : (safeUrl(v('p-url')) === '#' ? 'Enter a valid URL starting with https:// or http://' : '')],
    ['p-sum', v('p-sum') ? '' : 'Add 2–3 sentences describing what the engineer will build']
  ];

  let firstInvalid = null;
  checks.forEach(([id, msg]) => {
    setFieldError(id, msg);
    if (msg && !firstInvalid) firstInvalid = $('#' + id);
  });
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  const tierLabel = selectedTier === 'featured'
    ? `Featured (${(CONFIG.featuredPriceLabel || '$49 · 30 days').replace(/(\d+)\s+days\b/gi, '$1\u00A0days')})`
    : 'Free ($0)';
  const payHref = safeUrl(CONFIG.stripePaymentLinkUrl);
  const payLine = selectedTier === 'featured'
    ? `\nPayment link: ${payHref !== '#' ? payHref : 'Requested via email'}`
    : '';
  const body = `Listing tier: ${tierLabel}${payLine}\nRole title: ${v('p-title')}\nCompany: ${v('p-company')}\nWork mode: ${v('p-mode')}\nLocation: ${v('p-loc')}\nCompensation: ${v('p-sal')}\nTags: ${v('p-tags')}\nApply URL: ${v('p-url')}\n\nSummary:\n${v('p-sum')}\n\n— submitted via agent-jobs.pages.dev`;

  formSubmitInFlight = true;
  location.href = 'mailto:asasingh112233@fo.wajo.ai?subject=' + encodeURIComponent('[AgentJobs ' + selectedTier.toUpperCase() + ' listing] ' + v('p-title') + ' — ' + v('p-company')) + '&body=' + encodeURIComponent(body);
  setTimeout(() => { formSubmitInFlight = false; }, 1000);
});

function formatRelativeAge(tsMs) {
  if (!Number.isFinite(tsMs)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - tsMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  if (mins < 1) return relTimeFmt.format(0, 'minute').replace(/\s+/g, '\u00A0');
  if (mins < 60) return relTimeFmt.format(-mins, 'minute').replace(/\s+/g, '\u00A0');
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours < 24) {
    return remMins > 0
      ? `${hours}h\u00A0${remMins}m\u00A0ago`
      : relTimeFmt.format(-hours, 'hour').replace(/\s+/g, '\u00A0');
  }
  const days = Math.floor(hours / 24);
  return relTimeFmt.format(-days, 'day').replace(/\s+/g, '\u00A0');
}

function updateVerificationTicker() {
  const el = $('#last-verified-text');
  if (!el) return;
  const raw = CONFIG.lastVerifiedAt || META.updatedAt || '';
  const tsMs = Date.parse(raw);
  const rel = formatRelativeAge(tsMs);
  el.textContent = rel ? `Last verification check · ${rel}` : 'Last verification check · verified';
  if (Number.isFinite(tsMs)) {
    el.title = `Last verified ${dateTimeFmt.format(new Date(tsMs))}`;
  }
}

/* Scroll Progress Rail + Sticky Section Rail Index tracking */
let scrollRaf = 0;
function updateScrollProgress() {
  const doc = document.documentElement;
  const maxScroll = Math.max(0, doc.scrollHeight - window.innerHeight);
  const p = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
  const bar = $('#scroll-progress');
  if (bar) bar.style.transform = `scaleX(${p.toFixed(4)})`;
}

window.addEventListener('scroll', () => {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0;
    updateScrollProgress();
  });
}, { passive: true });
window.addEventListener('resize', updateScrollProgress, { passive: true });

function initSectionRail() {
  const links = $$('.rail-link');
  if (!links.length || typeof IntersectionObserver === 'undefined') return;
  const sections = links
    .map((a) => ({ link: a, el: document.getElementById(a.dataset.railTarget) }))
    .filter((item) => item.el);
  if (!sections.length) return;

  const setActive = (id) => {
    links.forEach((a) => {
      const match = a.dataset.railTarget === id;
      a.classList.toggle('is-active', match);
      if (match) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
  };

  const io = new IntersectionObserver((entries) => {
    const visibleEntries = entries.filter((en) => en.isIntersecting);
    if (!visibleEntries.length) return;
    visibleEntries.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
    setActive(visibleEntries[0].target.id);
  }, { rootMargin: '-18% 0px -68% 0px', threshold: 0 });

  sections.forEach(({ el }) => io.observe(el));
}

updateVerificationTicker();
setInterval(updateVerificationTicker, 30000);
initSectionRail();
updateScrollProgress();

boot().then(route);

/* ===================== ⌘K command menu ===================== */
let paletteEl = null, paletteInput = null, paletteList = null;
let paletteIsOpen = false, paletteActive = 0, paletteFiltered = [];

function paletteCommands() {
  const cmds = [];
  const q = paletteInput ? paletteInput.value.trim() : '';
  if (q) {
    cmds.push({
      label: 'Search "' + q + '"',
      hint: 'search',
      run: () => { $('#q').value = q; renderWithViewTransition(true); }
    });
  }
  const modeLabels = { '': 'All roles', 'Remote': 'Remote roles only', 'Hybrid': 'Hybrid roles only', 'On-site': 'On-site roles only' };
  ['Remote', 'Hybrid', 'On-site', ''].forEach((m) => {
    cmds.push({
      label: modeLabels[m],
      hint: 'filter',
      active: activeMode === m,
      run: () => { activeMode = m; syncSegGroup('#mode-pills', 'mode', m); renderWithViewTransition(true); }
    });
  });
  const senLabels = { '': 'All levels', 'Mid / Core': 'Mid / Core roles', 'Senior': 'Senior roles', 'Staff & Lead': 'Staff & Lead roles' };
  ['Mid / Core', 'Senior', 'Staff & Lead', ''].forEach((s) => {
    cmds.push({
      label: senLabels[s],
      hint: 'filter',
      active: activeSen === s,
      run: () => { activeSen = s; syncSegGroup('#sen-pills', 'sen', s); renderWithViewTransition(true); }
    });
  });
  [['0', 'Sort: Verified order'], ['1', 'Sort: Salary high to low'], ['2', 'Sort: Company A\u2013Z']].forEach(([v, label]) => {
    cmds.push({
      label: label,
      hint: 'sort',
      active: $('#sort') && $('#sort').value === v,
      run: () => { $('#sort').value = v; renderWithViewTransition(true); }
    });
  });
  cmds.push({ label: 'Clear all filters', hint: 'action', run: () => resetFilters(true) });
  cmds.push({ label: 'Post a role', hint: 'page', run: () => { location.hash = '#/post'; } });
  cmds.push({ label: 'Go to job board', hint: 'page', run: () => { location.hash = '#jobs-board'; } });
  cmds.push({ label: 'About AgentJobs', hint: 'page', run: () => { location.hash = '#about'; } });
  cmds.push({ label: 'Curation & partnerships', hint: 'page', run: () => { location.hash = '#curator'; } });
  return cmds;
}

let lastFocusedBeforePalette = null;

function buildPalette() {
  if (paletteEl) return;
  paletteEl = document.createElement('div');
  paletteEl.className = 'cmdk-overlay';
  paletteEl.hidden = true;
  paletteEl.innerHTML =
    '<div class="cmdk" role="dialog" aria-modal="true" aria-label="Command menu">' +
      '<input class="cmdk-input" type="text" role="combobox" aria-autocomplete="list" aria-expanded="true" aria-controls="cmdk-list" aria-label="Search commands" placeholder="Search or jump to\u2026" autocomplete="off" spellcheck="false" />' +
      '<div class="cmdk-list" id="cmdk-list" role="listbox" aria-label="Commands"></div>' +
      '<div class="cmdk-foot"><span>\u2191\u2193 navigate</span><span>\u21b5 select</span><span>esc close</span></div>' +
    '</div>';
  document.body.appendChild(paletteEl);
  paletteInput = paletteEl.querySelector('.cmdk-input');
  paletteList = paletteEl.querySelector('.cmdk-list');
  paletteInput.addEventListener('input', () => { paletteActive = 0; renderPaletteList(); });
  paletteInput.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); movePalette(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); movePalette(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); runPaletteActive(); }
    else if (e.key === 'Escape') { e.preventDefault(); closePalette(); }
    else if (e.key === 'Tab') { e.preventDefault(); }
  });
  paletteEl.addEventListener('mousedown', (e) => { if (e.target === paletteEl) closePalette(); });
}

function syncPaletteActive() {
  Array.prototype.forEach.call(paletteList.children, (n, j) => {
    const isAct = j === paletteActive;
    n.classList.toggle('active', isAct);
    n.setAttribute('aria-selected', String(isAct));
  });
  const activeEl = paletteList.children[paletteActive];
  if (paletteInput) {
    if (activeEl && activeEl.id) paletteInput.setAttribute('aria-activedescendant', activeEl.id);
    else paletteInput.removeAttribute('aria-activedescendant');
  }
  if (activeEl && activeEl.scrollIntoView) activeEl.scrollIntoView({ block: 'nearest' });
}

function renderPaletteList() {
  const q = paletteInput.value.trim().toLowerCase();
  paletteFiltered = paletteCommands().filter((c) => !q || c.label.toLowerCase().includes(q));
  if (!paletteFiltered.length) {
    paletteList.innerHTML = '<div class="cmdk-empty">No matching commands</div>';
    if (paletteInput) paletteInput.removeAttribute('aria-activedescendant');
    return;
  }
  if (paletteActive >= paletteFiltered.length) paletteActive = paletteFiltered.length - 1;
  if (paletteActive < 0) paletteActive = 0;
  paletteList.innerHTML = paletteFiltered.map((c, i) =>
    '<div id="cmdk-opt-' + i + '" class="cmdk-item' + (i === paletteActive ? ' active' : '') + '" role="option" aria-selected="' + (i === paletteActive) + '" data-idx="' + i + '">' +
      '<span>' + esc(c.label) + '</span><span class="cmdk-hint">' + esc(c.hint) + '</span></div>'
  ).join('');
  Array.prototype.forEach.call(paletteList.querySelectorAll('.cmdk-item'), (el) => {
    el.addEventListener('click', () => { paletteActive = Number(el.dataset.idx); runPaletteActive(); });
    el.addEventListener('mousemove', () => {
      const i = Number(el.dataset.idx);
      if (i !== paletteActive) {
        paletteActive = i;
        syncPaletteActive();
      }
    });
  });
  syncPaletteActive();
}

function movePalette(dir) {
  if (!paletteFiltered.length) return;
  paletteActive = (paletteActive + dir + paletteFiltered.length) % paletteFiltered.length;
  syncPaletteActive();
}

function runPaletteActive() {
  const cmd = paletteFiltered[paletteActive];
  if (!cmd) return;
  closePalette(false);
  cmd.run();
}

function openPalette() {
  buildPalette();
  lastFocusedBeforePalette = document.activeElement;
  paletteIsOpen = true;
  paletteEl.hidden = false;
  paletteInput.value = '';
  paletteActive = 0;
  renderPaletteList();
  paletteInput.focus();
}

function closePalette(restoreFocus = true) {
  paletteIsOpen = false;
  if (paletteEl) paletteEl.hidden = true;
  const target = lastFocusedBeforePalette;
  lastFocusedBeforePalette = null;
  if (restoreFocus && target && target.isConnected && typeof target.focus === 'function') {
    target.focus();
  }
}

function togglePalette() {
  if (paletteIsOpen) closePalette(); else openPalette();
}

/* ============ swipe-to-dismiss sheet (mobile) ============ */
let sheetSwipe = null;

function nearestScrollableY(el) {
  while (el && el !== document.body) {
    const st = window.getComputedStyle(el);
    if (/(auto|scroll)/.test(st.overflowY) && el.scrollHeight > el.clientHeight + 1) return el;
    el = el.parentElement;
  }
  return null;
}

function initSheetSwipe() {
  const sheetEl = document.querySelector('#overlay .sheet');
  if (!sheetEl) return;
  sheetEl.addEventListener('touchstart', (e) => {
    if (window.innerWidth >= 640 || e.touches.length !== 1 || sheetSwipe) return;
    const scroller = nearestScrollableY(e.target);
    const atTop = !scroller || scroller.scrollTop <= 0;
    sheetSwipe = { startY: e.touches[0].clientY, maxDown: 0, engaged: false, atTop, scroller };
  }, { passive: true });
  sheetEl.addEventListener('touchmove', (e) => {
    if (!sheetSwipe) return;
    const dy = e.touches[0].clientY - sheetSwipe.startY;
    const scrollTop = sheetSwipe.scroller ? sheetSwipe.scroller.scrollTop : 0;
    if (dy > 0 && scrollTop <= 0) {
      sheetSwipe.engaged = true;
      sheetSwipe.maxDown = dy;
      sheetEl.style.transition = 'none';
      sheetEl.style.transform = 'translateY(' + Math.round(dy * 0.9) + 'px)';
    }
  }, { passive: true });
  sheetEl.addEventListener('touchend', () => {
    if (!sheetSwipe) return;
    const dy = sheetSwipe.maxDown;
    sheetSwipe = null;
    sheetEl.style.transition = '';
    sheetEl.style.transform = '';
    if (dy > 110) closeModal();
  });
  sheetEl.addEventListener('touchcancel', () => {
    if (!sheetSwipe) return;
    sheetSwipe = null;
    sheetEl.style.transition = '';
    sheetEl.style.transform = '';
  });
}
initSheetSwipe();

/* symbiote loader: orb or "venom" lazily loads /symbiote.js */
(function () {
  var orb = document.createElement("button");
  orb.id = "symbiote-orb";
  orb.setAttribute("aria-label", "the symbiote");
  orb.title = "feed it";
  document.body.appendChild(orb);
  var css = document.createElement("style");
  css.textContent =
    "#symbiote-orb{position:fixed;right:18px;bottom:18px;width:30px;height:30px;border-radius:50%;" +
    "border:0;padding:0;z-index:9998;cursor:pointer;opacity:.85;transition:opacity .2s,transform .2s;" +
    "background:radial-gradient(circle at 35% 30%,#2b2b34,#05050a 72%);" +
    "box-shadow:0 0 0 1px rgba(255,255,255,.10),0 2px 12px rgba(0,0,0,.65);}" +
    "#symbiote-orb:hover{opacity:1;transform:scale(1.12);}" +
    "#symbiote-orb::after{content:'';position:absolute;inset:-4px;border-radius:50%;" +
    "border:1px solid rgba(255,255,255,.12);animation:symbPulse 2.6s ease-out infinite;}" +
    "@keyframes symbPulse{0%{transform:scale(.9);opacity:.7;}70%{transform:scale(1.5);opacity:0;}100%{opacity:0;}}" +
    "#symbiote-canvas{position:fixed;inset:0;z-index:9999;cursor:pointer;}" +
    "#symbiote-card{position:fixed;inset:0;z-index:10000;background:#050508;color:#edece8;" +
    "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;" +
    "text-align:center;padding:24px;font-family:inherit;transition:opacity .6s ease;}" +
    "#symbiote-card h2{font-size:clamp(28px,6vw,44px);letter-spacing:.02em;margin:0;font-weight:700;}" +
    "#symbiote-card p{color:#a5a7b0;margin:0;font-size:15px;}" +
    "#symbiote-card .row{display:flex;gap:12px;flex-wrap:wrap;justify-content:center;margin-top:8px;}" +
    "#symbiote-card button{border-radius:8px;padding:10px 18px;font-size:14px;font-weight:600;cursor:pointer;}" +
    "#symbiote-card .go{background:#edece8;color:#0b0d12;border:1px solid #edece8;}" +
    "#symbiote-card .free{background:transparent;color:#edece8;border:1px solid rgba(237,236,232,.28);}";
  document.head.appendChild(css);
  var typed = "", loaded = false, pending = false;
  function go() {
    if (pending) return;
    if (loaded) {
      if (window.SymbioteEgg) window.SymbioteEgg.start();
      return;
    }
    pending = true;
    var s = document.createElement("script");
    s.src = "/symbiote.js";
    s.onload = function () {
      loaded = true; pending = false;
      if (window.SymbioteEgg) window.SymbioteEgg.start();
    };
    s.onerror = function () { pending = false; orb.style.display = "none"; };
    document.head.appendChild(s);
  }
  orb.addEventListener("click", go);
  window.addEventListener("keydown", function (e) {
    if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key && e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-5);
      if (typed === "venom") { typed = ""; go(); }
    }
  });
  window.addEventListener("symbiote:released", function () {
    orb.style.opacity = "0.25";
    orb.style.pointerEvents = "none";
    setTimeout(function () {
      orb.style.opacity = "";
      orb.style.pointerEvents = "";
    }, 60000);
  });
})();
