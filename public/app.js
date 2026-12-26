const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

let JOBS = [];
let META = {};
let LINK_STATUS = {};
let activeMode = '';
let activeSen = '';

/* Shared role classification (canonical block mirrored from lib/role-class.mjs;
   tests/role-class.test.mjs asserts the two blocks never drift). */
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
let boardView = (() => {
  // Board view resolves from the URL hash as early as possible so both the
  // boot path and direct applyData() callers agree before the first render.
  const h = (window.location.hash || '').trim();
  const qs = h.startsWith('#/?') ? new URLSearchParams(h.slice(3)) : null;
  return qs && qs.get('view') === 'all' ? 'all' : 'agent';
})();
let selectedTier = 'free';
let lastFocusedBeforeModal = null;
let modalCloseTimer = null;
let modalOpenRaf = 0;
let isInitialRoute = true;
let lastRouteWasPost = false;
let formSubmitInFlight = false;
let jdSearchEnabled = false;
let JD_INDEX = null;
let jdLoadPromise = null;
let jdLoadError = '';
let JD_LAST_MATCH_IDS = new Set();

const numFmt = new Intl.NumberFormat('en-US');
const dateFmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const dateTimeFmt = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' });
const relTimeFmt = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto', style: 'narrow' });

const prefersReducedMotion = () =>
  Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

function readConfig() {
  let cfg = {
    dodoPaymentLinkUrl: '',
    featuredPriceLabel: '$49 · 30 days',
    lastVerifiedAt: '2026-12-22T04:58:14Z'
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

/* Dodo Payments return params: after a successful Featured checkout the buyer
   lands back on the site with payment_id / payment_status in the query. */
const URL_PARAMS = new URLSearchParams(location.search);
const PAID_REF = String(URL_PARAMS.get('payment_id') || '');
const PAID_STATUS = String(URL_PARAMS.get('payment_status') || URL_PARAMS.get('status') || '');
const PAID_OK = PAID_STATUS === 'succeeded' || PAID_STATUS === 'paid';
let paidToastShown = false;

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

/* Search quality engine: normalization, bounded Levenshtein, bidirectional synonyms,
   field-weighted ranking, and zero-result "did you mean" suggestions. Zero dependencies. */
const LOCATION_ALIASES = { 'new york city': 'New York', 'nyc': 'New York' };
function canonLocationParts(raw) {
  if (typeof raw !== 'string') return [];
  const seen = [];
  for (const piece of raw.split(/[;|]/)) {
    let label = piece.trim();
    if (!label) continue;
    const m = label.match(/^(.+?),\s*[A-Z]{2}$/);
    if (m) label = m[1].trim();
    const alias = LOCATION_ALIASES[label.toLowerCase()];
    if (alias) label = alias;
    if (!label || seen.includes(label)) continue;
    seen.push(label);
  }
  return seen;
}
const SYNONYM_GROUPS = [
  ['agent', 'agents', 'agentic'],
  ['llm', 'llms', 'language model', 'language models', 'large language model', 'large language models'],
  ['rag', 'retrieval', 'retrieval augmented', 'retrieval augmented generation'],
  ['eval', 'evals', 'evaluation', 'evaluations'],
  ['mcp', 'model context protocol'],
  ['ml', 'machine learning'],
  ['k8s', 'kubernetes']
];
const FIELD_WEIGHTS = {
  title: 1000,
  company: 600,
  tags: 350,
  summary: 150,
  meta: 70
};
const JD_FIELD_WEIGHT = 42;
const MATCH_MULT_EXACT = 1.0;
const MATCH_MULT_PREFIX = 0.82;
const MATCH_MULT_SYNONYM = 0.65;
const MATCH_MULT_TYPO_1 = 0.42;
const MATCH_MULT_TYPO_2 = 0.30;
const SECONDARY_FIELD_BONUS = 0.05;
const PHRASE_BONUS_RATIO = 0.12;

const SYNONYM_MAP = new Map();
let MAX_SYNONYM_WORDS = 1;
for (const group of SYNONYM_GROUPS) {
  const normGroup = [...new Set(group.map((g) => normalizeSearchText(g)).filter(Boolean))];
  for (const term of normGroup) {
    const wc = term.split(' ').length;
    if (wc > MAX_SYNONYM_WORDS) MAX_SYNONYM_WORDS = wc;
    const prev = SYNONYM_MAP.get(term) || [];
    const merged = new Set(prev);
    for (const other of normGroup) {
      if (other !== term) merged.add(other);
    }
    SYNONYM_MAP.set(term, [...merged]);
  }
}

let SEARCH_INDEX = new WeakMap();
let SEARCH_VOCAB = [];
let SEARCH_VOCAB_BY_LEN = [];
let SEARCH_EXACT_TOKENS = new Set();
let SEARCH_SUGGEST_VOCAB = new Map();
let SEARCH_SUGGEST_ENTRIES = [];
let SEARCH_POSTINGS = new Map();
let levPrevRow = new Int32Array(128);
let levCurrRow = new Int32Array(128);

function alphaMask(str) {
  let mask = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c >= 97 && c <= 122) mask |= (1 << (c - 97));
  }
  return mask;
}

function popcount32(x) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  x = (x + (x >>> 4)) & 0x0f0f0f0f;
  return ((x * 0x01010101) >>> 24);
}

