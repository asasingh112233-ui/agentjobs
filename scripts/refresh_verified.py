#!/usr/bin/env python3
"""Nightly verification refresher for AgentJobs.

Runs right after scripts/check_apply_links.mjs in the daily workflow. Reads
data/link_status.json (url -> {status, checkedAt, failures}) and data/jobs.json,
then:

  - backfills firstSeenAt (= the pre-existing verifiedAt) once, so posting
    dates stay stable while verification refreshes daily,
  - stamps verifiedAt = today's UTC date on every role whose apply URL
    returned a final 2xx (200-299 except 202; a 202 or unresolved 3xx is
    nonfinal and never counts) in the latest check, EXCEPT the roles featured in the
    still-current /weekly edition (their dates are pinned to the edition day
    so the committed data/weekly.json stays exactly rebuildable),
  - appends today's UTC date to verificationHistory (newest first, distinct,
    capped at the last 5 real checks; same weekly-edition exception),
  - rebuilds sourceSummary from the single source of truth,
  - refreshes updatedAt / lastVerifiedAt.

Roles whose link is dead or unknown (bot walls, 429s) keep their previous
verifiedAt; the site marks those separately. jobs.json is written back in the
same compact single-line format it ships in. data/weekly.json is regenerated
afterwards so its dataset snapshot always matches the refreshed jobs.json; if that
rebuild fails, jobs.json is restored unchanged for the night.
"""
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from source_summary import build_source_summary

TODAY = datetime.now(timezone.utc).strftime("%Y-%m-%d")
NOW = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
HISTORY_LIMIT = 5
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")


def frozen_pick_ids(here, today):
    """Ids of the roles featured in the still-current /weekly edition.

    data/weekly.json copies each pick's verifiedAt verbatim and the weekly
    build requires every pick to sit inside the 7-day window ending on the
    edition date (a Friday). A daily re-stamp past the edition day would
    leave the committed edition unbuildable, so those roles keep their
    edition-day stamp for as long as this edition is the one in
    scripts/weekly-picks.json: the pin ends only when the next Friday
    edition replaces that file and supersedes this one. (Cutting the pin
    off at edition day + 6 let the first refresh after the window end
    restamp live picks past the edition and fail the weekly rebuild, with
    jobs.json already written.) The nightly link checks still cover them;
    only the jobs.json date stays pinned.
    """
    try:
        with open(os.path.join(here, "scripts", "weekly-picks.json")) as f:
            picks = json.load(f)
    except (OSError, ValueError):
        return set()
    edition = str(picks.get("edition") or "")[:10]
    if not DATE_RE.match(edition):
        return set()
    try:
        datetime.strptime(edition, "%Y-%m-%d")
    except ValueError:
        return set()
    ids = set()
    for pick in picks.get("picks") or []:
        pid = str((pick.get("id") if isinstance(pick, dict) else pick) or "").strip()
        if pid:
            ids.add(pid)
    return ids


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
    if 200 <= code < 300 and code != 202:
        return "ok"
    if code == 202 or 300 <= code < 400:
        return "nonfinal"
    if code in (404, 410) or 500 <= code < 600:
        return "dead"
    return "unknown"


def main():
    here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(here, "data", "link_status.json")) as f:
        status = json.load(f)
    jobs_path = os.path.join(here, "data", "jobs.json")
    with open(jobs_path, "rb") as f:
        jobs_backup = f.read()
    doc = json.loads(jobs_backup.decode("utf-8"))
    jobs = doc["jobs"]
    frozen = frozen_pick_ids(here, TODAY)
    bumped = 0
    backfilled = 0
    history_updated = 0
    pinned = 0
    for job in jobs:
        entry = status.get(job.get("applyUrl"))
        if entry is None:
            continue
        if not job.get("firstSeenAt"):
            job["firstSeenAt"] = job.get("verifiedAt") or TODAY
            backfilled += 1
        if job.get("id") in frozen:
            # Current /weekly edition role: the committed data/weekly.json
            # copies this verifiedAt verbatim, so the stamp stays on the
            # edition day even though tonight's link check passed.
            pinned += 1
            continue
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
    weekly = subprocess.run(
        ["node", os.path.join(here, "scripts", "build_weekly.mjs")],
        capture_output=True, text=True,
    )
    if weekly.returncode != 0:
        with open(jobs_path, "wb") as f:
            f.write(jobs_backup)
        sys.stderr.write(weekly.stdout + weekly.stderr)
        sys.exit("refresh_verified: data/weekly.json rebuild failed; "
                 "jobs.json restored to the pre-refresh state so the committed "
                 "edition stays consistent; no refresh landed that night")
    sys.stdout.write(weekly.stdout)

    ok = sum(1 for e in status.values() if classify(e) == "ok")
    dead = sum(1 for e in status.values() if classify(e) == "dead")
    print("refresh_verified: %d roles stamped %s, %d weekly-edition roles pinned, "
          "%d firstSeenAt backfilled, %d verification histories updated; "
          "links %d ok / %d dead / %d unknown"
          % (bumped, TODAY, pinned, backfilled, history_updated, ok, dead, len(status) - ok - dead))


if __name__ == "__main__":
    main()
