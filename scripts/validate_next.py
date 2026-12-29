#!/usr/bin/env python3
"""Validate the Next.js export in out/ against the same invariants as the
legacy static site: 50 job pages, frozen URLs, SEO tags, sitemap, zero
hydration, and the homepage JS budget.

    python3 scripts/validate_next.py
"""
import base64
import hashlib
import json
import os
import re
import time
import shutil
import subprocess
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from source_summary import ATS_SOURCES, SEED_LAST_VERIFIED, hand_verified_count

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "out")
DATA = os.path.join(ROOT, "data", "jobs.json")
SITE = "https://agent-jobs.pages.dev"
JS_BUDGET = 60 * 1024  # 60 KB uncompressed, homepage

problems = []


def fail(msg):
    problems.append(msg)


class HeadParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_head = False
        self.in_title = False
        self.title = ""
        self.tags = []  # (tag, tuple(attrs))
        self.ldjson = []

    def handle_starttag(self, tag, attrs):
        attrs = tuple(sorted((k, v or "") for k, v in attrs))
        if tag == "head":
            self.in_head = True
        if tag == "title":
            self.in_title = True
        if self.in_head and tag not in ("title",):
            self.tags.append((tag, attrs))
        if tag == "script" and ("type", "application/ld+json") in attrs:
            self._ld = True
        elif tag == "script":
            self._ld = False

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if tag == "title":
            self.in_title = False
        if tag == "script":
            self._ld = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if getattr(self, "_ld", False):
            self.ldjson.append(data)


def parse(path):
    p = HeadParser()
    with open(path, encoding="utf-8") as fh:
        p.feed(fh.read())
    return p


def has_meta(tags, key, value=None):
    for tag, attrs in tags:
        if tag != "meta":
            continue
        d = dict(attrs)
        if d.get("name") == key or d.get("property") == key:
            if value is None or d.get("content") == value:
                return True
    return False


def meta_content(tags, key):
    for tag, attrs in tags:
        if tag != "meta":
            continue
        d = dict(attrs)
        if d.get("name") == key or d.get("property") == key:
            return d.get("content")
    return None


def canonical_links(tags):
    return [dict(a).get("href") for t, a in tags if t == "link" and dict(a).get("rel") == "canonical"]


def check_png(rel):
    """The referenced share image must exist in the export and be a PNG."""
    path = os.path.join(OUT, rel.lstrip("/"))
    if not os.path.isfile(path):
        fail("share image missing from export: out/%s" % rel.lstrip("/"))
        return
    with open(path, "rb") as fh:
        if fh.read(8) != b"\x89PNG\r\n\x1a\n":
            fail("share image is not a PNG: out/%s" % rel.lstrip("/"))


def check_exact(tags, key, expected, page):
    actual = meta_content(tags, key)
    if actual != expected:
        fail("%s: %s is %r, expected %r" % (page, key, actual, expected))