function normalizeSearchText(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function tokenizeSearchText(text) {
  const norm = normalizeSearchText(text);
  return norm ? norm.split(' ') : [];
}

function ensureLevBuffers(len) {
  if (levPrevRow.length < len) {
    const size = Math.max(len, levPrevRow.length * 2);
    levPrevRow = new Int32Array(size);
    levCurrRow = new Int32Array(size);
  }
}

function levenshtein(a, b, maxDist) {
  const s1 = String(a ?? '');
  const s2 = String(b ?? '');
  if (s1 === s2) return 0;
  let len1 = s1.length;
  let len2 = s2.length;
  const bounded = typeof maxDist === 'number' && Number.isFinite(maxDist);
  const limit = bounded ? Math.max(0, Math.floor(maxDist)) : Math.max(len1, len2);
  if (len1 === 0) return len2 <= limit ? len2 : limit + 1;
  if (len2 === 0) return len1 <= limit ? len1 : limit + 1;
  if (Math.abs(len1 - len2) > limit) return limit + 1;

  // Keep the shorter string in outer/column swap so row buffer stays small.
  let strA = s1;
  let strB = s2;
  if (len1 > len2) {
    strA = s2;
    strB = s1;
    const tmp = len1;
    len1 = len2;
    len2 = tmp;
  }

  ensureLevBuffers(len2 + 1);
  let prev = levPrevRow;
  let curr = levCurrRow;
  const initMax = Math.min(len2, limit + 1);
  for (let j = 0; j <= initMax; j++) prev[j] = j;
  for (let j = initMax + 1; j <= len2; j++) prev[j] = limit + 1;

  for (let i = 1; i <= len1; i++) {
    const start = Math.max(1, i - limit);
    const end = Math.min(len2, i + limit);
    curr[0] = i;
    if (start > 1) curr[start - 1] = limit + 1;
    let rowMin = limit + 1;
    const chA = strA.charCodeAt(i - 1);
    for (let j = start; j <= end; j++) {
      const cost = chA === strB.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      let val = del < ins ? del : ins;
      if (sub < val) val = sub;
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (end < len2) curr[end + 1] = limit + 1;
    if (bounded && rowMin > limit) return limit + 1;
    const swap = prev;
    prev = curr;
    curr = swap;
  }

  const res = prev[len2];
  return bounded && res > limit ? limit + 1 : res;
}

function maxTypoDistance(token) {
  const len = token.length;
  // Short tokens (<= 3 chars, e.g. n8n, rag, llm, mcp, ml, k8s) and short mixed-digit tokens
  // stay exact-only so unrelated words never fuzzy-match them.
  if (len <= 3) return 0;
  if (len === 4) return /\d/.test(token) ? 0 : 1;
  return 2;
}

function expandSynonyms(input) {
  const norm = normalizeSearchText(input);
  if (!norm) return [];
  const syns = SYNONYM_MAP.get(norm);
  return syns ? [norm, ...syns] : [norm];
}

function makeFieldIndex(text) {
  const norm = normalizeSearchText(text);
  const tokens = norm ? norm.split(' ') : [];
  const tokenSet = new Set(tokens);
  const uniqueTokens = tokenSet.size ? [...tokenSet] : [];
  return {
    norm,
    padded: norm ? ' ' + norm + ' ' : ' ',
    tokens: uniqueTokens,
    tokenSet
  };
}

function buildSearchEntry(j) {
  const title = makeFieldIndex(j && j.title);
  const company = makeFieldIndex(j && j.company);
  const tags = makeFieldIndex(j && Array.isArray(j.tags) ? j.tags.join(' ') : '');
  const summary = makeFieldIndex(j && j.summary);
  const meta = makeFieldIndex([j && j.location, j && j.workMode, j && j.sourceName].filter(Boolean).join(' '));
  return {
    title,
    company,
    tags,
    summary,
    meta,
    fields: [
      { idx: title, weight: FIELD_WEIGHTS.title },
      { idx: company, weight: FIELD_WEIGHTS.company },
      { idx: tags, weight: FIELD_WEIGHTS.tags },
      { idx: summary, weight: FIELD_WEIGHTS.summary },
      { idx: meta, weight: FIELD_WEIGHTS.meta }
    ]
  };
}

function clearSearchIndex() {
  SEARCH_INDEX = new WeakMap();
  SEARCH_VOCAB = [];
  SEARCH_VOCAB_BY_LEN = [];
  SEARCH_EXACT_TOKENS = new Set();
  SEARCH_SUGGEST_VOCAB = new Map();
  SEARCH_SUGGEST_ENTRIES = [];
  SEARCH_POSTINGS = new Map();
}

/* Full-text description index: compact bag-of-words docs loaded only after the
   visitor switches the description toggle on. Each doc becomes a searchable
   field plus token -> job-id postings for fast candidate filtering. */
function buildJdRuntimeIndex(payload) {
  const empty = { docs: new Map(), exactTokens: new Set(), vocabByLen: [], postings: new Map(), count: 0 };
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.ids) || !Array.isArray(payload.docs)) return empty;
  const vocab = typeof payload.vocab === 'string'
    ? payload.vocab.split(' ')
    : (Array.isArray(payload.vocab) ? payload.vocab : []);
  if (!vocab.length) return empty;

  const docs = new Map();
  const postings = new Map();
  const exactTokens = new Set(vocab);
  const ids = payload.ids;
  const rawDocs = payload.docs;

  for (let i = 0; i < ids.length && i < rawDocs.length; i++) {
    const id = ids[i];
    const encoded = rawDocs[i];
    if (typeof id !== 'string' || !id || typeof encoded !== 'string' || !encoded) continue;
    const parts = encoded.split(',');
    const tokens = [];
    let prev = 0;
    for (let p = 0; p < parts.length; p++) {
      prev += parseInt(parts[p], 36) || 0;
      const tok = vocab[prev];
      if (!tok) continue;
      tokens.push(tok);
      let list = postings.get(tok);
      if (!list) {
        list = [];
        postings.set(tok, list);
      }
      list.push(id);
    }
    if (!tokens.length) continue;
    const norm = tokens.join(' ');
    docs.set(id, {
      field: {
        norm,
        padded: ' ' + norm + ' ',
        tokens,
        tokenSet: new Set(tokens),
        bagOfWords: true
      }
    });
  }

  const byLen = [];
  for (let i = 0; i < vocab.length; i++) {
    const word = vocab[i];
    if (!word || word.length < 4) continue;
    if (!byLen[word.length]) byLen[word.length] = [];
    byLen[word.length].push({ word, mask: alphaMask(word) });
  }

  return { docs, exactTokens, vocabByLen: byLen, postings, count: docs.size };
}

function buildSearchIndex(jobs) {
  const index = new WeakMap();
  const exactTokens = new Set();
  const suggestVocab = new Map();
  const fuzzyVocabSet = new Set();
  const postings = new Map();

  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    const entry = buildSearchEntry(j);
    index.set(j, entry);
    const jobToks = new Set();

    for (let f = 0; f < entry.fields.length; f++) {
      const toks = entry.fields[f].idx.tokens;
      for (let t = 0; t < toks.length; t++) {
        const tok = toks[t];
        exactTokens.add(tok);
        jobToks.add(tok);
        if (tok.length >= 4) fuzzyVocabSet.add(tok);
      }
    }

    for (const tok of jobToks) {
      let list = postings.get(tok);
      if (!list) {
        list = [];
        postings.set(tok, list);
      }
      list.push(j);
    }

    // Build "did you mean" vocabulary from title, company, and tags only.
    const tToks = entry.title.tokens;
    for (let t = 0; t < tToks.length; t++) {
      const tok = tToks[t];
      if (tok.length >= 3) suggestVocab.set(tok, (suggestVocab.get(tok) || 0) + 3);
    }
    const cToks = entry.company.tokens;
    for (let t = 0; t < cToks.length; t++) {
      const tok = cToks[t];
      if (tok.length >= 3) suggestVocab.set(tok, (suggestVocab.get(tok) || 0) + 3);
    }
    const gToks = entry.tags.tokens;
    for (let t = 0; t < gToks.length; t++) {
      const tok = gToks[t];
      if (tok.length >= 3) suggestVocab.set(tok, (suggestVocab.get(tok) || 0) + 2);
    }
  }

  const vocabList = [...fuzzyVocabSet];
  const byLen = [];
  for (let i = 0; i < vocabList.length; i++) {
    const word = vocabList[i];
    const len = word.length;
    if (!byLen[len]) byLen[len] = [];
    byLen[len].push({ word, mask: alphaMask(word) });
  }

  const suggestEntries = [];
  for (const [word, freq] of suggestVocab.entries()) {
    suggestEntries.push({ word, freq, len: word.length, mask: alphaMask(word) });
  }

  SEARCH_INDEX = index;
  SEARCH_EXACT_TOKENS = exactTokens;
  SEARCH_VOCAB = vocabList;
  SEARCH_VOCAB_BY_LEN = byLen;
  SEARCH_SUGGEST_VOCAB = suggestVocab;
  SEARCH_SUGGEST_ENTRIES = suggestEntries;
  SEARCH_POSTINGS = postings;
}

function parseQueryClauses(normQuery) {
  const words = normQuery ? normQuery.split(' ') : [];
  const clauses = [];
  let i = 0;
  while (i < words.length) {
    let matchedLen = 0;
    const maxLen = Math.min(MAX_SYNONYM_WORDS, words.length - i);
    for (let len = maxLen; len >= 1; len--) {
      const phrase = len === 1 ? words[i] : words.slice(i, i + len).join(' ');
      if (SYNONYM_MAP.has(phrase)) {
        clauses.push({
          term: phrase,
          tokens: len === 1 ? [phrase] : phrase.split(' '),
          isPhrase: len > 1,
          padded: ' ' + phrase + ' ',
          synonyms: SYNONYM_MAP.get(phrase).map((s) => ({
            term: s,
            tokens: s.indexOf(' ') >= 0 ? s.split(' ') : [s],
            isPhrase: s.indexOf(' ') >= 0,
            padded: ' ' + s + ' '
          }))
        });
        matchedLen = len;
        break;
      }
    }
    if (!matchedLen) {
      const w = words[i];
      clauses.push({
        term: w,
        tokens: [w],
        isPhrase: false,
        padded: ' ' + w + ' ',
        synonyms: []
      });
      i += 1;
    } else {
      i += matchedLen;
    }
  }
  return clauses;
}

function hasExactPhraseInCorpus(exactTokens, phrase) {
  if (phrase.indexOf(' ') < 0) return exactTokens.has(phrase);
  return false;
}

