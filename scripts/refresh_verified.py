#!/usr/bin/env python3
"""Nightly verification refresher for AgentJobs.

Runs right after scripts/check_apply_links.mjs in the daily workflow. Reads
data/link_status.json (url -> {status, checkedAt, failures}) and data/jobs.json,
then:

  - backfills firstSeenAt (= the pre-existing verifiedAt) once, so posting
    dates stay stable while verification refreshes daily,
  - stamps verifiedAt = today's UTC date on every role whose apply URL
    returned 2xx/3xx in the latest check,
  - appends today's UTC date to verificationHistory (newest first, distinct,
    capped at the last 5 real checks),
  - rebuilds sourceSummary from the single source of truth,
  - refreshes updatedAt / lastVerifiedAt.

Roles whose link is dead or unknown (bot walls, 429s) keep their previous
verifiedAt; the site marks those separately. jobs.json is written back in the
same compact single-line format it ships in.
"""
import json
import os
import re
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from source_summary import build_source_summary

TODAY = datetime.now(timezone.utc).strftime("%Y-%m-%d")
NOW = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
HISTORY_LIMIT = 5
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def record_verification(job, date):
    """Prepend a real check date, dedupe, sort newest first, keep last 5.

    Existing history order is not trusted, so legacy/backfilled data always
    lands in canonical newest-first form. Returns True when it changed.
    """
    before = job.get("verificationHistory")
    dates = set()
    for value in [date, *(job.get("verificationHistory") or []), job.get("verifiedAt")]:
        day = str(value or "")[:10]
        if DATE_RE.match(day):
            dates.add(day)
    history = sorted(dates, reverse=True)[:HISTORY_LIMIT]
    job["verificationHistory"] = history
    return history != before


def classify(entry):
    status = entry.get("status")
    if isinstance(status, str) and status.strip().lower().startswith("timeout"):
        return "dead"
    try:
        code = int(str(status).strip()[:3])
    except (TypeError, ValueError, AttributeError):
        return "unknown"
    if 200 <= code < 400:
        return "ok"
    if code in (404, 410) or 500 <= code < 600:
        return "dead"
    return "unknown"


def main():
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(here, "data", "link_status.json")) as f:
        status = json.load(f)
    jobs_path = os.path.join(here, "data", "jobs.json")
    with open(jobs_path) as f:
        doc = json.loads(f.read())
    jobs = doc["jobs"]
    bumped = 0
    backfilled = 0
    history_updated = 0
    for job in jobs:
        entry = status.get(job.get("applyUrl"))
        if entry is None:
            continue
        if not job.get("firstSeenAt"):
            job["firstSeenAt"] = job.get("verifiedAt") or TODAY
            backfilled += 1
        if classify(entry) == "ok":
            if job.get("verifiedAt") != TODAY:
                job["verifiedAt"] = TODAY
                bumped += 1
            if record_verification(job, TODAY):
                history_updated += 1
    doc["updatedAt"] = TODAY
    doc["lastVerifiedAt"] = NOW
    doc["sourceSummary"] = build_source_summary(jobs)
    with open(jobs_path, "w") as f:
        f.write(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
    ok = sum(1 for e in status.values() if classify(e) == "ok")
    dead = sum(1 for e in status.values() if classify(e) == "dead")
    print("refresh_verified: %d roles stamped %s, %d firstSeenAt backfilled, "
          "%d verification histories updated; links %d ok / %d dead / %d unknown"
          % (bumped, TODAY, backfilled, history_updated, ok, dead, len(status) - ok - dead))


if __name__ == "__main__":
    main()
