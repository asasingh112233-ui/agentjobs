import Script from 'next/script';

// PostHog + Sentry wiring: no-ops until the keys are set at build time, so the
// shipped site carries zero third-party requests until we enable them.
export default function Analytics() {
  const posthog = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const sentry = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!posthog && !sentry) return null;
  const init = [
    posthog ? 'posthog.init("' + posthog + '", { api_host: "https://us.i.posthog.com", autocapture: false, capture_pageview: true })' : '',
    sentry ? 'Sentry.init({ dsn: "' + sentry + '", tracesSampleRate: 0.1 })' : '',
  ].filter(Boolean).join(';');
  const srcs = [
    posthog ? 'https://us.i.posthog.com/array.js' : null,
    sentry ? 'https://browser.sentry-cdn.com/8.0.0/bundle.tracing.min.js' : null,
  ].filter(Boolean);
  return (
    <>
      {srcs.map((s) => <Script key={s} src={s} strategy="afterInteractive" />)}
      <Script id="analytics-init" strategy="afterInteractive">{init}</Script>
    </>
  );
}
