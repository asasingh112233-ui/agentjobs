#!/usr/bin/env python3
"""Apply-link health monitor for AgentJobs (Python runner).

Reads data/jobs.json, GETs each unique applyUrl with a browser-like UA and a
timeout, and writes data/link_status.json: url -> {status, checkedAt, failures}.

Classification (strict, Dec 27 2026 correction after the Dot audit: only a
confirmed final 2xx counts as verified; a 202 is nonfinal and an unresolved
3xx is not proof of a working apply page):
  ok        200-299 except 202 (the apply page really loaded)
  nonfinal  202 Accepted, or a 3xx that did not resolve - uncertain, never ok
  dead      404, 410, any 5xx, or a hard timeout
  unknown   bot walls / auth / rate limits (401/403/429), other 4xx, other errors

Usage: python3 scripts/check_apply_links.py [--concurrency N] [--timeout MS]
"""
import json
import socket
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 AgentJobsLinkCheck/1.0"
)


def check(url, timeout_s):
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": "*/*"}, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            return resp.status
    except urllib.error.HTTPError as exc:
        return exc.code
    except (socket.timeout, TimeoutError):
        return "timeout: read timed out"
    except Exception as exc:  # DNS failure, refused, reset -> unknown, never dead
        return "error: %s" % type(exc).__name__


def main():
    concurrency, timeout_ms = 24, 10_000
    argv = sys.argv[1:]
    for i, arg in enumerate(argv):
        if arg == "--concurrency":
            concurrency = int(argv[i + 1])
        elif arg == "--timeout":
            timeout_ms = int(argv[i + 1])
    with open("data/jobs.json") as f:
        doc = json.load(f)
    jobs = doc["jobs"] if isinstance(doc, dict) else doc
    urls = sorted({j["applyUrl"] for j in jobs if j.get("applyUrl")})
    try:
        with open("data/link_status.json") as f:
            previous = json.load(f)
    except (OSError, ValueError):
        previous = {}

    def run(url):
        prev = previous.get(url) or {}
        status = check(url, timeout_ms / 1000.0)
        code = status if isinstance(status, int) else None
        kind = "ok" if code is not None and 200 <= code < 300 and code != 202 else None
        failures = 0 if kind == "ok" else int(prev.get("failures") or 0) + 1
        return url, {
            "status": status,
            "checkedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "failures": failures,
        }

    out = {}
    # Hand-recorded closed entries (roles removed after official ATS-API
    # confirmation) are evidence, not link checks: carry them through every
    # re-check run, camelCase checkedAt only.
    for _u, _e in previous.items():
        if _e.get("status") == "closed" and isinstance(_e.get("checkedAt"), str):
            out[_u] = _e
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        for url, entry in pool.map(run, urls):
            out[url] = entry
    with open("data/link_status.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, indent=2)
        f.write("\n")
    ok = sum(1 for e in out.values() if isinstance(e["status"], int) and 200 <= e["status"] < 300 and e["status"] != 202)
    nonfinal = sum(1 for e in out.values() if isinstance(e["status"], int) and (e["status"] == 202 or 300 <= e["status"] < 400))
    dead = sum(1 for e in out.values() if isinstance(e["status"], int) and (e["status"] in (404, 410) or 500 <= e["status"] < 600))
    print("link check: %d urls, %d ok(2xx), %d nonfinal(202/3xx), %d dead, %d unknown" % (len(out), ok, nonfinal, dead, len(out) - ok - nonfinal - dead))
    dead_samples = ["  DEAD [%s] %s" % (e["status"], u) for u, e in out.items()
                    if isinstance(e["status"], int) and (e["status"] in (404, 410) or 500 <= e["status"] < 600)][:15]
    if dead_samples:
        print("\n".join(dead_samples))


if __name__ == "__main__":
    main()
