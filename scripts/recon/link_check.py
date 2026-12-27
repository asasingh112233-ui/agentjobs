#!/usr/bin/env python3
"""Bounded read-only status check for reconciliation candidates only.

One GET per new candidate, 8 workers, no retries beyond one repeat on a
network error. Writes scripts/recon/link_status_candidates.json. Touches no
live file.
"""
import json, sys, time, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor

UA = {"User-Agent": "Mozilla/5.0 (compatible; AgentJobs-link-check/1.0)"}

def status(url):
    if not (isinstance(url, str) and url.startswith("https://")):
        return "invalid-url", 0
    for _ in range(2):
        try:
            req = urllib.request.Request(url, headers=UA, method="GET")
            with urllib.request.urlopen(req, timeout=20) as r:
                return r.status, len(r.read(2048))
        except urllib.error.HTTPError as e:
            return e.code, 0
        except Exception:
            time.sleep(1.5)
    return "error", 0

cand = json.load(open("scripts/recon/candidates.json"))
rows = []
for b in cand["boards"]:
    for r in b.get("newCandidateRows", []):
        rows.append({"id": f"{b['slug']}-{r['atsId']}", "company": b["slug"],
                     "title": r["title"], "url": r["url"]})
print("checking", len(rows), "candidate apply links")
out = []
t0 = time.time()
with ThreadPoolExecutor(max_workers=8) as ex:
    for res in ex.map(status, [r["url"] for r in rows]):
        out.append(res)
ok = sum(1 for s, _ in out if isinstance(s, int) and 200 <= s < 400)
bad = {}
for r, (s, _) in zip(rows, out):
    bad.setdefault(str(s), 0)
    bad[str(s)] += 1
result = {"checkedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
          "checked": len(rows), "ok2xx3xx": ok, "byStatus": bad,
          "rows": [{"id": r["id"], "status": s} for r, (s, _) in zip(rows, out)]}
json.dump(result, open("scripts/recon/link_status_candidates.json", "w"))
print(json.dumps({"checked": len(rows), "ok": ok, "byStatus": bad, "seconds": round(time.time()-t0)}))
