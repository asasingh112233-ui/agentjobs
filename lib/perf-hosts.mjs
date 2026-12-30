// P5: only hint hosts that job pages actually connect to. Webfonts are
// self-hosted from /fonts/*, so they need a preload (and no cross-origin
// preconnect). The PostHog analytics host is only contacted when
// config/analytics.json enables analytics, so its hints are only emitted then.
export function analyticsHintOrigins(cfg) {
  if (!cfg || cfg.enabled !== true || typeof cfg.api_host !== 'string') return [];
  try {
    const url = new URL(cfg.api_host);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return [];
    return [url.origin];
  } catch {
    return [];
  }
}