function compileSearchQuery(rawOrNormQuery, exactTokens, vocabByLen, postings) {
  const norm = normalizeSearchText(rawOrNormQuery);
  if (!norm) return null;
  const clauses = parseQueryClauses(norm);
  const compiledClauses = [];
  const useByLen = Array.isArray(vocabByLen) && vocabByLen.length > 0 && Array.isArray(vocabByLen[4] || vocabByLen.find(Boolean));
  const usePostings = postings && postings.size > 0;
  let candidateSet = null;

  for (let i = 0; i < clauses.length; i++) {
    const c = clauses[i];
    const maxDist = c.isPhrase ? 0 : maxTypoDistance(c.term);
    let allowFuzzy = maxDist > 0;
    if (allowFuzzy && exactTokens) {
      if (hasExactPhraseInCorpus(exactTokens, c.term)) {
        allowFuzzy = false;
      } else {
        for (let s = 0; s < c.synonyms.length; s++) {
          if (hasExactPhraseInCorpus(exactTokens, c.synonyms[s].term)) {
            allowFuzzy = false;
            break;
          }
        }
      }
    }

    let prefixTerms = null;
    if (!c.isPhrase && c.term.length >= 4 && useByLen) {
      prefixTerms = [];
      const qLen = c.term.length;
      for (let len = qLen + 1; len < vocabByLen.length; len++) {
        const bucket = vocabByLen[len];
        if (!bucket) continue;
        for (let v = 0; v < bucket.length; v++) {
          const w = bucket[v].word;
          if (w.startsWith(c.term)) prefixTerms.push(w);
        }
      }
    }

    let fuzzyTerms = null;
    if (allowFuzzy && useByLen) {
      fuzzyTerms = [];
      const qLen = c.term.length;
      const qMask = alphaMask(c.term);
      const minLen = Math.max(4, qLen - maxDist);
      const maxLen = Math.min(vocabByLen.length - 1, qLen + maxDist);
      for (let len = minLen; len <= maxLen; len++) {
        const bucket = vocabByLen[len];
        if (!bucket) continue;
        for (let v = 0; v < bucket.length; v++) {
          const item = bucket[v];
          if (popcount32(qMask & ~item.mask) > maxDist || popcount32(item.mask & ~qMask) > maxDist) continue;
          const d = levenshtein(c.term, item.word, maxDist);
          if (d > 0 && d <= maxDist) fuzzyTerms.push({ word: item.word, dist: d });
        }
      }
      if (fuzzyTerms.length > 1) fuzzyTerms.sort((a, b) => a.dist - b.dist);
    }

    if (usePostings) {
      const clauseJobs = new Set();
      const addToken = (tok) => {
        const list = postings.get(tok);
        if (!list) return;
        for (let k = 0; k < list.length; k++) clauseJobs.add(list[k]);
      };
      const addPhrase = (toks) => {
        // Pick the smallest posting list among the phrase's tokens as a sound superset.
        let smallest = null;
        for (let k = 0; k < toks.length; k++) {
          const list = postings.get(toks[k]);
          if (!list) { smallest = null; break; }
          if (!smallest || list.length < smallest.length) smallest = list;
        }
        if (!smallest) return;
        for (let k = 0; k < smallest.length; k++) clauseJobs.add(smallest[k]);
      };

      if (c.isPhrase) addPhrase(c.tokens);
      else addToken(c.term);

      for (let s = 0; s < c.synonyms.length; s++) {
        const syn = c.synonyms[s];
        if (syn.isPhrase) addPhrase(syn.tokens);
        else addToken(syn.term);
      }
      if (prefixTerms) {
        for (let p = 0; p < prefixTerms.length; p++) addToken(prefixTerms[p]);
      }
      if (fuzzyTerms) {
        for (let z = 0; z < fuzzyTerms.length; z++) addToken(fuzzyTerms[z].word);
      }

      if (candidateSet === null) {
        candidateSet = clauseJobs;
      } else {
        const next = new Set();
        const smaller = candidateSet.size <= clauseJobs.size ? candidateSet : clauseJobs;
        const larger = candidateSet.size <= clauseJobs.size ? clauseJobs : candidateSet;
        for (const j of smaller) {
          if (larger.has(j)) next.add(j);
        }
        candidateSet = next;
      }
    }

    compiledClauses.push({
      term: c.term,
      isPhrase: c.isPhrase,
      padded: c.padded,
      synonyms: c.synonyms,
      maxDist,
      allowFuzzy,
      prefixTerms,
      fuzzyTerms
    });
  }

  return {
    norm,
    padded: ' ' + norm + ' ',
    isMultiWord: norm.indexOf(' ') >= 0,
    clauses: compiledClauses,
    candidateSet
  };
}

function fieldHasPhrase(field, clause) {
  if (!clause.isPhrase) return false;
  if (field.bagOfWords) {
    const toks = clause.tokens || [];
    if (!toks.length) return false;
    for (let i = 0; i < toks.length; i++) {
      if (!field.tokenSet.has(toks[i])) return false;
    }
    return true;
  }
  return field.padded.indexOf(clause.padded) >= 0;
}

function scoreClauseInField(field, clause) {
  // 1. Exact token or exact phrase match
  if (clause.isPhrase) {
    if (fieldHasPhrase(field, clause)) return MATCH_MULT_EXACT;
  } else if (field.tokenSet.has(clause.term)) {
    return MATCH_MULT_EXACT;
  }

  // 2. Bidirectional synonym exact token/phrase match (checked before prefix so
  //    e.g. "eval" -> "evaluation" ranks as synonym rather than prefix)
  const syns = clause.synonyms;
  for (let s = 0; s < syns.length; s++) {
    const syn = syns[s];
    if (syn.isPhrase) {
      if (fieldHasPhrase(field, syn)) return MATCH_MULT_SYNONYM;
    } else if (field.tokenSet.has(syn.term)) {
      return MATCH_MULT_SYNONYM;
    }
  }

  // 3. Prefix match for tokens of length >= 4 (no arbitrary infix matches like eval in retrieval)
  if (!clause.isPhrase && clause.term.length >= 4) {
    if (clause.prefixTerms) {
      const pList = clause.prefixTerms;
      const tSet = field.tokenSet;
      for (let p = 0; p < pList.length; p++) {
        if (tSet.has(pList[p])) return MATCH_MULT_PREFIX;
      }
    } else {
      const toks = field.tokens;
      for (let t = 0; t < toks.length; t++) {
        if (toks[t].startsWith(clause.term)) return MATCH_MULT_PREFIX;
      }
    }
  }

  // 4. Bounded Levenshtein typo match
  if (clause.allowFuzzy && clause.maxDist > 0) {
    if (clause.fuzzyTerms) {
      const fList = clause.fuzzyTerms;
      const tSet = field.tokenSet;
      for (let z = 0; z < fList.length; z++) {
        if (tSet.has(fList[z].word)) {
          return fList[z].dist === 1 ? MATCH_MULT_TYPO_1 : MATCH_MULT_TYPO_2;
        }
      }
    } else {
      const toks = field.tokens;
      let bestDist = clause.maxDist + 1;
      const qLen = clause.term.length;
      const qMask = alphaMask(clause.term);
      for (let t = 0; t < toks.length; t++) {
        const cand = toks[t];
        if (cand.length < 4 || Math.abs(cand.length - qLen) > clause.maxDist) continue;
        const cMask = alphaMask(cand);
        if (popcount32(qMask & ~cMask) > clause.maxDist || popcount32(cMask & ~qMask) > clause.maxDist) continue;
        const d = levenshtein(clause.term, cand, clause.maxDist);
        if (d > 0 && d < bestDist) {
          bestDist = d;
          if (bestDist === 1) break;
        }
      }
      if (bestDist === 1) return MATCH_MULT_TYPO_1;
      if (bestDist === 2) return MATCH_MULT_TYPO_2;
    }
  }

  return 0;
}

function scoreCompiledQuery(entry, compiled) {
  if (!compiled || !compiled.clauses.length) return 0;
  let total = 0;
  const clauses = compiled.clauses;
  const fields = entry.fields;

  for (let c = 0; c < clauses.length; c++) {
    const clause = clauses[c];
    let bestFieldScore = 0;
    let secondaryScore = 0;
    for (let f = 0; f < fields.length; f++) {
      const mult = scoreClauseInField(fields[f].idx, clause);
      if (mult > 0) {
        const s = fields[f].weight * mult;
        if (s > bestFieldScore) {
          secondaryScore += bestFieldScore;
          bestFieldScore = s;
        } else {
          secondaryScore += s;
        }
      }
    }
    if (bestFieldScore === 0) return 0;
    total += bestFieldScore + secondaryScore * SECONDARY_FIELD_BONUS;
  }

  if (compiled.isMultiWord) {
    for (let f = 0; f < fields.length; f++) {
      if (fields[f].idx.padded.indexOf(compiled.padded) >= 0) {
        total += fields[f].weight * PHRASE_BONUS_RATIO;
        break;
      }
    }
  }

  return total;
}

function scoreJobMatch(jobOrEntry, query, options) {
  const compiled = (query && typeof query === 'object' && Array.isArray(query.clauses))
    ? query
    : compileSearchQuery(
      query,
      options && options.exactTokens ? options.exactTokens : null,
      options && options.vocabByLen ? options.vocabByLen : null,
      options && options.postings ? options.postings : null
    );
  if (!compiled) return 0;
  const entry = (jobOrEntry && Array.isArray(jobOrEntry.fields))
    ? jobOrEntry
    : (SEARCH_INDEX.get(jobOrEntry) || buildSearchEntry(jobOrEntry));
  return scoreCompiledQuery(entry, compiled);
}