def main():
    if not os.path.isdir(OUT):
        sys.exit("out/ missing — run `npm run build` first")
    with open(DATA, encoding="utf-8") as fh:
        data = json.load(fh)
    jobs = data["jobs"]
    total = len(jobs)

    # Pages exist at the frozen URLs.
    for rel in ("index.html", "jobs/index.html", "404.html", "privacy.html", "terms.html",
                "telegram.html", "sitemap.xml", "robots.txt", "llms.txt",
                "favicon.svg", "og-image.png", "agentjobs-v2.css", "app.js",
                "analytics.js", "_redirects", "_headers", "data/jobs.json"):
        if not os.path.isfile(os.path.join(OUT, rel)):
            fail("missing out/%s" % rel)

    real_job_files = {
        f for f in os.listdir(os.path.join(OUT, "jobs")) if f.endswith(".html")
    } - {"index.html"}
    expected = {j["id"] + ".html" for j in jobs}
    if real_job_files != expected:
        fail("job page set drifted: %d files vs %d data rows" % (len(real_job_files), total))

    # Sitemap: same entries as the frozen map, extensionless.
    try:
        tree = ET.parse(os.path.join(OUT, "sitemap.xml"))
        locs = [e.text for e in tree.getroot().iter("{http://www.sitemaps.org/schemas/sitemap/0.9}loc")]
        want = {SITE + "/", SITE + "/jobs/", SITE + "/privacy", SITE + "/terms"}
        want |= {SITE + "/jobs/" + j["id"] for j in jobs}
        if set(locs) != want:
            fail("sitemap entries differ: %d vs %d" % (len(set(locs)), len(want)))
        if any(".html" in loc for loc in locs):
            fail("sitemap still lists .html URLs")
        if len(locs) != len(set(locs)):
            fail("sitemap has duplicate URLs")
    except Exception as exc:  # noqa: BLE001
        fail("sitemap.xml does not parse: %s" % exc)

    # Homepage head + zero hydration. Presence is not enough: the values are
    # what search engines and social previews read, so compare them.
    home = parse(os.path.join(OUT, "index.html"))
    for key in ("description", "og:title", "og:description", "twitter:card"):
        if not has_meta(home.tags, key):
            fail("homepage missing %s" % key)
    home_url = SITE + "/"
    if canonical_links(home.tags) != [home_url]:
        fail("homepage canonical is %r, expected %r" % (canonical_links(home.tags), home_url))
    check_exact(home.tags, "og:url", home_url, "homepage")
    check_exact(home.tags, "og:image", SITE + "/og-image.png", "homepage")
    check_exact(home.tags, "twitter:image", SITE + "/og-image.png", "homepage")
    check_png("/og-image.png")

    script_bytes = 0
    for dirpath, _dirs, files in os.walk(OUT):
        for name in files:
            if not name.endswith(".html"):
                continue
            path = os.path.join(dirpath, name)
            with open(path, encoding="utf-8") as fh:
                html = fh.read()
            if "/_next/" in html:
                fail("%s still references the Next runtime" % os.path.relpath(path, OUT))
            if "__NEXT_DATA__" in html:
                fail("%s still embeds __NEXT_DATA__" % os.path.relpath(path, OUT))
    for src in re.findall(r'<script[^>]+src="([^"]+)"', open(os.path.join(OUT, "index.html"), encoding="utf-8").read()):
        local = src.lstrip("/")
        if src.startswith("/") and not src.startswith("//") and os.path.isfile(os.path.join(OUT, local)):
            script_bytes += os.path.getsize(os.path.join(OUT, local))
    if script_bytes > JS_BUDGET:
        fail("homepage JS is %d bytes, over the %d-byte budget" % (script_bytes, JS_BUDGET))

    # The shipped JS must at least parse: a byte budget alone lets a
    # syntax-broken app.js (the mutation the audit caught) ship green.
    node = shutil.which("node") or shutil.which("nodejs")
    if not node:
        fail("node not found — cannot run the JS syntax gate (node --check)")
    else:
        for name in ("app.js", "telegram-app.js"):
            js_path = os.path.join(OUT, name)
            if not os.path.isfile(js_path):
                fail("missing out/%s for the JS syntax gate" % name)
                continue
            r = subprocess.run([node, "--check", js_path], capture_output=True, text=True)
            if r.returncode != 0:
                fail("out/%s fails node --check: %s" % (name, (r.stderr or r.stdout).strip()))

    # Every job page: title, canonical, OG values, JSON-LD, share image.
    for job in jobs[: total]:
        path = os.path.join(OUT, "jobs", job["id"] + ".html")
        if not os.path.isfile(path):
            fail("%s job page missing from export" % job["id"])
            continue
        p = parse(path)
        expected_url = SITE + "/jobs/" + job["id"]
        if canonical_links(p.tags) != [expected_url]:
            fail("%s canonical is %r" % (job["id"], canonical_links(p.tags)))
        check_exact(p.tags, "og:url", expected_url, job["id"])
        expected_og = SITE + "/og/" + job["id"] + ".png"
        check_exact(p.tags, "og:image", expected_og, job["id"])
        check_exact(p.tags, "twitter:image", expected_og, job["id"])
        check_png("/og/" + job["id"] + ".png")
        if not p.ldjson:
            fail("%s has no JobPosting JSON-LD" % job["id"])
        else:
            try:
                ld = json.loads("".join(p.ldjson))
                if ld.get("@type") != "JobPosting" or ld.get("title") != job["title"]:
                    fail("%s JSON-LD does not match the data" % job["id"])
                if ld.get("url") != expected_url:
                    fail("%s JSON-LD url is not the frozen URL" % job["id"])
            except json.JSONDecodeError as exc:
                fail("%s JSON-LD does not parse: %s" % (job["id"], exc))

    # Redirects: every job .html 308s to the extensionless URL.
    redirects = open(os.path.join(OUT, "_redirects"), encoding="utf-8").read()
    for job in jobs:
        if "/jobs/%s.html /jobs/%s  308" % (job["id"], job["id"]) not in redirects:
            fail("no 308 redirect for %s.html" % job["id"])

    # Analytics must be a no-op with no keys.
    analytics = open(os.path.join(OUT, "analytics.js"), encoding="utf-8").read()
    if 'posthogKey: ""' not in analytics or 'sentryDsn: ""' not in analytics:
        fail("analytics.js was not generated as a no-op (keys present?)")
    if "requestIdleCallback" not in analytics:
        fail("analytics.js does not defer to idle time")

    # --- strict CSP (OWASP): no 'unsafe-inline' for scripts, every inline script hashed ---
    headers_text = open(os.path.join(OUT, "_headers"), encoding="utf-8").read()
    csp_lines = [l for l in headers_text.splitlines() if l.startswith("  Content-Security-Policy:")]
    if len(csp_lines) != 1:
        fail("out/_headers must carry exactly one Content-Security-Policy line")
    else:
        csp = csp_lines[0].split("Content-Security-Policy:", 1)[1].strip()
        directives = {}
        for part in csp.split(";"):
            bits = part.strip().split()
            if bits:
                directives[bits[0]] = bits[1:]
        script_src = directives.get("script-src", [])
        if "'unsafe-inline'" in script_src:
            fail("script-src still allows 'unsafe-inline' (OWASP strict CSP)")
        for host in ("https://telegram.org", "https://us.i.posthog.com", "https://browser.sentry-cdn.com"):
            if host not in script_src:
                fail("script-src is missing %s" % host)
        inline_exec = re.compile(r"<script\b([^>]*)>(.*?)</script>", re.S)
        for dirpath, _dirs, files in os.walk(OUT):
            for name in files:
                if not name.endswith(".html"):
                    continue
                path = os.path.join(dirpath, name)
                with open(path, encoding="utf-8") as fh:
                    html = fh.read()
                for m in inline_exec.finditer(html):
                    attrs, body = m.group(1), m.group(2)
                    if "src=" in attrs or "application/ld+json" in attrs or "importmap" in attrs:
                        continue
                    digest = hashlib.sha256(body.encode("utf-8")).digest()
                    want = "sha256-" + base64.b64encode(digest).decode("ascii")
                    if want not in script_src:
                        fail("%s: inline script not covered by CSP hash %s" % (os.path.relpath(path, OUT), want))

    # --- counts: every shipped number is generated from the jobs array ---
    shipped = json.load(open(os.path.join(OUT, "data", "jobs.json"), encoding="utf-8"))
    src = shipped.get("sourceSummary", "")
    m_src = re.search(r"(\d+) listed open roles across (\d+) companies: (\d+) hand-verified "
                      r"AI agent engineering roles plus open roles ingested live from company ATS boards "
                      r"\(Greenhouse (\d+), Ashby (\d+), Lever (\d+), SmartRecruiters (\d+)\)"
                      r"(?:; (\d+) of (\d+) apply links returned HTTP 200 at last check \((\d{4}-\d{2}-\d{2})\)\.)?"
                      r"(?: and re-checked (\d{4}-\d{2}-\d{2})\.)?", src)
    if not m_src:
        fail("shipped sourceSummary lost the canonical wording")
    else:
        s_jobs = shipped["jobs"]
        s_hand = hand_verified_count(s_jobs)
        s_ats = {name: sum(1 for j in s_jobs if j["sourceName"] == name and (j.get("firstSeenAt") or j["verifiedAt"])[:10] > SEED_LAST_VERIFIED)
                 for name in ATS_SOURCES}
        if int(m_src.group(1)) != len(s_jobs):
            fail("shipped sourceSummary role count %s != %d jobs" % (m_src.group(1), len(s_jobs)))
        if int(m_src.group(2)) != len({j["company"] for j in s_jobs}):
            fail("shipped sourceSummary company count drifts from the array")
        if int(m_src.group(3)) != s_hand:
            fail("shipped sourceSummary hand-verified count %s != %d" % (m_src.group(3), s_hand))
        for label, got in zip(ATS_SOURCES, m_src.groups()[3:7]):
            if int(got) != s_ats[label]:
                fail("shipped sourceSummary %s ingested count %s != %d" % (label, got, s_ats[label]))
        if m_src.group(8) is not None and int(m_src.group(9)) != sum(1 for j in s_jobs if j.get("applyUrl")):
            fail("shipped sourceSummary link total drifts from the array")
        rechecked = m_src.group(10) or m_src.group(11)
        if not rechecked or rechecked < max(j["verifiedAt"] for j in s_jobs)[:10]:
            fail("shipped sourceSummary re-checked date drifts from the array")
    today = time.strftime("%Y-%m-%d")

    def _expired(job):
        return any((str(job.get(k) or "")[:10] and str(job.get(k) or "")[:10] < today)
                   for k in ("expiresAt", "closedAt"))

    live = [j for j in shipped["jobs"] if not _expired(j)]
    roles_n, comp_n = len(live), len({j["company"] for j in live})
    remote_n = sum(1 for j in live if str(j.get("workMode", "")).lower() == "remote")
    home = open(os.path.join(OUT, "index.html"), encoding="utf-8").read()
    for sid, want in (("stat-roles", roles_n), ("stat-companies", comp_n), ("stat-remote", remote_n)):
        mm = re.search(r'id="%s"[^>]*>([^<]*)<' % sid, home)
        if not mm or mm.group(1) != str(want):
            fail("homepage stat %s is %r, the data says %d" % (sid, mm.group(1) if mm else None, want))
    llms = open(os.path.join(OUT, "llms.txt"), encoding="utf-8").read()
    lm = re.search(r"(\d+) roles across (\d+) companies \((\d+) fully remote\)", llms)
    totals = (len(shipped["jobs"]), len({j["company"] for j in shipped["jobs"]}),
              sum(1 for j in shipped["jobs"] if str(j.get("workMode", "")).lower() == "remote"))
    if not lm or tuple(int(x) for x in lm.groups()) != totals:
        fail("llms.txt counts do not match the dataset (%s)" % (totals,))

    # --- mobile nav render check (375/412/768), skipped without a browser ---
    r = subprocess.run(["node", os.path.join(ROOT, "scripts", "check_mobile.mjs")],
                       capture_output=True, text=True, cwd=ROOT, timeout=180)
    if r.returncode != 0:
        fail("mobile render check failed:\n" + ((r.stdout or "") + (r.stderr or "")).strip())
    else:
        mobile_note = ((r.stdout or "").strip().splitlines() or [""])[-1]

    # --- freshness: expired roles never ship on the boards ---
    index_html = open(os.path.join(OUT, "jobs", "index.html"), encoding="utf-8").read()
    for job in shipped["jobs"]:
        if _expired(job) and job["id"] in index_html:
            fail("expired role %s is still listed on /jobs/" % job["id"])

    if problems:
        print("FAIL: %d problem(s)" % len(problems))
        for p in problems:
            print(" -", p)
        sys.exit(1)
    print(
        "OK: %d job pages, sitemap %d URLs, canonical/OG/JSON-LD match, "
        "og images present, JS parses, zero Next runtime, homepage JS %d bytes (budget %d), "
        "strict CSP, counts generated, %s, %d active roles on the boards"
        % (total, 4 + total, script_bytes, JS_BUDGET, mobile_note, len(live))
    )


if __name__ == "__main__":
    main()
