#!/usr/bin/env node
/**
 * Apply-link health monitor for AgentJobs.
 *
 * Reads data/jobs.json, sends a GET request (browser-like UA, 10s timeout) to
 * each unique applyUrl, and writes data/link_status.json mapping:
 *   url -> { status, checked_at }
 *
 * Zero external dependencies (uses Node 22 built-in fetch).
 *
 * Usage:
 *   node scripts/check_apply_links.mjs
 *   node scripts/check_apply_links.mjs --concurrency 12 --timeout 10000
 *   node scripts/check_apply_links.mjs --input data/jobs.json --output data/link_status.json
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import dns from 'node:dns/promises';
import net from 'node:net';

export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 AgentJobsLinkCheck/1.0';
export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_CONCURRENCY = 12;

// ---------------------------------------------------------------------------
// SSRF guard (audit M-2): the nightly checker fetches URLs that come from a
// public, employer-controlled dataset. Before every hop, require http(s),
// reject embedded credentials, resolve the host, and refuse any private,
// loopback, link-local or otherwise non-routable address. Unknown address
// formats fail closed.
// ---------------------------------------------------------------------------
const BLOCKED_V4_RANGES = [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
];

function v4ToInt(ip) {
  const parts = String(ip).split('.');
  if (parts.length !== 4) return null;
  let n = 0;
  for (const p of parts) {
    const v = Number(p);
    if (!Number.isInteger(v) || v < 0 || v > 255) return null;
    n = n * 256 + v;
  }
  return n >>> 0;
}

export function isPrivateIp(address) {
  const s = String(address || '');
  if (net.isIPv4(s)) {
    const n = v4ToInt(s);
    if (n === null) return true;
    return BLOCKED_V4_RANGES.some(([base, bits]) => {
      const b = v4ToInt(String(base));
      if (b === null) return true;
      const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
      return ((n & mask) >>> 0) === ((b & mask) >>> 0);
    });
  }
  if (net.isIPv6(s)) {
    let addr = s.toLowerCase();
    if (addr.includes('%')) addr = addr.split('%')[0];
    const mapped = addr.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
    if (mapped) return isPrivateIp(mapped[1]);
    let groups;
    if (addr.includes('::')) {
      const [l, r = ''] = addr.split('::');
      const lGroups = l ? l.split(':') : [];
      const rGroups = r ? r.split(':') : [];
      const fill = 8 - lGroups.length - rGroups.length;
      if (fill < 0) return true;
      groups = [...lGroups, ...Array(fill).fill('0'), ...rGroups];
    } else {
      groups = addr.split(':');
    }
    const g = groups.map((x) => parseInt(x || '0', 16));
    if (g.length !== 8 || g.some((x) => !Number.isFinite(x))) return true;
    const [a, b, c, d, e, f, gg, h] = g;
    if (a === 0 && b === 0 && c === 0 && d === 0 && e === 0 && f === 0 && gg === 0 && h === 1) return true; // ::1
    if (a === 0 && b === 0 && c === 0 && d === 0 && e === 0 && f === 0 && gg === 0 && h === 0) return true; // ::
    if ((a & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
    if ((a & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
    if (a === 0x2001 && b === 0x0db8) return true; // documentation range
    return false;
  }
  return true;
}

export async function gateUrl(url, { lookupImpl = dns.lookup } = {}) {
  let parsed;
  try {
    parsed = new URL(String(url || '').trim());
  } catch {
    return { ok: false, reason: 'error:malformed_url' };
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'error:disallowed_scheme' };
  }
  if (parsed.username || parsed.password) return { ok: false, reason: 'error:disallowed_scheme' };
  let addresses;
  try {
    addresses = await lookupImpl(parsed.hostname, { all: true, verbatim: true });
  } catch {
    return { ok: false, reason: 'error:dns' };
  }
  if (!Array.isArray(addresses) || addresses.length === 0) return { ok: false, reason: 'error:dns' };
  if (addresses.some((a) => isPrivateIp(a.address))) return { ok: false, reason: 'error:ssrf_blocked' };
  return { ok: true };
}

/**
 * Classify an apply-link check status.
 * Keep in sync with classifyLinkStatus() in public/app.js.
 *
 * - 'dead': 404, 410, any 5xx, or timeout
 * - 'ok': 2xx / 3xx
 * - 'unknown': bot walls / auth / rate limits (401/403/429), other 4xx, or non-timeout errors
 */