function buildSuggestEntries(jobs) {
  const vocab = new Map();
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    const entry = SEARCH_INDEX.get(j) || buildSearchEntry(j);
    const tToks = entry.title.tokens;
    for (let t = 0; t < tToks.length; t++) {
      if (tToks[t].length >= 3) vocab.set(tToks[t], (vocab.get(tToks[t]) || 0) + 3);
    }
    const cToks = entry.company.tokens;
    for (let t = 0; t < cToks.length; t++) {
      if (cToks[t].length >= 3) vocab.set(cToks[t], (vocab.get(cToks[t]) || 0) + 3);
    }
    const gToks = entry.tags.tokens;
    for (let t = 0; t < gToks.length; t++) {
      if (gToks[t].length >= 3) vocab.set(gToks[t], (vocab.get(gToks[t]) || 0) + 2);
    }
  }
  const entries = [];
  for (const [word, freq] of vocab.entries()) {
    entries.push({ word, freq, len: word.length, mask: alphaMask(word) });
  }
  return entries;
}

function maxSuggestDistance(token) {
  const len = token.length;
  if (len <= 2) return 0;
  if (len === 3) return 1;
  if (len === 4) return 2;
  if (len <= 7) return 3;
  return Math.min(4, Math.floor(len * 0.45));
}

function hasAnyMatch(jobs, query, exactTokens, vocabByLen, postings) {
  const compiled = compileSearchQuery(query, exactTokens, vocabByLen, postings);
  if (!compiled) return false;
  const candSet = compiled.candidateSet;
  if (candSet && candSet.size === 0) return false;
  for (let i = 0; i < jobs.length; i++) {
    const j = jobs[i];
    if (candSet && !candSet.has(j)) continue;
    const entry = SEARCH_INDEX.get(j) || buildSearchEntry(j);
    if (scoreCompiledQuery(entry, compiled) > 0) return true;
  }
  return false;
}

function suggestQuery(rawQuery, jobs, options) {
  const norm = normalizeSearchText(rawQuery);
  if (!norm) return '';
  const list = Array.isArray(jobs) ? jobs : JOBS;
  if (!list.length) return '';

  const hasOtherFilters = Boolean(options && options.hasOtherFilters);
  const useGlobalIndex = Boolean(options && options.useGlobalIndex) || (SEARCH_SUGGEST_ENTRIES.length > 0 && list === JOBS);
  const useGlobalVocab = SEARCH_SUGGEST_ENTRIES.length > 0 && ((!hasOtherFilters && useGlobalIndex) || list === JOBS);
  const vocabEntries = useGlobalVocab ? SEARCH_SUGGEST_ENTRIES : buildSuggestEntries(list);
  if (!vocabEntries.length) return '';

  const exactTokens = (useGlobalIndex && SEARCH_EXACT_TOKENS.size > 0) ? SEARCH_EXACT_TOKENS : null;
  const vocabByLen = (useGlobalIndex && SEARCH_VOCAB_BY_LEN.length > 0) ? SEARCH_VOCAB_BY_LEN : null;
  const postings = (useGlobalIndex && SEARCH_POSTINGS.size > 0) ? SEARCH_POSTINGS : null;

  const tokens = norm.split(' ');
  const perTokenCands = [];
  let hasAnyChange = false;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const maxDist = maxSuggestDistance(tok);
    if (maxDist === 0) {
      perTokenCands.push([]);
      continue;
    }
    // Avoid suggesting misleading replacements for valid domain terms when restrictive filters caused 0 hits.
    if (hasOtherFilters && exactTokens && exactTokens.has(tok)) {
      perTokenCands.push([]);
      continue;
    }

    const tokMatchesAlready = hasAnyMatch(list, tok, exactTokens, vocabByLen, postings);
    if (tokMatchesAlready && tokens.length > 1) {
      perTokenCands.push([]);
      continue;
    }

    const tokLen = tok.length;
    const tokMask = alphaMask(tok);
    const tokFirst = tok.charCodeAt(0);
    const cands = [];
    for (let e = 0; e < vocabEntries.length; e++) {
      const item = vocabEntries[e];
      if (item.word === tok) continue;
      if (Math.abs(item.len - tokLen) > maxDist) continue;
      if (popcount32(tokMask & ~item.mask) > maxDist || popcount32(item.mask & ~tokMask) > maxDist) continue;
      const d = levenshtein(tok, item.word, maxDist);
      if (d > 0 && d <= maxDist) {
        const sameFirst = item.word.charCodeAt(0) === tokFirst ? 1 : 0;
        cands.push({ word: item.word, dist: d, sameFirst, freq: item.freq });
      }
    }
    cands.sort((a, b) => (a.dist - b.dist) || (b.sameFirst - a.sameFirst) || (b.freq - a.freq) || a.word.localeCompare(b.word));
    const top = cands.slice(0, 6);
    if (top.length) hasAnyChange = true;
    perTokenCands.push(top);
  }

  if (!hasAnyChange) return '';

  // Try replacing one token at a time first, preferring smallest edit distance overall.
  const trials = [];
  for (let i = 0; i < tokens.length; i++) {
    const cands = perTokenCands[i];
    for (let k = 0; k < cands.length; k++) {
      const next = tokens.slice();
      next[i] = cands[k].word;
      trials.push({ q: next.join(' '), dist: cands[k].dist, sameFirst: cands[k].sameFirst, freq: cands[k].freq });
    }
  }
  trials.sort((a, b) => (a.dist - b.dist) || (b.sameFirst - a.sameFirst) || (b.freq - a.freq));

  for (let i = 0; i < trials.length; i++) {
    if (trials[i].q !== norm && hasAnyMatch(list, trials[i].q, exactTokens, vocabByLen, postings)) {
      return trials[i].q;
    }
  }

  // Fallback for multi-word queries where two tokens both have typos.
  const failedIndices = [];
  for (let i = 0; i < tokens.length; i++) {
    if (perTokenCands[i].length > 0) failedIndices.push(i);
  }
  if (failedIndices.length >= 2) {
    const next = tokens.slice();
    for (let i = 0; i < failedIndices.length; i++) {
      const idx = failedIndices[i];
      next[idx] = perTokenCands[idx][0].word;
    }
    const candidate = next.join(' ');
    if (candidate !== norm && hasAnyMatch(list, candidate, exactTokens, vocabByLen, postings)) {
      return candidate;
    }
  }

  return '';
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

/* Saved searches (localStorage, shared with /saved). A saved search stores the
   exact board filter hash, so running it reuses the existing URL hydration. */
