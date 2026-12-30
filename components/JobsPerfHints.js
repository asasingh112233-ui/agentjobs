import { loadAnalyticsConfig } from '../lib/analytics-config.mjs';
import { analyticsHintOrigins } from '../lib/perf-hosts.mjs';

// P5 performance hints for /jobs/, /jobs/page/[page] and job detail pages.
// - Preload the primary body webfont (IBM Plex Sans, woff2, self-hosted).
// - Preconnect / dns-prefetch only the analytics origin when analytics is
//   actually enabled in config/analytics.json (nothing is contacted while the
//   placeholder token is disabled, so no third-party hint is emitted).
// React 19 hoists these <link> tags into <head> in the static export.
export default function JobsPerfHints() {
  const origins = analyticsHintOrigins(loadAnalyticsConfig());
  return (
    <>
      <link rel="preload" href="/fonts/ibm-plex-sans.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
      {origins.flatMap((origin) => [
        <link key={origin + ':preconnect'} rel="preconnect" href={origin} crossOrigin="anonymous" />,
        <link key={origin + ':dns-prefetch'} rel="dns-prefetch" href={origin} />,
      ])}
    </>
  );
}
