import { loadAnalyticsConfig } from '../lib/analytics-config.mjs';

// Analytics is driven by config/analytics.json (api_host, project_token,
// enabled). When the file is absent, enabled is false, or the token is still
// the placeholder, this renders nothing at all: no script, no meta, no
// third-party request. Sentry stays an independent env-gated optional.
export default function Analytics() {
  const cfg = loadAnalyticsConfig();
  const sentry = process.env.NEXT_PUBLIC_SENTRY_DSN;

  if (!cfg.enabled && !sentry) return null;

  const sentryInit = sentry
    ? 'if(window.Sentry&&typeof window.Sentry.init==="function"){window.Sentry.init({dsn:' + JSON.stringify(sentry) + ',tracesSampleRate:0.1});}'
    : '';

  return (
    <>
      {cfg.enabled ? (
        <>
          <meta name="aj-analytics-config" content={JSON.stringify({ api_host: cfg.api_host, project_token: cfg.project_token })} />
          <script src="/vendor/posthog-js.js" defer />
          <script src="/analytics.js" defer />
        </>
      ) : null}
      {sentry ? <script src="https://browser.sentry-cdn.com/8.0.0/bundle.tracing.min.js" defer /> : null}
      {sentryInit ? <script dangerouslySetInnerHTML={{ __html: sentryInit.replace(/</g, '\\u003c') }} /> : null}
    </>
  );
}
