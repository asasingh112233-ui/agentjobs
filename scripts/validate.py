#!/usr/bin/env python3
"""Validate data/jobs.json and every artifact derived from it.

The site's invariant is: data/jobs.json is the single source of truth and the
static pages are pure functions of it. This script checks the data schema,
the summary strings that repeat the counts, the generated pages, the sitemap,
the robots/llms.txt promises, and that every internal link resolves.

    python3 scripts/validate.py
"""
import json
import os
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
from urllib.parse import urlparse

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from source_summary import ATS_SOURCES, SEED_LAST_VERIFIED, hand_verified_count

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "jobs.json")
SITE = "https://agent-jobs.pages.dev"

REQUIRED_JOB_FIELDS = {
    "applyUrl": str, "company": str, "companyUrl": str, "employmentType": str,
    "featured": bool, "id": str, "location": str, "salary": str,
    "seniority": str, "sourceName": str, "sourceUrl": str, "summary": str,
    "tags": list, "title": str, "verifiedAt": str, "workMode": str,
}
OPTIONAL_JOB_FIELDS = {"status", "publishedAt", "expiresAt", "closedAt", "firstSeenAt"}  # status only "closed", set by nightly link verification; the three dates are only ever set from real data, never invented
SENIORITY_LEVELS = {"Mid / Core", "Senior", "Staff & Lead"}
WORK_MODES = {"Remote", "Hybrid", "On-site"}
EMPLOYMENT_TYPES = {"Full-time"}
SOURCE_NAMES = {"Ashby", "Greenhouse", "Hugging Face"}
SLUG_RE = re.compile(r"[a-z0-9-]+")
DATE_RE = re.compile(r"\d{4}-\d{2}-\d{2}")

problems = []


def fail(msg):
    problems.append(msg)


def check(cond, msg):
    if not cond:
        fail(msg)


