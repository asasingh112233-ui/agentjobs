#!/usr/bin/env python3
"""Record the reconciliation's real link-check evidence in data/link_status.json.

415 of the 420 merged roles' apply URLs carry the bounded check's observed
status (scripts/recon/link_status_candidates.json, checkedAt
2026-12-27T16:01:34Z, 423/423 HTTP 200). The 5 whose committed URL differs
from the candidate fetch's URL shape (2 Perplexity Ashby, 3 Palantir Lever)
were rechecked once on 2026-12-27T16:47-16:48Z: all HTTP 200. No status is
inferred, and no existing entry is touched.
"""
import json, sys

jobs = json.load(open("data/jobs.json"))
new = {j["id"]: j["applyUrl"] for j in jobs["jobs"] if j.get("firstSeenAt") == "2026-12-27"}
cand = json.load(open("scripts/recon/candidates.json"))
id2url = {}
for b in cand["boards"]:
    for r in b.get("newCandidateRows", []):
        id2url[f"{b['slug']}-{r['atsId']}"] = r["url"]
lc = json.load(open("scripts/recon/link_status_candidates.json"))
st = {r["id"]: r["status"] for r in lc["rows"]}
recheck = json.load(open("/tmp/recheck5.json"))
rc_status, rc_ts = recheck["res"], recheck["ts"]

status = json.load(open("data/link_status.json"))
before = json.dumps(status, sort_keys=True)
added = 0
url2entry = {}
for jid, url in id2url.items():
    if jid in new and url == new[jid]:
        url2entry[url] = {"status": st[jid], "checkedAt": lc["checkedAt"], "failures": 0}
for jid, url in new.items():
    if url in url2entry:
        entry = url2entry[url]
    else:
        assert jid in rc_status, f"no observed status for {jid}"
        s = rc_status[jid]
        assert isinstance(s, int) and 200 <= s < 400, (jid, s)
        entry = {"status": s, "checkedAt": rc_ts[jid], "failures": 0}
    assert url not in status, f"already present: {url}"
    status[url] = entry
    added += 1
unchanged = json.dumps({k: v for k, v in status.items() if k not in new.values()}, sort_keys=True) == before
print("added:", added, "existing entries unchanged:", unchanged, "total:", len(status))
if len(sys.argv) > 1 and sys.argv[1] == "write":
    assert unchanged and added == 420
    json.dump(status, open("data/link_status.json", "w"), separators=(",", ":"))
    print("WROTE data/link_status.json")