const SAVED_SEARCHES_KEY = 'agentjobs_saved_searches_v1';
const SAVED_SEARCH_NAME_MAX = 60;
function readSavedSearches() {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVED_SEARCHES_KEY) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((s) => s && typeof s === 'object' && typeof s.id === 'string' && s.id && typeof s.name === 'string' && s.name.trim() && typeof s.hash === 'string' && s.hash.indexOf('#/') === 0)
      .map((s) => ({
        id: s.id,
        name: s.name.trim().slice(0, SAVED_SEARCH_NAME_MAX),
        hash: s.hash,
        summary: typeof s.summary === 'string' ? s.summary : '',
        createdAt: typeof s.createdAt === 'string' ? s.createdAt : ''
      }));
  } catch { return []; }
}
function writeSavedSearches(list) {
  try { localStorage.setItem(SAVED_SEARCHES_KEY, JSON.stringify(list)); } catch {}
}
function describeCurrentFilters() {
  const parts = [];
  if (savedOnly) parts.push('Saved roles only');
  const q = $('#q').value.trim();
  if (q) parts.push(`Search: “${q}”`);
  if (activeMode) parts.push(activeMode);
  if (activeSen) parts.push(formatSenLabel(activeSen));
  const company = $('#fcompany').value;
  if (company) parts.push(company);
  const loc = $('#floc').value;
  if (loc) parts.push(loc);
  const cat = $('#fcategory');
  if (cat && cat.value) parts.push(cat.options[cat.selectedIndex] ? cat.options[cat.selectedIndex].textContent.trim() : cat.value);
  const sal = $('#fsalary');
  if (sal && sal.value) parts.push(sal.options[sal.selectedIndex] ? sal.options[sal.selectedIndex].textContent.trim() : `$${sal.value}k+`);
  if ($('#finclunsal') && !$('#finclunsal').checked) parts.push('Exclude roles without listed salary');
  const sort = $('#sort');
  if (sort && sort.value && sort.value !== '0') {
    parts.push(sort.options[sort.selectedIndex] ? `Sort: ${sort.options[sort.selectedIndex].textContent.trim()}` : 'Custom sort');
  }
  return parts.join(' · ') || 'All roles';
}
function closeSaveSearchPanel(returnFocus) {
  const panel = $('#save-search-panel');
  if (!panel) return;
  panel.hidden = true;
  const btn = $('#save-search-btn');
  if (btn) {
    btn.setAttribute('aria-expanded', 'false');
    if (returnFocus && typeof btn.focus === 'function') btn.focus();
  }
  const err = $('#save-search-error');
  if (err) { err.hidden = true; err.textContent = ''; }
  const input = $('#save-search-name');
  if (input) {
    input.removeAttribute('aria-invalid');
    if (returnFocus) input.value = '';
  }
}
function openSaveSearchPanel() {
  const panel = $('#save-search-panel');
  if (!panel || !hasActiveFilters()) return;
  const input = $('#save-search-name');
  if (!panel.hidden) {
    if (input) input.focus();
    return;
  }
  const preview = $('#save-search-preview');
  if (preview) preview.textContent = `Active filters: ${describeCurrentFilters()}. Saved in this browser only.`;
  const err = $('#save-search-error');
  if (err) { err.hidden = true; err.textContent = ''; }
  if (input) {
    input.value = '';
    input.removeAttribute('aria-invalid');
  }
  panel.hidden = false;
  const btn = $('#save-search-btn');
  if (btn) btn.setAttribute('aria-expanded', 'true');
  if (input) input.focus();
}
function saveCurrentSearch() {
  const panel = $('#save-search-panel');
  if (!panel || panel.hidden) return;
  const input = $('#save-search-name');
  const err = $('#save-search-error');
  const showError = (message) => {
    if (err) { err.textContent = message; err.hidden = false; }
    if (input) {
      input.setAttribute('aria-invalid', 'true');
      input.focus();
    }
  };
  if (!hasActiveFilters()) {
    showError('Set at least one filter before saving this search.');
    return;
  }
  const name = String(input && input.value || '').trim().replace(/\s+/g, ' ').slice(0, SAVED_SEARCH_NAME_MAX);
  if (!name) {
    showError('Give this search a name first.');
    return;
  }
  const searches = readSavedSearches();
  if (searches.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
    showError(`You already have a saved search named “${name}”. Choose a different name.`);
    return;
  }
  const entry = {
    id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
    name,
    hash: buildFilterHash(),
    summary: describeCurrentFilters(),
    createdAt: new Date().toISOString()
  };
  writeSavedSearches([entry, ...searches]);
  closeSaveSearchPanel(true);
  showToast({
    message: `Saved search “${name}”`,
    undoLabel: 'Undo',
    onUndo: () => writeSavedSearches(readSavedSearches().filter((s) => s.id !== entry.id))
  });
}
function initSavedSearchUi() {
  const btn = $('#save-search-btn');
  if (!btn) return;
  btn.addEventListener('click', openSaveSearchPanel);
  const cancel = $('#save-search-cancel');
  if (cancel) cancel.addEventListener('click', () => closeSaveSearchPanel(true));
  const confirm = $('#save-search-confirm');
  if (confirm) confirm.addEventListener('click', saveCurrentSearch);
  const input = $('#save-search-name');
  if (input) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveCurrentSearch();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSaveSearchPanel(true);
      }
    });
  }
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
    sort: $('#sort').value,
    view: boardView,
    jd: jdSearchEnabled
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
  boardView = state.view === 'all' ? 'all' : 'agent';
  syncSegGroup('#view-pills', 'view', boardView);
  jdSearchEnabled = Boolean(state.jd);
  jdLoadError = '';
  if ($('#fjd')) $('#fjd').checked = jdSearchEnabled;
  updateJdStatus();
  if (jdSearchEnabled && !JD_INDEX) requestJdIndex();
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
    $('#sort').value !== '0' ||
    jdSearchEnabled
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
  if (savedOnly) params.set('saved', '1');
  if (boardView !== 'agent') params.set('view', 'all');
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
  const viewVal = params.get('view');

  $('#q').value = qVal;
  savedOnly = params.get('saved') === '1';
  updateSavedChipState();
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

  if (viewVal === 'all') boardView = 'all';
  else if (viewVal === 'agent') boardView = 'agent'; // an explicit ?view=agent resets; an absent param keeps the user's current view
  syncSegGroup('#view-pills', 'view', boardView);
  syncSegGroup('#mode-pills', 'mode', activeMode);
  syncSegGroup('#sen-pills', 'sen', activeSen);
}