def main():
    with open(DATA, encoding="utf-8") as fh:
        data = json.load(fh)

    # --- jobs.json schema: the shape the generator depends on ---
    allowed = {"updatedAt", "sourceSummary", "jobs", "lastVerifiedAt"}
    check(set(data) <= allowed and {"updatedAt", "sourceSummary", "jobs"} <= set(data),
          "jobs.json top-level keys must be a subset of %s, got %s" % (sorted(allowed), sorted(data)))
    check(bool(DATE_RE.fullmatch(data.get("updatedAt", ""))), "updatedAt must be YYYY-MM-DD")
    if "lastVerifiedAt" in data:
        check(bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z", str(data["lastVerifiedAt"]))),
              "lastVerifiedAt must be an ISO UTC timestamp, got %r" % data["lastVerifiedAt"])
    jobs = data.get("jobs", [])
    check(isinstance(jobs, list) and jobs, "jobs must be a non-empty list")
    ids = [j.get("id") for j in jobs]
    check(len(ids) == len(set(ids)), "job ids must be unique")
    for j in jobs:
        jid = j.get("id", "<missing id>")
        check(set(j) - OPTIONAL_JOB_FIELDS == set(REQUIRED_JOB_FIELDS), "job %s: field set must be the 16 canonical fields (+optional status), got %s" % (jid, sorted(j)))
        for field, typ in REQUIRED_JOB_FIELDS.items():
            if field in j:
                check(isinstance(j[field], typ), "job %s: %s must be %s" % (jid, field, typ.__name__))
        check(bool(SLUG_RE.fullmatch(j.get("id", ""))), "job id %r must match [a-z0-9-]+" % j.get("id"))
        check(bool(j.get("title")), "job %s: empty title" % jid)
        check(bool(j.get("summary")), "job %s: empty summary" % jid)
        check(bool(j.get("tags")), "job %s: no tags" % jid)
        check(j.get("workMode") in WORK_MODES, "job %s: workMode %r not in %s" % (jid, j.get("workMode"), sorted(WORK_MODES)))
        check(j.get("seniority") in SENIORITY_LEVELS, "job %s: seniority %r not in %s" % (jid, j.get("seniority"), sorted(SENIORITY_LEVELS)))
        check(j.get("status", "open") == "open" or j.get("status") == "closed", "job %s: status %r must be open or closed" % (jid, j.get("status")))
        check(j.get("employmentType") in EMPLOYMENT_TYPES, "job %s: employmentType %r not in %s" % (jid, j.get("employmentType"), sorted(EMPLOYMENT_TYPES)))
        check(j.get("sourceName") in SOURCE_NAMES, "job %s: sourceName %r not in %s" % (jid, j.get("sourceName"), sorted(SOURCE_NAMES)))
        for field in ("applyUrl", "companyUrl", "sourceUrl"):
            check(str(j.get(field, "")).startswith("https://"), "job %s: %s must be https" % (jid, field))
        for field in ("updatedAt_",):
            pass
        check(bool(DATE_RE.fullmatch(j.get("verifiedAt", ""))), "job %s: verifiedAt must be YYYY-MM-DD" % jid)
        for field in ("publishedAt", "expiresAt", "closedAt"):
            if j.get(field):
                check(bool(re.fullmatch(r"\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}Z)?", str(j[field]))),
                      "job %s: %s must be YYYY-MM-DD or ISO UTC, got %r" % (jid, field, j[field]))
        if j.get("status") == "closed":
            check(bool(j.get("closedAt")), "job %s: status closed needs the closedAt date the check confirmed it" % jid)
        if j.get("salary"):
            check("$" in j["salary"] or "€" in j["salary"] or "£" in j["salary"],
                  "job %s: salary %r carries no currency symbol" % (jid, j["salary"]))
    check(data.get("updatedAt", "") >= max((j["verifiedAt"] for j in jobs), default=""),
          "updatedAt is older than the newest verifiedAt")

    # --- sourceSummary must agree with the data it summarizes ---
    src = data.get("sourceSummary", "")
    m = re.search(r"(\d+) listed open roles across (\d+) companies: (\d+) hand-verified "
                  r"AI agent engineering roles plus open roles ingested live from company ATS boards "
                  r"\(Greenhouse (\d+), Ashby (\d+), Lever (\d+), SmartRecruiters (\d+)\)"
                  r"(?:; (\d+) of (\d+) apply links returned HTTP 200 at last check \((\d{4}-\d{2}-\d{2})\)\.)?"
                  r"(?: and re-checked (\d{4}-\d{2}-\d{2})\.)?", src)
    if not m:
        fail("sourceSummary does not match the canonical wording pattern; update scripts/validate.py if the wording changed")
    else:
        n_roles, n_companies, n_hand, n_gh, n_ashby, n_lever, n_sr = m.group(1, 2, 3, 4, 5, 6, 7)
        link_ok, link_total = m.group(8), m.group(9)
        rechecked = m.group(10) or m.group(11)
        hand = hand_verified_count(jobs)
        ats = {name: sum(1 for j in jobs if j["sourceName"] == name and (j.get("firstSeenAt") or j["verifiedAt"])[:10] > SEED_LAST_VERIFIED)
               for name in ATS_SOURCES}
        check(int(n_roles) == len(jobs), "sourceSummary role count %s != %d jobs" % (n_roles, len(jobs)))
        check(int(n_companies) == len({j["company"] for j in jobs}), "sourceSummary company count %s != %d unique companies" % (n_companies, len({j["company"] for j in jobs})))
        check(int(n_hand) == hand, "sourceSummary hand-verified count %s != %d" % (n_hand, hand))
        for label, got in (("Greenhouse", n_gh), ("Ashby", n_ashby), ("Lever", n_lever), ("SmartRecruiters", n_sr)):
            check(int(got) == ats[label], "sourceSummary %s ingested count %s != %d" % (label, got, ats[label]))
        if link_ok is not None:
            n_urls = sum(1 for j in jobs if j.get("applyUrl"))
            check(int(link_total) == n_urls, "sourceSummary link total %s != %d apply urls" % (link_total, n_urls))
        rechecked = rechecked or ""
        check(bool(rechecked) and rechecked >= max(j["verifiedAt"] for j in jobs)[:10],
              "sourceSummary check date %s is older than the newest verifiedAt (%s)" % (rechecked, max(j["verifiedAt"] for j in jobs)[:10]))

    # --- generated pages: pure function of the data ---
    r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "generate_pages.py"), "--check"],
                       capture_output=True, text=True)
    if r.returncode != 0:
        fail("generate_pages.py --check failed:\n" + (r.stdout + r.stderr).strip())

    # --- no stray files in jobs/ ---
    expected = {j["id"] + ".html" for j in jobs} | {"index.html"}
    on_disk = set(os.listdir(os.path.join(ROOT, "jobs")))
    check(on_disk == expected, "jobs/ must contain exactly the %d job pages + index.html; extra: %s missing: %s"
          % (len(jobs), sorted(on_disk - expected), sorted(expected - on_disk)))

    # --- sitemap.xml covers every page robots.txt promises ---
    sitemap_path = os.path.join(ROOT, "sitemap.xml")
    if os.path.exists(sitemap_path):
        try:
            tree = ET.parse(sitemap_path)
            urls = {e.text for e in tree.getroot().iter() if e.tag.endswith("loc") and e.text}
            want = {SITE + "/jobs/" + j["id"] + ".html" for j in jobs} | {SITE + "/jobs/"}
            missing = want - urls
            check(not missing, "sitemap.xml missing %d job URLs, e.g. %s" % (len(missing), sorted(missing)[:3]))
        except ET.ParseError as exc:
            fail("sitemap.xml is not valid XML: %s" % exc)
    else:
        fail("sitemap.xml missing but robots.txt declares it")

    # --- llms.txt count line must agree with the data ---
    llms_path = os.path.join(ROOT, "llms.txt")
    if os.path.exists(llms_path):
        llms = open(llms_path, encoding="utf-8").read()
        m = re.search(r"(\d+) roles across (\d+) companies \((\d+) fully remote\)", llms)
        if m:
            remote_n = sum(1 for j in jobs if "remote" in (j["location"] + " " + j["workMode"]).lower())
            check(m.group(1) == str(len(jobs)), "llms.txt says %s roles, data has %d" % (m.group(1), len(jobs)))
            check(m.group(2) == str(len({j["company"] for j in jobs})), "llms.txt says %s companies, data has %d" % (m.group(2), len({j["company"] for j in jobs})))
            check(m.group(3) == str(remote_n), "llms.txt says %s fully remote, data has %d" % (m.group(3), remote_n))
        else:
            fail("llms.txt has no 'N roles across N companies (N fully remote)' line to check")

    # --- robots.txt sitemap promise ---
    robots_path = os.path.join(ROOT, "robots.txt")
    if os.path.exists(robots_path):
        robots = open(robots_path, encoding="utf-8").read()
        m = re.search(r"Sitemap:\s*(\S+)", robots)
        if m:
            check(m.group(1) == SITE + "/sitemap.xml", "robots.txt sitemap URL unexpected: %s" % m.group(1))
        else:
            fail("robots.txt declares no sitemap")
    else:
        fail("robots.txt missing")

    # --- every href/img resolves to a real file ---
    # A relative link is resolved next to the page that contains it. A
    # site-root link ("/app.js", "/fonts/x.woff2") is absolute, not relative:
    # it resolves against the built export in out/, which is what Pages
    # actually serves. Treating "/..." as a relative path produced false
    # positives after `npm run build` and hid real missing assets.
    href_re = re.compile(r'(?:href|src)="([^"]+)"')
    out_dir = os.path.join(ROOT, "out")
    for dirpath, _dirs, files in os.walk(ROOT):
        if any(part in (".git", ".next", "node_modules", "content") for part in dirpath.split(os.sep)):
            continue
        for name in files:
            if not name.endswith(".html"):
                continue
            path = os.path.join(dirpath, name)
            doc = open(path, encoding="utf-8").read()
            # JS in the SPA builds links at runtime from the data; only the
            # static markup's links can be checked on disk.
            doc = re.sub(r"<script\b.*?</script>", "", doc, flags=re.S)
            for url in href_re.findall(doc):
                if url.startswith(("http://", "https://", "mailto:", "#", "data:", "//")):
                    continue
                raw = url.split("#")[0].split("?")[0]
                if not raw:
                    continue
                if raw.startswith("/"):
                    # Site-root reference: check the deployed tree when it
                    # exists, else the repo root (clean clone before a build).
                    base = out_dir if os.path.isdir(out_dir) else ROOT
                    target = os.path.normpath(os.path.join(base, raw.lstrip("/")))
                else:
                    target = os.path.normpath(os.path.join(dirpath, raw))
                # Pages serves clean URLs: ./slug, ./slug/, and ./slug.html all
                # resolve to slug.html. Accept every form before failing.
                found = (
                    os.path.exists(target)
                    or os.path.exists(target + ".html")
                    or os.path.exists(os.path.join(target, "index.html"))
                )
                check(found, "%s: broken link %r" % (os.path.relpath(path, ROOT), url))

    # --- homepage Post-a-Role mailto must be the editor inbox ---
    home = open(os.path.join(ROOT, "index.html"), encoding="utf-8").read()
    mailtos = set(re.findall(r"mailto:([^\"'?&]+)", home))
    check(mailtos == {"asasingh112233@fo.wajo.ai"}, "index.html mailto links must be exactly the editor inbox, got %s" % sorted(mailtos))

    if problems:
        print("FAIL: %d validation problem(s)" % len(problems))
        for p in problems:
            print(" -", p)
        sys.exit(1)
    print("OK: schema, sourceSummary, generated pages, sitemap, llms.txt, robots.txt, links, mailto all pass (%d jobs)" % len(jobs))


if __name__ == "__main__":
    main()
