#!/usr/bin/env python3
"""Generate the static job pages and the all-roles listing from data/jobs.json.

data/jobs.json is the single source of truth; every jobs/<id>.html page and
jobs/index.html is a pure function of it. Never hand-edit a generated page:
edit the data (or this template) and rerun.

    python3 scripts/generate_pages.py            # (re)write the pages
    python3 scripts/generate_pages.py --check    # verify pages match the data
"""
import html
import subprocess
import json
import os
import sys
from urllib.parse import urlparse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "jobs.json")
SITE = "https://agent-jobs.pages.dev"
FONTS = "https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap"

# Board name shown on the Apply button. Boards we know by host; white-label
# boards (Workable etc.) render under the hiring company's own name.
ATS_BY_HOST = {
    "ashbyhq.com": "Ashby",
    "greenhouse.io": "Greenhouse",
    "cline.bot": "Greenhouse",
}


def ats_label(apply_url, company):
    host = urlparse(apply_url).netloc
    for key, name in ATS_BY_HOST.items():
        if host == key or host.endswith("." + key):
            return name
    return company


def esc(s):
    return html.escape(s, quote=False)


def esc_attr(s):
    return html.escape(s, quote=True)


def meta_description(summary):
    return summary[:157].rstrip()


JOB_CSS = "\n  :root { --bg:#0b0d12; --ink:#edece8; --dim:rgba(237,236,232,.62); --accent:#3fb97e; --serif:'Newsreader',Georgia,serif; --sans:'IBM Plex Sans',system-ui,sans-serif; }\n  * { box-sizing:border-box; margin:0; }\n  body { background:var(--bg); color:var(--ink); font-family:var(--sans); max-width:760px; margin:0 auto; padding:40px 24px; line-height:1.6; }\n  .eyebrow { color:var(--accent); font-size:12px; letter-spacing:.14em; text-transform:uppercase; }\n  a { color:var(--ink); }\n  h1 { font-family:var(--serif); font-size:34px; font-weight:500; margin:10px 0 14px; line-height:1.2; }\n  .meta { color:var(--dim); font-size:14px; margin-bottom:18px; }\n  .meta a { color:var(--dim); text-decoration:underline; }\n  .tag { display:inline-block; border:1px solid rgba(237,236,232,.18); border-radius:6px; padding:3px 10px; font-size:12px; color:var(--dim); margin:0 6px 6px 0; }\n  p.summary { margin-bottom:28px; }\n  a.btn { display:inline-block; background:var(--accent); color:#06281a; font-weight:600; font-size:14px; padding:12px 24px; border-radius:8px; text-decoration:none; }\n  a.btn:hover { filter:brightness(1.08); }\n  .verified { color:var(--dim); font-size:13px; margin-top:18px; }\n  .verified a { color:var(--dim); text-decoration:underline; }\n  hr { border:0; border-top:1px solid rgba(237,236,232,.12); margin:34px 0 18px; }\n  .nav { color:var(--dim); font-size:13px; display:flex; flex-wrap:wrap; gap:14px; justify-content:space-between; }\n  .nav a { color:var(--dim); text-decoration:underline; }\n"

HEAD = """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{title}</title>
<meta name="description" content="{desc}" />
<link rel="canonical" href="{canonical}" />
<meta property="og:type" content="website" />
<meta property="og:title" content="{title}" />
<meta property="og:description" content="{desc}" />
<meta property="og:url" content="{canonical}" />
<meta property="og:image" content="https://agent-jobs.pages.dev/og-image.png" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<link rel="icon" type="image/svg+xml" href="../favicon.svg" />
<style>{css}</style>
<link rel="stylesheet" href="../agentjobs-v2.css" />
</head>
<body class="aj-static">
"""


STYLE_TAIL = "</style>"

# The all-roles listing adds list styling on top of the shared sheet.
INDEX_CSS_EXTRA = (
    "\n"
    "  ul { list-style:none; padding:0; }\n"
    "  li { margin:0 0 16px; font-size:15px; }\n"
    "  li a { text-decoration:underline; }\n"
)
INDEX_STYLE_TAIL = "</style>"


