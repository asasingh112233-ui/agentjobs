#!/usr/bin/env python3
"""Build public/walkin/data/board.json for the walk-in from the nightly ingest.

Single source of truth: data/jobs.json (the nightly ingest output). Fully
deterministic: no network calls. Counts, medians, new-flags and trust dates are
all derived from one deduplicated canonical world membership:

  - every role belongs to exactly ONE topical world, priority: MCP tag first,
    then evals, then infrastructure, then agent-systems;
  - Remote is a location cut over the whole board (its roles also sit in their
    topical world) and is disclosed as such;
  - each world's count, median pool and top-3 pool are the SAME set of unique
    role ids; one posted salary midpoint per unique role;
  - medians use posted USD bands only; non-USD pay is excluded, never converted.
"""
import json, re, sys, os, datetime, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SEED_LAST_VERIFIED = "2026-12-10"  # same rule as scripts/source_summary.py

TOPICS = [
    ("evals",          r"evals?|observability|traces|opentelemetry|answer quality|simulation"),
    ("infrastructure", r"infrastructure|platform|distributed|sandbox|kubernetes|cloud|ci/cd|devops|gpu"),
    ("agent-systems",  r"agents?|agentic|orchestration|context management|memory|harness|tool calling|rag"),
]

RANGE_RE = re.compile(r"^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$", re.I)

def usd_range(s):
    m = RANGE_RE.match(str(s or ""))
    if not m:
        return None
    low = float(m.group(1).replace(",", "")) * (1000 if m.group(2) else 1)
    high = float(m.group(3).replace(",", "")) * (1000 if m.group(4) else 1)
    if low > high:
        return None
    return (low, high)

def median(vals):
    v = sorted(vals)
    n = len(v)
    if not n:
        return None
    m = n // 2
    return v[m] if n % 2 else round((v[m-1] + v[m]) / 2)

def fmt_k(n):
    return "$%dK" % round(n / 1000)

def canonical_world(j):
    """One topical world per role, MCP tag first, then TOPICS order."""
    if "mcp" in [t.lower() for t in (j.get("tags") or [])]:
        return "w-mcp"
    searchable = (j.get("title", "") + " " + " ".join(j.get("tags") or [])).lower()
    for slug, pat in TOPICS:
        if re.search(pat, searchable, re.I):
            return {"evals": "w-evals", "infrastructure": "w-infra", "agent-systems": "w-agents"}[slug]
    return "w-agents"

WORLD_DEFS = [
    {"id": "w-agents", "n": "WORLD 01", "label": "Agent systems",
     "href": "https://agent-jobs.pages.dev/jobs/agent-systems/"},
    {"id": "w-mcp", "n": "WORLD 02", "label": "MCP · protocol floor",
     "href": "https://agent-jobs.pages.dev/jobs/mcp-engineer/"},
    {"id": "w-evals", "n": "WORLD 03", "label": "Evals & observability",
     "href": "https://agent-jobs.pages.dev/jobs/evals/"},
    {"id": "w-infra", "n": "WORLD 04", "label": "Platform & infrastructure",
     "href": "https://agent-jobs.pages.dev/jobs/infrastructure/"},
    {"id": "w-remote", "n": "WORLD 05", "label": "Remote",
     "href": "https://agent-jobs.pages.dev/jobs/remote/"},
]

def role_entry(j):
    r = usd_range(j.get("salary"))
    return {
        "id": j["id"],
        "company": j["company"],
        "title": j["title"],
        "location": j.get("location", ""),
        "salary": j.get("salary", ""),
        "salMid": round((r[0] + r[1]) / 2) if r else None,
        "url": "https://agent-jobs.pages.dev/jobs/" + j["id"],
        "sourceUrl": j.get("sourceUrl", ""),
        "applyUrl": j.get("applyUrl", ""),
        "verifiedAt": j.get("verifiedAt", ""),
        "firstSeenAt": (j.get("firstSeenAt") or j.get("verifiedAt", ""))[:10],
        "hand": (j.get("firstSeenAt") or j.get("verifiedAt", ""))[:10] <= SEED_LAST_VERIFIED,
    }

def dedupe(pool):
    """One entry per unique role id."""
    out, seen = [], set()
    for r in pool:
        if r["id"] in seen:
            continue
        seen.add(r["id"])
        out.append(r)
    return out

def pick_top3(pool):
    withpay = [j for j in pool if j["salMid"] is not None]
    withpay.sort(key=lambda j: (-j["salMid"], j["verifiedAt"], j["title"]))
    rest = [j for j in pool if j["salMid"] is None]
    rest.sort(key=lambda j: (j["verifiedAt"], j["title"]), reverse=True)
    return (withpay + rest)[:3]

