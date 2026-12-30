// Analytic configuration lives in config/analytics.json so Fo can commit the
// real PostHog project token separately. Anything absent, disabled, malformed
// or still carrying the placeholder token resolves to enabled:false and the
// site renders zero analytics markup.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const TOKEN_RE = /^phc_[A-Za-z0-9_-]{8,}$/;
const PLACEHOLDER_RE = /REPLACE|PLACEHOLDER|YOUR[_-]?TOKEN/i;

export function isPlaceholderToken(token) {
  return typeof token !== 'string' || !TOKEN_RE.test(token) || PLACEHOLDER_RE.test(token);
}

export function resolveAnalyticsConfig(raw) {
  const cfg = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const token = typeof cfg.project_token === 'string' ? cfg.project_token.trim() : '';
  let apiHost = typeof cfg.api_host === 'string' ? cfg.api_host.trim() : '';
  if (apiHost.endsWith('/')) apiHost = apiHost.slice(0, -1);
  let validHost = false;
  try {
    const parsed = new URL(apiHost);
    validHost = parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    validHost = false;
  }
  const enabled = cfg.enabled === true && validHost && !isPlaceholderToken(token);
  return { enabled, api_host: apiHost, project_token: enabled ? token : '' };
}

export function loadAnalyticsConfig(root = process.cwd()) {
  const file = join(root, 'config', 'analytics.json');
  if (!existsSync(file)) return resolveAnalyticsConfig(null);
  try {
    return resolveAnalyticsConfig(JSON.parse(readFileSync(file, 'utf8')));
  } catch {
    return resolveAnalyticsConfig(null);
  }
}
