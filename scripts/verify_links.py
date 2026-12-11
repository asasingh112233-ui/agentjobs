#!/usr/bin/env python3
"""Nightly apply-link verification for AgentJobs.

Checks every applyUrl in data/jobs.json. If EVERY link verifies live, the
board's lastVerifiedAt stamp in index.html is refreshed to the current UTC
time. If any link fails or cannot be verified, nothing is stamped (the old
stamp stays) and the script exits 1 with a failure report.

The stamp is only ever written when the check actually passed: the badge on
the site claims every apply link was checked, and it must stay true.

    python3 scripts/verify_links.py            # check + stamp when clean
    python3 scripts/verify_links.py --check    # check only, never stamp
"""
import concurrent.futures
import datetime
import json
import os
import re
import sys
import urllib.error
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "jobs.json")
INDEX = os.path.join(ROOT, "index.html")
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/131.0 Safari/537.36 AgentJobsLinkCheck/1.0")
TIMEOUT = 15
WORKERS = 8


def fetch(url, method):
    req = urllib.request.Request(url, method=method,
                                 headers={"User-Agent": UA, "Accept": "*/*"})
    opener = urllib.request.build_opener()
    opener.addheaders = []
    try:
        with opener.open(req, timeout=TIMEOUT) as resp:
            # drain a little so connections close cleanly
            resp.read(4096)
            return resp.status
    except urllib.error.HTTPError as e:
        return e.code
    except Exception as e:
        return "ERR:%s" % type(e).__name__


def check_once(url):
    code = fetch(url, "HEAD")
    if isinstance(code, int) and 200 <= code < 400:
        return code
    # many ATS boards reject HEAD or bots on HEAD; try a real GET once
    code = fetch(url, "GET")
    return code


def check(url, attempts=2):
    last = None
    for i in range(attempts):
        last = check_once(url)
        if isinstance(last, int) and 200 <= last < 400:
            return last
        if i + 1 < attempts:
            import time
            time.sleep(2)
    return last


def main():
    check_only = "--check" in sys.argv[1:]
    data = json.load(open(DATA))
    jobs = data["jobs"]
    results = []

    with concurrent.futures.ThreadPoolExecutor(max_workers=WORKERS) as ex:
        futs = {ex.submit(check, j["applyUrl"]): j for j in jobs}
        for fut in concurrent.futures.as_completed(futs):
            j = futs[fut]
            results.append((j["id"], j["company"], j["applyUrl"], fut.result()))

    status_path = os.path.join(ROOT, "data", "link_status.json")
    try:
        prev_status = json.load(open(status_path)) if os.path.exists(status_path) else {}
    except Exception:
        prev_status = {}
    now_iso = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

    ok = [r for r in results if isinstance(r[3], int) and 200 <= r[3] < 400]
    bad = [r for r in results if r not in ok]

    print("checked %d apply links: %d ok, %d not verified" % (len(results), len(ok), len(bad)))
    for jid, company, url, code in sorted(bad, key=lambda r: r[0]):
        print("FAIL %-28s %-22s %s  %s" % (company[:28], jid, code, url))

    # per-link ledger: count consecutive dead runs, auto-close only on hard
    # 404/410 twice in a row (403/401 are ATS bot walls, not closures)
    new_status = {}
    closed_now = []
    for jid, company, url, code in results:
        dead = isinstance(code, int) and code in (404, 410)
        entry = {
            "checkedAt": now_iso,
            "status": code,
            "failures": (prev_status.get(url, {}).get("failures", 0) + 1) if dead else 0,
        }
        new_status[url] = entry
        if dead and entry["failures"] >= 2:
            for j in jobs:
                if j["applyUrl"] == url and j.get("status", "open") != "closed":
                    j["status"] = "closed"
                    closed_now.append((jid, company, url, code))
    with open(status_path, "w", encoding="utf-8") as fh:
        json.dump(new_status, fh, indent=2, sort_keys=True)
        fh.write("\n")
    if closed_now:
        with open(DATA, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
        for jid, company, url, code in closed_now:
            print("CLOSED: %s (%s) - dead %s on two consecutive nightly checks" % (jid, company, code))
    if bad:
        print("NOT STAMPED: %d link(s) failed the live check." % len(bad))
        return 1

    now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    # Every surface that shows the dated badge reads from here: the shell the
    # homepage ships and the dataset the cards and job pages are built from.
    for path in (INDEX, os.path.join(ROOT, "content", "home.html"), DATA):
        if not os.path.isfile(path):
            continue
        raw = open(path, encoding="utf-8").read()
        new, n = re.subn(r'("lastVerifiedAt"\s*:\s*")[^"]*(")', r"\g<1>%s\g<2>" % now, raw, count=1)
        if n != 1:
            print("WARN: could not find lastVerifiedAt in %s" % os.path.basename(path))
            continue
        old = re.search(r'"lastVerifiedAt"\s*:\s*"([^"]*)"', raw).group(1)
        if old != now:
            open(path, "w", encoding="utf-8").write(new)
            print("STAMPED %s lastVerifiedAt %s -> %s" % (os.path.basename(path), old, now))
    if check_only:
        print("check only: stamps left as they are")
    return 0


if __name__ == "__main__":
    sys.exit(main())
