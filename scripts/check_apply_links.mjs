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

export const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 AgentJobsLinkCheck/1.0';
export const DEFAULT_TIMEOUT_MS = 10_000;
export const DEFAULT_CONCURRENCY = 12;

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
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => {
    const err = new Error(`Timed out after ${timeoutMs}ms`);
    err.name = 'TimeoutError';
    controller.abort(err);
  }, timeoutMs);

  try {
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
  } = options;

  const uniqueUrls = [...new Set(urls.map((u) => String(u || '').trim()).filter(Boolean))];
  const workerCount = Math.max(1, Math.min(concurrency, uniqueUrls.length || 1));
  const results = new Map();
  let nextIdx = 0;
  let completed = 0;

  async function worker() {
    while (nextIdx < uniqueUrls.length) {
      const idx = nextIdx++;
      const url = uniqueUrls[idx];
      const status = await checkUrl(url, { timeoutMs, fetchImpl, userAgent });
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
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--input' && argv[i + 1]) opts.input = argv[++i];
    else if (arg === '--output' && argv[i + 1]) opts.output = argv[++i];
    else if (arg === '--concurrency' && argv[i + 1]) opts.concurrency = Number(argv[++i]);
    else if (arg === '--timeout' && argv[i + 1]) opts.timeoutMs = Number(argv[++i]);
    else if (arg === '--limit' && argv[i + 1]) opts.limit = Number(argv[++i]);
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

  console.log(`Checking ${new Set(urls).size} unique apply URL(s) from ${opts.input} (concurrency=${opts.concurrency}, timeout=${opts.timeoutMs}ms)...`);

  const statusMap = await checkApplyLinks(urls, {
    concurrency: opts.concurrency,
    timeoutMs: opts.timeoutMs,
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
