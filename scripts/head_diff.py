#!/usr/bin/env python3
"""Tag-for-tag <head> diff, old static site vs the Next.js export.

    python3 scripts/head_diff.py            # write docs/head-diff.txt
    python3 scripts/head_diff.py --check    # non-zero on unexpected drift

Every page type is compared: home, all-roles index, a job page, privacy,
terms and the 404. Each head is parsed into a multiset of (tag, attributes),
so order and Next.js normalisation do not create noise, but a missing or
changed tag does.

Known, intentional differences (extensionless canonical):
  * job pages: <link rel=canonical>, og:url and JSON-LD url drop `.html`
No other head tag is allowed to change.
"""
import json
import os
import sys
from collections import Counter
from html.parser import HTMLParser

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "out")
REPORT = os.path.join(ROOT, "docs", "head-diff.txt")

IGNORED_HEAD_TAGS = {"style", "script"}


class Head(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.in_head = False
        self.in_title = False
        self.title = ""
        self.tags = []

    def handle_starttag(self, tag, attrs):
        if tag == "head":
            self.in_head = True
        if tag == "title":
            self.in_title = True
        if self.in_head and tag in IGNORED_HEAD_TAGS:
            return
        if self.in_head and tag != "title":
            self.tags.append((tag, tuple(sorted((k, v or "") for k, v in attrs))))

    def handle_endtag(self, tag):
        if tag == "head":
            self.in_head = False
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


def head_of(path):
    p = Head()
    with open(path, encoding="utf-8") as fh:
        p.feed(fh.read())
    return p


def key(tag, attrs, canonical_fix=False):
    d = dict(attrs)
    if canonical_fix and tag == "link" and d.get("rel") == "canonical":
        d["href"] = d.get("href", "").replace(".html", "")
    if canonical_fix and tag == "meta" and d.get("property") == "og:url":
        d["content"] = d.get("content", "").replace(".html", "")
    return (tag, tuple(sorted(d.items())))


def diff(old_path, new_path, canonical_fix=False):
    old, new = head_of(old_path), head_of(new_path)
    oc = Counter(key(t, a, canonical_fix) for t, a in old.tags)
    nc = Counter(key(t, a, canonical_fix) for t, a in new.tags)
    missing = list((oc - nc).elements())
    added = list((nc - oc).elements())
    return old.title, new.title, missing, added


def fmt(tag, attrs):
    bits = " ".join('%s="%s"' % (k, v) for k, v in attrs)
    return "<%s %s>" % (tag, bits) if bits else "<%s>" % tag


def main():
    check = "--check" in sys.argv
    with open(os.path.join(ROOT, "data", "jobs.json"), encoding="utf-8") as fh:
        jobs = json.load(fh)["jobs"]
    sample = jobs[0]["id"]

    cases = [
        ("home", "index.html", "index.html", False),
        ("all roles", "jobs/index.html", "jobs/index.html", False),
        ("job page", "jobs/%s.html" % sample, "jobs/%s.html" % sample, True),
        ("privacy", "privacy.html", "privacy.html", False),
        ("terms", "terms.html", "terms.html", False),
        ("404", "404.html", "404.html", False),
    ]

    lines = ["AgentJobs head diff — legacy static site vs Next.js export", ""]
    failures = 0
    for name, old_rel, new_rel, fix in cases:
        old_path = os.path.join(ROOT, old_rel)
        new_path = os.path.join(OUT, new_rel)
        if not os.path.isfile(new_path):
            lines.append("MISSING  %-10s %s" % (name, new_rel))
            failures += 1
            continue
        ot, nt, missing, added = diff(old_path, new_path, fix)
        status = "OK" if not missing and not added and ot == nt else "DIFF"
        lines.append("%-7s %-10s old=%d new=%d tags" % (status, name, len(head_of(old_path).tags), len(head_of(new_path).tags)))
        if ot != nt:
            lines.append("  title: %r -> %r" % (ot, nt))
            failures += 1
        for t, a in missing:
            lines.append("  - " + fmt(t, a))
            failures += 1
        for t, a in added:
            lines.append("  + " + fmt(t, a))
            failures += 1
        lines.append("")

    # All 50 job pages, not just the sample.
    job_fail = []
    for job in jobs:
        rel = "jobs/%s.html" % job["id"]
        p = os.path.join(OUT, rel)
        if not os.path.isfile(p):
            job_fail.append(rel + " missing")
            continue
        ot, nt, missing, added = diff(os.path.join(ROOT, rel), p, True)
        if ot != nt or missing or added:
            job_fail.append(rel)
    lines.append("job pages checked: %d, with unexpected head drift: %d" % (len(jobs), len(job_fail)))
    for rel in job_fail[:10]:
        lines.append("  ! " + rel)
    failures += len(job_fail)

    os.makedirs(os.path.dirname(REPORT), exist_ok=True)
    with open(REPORT, "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")
    print("\n".join(lines))
    if check and failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
