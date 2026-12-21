// PostHog + Sentry wiring: no-ops until the keys are set at build time, so the
// shipped site carries zero third-party requests until we enable them.
export default function Analytics() {
  const posthog = process.env.NEXT_PUBLIC_POSTHOG_KEY;
  const sentry = process.env.NEXT_PUBLIC_SENTRY_DSN;
  if (!posthog && !sentry) return null;

  const parts = [];
  if (posthog) {
    parts.push(
      'window.__ajApplyTracked=true;'
      + 'function __ajPhInit(){if(window.posthog&&typeof window.posthog.init==="function"){'
      + 'window.posthog.init(' + JSON.stringify(posthog) + ',{api_host:"https://us.i.posthog.com",autocapture:false,capture_pageview:true});'
      + '}}'
      + 'if(window.posthog&&typeof window.posthog.init==="function"){__ajPhInit();}'
      + 'else{document.addEventListener("DOMContentLoaded",__ajPhInit);}'
      + 'document.addEventListener("click",function(e){'
      + 'var a=e.target&&e.target.closest?e.target.closest("[data-apply-slug]"):null;'
      + 'if(!a||!window.posthog||typeof window.posthog.capture!=="function")return;'
      + 'window.posthog.capture("job_apply_clicked",{job_slug:a.getAttribute("data-apply-slug")||"",company:a.getAttribute("data-apply-company")||""});'
      + '});'
    );
  }
  if (sentry) {
    parts.push('if(window.Sentry&&typeof window.Sentry.init==="function"){window.Sentry.init({dsn:' + JSON.stringify(sentry) + ',tracesSampleRate:0.1});}');
  }
  const init = parts.join('');
  const srcs = [
    posthog ? 'https://us.i.posthog.com/array.js' : null,
    sentry ? 'https://browser.sentry-cdn.com/8.0.0/bundle.tracing.min.js' : null,
  ].filter(Boolean);

  return (
    <>
      {posthog ? <meta name="aj-posthog" content="1" /> : null}
      {srcs.map((s) => <script key={s} src={s} defer />)}
      <script dangerouslySetInnerHTML={{ __html: init.replace(/</g, '\\u003c') }} />
    </>
  );
}
