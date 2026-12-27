#!/usr/bin/env python3
"""Data-only merge for the Dec 27 reconciliation.

Re-fetches the six authorized boards with the repo's own ingest fetchers,
applies the repo's engineering gate and the repo's exact dedupe semantics,
keeps only link-verified candidates, appends them to the LIVE dataset, and
touches nothing else: no deletions, no edits to existing rows, no cap on
counts. Writes data/jobs.json in the same minified shape ingest uses.
"""
import json, re, sys, time, datetime
sys.path.insert(0, "scripts")
import ingest_ats as ing
from role_filter import is_engineering
from source_summary import build_source_summary, hand_verified_count

BOARDS = [("openai", ing.ashby_jobs, "ashby"), ("anthropic", ing.gh_jobs, "greenhouse"),
          ("stripe", ing.gh_jobs, "greenhouse"), ("databricks", ing.gh_jobs, "greenhouse"),
          ("perplexity", ing.ashby_jobs, "ashby"), ("palantir", ing.lever_jobs, "lever")]

TODAY = ing.TODAY
NOW = ing.NOW

def norm_url(u):
    u = str(u or "").strip()
    u = re.sub(r"/application/?$", "", u)
    u = re.sub(r"/+$", "", u)
    return u.lower()

def key(j):
    return (j.get("company", ""), re.sub(r"\s+", " ", j.get("title", "")).strip().lower(),
            (j.get("location") or "").strip().lower())

link = json.load(open("scripts/recon/link_status_candidates.json"))
ok_ids = {r["id"] for r in link["rows"] if isinstance(r["status"], int) and 200 <= r["status"] < 400}

live = json.load(open("data/jobs.json"))
old = live.get("jobs", [])
snapshot = json.dumps(old, sort_keys=True)  # to prove old rows untouched

seen = {norm_url(j.get("applyUrl") or j.get("sourceUrl")) for j in old}
seen_keys = {key(j) for j in old}
merged = list(old)
added = []
per_source = {}
for slug, fn, provider in BOARDS:
    rows = fn(slug)
    new_here = 0
    for j in rows:
        if not j.get("applyUrl") or not j.get("title"):
            continue
        if not is_engineering(j["title"])[0]:
            continue
        nu, k = norm_url(j["applyUrl"]), key(j)
        if nu in seen or k in seen_keys:
            continue
        if j["id"] not in ok_ids:
            continue
        seen.add(nu); seen_keys.add(k); merged.append(j); added.append(j["id"])
        new_here += 1
    per_source[f"{slug} ({provider})"] = new_here

# security hardening, identical to ingest_ats.main()
_CTRL = re.compile(r"[\x00-\x1f\x7f]")
_ANGLE = re.compile(r"[<>]")
def sanitize(v, n=200):
    v = _ANGLE.sub("", _CTRL.sub(" ", str(v or "")))
    v = re.sub(r"\s+", " ", v).strip()
    return v[:n].rsplit(" ", 1)[0] if len(v) > n else v
def safe_url(u):
    u = str(u or "").strip()
    return u if re.match(r"^https://[^\s]+$", u) and len(u) <= 2048 else ""
for j in merged:
    if j["id"] not in set(added):
        continue
    if not j.get("firstSeenAt"): j["firstSeenAt"] = TODAY
    if not j.get("verificationHistory"): j["verificationHistory"] = [TODAY]
    for f in ("title", "location", "salary", "seniority", "company", "sourceName"):
        if j.get(f): j[f] = sanitize(j[f])
    for f in ("applyUrl", "sourceUrl", "companyUrl"):
        if j.get(f) and not safe_url(j[f]): j[f] = ""

unchanged = json.dumps(merged[:len(old)], sort_keys=True) == snapshot
print("existing rows byte-identical:", unchanged)
print("added per source:", json.dumps(per_source))
print("TOTAL:", len(merged), "(was", len(old), ")")
print("companies:", len({j.get('company') for j in merged}))
if len(sys.argv) > 1 and sys.argv[1] == "write":
    assert unchanged, "existing rows would change; aborting"
    live["jobs"] = merged
    live["updatedAt"] = TODAY
    live["lastVerifiedAt"] = NOW
    live["sourceSummary"] = build_source_summary(merged, hand_verified=hand_verified_count(old), rechecked_on=TODAY)
    json.dump(live, open("data/jobs.json", "w"), separators=(",", ":"))
    json.dump({"added": added, "perSource": per_source, "total": len(merged),
               "before": len(old), "writtenAt": NOW},
              open("scripts/recon/merge_result.json", "w"), indent=1)
    print("WROTE data/jobs.json")