function setControlsDisabled(disabled) {
  ['#q', '#sort', '#fcompany', '#floc', '#fsalary'].forEach((sel) => {
    const el = $(sel);
    if (el) el.disabled = disabled;
  });
  $$('#mode-pills .pill, #sen-pills .pill, #view-pills .pill').forEach((btn) => {
    btn.disabled = disabled;
  });
  if ($('#finclunsal')) $('#finclunsal').disabled = disabled;
  if ($('#fjd')) $('#fjd').disabled = disabled;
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
  if (boardView === 'all') activeParts.push('All engineering jobs');
  const detail = activeParts.length
    ? `Active filters (${activeParts.join(' · ')}) returned zero verified roles`
    : 'No verified roles match those filters right now';
  const didYouMean = qVal
    ? (() => {
      const catEl = $('#fcategory');
      const hasOtherFilters = Boolean(
        savedOnly || activeMode || activeSen || $('#fcompany').value || $('#floc').value ||
        $('#fsalary').value || !$('#finclunsal').checked || (catEl && catEl.value)
      );
      const pool = visible({ skipQuery: true });
      return suggestQuery(qVal, pool, { hasOtherFilters, useGlobalIndex: true });
    })()
    : '';
  const didYouMeanHtml = didYouMean
    ? `\n      <p class="empty-did-you-mean">Did you mean <button type="button" class="did-you-mean-btn" id="did-you-mean-btn" data-suggest-query="${esc(didYouMean)}">${esc(didYouMean)}</button>?</p>`
    : '';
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
      <p class="empty-desc">${detail}</p>${didYouMeanHtml}${suggestHtml}
      <div class="empty-actions">
        <button type="button" class="btn-primary" id="empty-reset">Reset All Filters</button>
      </div>
    </div>`;
}

// React Bits CountUp, integer roll mode. Keep real text for assistive technology
// and sizing. Only the decorative columns move, even when the count has commas.
function countUp(el, value) {
  const label = numFmt.format(value);
  el.textContent = label;
  if (!value || !window.matchMedia || prefersReducedMotion()) return;

  const roll = document.createElement('span');
  roll.className = 'count-roll';
  roll.setAttribute('aria-hidden', 'true');
  let place = String(value).length;
  for (const char of label) {
    const column = document.createElement('span');
    let digits = char;
    if (/\d/.test(char)) {
      place--;
      const turns = Math.min(Math.floor(value / 10 ** (place + 1)), Math.max(0, 3 - place));
      const delta = Number(char) + turns * 10;
      digits = Array.from({ length: delta + 1 }, (_, i) => i % 10).join('\n');
      column.style.setProperty('--travel', -delta + 'lh');
      column.style.animationDelay = place * 70 + 'ms';
    }
    column.dataset.digits = digits;
    roll.append(column);
  }
  el.append(roll);
  // The most significant digit has the longest delay.
  roll.firstElementChild.addEventListener('animationend', () => roll.remove(), { once: true });
}

function applyData(d) {
    JOBS = (d.jobs || []).map((j) => ({ ...j, seniority: j.seniority || getSeniority(j.title) }));
    META = d;
    buildSearchIndex(JOBS);

  setControlsDisabled(false);

  const companies = [...new Set(JOBS.map((j) => String(j.company || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  const remoteCount = JOBS.filter((j) => j.workMode === 'Remote').length;
  const hybridCount = JOBS.filter((j) => j.workMode === 'Hybrid').length;
  const onsiteCount = JOBS.filter((j) => j.workMode === 'On-site').length;

  countUp($('#stat-roles'), JOBS.length);
  countUp($('#stat-companies'), companies.length);
  countUp($('#stat-remote'), remoteCount);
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

  const ajAgentN = JOBS.filter((j) => ajIsAgentRole(j)).length;
  $$('#view-pills .pill').forEach((btn) => {
    const v = btn.dataset.view;
    const label = v === 'agent' ? 'AI Agent Roles' : 'All Engineering Jobs';
    const n = v === 'agent' ? ajAgentN : JOBS.length;
    btn.innerHTML = `${esc(label)} <span class="pcnt tnum">${numFmt.format(n)}</span>`;
  });

  const coCounts = {};
  JOBS.forEach((j) => { coCounts[j.company] = (coCounts[j.company] || 0) + 1; });
  $('#fcompany').innerHTML = `<option value="">All Companies (${numFmt.format(companies.length)})</option>` +
    companies.map((c) => `<option value="${esc(c)}">${esc(c)} (${numFmt.format(coCounts[c])})</option>`).join('');

  // Canonical location labels (city-level): "San Francisco, CA" collapses into
  // "San Francisco" and a multi-city blob matches every city in it.
  const locCounts = new Map();
  for (const j of JOBS) for (const l of canonLocationParts(j.location)) locCounts.set(l, (locCounts.get(l) || 0) + 1);
  const locs = [...locCounts.keys()].sort((a, b) => a.localeCompare(b));
  $('#floc').innerHTML = `<option value="">All Locations (${numFmt.format(locs.length)})</option>` +
    locs.map((l) => `<option value="${esc(l)}">${esc(l)} (${numFmt.format(locCounts.get(l))})</option>`).join('');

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

function updateJdStatus() {
  const el = $('#jd-status');
  const toggle = $('#fjd');
  if (toggle) toggle.checked = jdSearchEnabled;
  if (!el) return;
  if (jdLoadError) el.textContent = jdLoadError;
  else if (!jdSearchEnabled) el.textContent = 'Off by default — searches titles, summaries, tags and companies only';
  else if (JD_INDEX) el.textContent = `On — searching ${numFmt.format(JD_INDEX.count)} full job descriptions`;
  else el.textContent = 'Loading full job descriptions…';
}

function loadJdIndex() {
  if (JD_INDEX) return Promise.resolve(JD_INDEX);
  if (jdLoadPromise) return jdLoadPromise;
  jdLoadPromise = fetch('./data/jd-index.json', { cache: 'force-cache' })
    .then((r) => {
      if (!r || !r.ok || typeof r.json !== 'function') throw new Error('HTTP ' + (r && r.status));
      return r.json();
    })
    .then(async (manifest) => {
      if (!manifest || typeof manifest !== 'object') throw new Error('Invalid JD manifest');
      let payload = manifest;
      if (Array.isArray(manifest.shards) && manifest.shards.length) {
        const shardPayloads = await Promise.all(manifest.shards.map(async (shard) => {
          const file = typeof shard === 'string' ? shard : (shard && shard.file);
          if (!file) throw new Error('Invalid JD shard');
          const r = await fetch('./data/' + file, { cache: 'force-cache' });
          if (!r || !r.ok || typeof r.json !== 'function') throw new Error('HTTP ' + (r && r.status));
          return r.json();
        }));
        const ids = [];
        const docs = [];
        for (let i = 0; i < shardPayloads.length; i++) {
          const part = shardPayloads[i];
          if (!part || !Array.isArray(part.ids) || !Array.isArray(part.docs) || part.ids.length !== part.docs.length) {
            throw new Error('Invalid JD shard payload');
          }
          for (let k = 0; k < part.ids.length; k++) {
            ids.push(part.ids[k]);
            docs.push(part.docs[k]);
          }
        }
        payload = { v: manifest.v, vocab: manifest.vocab, ids, docs };
      }
      const built = buildJdRuntimeIndex(payload);
      if (!built.count) throw new Error('Empty JD index');
      JD_INDEX = built;
      return built;
    })
    .catch((err) => {
      jdLoadPromise = null;
      JD_INDEX = null;
      throw err;
    });
  return jdLoadPromise;
}

function requestJdIndex() {
  return loadJdIndex().then(() => {
    if (!jdSearchEnabled) return;
    jdLoadError = '';
    updateJdStatus();
    renderWithViewTransition(true);
  }).catch(() => {
    if (!jdSearchEnabled) return;
    jdSearchEnabled = false;
    jdLoadError = 'Couldn’t load full descriptions. Check your connection, then try again.';
    updateJdStatus();
    render(true);
  });
}

function setJdSearchEnabled(on) {
  jdSearchEnabled = Boolean(on);
  jdLoadError = '';
  updateJdStatus();
  if (jdSearchEnabled && !JD_INDEX) requestJdIndex();
  render(true);
}

async function boot() {
  initSavedUi();
  const cached = readJobsCache();
  if (cached) {
    applyData(cached);
  } else {
    $('#list').setAttribute('aria-busy', 'true');
  }
  await COMPANY_LOGOS_READY;
  if (cached) applyData(cached); // re-render once the logo map has landed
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
    clearSearchIndex();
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
    jdSearchEnabled = false;
    jdLoadError = '';
    updateJdStatus();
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

function visible(opts) {
  const q = $('#q').value.trim();
  const company = $('#fcompany').value;
  const loc = $('#floc').value;
  const showAllExpired = new URLSearchParams(location.search).has('show-all');
  const saved = savedOnly ? savedSet() : null;
  const skipQuery = Boolean(opts && opts.skipQuery);

  let out = JOBS.filter((j) => {
    // Expired roles AND dead apply links are hidden from the default board (a role
    // you cannot apply to is noise); ?show-all reveals them, still flagged with the
    // dead-link badge, and the detail overlay keeps the badge for transparency.
    if (!showAllExpired && (isExpired(j) || isDeadLink(j))) return false;
    // Board view: AI Agent Roles (default) shows agent/MCP/evals/AI-infra roles;
    // All Engineering Jobs reveals the full engineering catalog. Reversible.
    if (boardView === 'agent' && !(opts && opts.skipView) && !ajIsAgentRole(j)) return false;
    if (saved && !saved.has(j.id)) return false;
    if (activeMode && j.workMode !== activeMode) return false;
    if (activeSen && j.seniority !== activeSen) return false;
    if (company && j.company !== company) return false;
    if (loc && !canonLocationParts(j.location).includes(loc)) return false;
    const salTier = +($('#fsalary').value || 0);
    if (salTier) {
      const mn = salaryMinK(j.salary);
      if (mn === null) { if (!$('#finclunsal').checked) return false; }
      else if (mn < salTier) return false;
    }
    return true;
  });

  JD_LAST_MATCH_IDS = new Set();
  if (skipQuery) return out;

  const sort = +$('#sort').value;
  const normQ = normalizeSearchText(q);
  if (normQ) {
    const jdActive = Boolean(jdSearchEnabled && JD_INDEX && JD_INDEX.docs && JD_INDEX.docs.size);
    const compiled = compileSearchQuery(normQ, SEARCH_EXACT_TOKENS, SEARCH_VOCAB_BY_LEN, SEARCH_POSTINGS);
    const candSet = compiled ? compiled.candidateSet : null;
    const jdCompiled = jdActive
      ? compileSearchQuery(normQ, JD_INDEX.exactTokens, JD_INDEX.vocabByLen, JD_INDEX.postings)
      : null;
    const jdCandSet = jdCompiled ? jdCompiled.candidateSet : null;
    const stdHasNoCandidates = Boolean(candSet && candSet.size === 0);
    const jdHasNoCandidates = Boolean(jdCandSet && jdCandSet.size === 0);
    if ((!jdActive || !jdCompiled || jdHasNoCandidates) && stdHasNoCandidates) return [];
    const scored = [];
    for (let i = 0; i < out.length; i++) {
      const j = out[i];
      const stdPossible = !candSet || candSet.has(j);
      let stdScore = 0;
      if (stdPossible && !stdHasNoCandidates) {
        const entry = SEARCH_INDEX.get(j) || buildSearchEntry(j);
        stdScore = scoreCompiledQuery(entry, compiled);
      }
      let jdScore = 0;
      if (jdActive && jdCompiled && !jdHasNoCandidates && (!jdCandSet || jdCandSet.has(j.id))) {
        const doc = JD_INDEX.docs.get(j.id);
        if (doc) {
          jdScore = scoreCompiledQuery({ fields: [{ idx: doc.field, weight: JD_FIELD_WEIGHT }] }, jdCompiled);
        }
      }
      const score = stdScore + jdScore;
      if (score > 0) {
        const jdOnly = jdScore > 0 && stdScore === 0;
        if (jdOnly) JD_LAST_MATCH_IDS.add(j.id);
        scored.push({
          job: j,
          score,
          jdOnly: Number(jdOnly),
          dead: Number(j.status === 'closed' || isDeadLink(j)),
          feat: Number(Boolean(j.featured))
        });
      }
    }
    scored.sort((a, b) => {
      if (a.dead !== b.dead) return a.dead - b.dead;
      if (b.score !== a.score) return b.score - a.score;
      if (a.jdOnly !== b.jdOnly) return a.jdOnly - b.jdOnly;
      if (b.feat !== a.feat) return b.feat - a.feat;
      if (sort === 1) return (money(b.job.salary) || 0) - (money(a.job.salary) || 0);
      if (sort === 2) return a.job.company.localeCompare(b.job.company);
      return 0;
    });
    return scored.map((x) => x.job);
  }

  out = [...out];
  if (sort === 1) out.sort((a, b) => (money(b.salary) || 0) - (money(a.salary) || 0));
  if (sort === 2) out.sort((a, b) => a.company.localeCompare(b.company));
  out.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
  if (sort === 0) out.sort((a, b) => ajRoleTier(a) - ajRoleTier(b)); // hand-verified seed first, then agent/MCP/evals/AI-infra, then the rest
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
  const jdOnly = JD_LAST_MATCH_IDS.has(j.id);
  return `
  <article class="featured-card${dead ? ' is-dead-link' : ''}" data-featured="true"${dead ? ' data-link-dead="true"' : ''} aria-label="${esc(j.title)} at ${esc(j.company)}${j.featured ? ' (Featured)' : ''}${jdOnly ? ' (matched in job description)' : ''}">
    <span class="border-trail aj:pointer-events-none aj:absolute aj:rounded-[inherit]" aria-hidden="true"></span>
    <div class="ledger-company-line">
      ${companyFaviconHtml(j.company)}
      <button type="button" class="co-filter-btn" data-filter-company="${esc(j.company)}" aria-label="Filter by ${esc(j.company)}" title="Filter by ${esc(j.company)}" translate="no">${esc(formatBrandNbsp(j.company))}</button>
      <span class="featured-badge">${svgIcon('star', 16)}<span>Featured</span></span>
      <span class="ledger-source"><span translate="no">${esc(j.sourceName || 'ATS')}</span> · ${esc(ageWords(j.verifiedAt) || dateLabel)}</span>
      ${jdOnly ? '<span class="jd-match-badge" title="Matched in the full job description">Description match</span>' : ''}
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

// Real company brand marks, generated from the live board by
// scripts/gen-logos.mjs and served locally from /data/company-logos.json.
// Letter tiles are the fallback when a company has no verified mark or the
// image fails to load (capture-phase listener + sweep below).
let COMPANY_LOGOS = {};
const COMPANY_LOGOS_READY = fetch('./data/company-logos.json', { cache: 'force-cache' })
  .then((r) => (r.ok ? r.json() : {}))
  .then((m) => { COMPANY_LOGOS = m && typeof m === 'object' ? m : {}; })
  .catch(() => {});
function companyLogoFor(name) {
  const e = COMPANY_LOGOS[companyFaviconSlug(name)];
  return e && e.src ? e : null;
}
function coTileInner(name) {
  const initials = esc(coInitials(name));
  const logo = companyLogoFor(name);
  if (!logo) return initials;
  return `<img class="co-logo" src="${esc(logo.src)}" width="44" height="44" alt="" loading="lazy" decoding="async"><span class="co-tile-fallback">${initials}</span>`;
}
function coHue(name) {
  let h = 0;
  for (const c of String(name || '')) h = (h * 31 + c.codePointAt(0)) % 997;
  return h % 12;
}
function coInitials(name) {
  return String(name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}
function coTile(j) {
  const logo = companyLogoFor(j.company);
  const cls = (logo ? 'co-tile has-logo' : 'co-tile') + (logo && logo.bg === 'dark' ? ' co-tile-dark' : '');
  return `<span class="${cls} ct${coHue(j.company)}" aria-hidden="true">${coTileInner(j.company)}</span>`;
}
// Must match companySlug() in lib/companies.mjs; a test keeps the two in sync.
function companyFaviconSlug(name) {
  return String(name || '').toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
// 16px company favicon beside the company name (64px cached PNG for 2x).
// The small letter tile underneath shows if the image fails (see the
// capture-phase error listener below), so there is always a fallback avatar.
function companyFaviconHtml(name) {
  const slug = companyFaviconSlug(name);
  if (!slug) return '';
  return `<span class="co-fav" data-co-fav aria-hidden="true"><img class="co-fav-img" src="/favicons/${slug}.png" width="16" height="16" alt="" loading="lazy" decoding="async"><span class="co-tile co-tile-sm ct${coHue(name)}">${esc(coInitials(name))}</span></span>`;
}
function markFaviconFallback(img) {
  const wrap = img && img.parentNode;
  if (wrap && wrap.classList && wrap.classList.contains('co-fav')) wrap.classList.add('is-fallback');
}
function markLogoFallback(img) {
  const tile = img && img.closest && img.closest('.co-tile, .sheet-logo');
  if (tile) tile.classList.add('is-fallback');
}
document.addEventListener('error', (e) => {
  const t = e.target;
  if (!t || !t.classList) return;
  if (t.classList.contains('co-fav-img')) markFaviconFallback(t);
  if (t.classList.contains('co-logo')) markLogoFallback(t);
}, true);
// Images that failed before this script ran (e.g. above-the-fold SSR cards).
function sweepFaviconFallbacks() {
  $$('.co-fav-img').forEach((img) => {
    if (img.complete && img.naturalWidth === 0) markFaviconFallback(img);
  });
  $$('.co-logo').forEach((img) => {
    if (img.complete && img.naturalWidth === 0) markLogoFallback(img);
  });
}

function ageWords(iso) {
  const t = Date.parse(String(iso || '').slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(t)) return '';
  const d = Math.floor((Date.now() - t) / 86400000);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d <= 6) return d + ' days ago';
  return '';
}

function ledgerRow(j, i) {
  const applyHref = safeUrl(j.applyUrl || j.sourceUrl);
  const jobHref = `#/job/${encodeURIComponent(j.id)}`;
  const senLabel = formatSenLabel(j.seniority);
  const dateLabel = formatDateLabel(j.verifiedAt || '');
  const dead = isDeadLink(j);
  const linkBadge = linkStatusBadgeHtml(j);
  const jdOnly = JD_LAST_MATCH_IDS.has(j.id);
  return `
  <article class="ledger-row${dead ? ' is-dead-link' : ''}"${dead ? ' data-link-dead="true"' : ''} style="--i:${i}" aria-label="${esc(j.title)} at ${esc(j.company)}${jdOnly ? ' (matched in job description)' : ''}">
    <div class="ledger-main">
      ${coTile(j)}
      <div class="ledger-company-line">
        ${companyFaviconHtml(j.company)}
        <button type="button" class="co-filter-btn" data-filter-company="${esc(j.company)}" aria-label="Filter by ${esc(j.company)}" title="Filter by ${esc(j.company)}" translate="no">${esc(formatBrandNbsp(j.company))}</button>
        <span class="ledger-source"><span translate="no">${esc(j.sourceName || 'ATS')}</span> · ${esc(ageWords(j.verifiedAt) || dateLabel)}</span>
        ${ajIsHandVerified(j) ? '<span class="hv-badge" title="Hand-checked one by one on the company careers page when it was added">Hand-verified</span>' : ''}
        ${jdOnly ? '<span class="jd-match-badge" title="Matched in the full job description">Description match</span>' : ''}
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

/* Zero-result search mining: one beacon per unique miss per session. Only the
   query text is sent, no IP, no identity; feeds the weekly top-miss review. */
function logSearchMiss() {
  try {
    var q = ($('#q') && $('#q').value || '').trim();
    if (!q || typeof navigator === 'undefined' || !navigator.sendBeacon) return;
    var key = 'aj-search-miss:' + q.toLowerCase();
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    navigator.sendBeacon('/api/search-miss', new Blob([JSON.stringify({ query: q })], { type: 'application/json' }));
  } catch (_) {}
}

function render(syncUrl = true) {
  const qVal = $('#q').value;
  $('#q-clear').classList.toggle('visible', qVal.length > 0);
  if ($('#q-box')) $('#q-box').classList.toggle('has-value', qVal.length > 0);
  const active = hasActiveFilters();
  $('#clear').disabled = !active;
  const saveSearchBtn = $('#save-search-btn');
  if (saveSearchBtn) saveSearchBtn.disabled = !active;
  if (!active) closeSaveSearchPanel(false);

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
    logSearchMiss();
    $('#list').innerHTML = renderEmptyState(false);
    const emptyBtn = $('#empty-reset');
    if (emptyBtn) emptyBtn.addEventListener('click', () => {
      resetFilters(true);
      const qEl = $('#q');
      if (qEl && !qEl.disabled) qEl.focus();
    });
    const dymBtn = $('#did-you-mean-btn');
    if (dymBtn) {
      dymBtn.addEventListener('click', () => {
        $('#q').value = dymBtn.dataset.suggestQuery || '';
        render(true);
        $('#q').focus();
      });
    }
  } else {
    $('#list').innerHTML = standard.map((j, i) => ledgerRow(j, i)).join('');
  }

  updateCountDisplay(out.length, JOBS.length);
  refreshSavedUi();
  kbReset();
  sweepFaviconFallbacks();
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
  jdSearchEnabled = false; // boardView is a view, not a filter: Reset keeps the chosen view
  jdLoadError = '';
  updateJdStatus();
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
      <span class="sheet-logo${companyLogoFor(j.company) ? ' has-logo' : ''}" aria-hidden="true" translate="no">${coTileInner(j.company)}</span>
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

  if (PAID_OK && !paidToastShown && $('#toast-stack')) {
    paidToastShown = true;
    URL_PARAMS.delete('payment_id');
    URL_PARAMS.delete('payment_status');
    URL_PARAMS.delete('status');
    URL_PARAMS.delete('signature');
    const rest = URL_PARAMS.toString();
    history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    showToast({
      message: 'Payment received' + (PAID_REF ? ' (ref ' + PAID_REF + ')' : '')
        + ' — fill in the role details below and the Featured listing goes live within 24 hours',
      duration: 10000
    });
  }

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

/* Keyboard-first result navigation.
   "/" jumps to search from anywhere (document keydown below). ArrowDown /
   ArrowUp walk the visible result cards in board order, and Enter opens the
   highlighted role. Highlighting never steals focus from the search box, so
   typing continues normally; typing in any other control is never hijacked. */
let kbActiveIndex = -1;

function kbResultCards() {
  return $$('#featured-list article, #list article.ledger-row').filter((el) => !el.hidden && !el.closest('[hidden]'));
}

function kbStatusEl() {
  let el = $('#kb-status');
  if (!el) {
    el = document.createElement('span');
    el.id = 'kb-status';
    el.className = 'sr-only';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.setAttribute('aria-atomic', 'true');
    const board = $('#jobs-board') || document.body;
    board.appendChild(el);
  }
  return el;
}

function kbClearHighlight() {
  $$('#featured-list .is-kb-active, #list .is-kb-active').forEach((el) => {
    el.classList.remove('is-kb-active');
    el.removeAttribute('data-kb-active');
  });
}

function kbReset() {
  kbClearHighlight();
  kbActiveIndex = -1;
  const status = $('#kb-status');
  if (status) status.textContent = '';
}

function kbSetActive(index, opts) {
  const focusLink = Boolean(opts && opts.focusLink);
  const cards = kbResultCards();
  if (!cards.length) { kbReset(); return null; }
  const clamped = Math.max(0, Math.min(index, cards.length - 1));
  kbClearHighlight();
  kbActiveIndex = clamped;
  const card = cards[clamped];
  card.classList.add('is-kb-active');
  card.setAttribute('data-kb-active', 'true');
  if (typeof card.scrollIntoView === 'function') card.scrollIntoView({ block: 'nearest' });
  const link = card.querySelector('.job-link');
  const title = link ? link.textContent.replace(/\s+/g, ' ').trim() : '';
  const companyEl = card.querySelector('.co-filter-btn, .co-name');
  const company = companyEl ? companyEl.textContent.replace(/\s+/g, ' ').trim() : '';
  kbStatusEl().textContent = 'Result ' + (clamped + 1) + ' of ' + cards.length + ': ' + title
    + (company ? ' at ' + company : '') + '. Press Enter to open.';
  if (focusLink && link && typeof link.focus === 'function') link.focus();
  return { card, link, index: clamped, count: cards.length };
}

function kbStep(delta) {
  const cards = kbResultCards();
  if (!cards.length) return null;
  const current = kbActiveIndex;
  const next = current < 0
    ? (delta > 0 ? 0 : cards.length - 1)
    : Math.max(0, Math.min(current + delta, cards.length - 1));
  if (next === current && current >= 0) return { card: cards[current], link: cards[current].querySelector('.job-link'), index: current, count: cards.length };
  return kbSetActive(next);
}

function kbOpenActive() {
  const cards = kbResultCards();
  const card = kbActiveIndex >= 0 ? cards[kbActiveIndex] : null;
  if (!card) return false;
  const link = card.querySelector('.job-link') || card.querySelector('a[href]');
  if (!link) return false;
  link.click();
  return true;
}

$('#q').addEventListener('input', () => render(true));
$('#q').addEventListener('keydown', (e) => {
  if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    if ($('#view-list').hidden) return;
    const moved = kbStep(e.key === 'ArrowDown' ? 1 : -1);
    if (moved) e.preventDefault();
    return;
  }
  if (e.key !== 'Enter') return;
  e.preventDefault();
  if (kbOpenActive()) return;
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
{
  const viewPillsEl = document.querySelector('#view-pills');
  if (viewPillsEl) viewPillsEl.addEventListener('click', (e) => {
    const b = e.target && e.target.closest('[data-view]');
    if (!b) return;
    const v = b.dataset.view === 'all' ? 'all' : 'agent';
    if (v === boardView) return;
    boardView = v;
    syncSegGroup('#view-pills', 'view', boardView);
    render(true);
  });
}
['fcompany', 'floc', 'sort', 'fsalary'].forEach((id) => $('#' + id).addEventListener('change', () => renderWithViewTransition(true)));
$('#finclunsal').addEventListener('change', () => renderWithViewTransition(true));
$('#fjd').addEventListener('change', (e) => setJdSearchEnabled(e.target.checked));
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
    // Never hijack keys while the person is typing in any field or editable region.
    const isTyping = Boolean(
      (e.target && e.target.isContentEditable)
      || (e.target && e.target.closest
        && e.target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [contenteditable="plaintext-only"]'))
    );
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
        if (qEl && !qEl.disabled && !$('#view-list').hidden) {
          e.preventDefault();
          qEl.focus();
          qEl.select();
          if (typeof qEl.scrollIntoView === 'function') qEl.scrollIntoView({ block: 'center' });
        }
        return;
      }
      // Arrow keys walk the result cards while focus is already inside one.
      const card = e.target && e.target.closest
        ? e.target.closest('#featured-list article, #list article.ledger-row')
        : null;
      if (card && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
        const cards = kbResultCards();
        const idx = cards.indexOf(card);
        if (idx >= 0) {
          const next = Math.max(0, Math.min(idx + (e.key === 'ArrowDown' ? 1 : -1), cards.length - 1));
          if (next !== idx) {
            e.preventDefault();
            kbSetActive(next, { focusLink: true });
          }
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

  const payHref = safeUrl(CONFIG.dodoPaymentLinkUrl);
  const hasPayLink = payHref !== '#';
  const payBtn = $('#dodo-pay-btn');
  const payStatus = $('#dodo-link-status');
  if (!payBtn || !payStatus) return;
  if (hasPayLink) {
    payBtn.href = payHref;
    payBtn.hidden = false;
    payStatus.textContent = 'Secure checkout by Dodo Payments — card, UPI and more';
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
if (PAID_OK) syncTierUI('featured');

/* Open the Dodo payment link with the listing details attached as metadata so
   the payment record carries what the employer paid for. */
$('#dodo-pay-btn')?.addEventListener('click', (e) => {
  const payHref = safeUrl(CONFIG.dodoPaymentLinkUrl);
  if (payHref === '#') return;
  e.preventDefault();
  const params = new URLSearchParams();
  params.set('redirect_url', location.origin + '/');
  const val = (id) => ($('#' + id) ? $('#' + id).value.trim() : '');
  if (val('p-title')) params.set('metadata_title', val('p-title'));
  if (val('p-company')) params.set('metadata_company', val('p-company'));
  if (val('p-url')) params.set('metadata_apply_url', val('p-url'));
  window.location.assign(payHref + (payHref.includes('?') ? '&' : '?') + params.toString());
});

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
  const payHref = safeUrl(CONFIG.dodoPaymentLinkUrl);
  const payLine = selectedTier === 'featured'
    ? `\nPayment link: ${payHref !== '#' ? payHref : 'Requested via email'}${PAID_REF ? `\nPayment ref: ${PAID_REF} (${PAID_STATUS || 'unknown status'})` : ''}`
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
  // Fresh dataset timestamp first: the CONFIG constant is only a pre-load fallback
  // and used to shadow the live lastVerifiedAt from data/jobs.json.
  const raw = META.lastVerifiedAt || META.updatedAt || CONFIG.lastVerifiedAt || '';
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
initSavedSearchUi();
updateJdStatus();
sweepFaviconFallbacks();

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

/* PWA: installable app + offline /saved shell. Harmless where unsupported. */
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('/sw.js').catch(function () {});
  });
}
