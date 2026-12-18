#!/usr/bin/env python3
"""Turn the Next.js static export in out/ into the deployable AgentJobs site.

`next build` writes the HTML. This script owns everything around it, so the
repo keeps exactly one copy of each asset:

  * copies the hand-tuned skin, scripts, icons and dataset into out/
  * regenerates sitemap.xml from data/jobs.json (still the single source)
  * writes _redirects and _headers (308 .html -> extensionless, CSP)
  * writes analytics.js from env vars; with no keys it is a no-op
  * removes Next's hydration runtime from the static pages

The site ships zero client-side React: every page is prerendered HTML and the
only JS is app.js (the existing interaction layer) plus the optional,
lazily-loaded analytics snippet. That is what keeps content pages at zero
hydration and the homepage script budget under 60 KB.
"""
import json
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "out")
DATA = os.path.join(ROOT, "data", "jobs.json")
SITE = "https://agent-jobs.pages.dev"

COPY = [
    "agentjobs-v2.css",
    "app.js",
    "symbiote.js",
    "telegram-app.js",
    "favicon.svg",
    "og-image.png",
    "robots.txt",
    "llms.txt",
    "data/jobs.json",
]


def write(path, text):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(text)


def copy_assets():
    for rel in COPY:
        src = os.path.join(ROOT, rel)
        dst = os.path.join(OUT, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(src, dst)
    # Self-hosted latin webfonts referenced by content/home.css.
    fonts_src = os.path.join(ROOT, "fonts")
    if os.path.isdir(fonts_src):
        fonts_dst = os.path.join(OUT, "fonts")
        os.makedirs(fonts_dst, exist_ok=True)
        for name in os.listdir(fonts_src):
            if name.endswith(".woff2"):
                shutil.copyfile(os.path.join(fonts_src, name), os.path.join(fonts_dst, name))
    # Per-job share images (scripts/generate_og_images.py) deploy as /og/<id>.png
    og_src = os.path.join(ROOT, "og")
    if os.path.isdir(og_src):
        og_dst = os.path.join(OUT, "og")
        os.makedirs(og_dst, exist_ok=True)
        for name in os.listdir(og_src):
            if name.endswith(".png"):
                shutil.copyfile(os.path.join(og_src, name), os.path.join(og_dst, name))


def build_sitemap(jobs, updated_at):
    urls = [(SITE + "/", updated_at), (SITE + "/jobs/", updated_at)]
    for page in ("privacy", "terms"):
        urls.append((SITE + "/" + page, updated_at))
    for job in jobs:
        urls.append((SITE + "/jobs/" + job["id"], job["verifiedAt"]))
    rows = "".join(
        "  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n" % (loc, lastmod)
        for loc, lastmod in urls
    )
    return (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + rows
        + "</urlset>\n"
    )


def write_redirects(jobs):
    lines = [
        "# Frozen URL map: extensionless paths are canonical, .html 308s to them.",
        "/index.html /  308",
        "/jobs/index.html /jobs/  308",
        "/jobs.html /jobs/  308",
        "/privacy.html /privacy  308",
        "/terms.html /terms  308",
        "/telegram.html /telegram  308",
    ]
    for job in jobs:
        lines.append("/jobs/%s.html /jobs/%s  308" % (job["id"], job["id"]))
    write(os.path.join(OUT, "_redirects"), "\n".join(lines) + "\n")


def write_headers():
    csp = (
        "default-src 'self'; "
        "script-src 'self' https://telegram.org "
        "https://us-assets.i.posthog.com https://browser.sentry-cdn.com; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com; "
        "img-src 'self' data:; "
        "connect-src 'self' https://us.i.posthog.com https://*.ingest.sentry.io; "
        "frame-ancestors 'none'; base-uri 'self'"
    )
    write(
        os.path.join(OUT, "_headers"),
        "/*\n"
        "  X-Content-Type-Options: nosniff\n"
        "  X-Frame-Options: DENY\n"
        "  Referrer-Policy: strict-origin-when-cross-origin\n"
        "  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()\n"
        "  Strict-Transport-Security: max-age=31536000; includeSubDomains\n"
        "  Content-Security-Policy: " + csp + "\n",
    )


def write_analytics():
    key = os.environ.get("POSTHOG_KEY") or os.environ.get("NEXT_PUBLIC_POSTHOG_KEY") or ""
    host = (
        os.environ.get("POSTHOG_HOST")
        or os.environ.get("NEXT_PUBLIC_POSTHOG_HOST")
        or "https://us.i.posthog.com"
    )
    dsn = os.environ.get("SENTRY_DSN") or os.environ.get("NEXT_PUBLIC_SENTRY_DSN") or ""
    template = r"""/* AgentJobs analytics — generated at build from env vars.
   No keys: returns immediately, makes no request, costs no first paint.
   With keys: the SDKs load after the page is idle. */
(function () {
  var CFG = { posthogKey: __PH_KEY__, posthogHost: __PH_HOST__, sentryDsn: __SENTRY_DSN__ };
  if (!CFG.posthogKey && !CFG.sentryDsn) return;
  function idle(fn) {
    if ('requestIdleCallback' in window) requestIdleCallback(fn, { timeout: 3000 });
    else setTimeout(fn, 1200);
  }
  idle(function () {
    if (CFG.posthogKey) {
      var s = document.createElement('script');
      s.async = true;
      s.src = CFG.posthogHost.replace(/\/$/, '') + '/static/array.js';
      s.onload = function () {
        if (!window.posthog) return;
        window.posthog.init(CFG.posthogKey, {
          api_host: CFG.posthogHost,
          capture_pageview: true,
          capture_pageleave: true,
          persistence: 'localStorage',
          disable_session_recording: true,
          person_profiles: 'identified_only'
        });
      };
      document.head.appendChild(s);
    }
    if (CFG.sentryDsn) {
      var t = document.createElement('script');
      t.async = true;
      t.src = 'https://browser.sentry-cdn.com/9.45.0/bundle.min.js';
      t.onload = function () {
        if (!window.Sentry) return;
        window.Sentry.init({ dsn: CFG.sentryDsn, tracesSampleRate: 0.1, sendDefaultPii: false });
      };
      document.head.appendChild(t);
    }
  });
})();
"""
    template = template.replace("__PH_KEY__", json.dumps(key))
    template = template.replace("__PH_HOST__", json.dumps(host))
    template = template.replace("__SENTRY_DSN__", json.dumps(dsn))
    write(os.path.join(OUT, "analytics.js"), template)


NEXT_SCRIPT = re.compile(
    r"[ \t]*<script[^>]*(?:src=\"/_next/|id=\"__NEXT_DATA__\")[^>]*>.*?</script>\n?",
    re.S,
)
NEXT_PRELOAD = re.compile(r"[ \t]*<link[^>]*href=\"/_next/[^\"]*\"[^>]*>\n?")
NEXT_SCRIPT_EMPTY = re.compile(
    r"[ \t]*<script[^>]*src=\"/_next/[^\"]*\"[^>]*>\s*</script>\n?"
)


DUPLICATE_CHARSET = re.compile(r'<meta charset="utf-8"/>')
DUPLICATE_VIEWPORT = re.compile(r'<meta name="viewport" content="width=device-width"/>')
SHELL_OPEN = re.compile(r'(<body class="[^"]+">)<div>')
SHELL_CLOSE = re.compile(r'</div>(<script src="/(?:app|telegram-app|analytics)\.js")')


def normalise_html(html):
    """Remove Next's build markers and the React shell wrapper.

    next/head stamps every tag it owns with data-next-head; the export is plain
    HTML, so the marker is noise. Next also injects a default charset and
    viewport next to the explicit ones from _document. The shell pages wrap
    their preserved markup in a React <div>; that div is not part of the
    original page, so it is unwrapped here.
    """
    html = html.replace("<!DOCTYPE html>", "<!doctype html>", 1)
    html = html.replace(' data-next-head=""', "")
    html = html.replace('charSet="utf-8"', 'charset="utf-8"')
    html = DUPLICATE_CHARSET.sub("", html, count=1)
    html = DUPLICATE_VIEWPORT.sub("", html, count=1)
    # Next's app wrapper and the React shell wrapper are not part of the page.
    html = html.replace('<div id="__next">', "", 1)
    if SHELL_OPEN.search(html):
        html = SHELL_OPEN.sub(r"\1", html, count=1)
        html = SHELL_CLOSE.sub(r"\1", html, count=1)
    html = html.replace("</div></body>", "</body>", 1)
    # app.js is deferred: it waits for the document, so the hero h1 paints
    # without waiting on a 56 KB blocking script (the old code stripped defer).
    html = html.replace('<script src="/app.js" defer=""></script>', '<script src="/app.js" defer></script>')
    html = html.replace(
        '<script src="/telegram-app.js" defer=""></script>',
        '<script src="/telegram-app.js" defer></script>',
    )
    return html


def strip_hydration():
    count = 0
    for dirpath, _dirs, files in os.walk(OUT):
        for name in files:
            if not name.endswith(".html"):
                continue
            path = os.path.join(dirpath, name)
            with open(path, encoding="utf-8") as fh:
                html = fh.read()
            before = html
            html = NEXT_SCRIPT.sub("", html)
            html = NEXT_SCRIPT_EMPTY.sub("", html)
            html = NEXT_PRELOAD.sub("", html)
            html = normalise_html(html)
            if html != before:
                count += 1
                with open(path, "w", encoding="utf-8") as fh:
                    fh.write(html)
    return count


def relocate_jobs_index():
    """`/jobs/` is a directory URL in the frozen map; Next's flat export writes
    jobs.html. Move it so both /jobs and /jobs/ resolve to the listing."""
    flat = os.path.join(OUT, "jobs.html")
    if os.path.isfile(flat):
        dst = os.path.join(OUT, "jobs", "index.html")
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.move(flat, dst)


def drop_next_runtime():
    """Nothing references /_next after hydration is stripped; don't upload it."""
    runtime = os.path.join(OUT, "_next")
    if os.path.isdir(runtime):
        shutil.rmtree(runtime)


def main():
    if not os.path.isdir(OUT):
        sys.exit("out/ missing — run `next build` first (or `npm run build`)")
    with open(DATA, encoding="utf-8") as fh:
        data = json.load(fh)
    jobs = data["jobs"]
    copy_assets()
    write(os.path.join(OUT, "sitemap.xml"), build_sitemap(jobs, data.get("updatedAt", "")))
    write_redirects(jobs)
    write_headers()
    write_analytics()
    relocate_jobs_index()
    stripped = strip_hydration()
    drop_next_runtime()
    print(
        "Assembled out/: %d job pages, sitemap, redirects, headers, analytics; "
        "removed Next hydration scripts from %d HTML files" % (len(jobs), stripped)
    )


if __name__ == "__main__":
    main()