export function classifyLinkStatus(status) {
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

export function isDeadLinkStatus(status) {
  return classifyLinkStatus(status) === 'dead';
}

export async function checkUrl(url, options = {}) {
  const {
    timeoutMs = DEFAULT_TIMEOUT_MS,
    fetchImpl = fetch,
    userAgent = DEFAULT_USER_AGENT,
    strict = false,
    redirects = 5,
    lookupImpl,
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    const err = new Error(`Timed out after ${timeoutMs}ms`);
    err.name = 'TimeoutError';
    controller.abort(err);
  }, timeoutMs);

  try {
    if (strict) {
      // Validated redirect chain: every hop is scheme-checked, credential-free
      // and resolved to public addresses before the request leaves.
      let current = String(url || '').trim();
      for (let hop = 0; hop <= redirects; hop++) {
        const gate = await gateUrl(current, lookupImpl ? { lookupImpl } : {});
        if (!gate.ok) return gate.reason;
        const res = await fetchImpl(current, {
          method: 'GET',
          redirect: 'manual',
          signal: controller.signal,
          headers: {
            'User-Agent': userAgent,
            'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
          },
        });
        if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
          let next;
          try {
            next = new URL(res.headers.get('location'), current).href;
          } catch {
            return 'error:bad_redirect';
          }
          try {
            await res.body?.cancel?.();
          } catch {}
          current = next;
          continue;
        }
        try {
          await res.body?.cancel?.();
        } catch {}
        return res.status;
      }
      return 'error:too_many_redirects';
    }
    const res = await fetchImpl(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': userAgent,
        'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
      },
    });
    // Cancel the response body so we don't download full pages for 2,900+ URLs.
    try {
      await res.body?.cancel?.();
    } catch {
      // Ignore body cancellation errors once headers/status are received.
    }
    return res.status;
  } catch (err) {
    const reason = controller.signal.aborted ? controller.signal.reason : null;
    const errName = (reason && reason.name) || (err && err.name) || '';
    const errCode = (err && err.cause && err.cause.code) || (err && err.code) || '';
    if (
      controller.signal.aborted ||
      errName === 'TimeoutError' ||
      errName === 'AbortError' ||
      errCode === 'ETIMEDOUT' ||
      errCode === 'UND_ERR_HEADERS_TIMEOUT' ||
      errCode === 'UND_ERR_BODY_TIMEOUT' ||
      errCode === 'UND_ERR_CONNECT_TIMEOUT'
    ) {
      return 'timeout';
    }
    return errCode ? `error:${errCode}` : 'error';
  } finally {
    clearTimeout(timer);
  }
}