def render_head(title, desc, canonical, style_tail=STYLE_TAIL):
    return HEAD.format(
        title=esc(title),
        desc=esc_attr(desc),
        canonical=esc_attr(canonical),
        fonts=FONTS,
        css=JOB_CSS + (INDEX_CSS_EXTRA if style_tail is not STYLE_TAIL else ""),
    ).replace("</style>", style_tail, 1)


def render_job(job, prev_id, next_id, total):
    nav = '<p class="nav"><a href="%s/jobs/">All %d roles</a>' % (SITE, total)
    if prev_id:
        nav += ' · <a href="./%s.html">Previous role</a>' % prev_id
    if next_id:
        nav += ' · <a href="./%s.html">Next role</a>' % next_id
    nav += "</p>"
    place_bits = [job["location"]]
    if job["workMode"].strip().lower() != job["location"].strip().lower():
        place_bits.append(job["workMode"])
    meta = "%s (<a href=\"%s\" rel=\"noopener noreferrer\">%s</a>) · %s · %s" % (
        esc(job["company"]),
        esc_attr(job["companyUrl"]),
        esc(urlparse(job["companyUrl"]).netloc),
        " · ".join(esc(x) for x in place_bits),
        esc(job["employmentType"]),
    )
    meta += " · " + esc(job["seniority"])
    if job.get("status") == "closed":
        meta = '<span class="closed-flag">Closed</span> · ' + meta
    if job["salary"]:
        meta += " · " + esc(job["salary"])
    tags = "".join('<span class="tag">%s</span>' % esc(t) for t in job["tags"])
    body = (
        '<p class="eyebrow">AgentJobs · Verified role</p>\n'
        + ('<p class="closed-note">The application link for this role stopped responding on our nightly checks, so it is flagged as closed until the next data refresh confirms it.</p>\n' if job.get("status") == "closed" else '')
        + "<h1>%s</h1>\n" % esc(job["title"])
        + '<p class="meta">%s</p>\n' % meta
        + "<p>%s</p>\n" % tags
        + '<p class="summary">%s</p>\n' % esc(job["summary"])
        + '<a class="btn" href="%s" rel="noopener noreferrer">Apply at %s</a>\n'
        % (esc_attr(job["applyUrl"]), esc(ats_label(job["applyUrl"], job["company"])))
        + '<p class="verified">Verified %s · <a href="%s" rel="noopener noreferrer">Original posting</a></p>\n'
        % (esc(job["verifiedAt"][:10]), esc_attr(job["sourceUrl"]))
        + "<hr />\n"
        + nav
    )
    title = "%s — %s | AgentJobs" % (job["title"], job["company"])
    ld = {
        "@context": "https://schema.org",
        "@type": "JobPosting",
        "title": job["title"],
        "description": job["summary"],
        "datePosted": job["verifiedAt"][:10],
        "employmentType": job["employmentType"],
        "hiringOrganization": {"@type": "Organization", "name": job["company"]},
        "url": "%s/jobs/%s.html" % (SITE, job["id"]),
        "directApply": True,
    }
    if job.get("salary"):
        ld["description"] = job["summary"] + " Compensation: " + job["salary"] + "."
    if "remote" in job["workMode"].lower():
        ld["jobLocationType"] = "TELECOMMUTE"
    ld_html = '<script type="application/ld+json">%s</script>\n' % json.dumps(ld)
    return (
        render_head(
            title,
            meta_description(job["summary"]),
            "%s/jobs/%s.html" % (SITE, job["id"]),
        )
        + ld_html
        + body
        + "\n</body>\n</html>\n"
    )


