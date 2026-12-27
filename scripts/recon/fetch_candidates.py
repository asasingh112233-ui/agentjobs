#!/usr/bin/env python3
"""Read-only candidate fetch for the Dec 27 reconciliation.

Pulls the six authorized official ATS boards named in the brief, applies the
repo's engineering-only gate (scripts/role_filter.py), and diffs against the
LIVE /data/jobs.json. Writes evidence JSON only; touches no data file.
"""
import json, re, sys, time, urllib.request

sys.path.insert(0, "scripts")
from role_filter import is_engineering

UA = {"User-Agent": "AgentJobs-recon/1.0 (read-only verification)"}

def get(url, timeout=30):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())

def norm(s):
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", (s or "").lower()).split())

def norm_url(u):
    u = (u or "").split("?")[0].rstrip("/").lower()
    return u

BOARDS = [
    ("openai",     "ashby",      "openai",      878),
    ("anthropic",  "greenhouse", "anthropic",   738),
    ("stripe",     "greenhouse", "stripe",      722),
    ("databricks", "greenhouse", "databricks",  717),
    ("perplexity", "ashby",      "perplexity",  153),
    ("palantir",   "lever",      "palantir",    315),
]

def fetch(provider, slug):
    if provider == "greenhouse":
        d = get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=false")
        out = []
        for j in d.get("jobs", []):
            out.append({
                "atsId": str(j.get("id")), "title": j.get("title", ""),
                "location": (j.get("location") or {}).get("name", ""),
                "url": j.get("absolute_url"), "updated": j.get("updated_at"),
            })
        return out
    if provider == "lever":
        d = get(f"https://api.lever.co/v0/postings/{slug}?mode=json")
        out = []
        for j in d:
            out.append({
                "atsId": str(j.get("id")), "title": j.get("text", ""),
                "location": ((j.get("categories") or {}).get("location") or ""),
                "url": j.get("hostedUrl") or j.get("applyUrl"), "updated": j.get("createdAt") and time.strftime("%Y-%m-%d", time.gmtime(j["createdAt"]/1000)),
            })
        return out
    if provider == "ashby":
        d = get(f"https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=false")
        out = []
        for j in (d.get("jobs") or []):
            out.append({
                "atsId": str(j.get("id")), "title": j.get("title", ""),
                "location": j.get("location") or "", "url": j.get("jobUrl") or j.get("applyUrl"),
                "updated": j.get("publishedAt") and str(j["publishedAt"])[:10],
            })
        return out
    raise ValueError(provider)

live = json.load(open("data/jobs.json"))
live_jobs = live["jobs"] if isinstance(live, dict) and "jobs" in live else live
live_ids = {j["id"] for j in live_jobs}
live_urls = {norm_url(j.get("applyUrl") or j.get("url")) for j in live_jobs if j.get("applyUrl") or j.get("url")}
live_keys = {(norm(j.get("company")), norm(j.get("title")), norm(j.get("location"))) for j in live_jobs}

report = {"generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "boards": [], "totals": {}}
new_all, gate_all = [], []
tot_raw = tot_gatepass = tot_gatereject = tot_dupe = tot_new = 0
for slug, provider, board_slug, smoke in BOARDS:
    try:
        rows = fetch(provider, board_slug)
    except Exception as e:
        report["boards"].append({"slug": slug, "provider": provider, "smokeExpected": smoke, "error": str(e)})
        continue
    gate_pass, gate_reject = [], []
    for r in rows:
        keep, reason = is_engineering(r["title"])
        (gate_pass if keep else gate_reject).append({**r, "gateReason": reason})
    new = []
    for r in gate_pass:
        k = (norm(PRETTY := slug.title()), norm(r["title"]), norm(r["location"]))
        url_n = norm_url(r["url"])
        rid = f"{slug}-{r['atsId']}"
        if rid in live_ids or url_n in live_urls or (norm(slug.lower()), norm(r["title"]), norm(r["location"])) in live_keys:
            continue
        new.append(r)
    report["boards"].append({
        "slug": slug, "provider": provider, "smokeExpected": smoke,
        "raw": len(rows), "gatePass": len(gate_pass), "gateReject": len(gate_reject),
        "dupesVsLive": len(gate_pass) - len(new), "newCandidates": len(new),
        "gateRejectSamples": [r["title"] for r in gate_reject[:8]],
        "newCandidateRows": new,
    })
    new_all += new
    tot_raw += len(rows); tot_gatepass += len(gate_pass); tot_gatereject += len(gate_reject)
    tot_dupe += len(gate_pass) - len(new); tot_new += len(new)

report["totals"] = {"raw": tot_raw, "gatePass": tot_gatepass, "gateReject": tot_gatereject,
                    "dupesVsLive": tot_dupe, "newCandidates": tot_new}
json.dump(report, open("scripts/recon/candidates.json", "w"), indent=1)
# CSV for the new candidates only
import csv
with open("scripts/recon/new_candidates.csv", "w", newline="") as f:
    w = csv.writer(f); w.writerow(["company","slug","provider","atsId","title","location","url","updated","gateReason"])
    for b in report["boards"]:
        for r in b.get("newCandidateRows", []):
            w.writerow([b["slug"].title(), b["slug"], b["provider"], r["atsId"], r["title"], r["location"], r["url"], r.get("updated") or "", r["gateReason"]])
print(json.dumps(report["totals"]))
for b in report["boards"]:
    print(b["slug"], b["provider"], "raw", b.get("raw"), "gatePass", b.get("gatePass"), "reject", b.get("gateReject"), "new", b.get("newCandidates"), "err", b.get("error"))