export async function checkApplyLinks(urls, options = {}) {
  const {
    concurrency = DEFAULT_CONCURRENCY,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    fetchImpl = fetch,
    userAgent = DEFAULT_USER_AGENT,
    now = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    onProgress,
    strict = false,
    maxUrls = 0,
    lookupImpl,
  } = options;

  let uniqueUrls = [...new Set(urls.map((u) => String(u || '').trim()).filter(Boolean))];
  if (maxUrls > 0 && uniqueUrls.length > maxUrls) uniqueUrls = uniqueUrls.slice(0, maxUrls);
  const workerCount = Math.max(1, Math.min(concurrency, uniqueUrls.length || 1));
  const results = new Map();
  let nextIdx = 0;
  let completed = 0;

  async function worker() {
    while (nextIdx < uniqueUrls.length) {
      const idx = nextIdx++;
      const url = uniqueUrls[idx];
      const status = await checkUrl(url, { timeoutMs, fetchImpl, userAgent, strict, lookupImpl });
      const checkedAt = now();
      results.set(url, { status, checked_at: checkedAt });
      completed += 1;
      if (onProgress) onProgress({ completed, total: uniqueUrls.length, url, status });
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  const sorted = {};
  for (const url of [...results.keys()].sort()) {
    sorted[url] = results.get(url);
  }
  return sorted;
}

function parseArgs(argv) {
  const opts = {
    input: 'data/jobs.json',
    output: 'data/link_status.json',
    concurrency: DEFAULT_CONCURRENCY,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    limit: null,
    strict: true,
    maxUrls: 5000,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--input' && argv[i + 1]) opts.input = argv[++i];
    else if (arg === '--output' && argv[i + 1]) opts.output = argv[++i];
    else if (arg === '--concurrency' && argv[i + 1]) opts.concurrency = Number(argv[++i]);
    else if (arg === '--timeout' && argv[i + 1]) opts.timeoutMs = Number(argv[++i]);
    else if (arg === '--limit' && argv[i + 1]) opts.limit = Number(argv[++i]);
    else if (arg === '--no-strict') opts.strict = false;
    else if (arg === '--max-urls' && argv[i + 1]) opts.maxUrls = Number(argv[++i]);
    else throw new Error(`Unknown or incomplete argument: ${arg}`);
  }
  if (!Number.isFinite(opts.concurrency) || opts.concurrency < 1) {
    throw new Error('--concurrency must be a positive number');
  }
  if (!Number.isFinite(opts.timeoutMs) || opts.timeoutMs < 1) {
    throw new Error('--timeout must be a positive number (ms)');
  }
  if (opts.limit !== null && (!Number.isFinite(opts.limit) || opts.limit < 1)) {
    throw new Error('--limit must be a positive number');
  }
  return opts;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const raw = JSON.parse(await readFile(opts.input, 'utf8'));
  const jobs = Array.isArray(raw) ? raw : (raw.jobs || []);
  let urls = jobs.map((j) => j && j.applyUrl).filter(Boolean);
  if (opts.limit !== null) urls = urls.slice(0, opts.limit);

  const uniqueCount = new Set(urls).size;
  console.log(`Checking ${uniqueCount} unique apply URL(s) from ${opts.input} (concurrency=${opts.concurrency}, timeout=${opts.timeoutMs}ms, strict=${opts.strict})...`);
  if (opts.maxUrls > 0 && uniqueCount > opts.maxUrls) {
    console.warn(`WARNING: dataset has ${uniqueCount} unique apply URLs; capping at ${opts.maxUrls} (--max-urls).`);
  }

  const statusMap = await checkApplyLinks(urls, {
    concurrency: opts.concurrency,
    timeoutMs: opts.timeoutMs,
    strict: opts.strict,
    maxUrls: opts.maxUrls,
    onProgress: ({ completed, total }) => {
      if (completed === total || completed % 250 === 0) {
        console.log(`Progress: ${completed}/${total}`);
      }
    },
  });

  await mkdir(dirname(resolve(opts.output)), { recursive: true });
  await writeFile(opts.output, JSON.stringify(statusMap, null, 2) + '\n', 'utf8');

  let okCount = 0;
  let deadCount = 0;
  let unknownCount = 0;
  const deadSamples = [];
  for (const [url, entry] of Object.entries(statusMap)) {
    const kind = classifyLinkStatus(entry.status);
    if (kind === 'ok') okCount += 1;
    else if (kind === 'dead') {
      deadCount += 1;
      if (deadSamples.length < 25) deadSamples.push(`  DEAD [${entry.status}] ${url}`);
    } else {
      unknownCount += 1;
    }
  }

  console.log(`Wrote ${opts.output}: ${okCount} ok, ${deadCount} dead, ${unknownCount} unknown`);
  if (deadSamples.length > 0) {
    console.log(deadSamples.join('\n'));
    if (deadCount > deadSamples.length) {
      console.log(`  ... and ${deadCount - deadSamples.length} more dead link(s)`);
    }
  }
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