def render_index(jobs):
    total = len(jobs)
    companies = len({j["company"] for j in jobs})
    items = []
    for job in jobs:
        line = '<li><a href="./%s.html">%s</a> — %s · %s' % (
            job["id"],
            esc(job["title"]),
            esc(job["company"]),
            esc(job["location"]),
        )
        if job["salary"]:
            line += " · " + esc(job["salary"])
        items.append(line + "</li>\n")
    desc = (
        "Every verified AI agent engineering role on AgentJobs: %d roles at %d "
        "companies with location, salary and direct apply links." % (total, companies)
    )
    body = (
        '<p class="eyebrow">AgentJobs · The full ledger</p>\n'
        + "<h1>All %d verified AI agent engineering roles</h1>\n" % total
        + '<p class="meta">Every role is verified against its original posting before it goes up. Rotated weekly.</p>\n'
        + "<ul>\n"
        + "".join(items)
        + "</ul>\n<hr />\n"
        + '<p class="nav"><a href="%s/">AgentJobs home</a> · <a href="%s/#/post">Post a Role</a> · <a href="https://x.com/AIAgentUseCase" rel="noopener noreferrer">@AIAgentUseCase</a></p>\n' % (SITE, SITE)
    )
    return (
        render_head(
            "All %d verified AI agent engineering roles | AgentJobs" % total,
            desc,
            "%s/jobs/" % SITE,
            style_tail=INDEX_STYLE_TAIL,
        )
        + body.rstrip("\n")
        + "\n</body>\n</html>\n"
    )


def git_date(rel):
    """Last commit date (YYYY-MM-DD) for a file, via git; None when unavailable."""
    try:
        out = subprocess.run(
            ["git", "log", "-1", "--format=%cI", "--", rel],
            cwd=ROOT, capture_output=True, text=True, timeout=20,
        ).stdout.strip()
        return out[:10] if out else None
    except Exception:
        return None


def build_sitemap(jobs, updated_at):
    """sitemap.xml as a pure function of the data: each entry carries the date
    its source actually changed, not one blanket date for the whole file."""
    from datetime import date
    urls = [
        (SITE + "/", updated_at),
        (SITE + "/jobs/", updated_at),
    ]
    # Static pages carry the data's updatedAt, not a git-derived date: the
    # sitemap must be a pure function of jobs.json so CI (shallow checkout,
    # no git history) regenerates byte-identical output.
    for rel in ("privacy.html", "terms.html", "404.html"):
        urls.append((SITE + "/" + rel, updated_at))
    for job in jobs:
        urls.append((SITE + "/jobs/" + job["id"] + ".html", job["verifiedAt"]))
    rows = "".join(
        "  <url><loc>%s</loc><lastmod>%s</lastmod></url>\n" % (loc, lastmod)
        for loc, lastmod in urls
    )
    xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + rows
        + "</urlset>\n"
    )
    return xml


def main():
    check = "--check" in sys.argv
    with open(DATA, encoding="utf-8") as fh:
        data = json.load(fh)
    jobs = data["jobs"]
    updated_at = data.get("updatedAt", jobs[0]["verifiedAt"] if jobs else "")
    total = len(jobs)
    outputs = {}
    for i, job in enumerate(jobs):
        outputs["jobs/%s.html" % job["id"]] = render_job(
            job,
            jobs[i - 1]["id"] if i > 0 else None,
            jobs[i + 1]["id"] if i < total - 1 else None,
            total,
        )
    outputs["jobs/index.html"] = render_index(jobs)
    sitemap_xml = build_sitemap(jobs, updated_at)
    if check:
        drift = []
        for rel, want in outputs.items():
            with open(os.path.join(ROOT, rel), encoding="utf-8") as fh:
                got = fh.read()
            if got != want:
                drift.append(rel)
        with open(os.path.join(ROOT, "sitemap.xml"), encoding="utf-8") as fh:
            if fh.read() != sitemap_xml:
                drift.append("sitemap.xml")
        if drift:
            print("DRIFT: %d generated file(s) differ from jobs.json:" % len(drift))
            for rel in drift:
                print(" -", rel)
            print("Run scripts/generate_pages.py to regenerate, or fix the data.")
            sys.exit(1)
        if "sitemap.xml" not in [p.split("/")[-1] for p in []]:
            pass
        print("OK: %d job pages + all-roles listing match jobs.json" % total)
        return
    for rel, content in outputs.items():
        path = os.path.join(ROOT, rel)
        with open(path, "w", encoding="utf-8") as fh:
            fh.write(content)
    with open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8") as fh:
        fh.write(sitemap_xml)
    print("Wrote %d job pages + jobs/index.html + sitemap.xml from data/jobs.json" % total)


if __name__ == "__main__":
    main()