def main():
    data = json.load(open(os.path.join(ROOT, "data", "jobs.json")))
    jobs = data["jobs"]
    updated = data.get("updatedAt") or ""
    updated_dt = datetime.datetime.fromisoformat(updated.replace("Z", "+00:00"))
    rechecked_on = max((j.get("verifiedAt", "") for j in jobs), default="")[:10]
    cutoff = (updated_dt - datetime.timedelta(days=7)).strftime("%Y-%m-%d")

    hand = sum(1 for j in jobs if (j.get("firstSeenAt") or j.get("verifiedAt", ""))[:10] <= SEED_LAST_VERIFIED)
    companies = sorted({j["company"] for j in jobs})
    new_week = [j for j in jobs if (j.get("firstSeenAt") or "")[:10] >= cutoff]

    # canonical membership: one topical world per unique role id
    buckets = collections.defaultdict(list)
    seen_ids = set()
    for j in jobs:
        if j["id"] in seen_ids:
            continue
        seen_ids.add(j["id"])
        buckets[canonical_world(j)].append(j)

    worlds = []
    for w in WORLD_DEFS:
        if w["id"] == "w-remote":
            pool = [j for j in jobs if j.get("workMode") == "Remote"]
            pool = dedupe([role_entry(j) for j in pool])
        else:
            pool = dedupe([role_entry(j) for j in buckets[w["id"]]])
        mids = [(j, usd_range(j.get("salary"))) for j in pool]
        mids = [(j, r) for j, r in mids if r is not None]  # posted USD bands only
        stats = None
        if mids:
            mvals = [round((lo + hi) / 2) for _, (lo, hi) in mids]
            stats = {
                "count": len(mvals),
                "median": median(mvals),
                "min": min(lo for _, (lo, _) in mids),
                "max": max(hi for _, (_, hi) in mids),
            }
        roles = pick_top3(pool)[:3]
        worlds.append({
            **w,
            "count": len(pool),
            "salary": stats,
            "median": stats["median"] if stats else None,
            "rangeLow": stats["min"] if stats else None,
            "rangeHigh": stats["max"] if stats else None,
            "postedBands": stats["count"] if stats else 0,
            "newCount": sum(1 for j in pool if j["firstSeenAt"] >= cutoff),
            "roles": roles,
        })

    CURATED = {
        "w-agents": ["anthropic-staff-research-engineer-multi-agent-scaling", "openai-software-engineer-cloud-agents", "harvey-staff-software-engineer-agents"],
        "w-mcp": ["notion-staff-software-engineer-ai-agents", "replit-staff-software-engineer-agent-platform", "n8n-staff-platform-engineer-agentic-engineering"],
        "w-evals": ["cartesia-researcher-evals-sf", "perplexity-mts-answer-quality-evals", "firecrawl-research-engineer-evals"],
        "w-infra": ["openai-f763c6b3-5167-4a67-b691-4c3fa2c44156", "openai-8f1b8c6b-b414-4026-a434-6ca32c3b3e0d", "dropbox-8469714"],
        "w-remote": ["linear-12f8f208-0b9c-4569-bb3d-41c8a197029e", "deepgram-research-staff-llms-remote", "livekit-software-engineer-agents"],
    }
    by_id = {j["id"]: j for j in jobs}
    cards = {}
    missing = []
    for wid, ids in CURATED.items():
        for jid in ids:
            j = by_id.get(jid)
            if not j:
                missing.append(jid); continue
            cards[jid] = {"world": wid, **role_entry(j), "workMode": j.get("workMode", ""), "seniority": j.get("seniority", "")}
    if missing:
        print("MISSING CURATED JOBS:", missing, file=sys.stderr)

    by_co = collections.Counter(j["company"] for j in jobs)
    hall = []
    for name, count in by_co.most_common(12):
        pool_jobs = [j for j in jobs if j["company"] == name]
        pool = dedupe([role_entry(j) for j in pool_jobs])
        vmap = {r["url"]: j.get("verifiedAt", "") for r, j in zip(pool, pool_jobs)}
        t3 = [dict(r, verifiedAt=vmap.get(r["url"], "")) for r in pick_top3(pool)[:3]]
        hall.append({"name": name, "count": count,
                     "url": "https://agent-jobs.pages.dev/companies/%s/" % re.sub(r"[^a-z0-9]", "", name.lower()),
                     "top3": t3})

    board = {
        "updatedAt": updated,
        "recheckedOn": rechecked_on,
        "stats": {"roles": len(seen_ids), "companies": len(companies), "hand": hand},
        "newThisWeek": len(new_week),
        "newCutoff": cutoff,
        "worlds": worlds,
        "hall": hall,
        "cards": cards,
        "salaryNote": "Medians use one posted midpoint per unique role, US$ posted bands only; non-USD pay excluded, never converted.",
        "countNote": "Each role is counted in exactly one topical world (MCP tag first, then evals, infrastructure, agent-systems), so topical counts do not repeat roles. Remote is a location cut over the whole board and overlaps the topical worlds. Board category pages may use broader listing rules, so their counts can differ.",
    }
    out = os.path.join(ROOT, "public", "walkin", "data")
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "board.json"), "w") as f:
        json.dump(board, f, indent=1, ensure_ascii=False)

    print("roles", board["stats"]["roles"], "companies", board["stats"]["companies"], "hand", hand)
    print("updatedAt", updated, "rechecked", rechecked_on, "newThisWeek", board["newThisWeek"], "cutoff", cutoff)
    for w in worlds:
        s = w["salary"]
        sal = ("median %s n=%d range %s-%s" % (fmt_k(s["median"]), s["count"], fmt_k(s["min"]), fmt_k(s["max"]))) if s else "no posted USD bands"
        print("%s %-24s count=%-5d new=%-4d %s" % (w["id"], w["label"], w["count"], w["newCount"], sal))
    print("hall:", ", ".join("%s %d" % (h["name"], h["count"]) for h in hall[:6]))

if __name__ == "__main__":
    main()
