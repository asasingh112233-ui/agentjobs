#!/usr/bin/env python3
"""Ingest open roles straight from companies' own ATS job-board APIs (free, public).
Every listing comes back live from the ATS = the opening exists right now.
Phase 1: bounded batch per run. Writes data/jobs.json, keeps the hand-curated 49."""
import json, re, sys, time, datetime, html, urllib.request, concurrent.futures as cf

from source_summary import build_source_summary, hand_verified_count
from role_filter import is_engineering

UA = {"User-Agent": "Mozilla/5.0 (compatible; AgentJobs-ingest/1.0)"}
TODAY = datetime.date.today().isoformat()
NOW = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

def get(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "ignore"))

def clean(s, n=220):
    """ATS feeds double-encode HTML (the body arrives as &lt;h2&gt;...), so unescape
    BEFORE stripping tags, then unescape once more for any second-layer entities."""
    if not s: return ""
    s = str(s)
    s = html.unescape(s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    s = re.sub(r"<[^>]+>", " ", s)
    s = re.sub(r"\s+", " ", s).replace("&amp;", "&").replace("&#39;", "'").replace("&nbsp;", " ").strip()
    return s[:n].rsplit(" ", 1)[0] if len(s) > n else s

def seniority(title):
    t = title.lower()
    if re.search(r"\b(vp|vice president|head of)\b", t): return "Director & above"
    if re.search(r"\b(director)\b", t): return "Director & above"
    if re.search(r"\b(staff|principal)\b", t): return "Staff & Lead"
    if re.search(r"\b(lead)\b", t): return "Staff & Lead"
    if re.search(r"\b(senior|sr\.?)\b", t): return "Senior"
    if re.search(r"\b(junior|jr\.?|entry|graduate|associate)\b", t): return "Entry"
    if re.search(r"\bintern", t): return "Internship"
    return ""

# Brand-exact display names: title-casing a slug mangles brands like n8n.
PRETTY = {"n8n": "n8n", "openai": "OpenAI", "mui": "MUI", "e2b": "e2b", "huggingface": "Hugging Face", "boschgroup": "Bosch Group", "hmgroup": "HM Group", "metgroup": "Met Group", "coreweave": "CoreWeave", "ziprecruiter": "ZipRecruiter", "physicalintelligence": "Physical Intelligence", "gitlab": "GitLab", "buzzfeed": "BuzzFeed", "fivetran": "Fivetran", "freshworks": "Freshworks", "netskope": "Netskope"}

def pretty(slug):
    if slug in PRETTY: return PRETTY[slug]
    return re.sub(r"[-_]+", " ", slug).title().strip()

def work_mode(title, loc, remote_flag=False):
    if "(hybrid)" in (title or "").lower(): return "Hybrid"
    hay = f"{title} {loc or ''}".lower()
    if remote_flag or "remote" in hay: return "Remote"
    if "hybrid" in hay: return "Hybrid"
    return "Onsite"

GREENHOUSE = """stripe doordash robinhood coinbase nubank wayfair clip flexport plaid dropbox
reddit2 23andme duolingo twilio lyft pinterest airbnb databricks anthropic coupang cloudflare mongodb
rippling carvana elastic figma squarespace binance sofi axiom awin gradle scout24 seesaw b12 emarketer
broadlume genius netflix plaid zetwerk instacart roblox brex doximity intercom buzzfeed verkada nuro
ziprecruiter twitch asana gitlab datadog starburst fivetran coreweave figure netskope monzo""".split()
LEVER = """netflix box palantir cred groww zepto meesho jupiter-money zetwerk slice zeta khatabook
moco breathe""".split()
ASHBY = """openai n8n MUI linear perplexity together langchain groq huggingface bentoml
stainless oreilly benchling airbyte snowflake anyscale physicalintelligence vanta warp""".split()
WORKABLE = """bayutdubizzle broadlume mytutor wallapop postman"""
SMART = """ServiceNow wework Bosch BoschGroup Coface HMGroup HoYoverse metgroup sgs canva swiggy freshworks"""

def gh_jobs(slug):
    d = get(f"https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true")
    out = []
    for j in d.get("jobs", []):
        out.append({
            "id": f"{slug}-{j.get('id')}", "title": j.get("title", ""), "company": pretty(slug),
            "companyUrl": "", "location": (j.get("location") or {}).get("name", ""),
            "workMode": work_mode(j.get("title", ""), (j.get("location") or {}).get("name", "")),
            "employmentType": "Full-time", "salary": "", "seniority": seniority(j.get("title", "")),
            "tags": [], "summary": clean((j.get("content") or "")[:400]),
            "applyUrl": j.get("absolute_url", ""), "sourceUrl": j.get("absolute_url", ""),
            "sourceName": "Greenhouse", "verifiedAt": TODAY, "featured": False})
    return out

def lever_jobs(slug):
    d = get(f"https://api.lever.co/v0/postings/{slug}?mode=json")
    out = []
    for j in d if isinstance(d, list) else []:
        cat = j.get("categories") or {}
        loc = cat.get("location", "")
        et = {"Full-time": "Full-time", "Part-time": "Part-time", "Contract": "Contract", "Internship": "Internship"}.get(cat.get("commitment", ""), "Full-time")
        out.append({
            "id": f"{slug}-{j.get('id')}", "title": j.get("text", ""), "company": pretty(slug),
            "companyUrl": "", "location": loc, "workMode": work_mode(j.get("text", ""), loc),
            "employmentType": et, "salary": "", "seniority": seniority(j.get("text", "")),
            "tags": [], "summary": clean(j.get("descriptionPlain", "")),
            "applyUrl": j.get("applyUrl") or j.get("hostedUrl", ""), "sourceUrl": j.get("hostedUrl", ""),
            "sourceName": "Lever", "verifiedAt": TODAY, "featured": False})
    return out

def ashby_jobs(slug):
    d = get(f"https://api.ashbyhq.com/posting-api/job-board/{slug}?includeCompensation=true")
    out = []
    for j in d.get("jobs", []):
        loc = j.get("location", "")
        comp = j.get("compensation") or {}
        sal = str(comp.get("scrapeableCompensationSalarySummary") or "").strip()
        if not sal and comp.get("compensationPeriodSummary"): sal = str(comp["compensationPeriodSummary"]).strip()
        et = {"FullTime": "Full-time", "PartTime": "Part-time", "Contract": "Contract", "Internship": "Internship"}.get(j.get("employmentType", ""), "Full-time")
        out.append({
            "id": f"{slug.lower()}-{j.get('id')}", "title": j.get("title", ""), "company": pretty(slug),
            "companyUrl": "", "location": loc,
            "workMode": work_mode(j.get("title", ""), loc, bool(j.get("isRemote"))),
            "employmentType": et, "salary": sal, "seniority": seniority(j.get("title", "")),
            "tags": [], "summary": "",
            "applyUrl": f"https://jobs.ashbyhq.com/{slug}/{j.get('id')}", "sourceUrl": f"https://jobs.ashbyhq.com/{slug}/{j.get('id')}",
            "sourceName": "Ashby", "verifiedAt": TODAY, "featured": False})
    return out

def smart_jobs(slug):
    out = []
    for off in (0, 100, 200):
        d = get(f"https://api.smartrecruiters.com/v1/companies/{slug}/postings?limit=100&offset={off}")
        items = d.get("content", [])
        out.extend(items)
        if len(items) < 100: break
    comp_name = pretty(slug)
    res = []
    for j in out:
        locobj = j.get("location") or {}
        loc = ", ".join(x for x in [locobj.get("city"), locobj.get("country")] if x)
        ref = j.get("refNumber", "")
        if not ref: continue
        res.append({
            "id": f"{slug.lower()}-{j.get('id')}", "title": j.get("name", ""), "company": comp_name,
            "companyUrl": "", "location": loc,
            "workMode": work_mode(j.get("name", ""), loc, bool(locobj.get("remote"))),
            "employmentType": "Full-time", "salary": "", "seniority": seniority(j.get("name", "")),
            "tags": [], "summary": "",
            "applyUrl": f"https://jobs.smartrecruiters.com/{j.get('company', {}).get('identifier', slug)}/{ref}",
            "sourceUrl": f"https://jobs.smartrecruiters.com/{j.get('company', {}).get('identifier', slug)}/{ref}",
            "sourceName": "SmartRecruiters", "verifiedAt": TODAY, "featured": False})
    return res

def workable_jobs(slug):
    d = get(f"https://apply.workable.com/api/v1/widget/accounts/{slug}?details=true")
    out = []
    for j in d.get("jobs", []):
        loc = j.get("location", {})
        locname = ", ".join(x for x in [loc.get("city"), loc.get("country")] if x) or (loc.get("name") or "")
        url = j.get("url") or f"https://{slug}.applytojob.com/apply/{j.get('shortlink','')}"
        out.append({
            "id": f"{slug.lower()}-{j.get('id')}", "title": j.get("title", ""), "company": pretty(slug),
            "companyUrl": "", "location": locname,
            "workMode": work_mode(j.get("title", ""), locname, bool(loc.get("telecommuting"))),
            "employmentType": {"full_time": "Full-time", "part_time": "Part-time", "contractor": "Contract", "intern": "Internship", "temporary": "Contract", "other": "Full-time"}.get((j.get("type") or "").lower(), "Full-time"),
            "salary": "", "seniority": seniority(j.get("title", "")),
            "tags": [], "summary": "",
            "applyUrl": url, "sourceUrl": url,
            "sourceName": "Workable", "verifiedAt": TODAY, "featured": False})
    return out

PROVIDERS = [("greenhouse", GREENHOUSE, gh_jobs), ("lever", LEVER, lever_jobs),
             ("ashby", ASHBY, ashby_jobs), ("smartrecruiters", SMART.split(), smart_jobs),
             ("workable", WORKABLE.split(), workable_jobs)]

def main(limit_per_board=400):
    counts, new_jobs = {}, []
    for name, slugs, fn in PROVIDERS:
        got, boards = [], 0
        def one(s):
            try: return (s, fn(s))
            except Exception:
                return (s, None)
        with cf.ThreadPoolExecutor(max_workers=12) as ex:
            for s, jobs in ex.map(one, slugs):
                if jobs is None: continue
                if not jobs: continue
                boards += 1
                got.extend(jobs[:limit_per_board])
        counts[name] = (boards, len(got))
        new_jobs.extend(got)
    data = json.load(open("data/jobs.json"))
    old = data.get("jobs", [])
    def _norm_url(u):
        u = str(u or "").strip()
        u = re.sub(r"/application/?$", "", u)  # canonical hand-verified urls carry /application
        u = re.sub(r"/+$", "", u)
        return u.lower()

    def _key(j):
        return (j.get("company", ""), re.sub(r"\s+", " ", j.get("title", "")).strip().lower(),
                (j.get("location") or "").strip().lower())

    seen = {_norm_url(j.get("applyUrl") or j.get("sourceUrl")) for j in old}
    seen_keys = {_key(j) for j in old}
    merged = list(old)
    dupes = 0
    non_eng = 0
    for j in new_jobs:
        if not j.get("applyUrl") or not j.get("title"): continue
        # Engineering-only gate: sales, product, design, program-management,
        # support, HR, finance and ops titles never enter the board.
        if not is_engineering(j["title"])[0]:
            non_eng += 1
            continue
        nu, key = _norm_url(j["applyUrl"]), _key(j)
        if nu in seen or key in seen_keys: dupes += 1; continue
        seen.add(nu); seen_keys.add(key); merged.append(j)
    totals = {name: c[1] for name, c in counts.items()}
    parts = []
    label = {"greenhouse": "Greenhouse", "lever": "Lever", "ashby": "Ashby", "smartrecruiters": "SmartRecruiters", "workable": "Workable"}
    for name in ("greenhouse", "lever", "ashby", "smartrecruiters", "workable"):
        b, n = counts[name]
        if b: parts.append(f"{label[name]} ({b} boards, {n} roles)")
    # Store titles/locations with collapsed whitespace so card labels, dedupe keys
    # and search tokens never carry stray leading/trailing spaces from ATS feeds.
    def _norm_ws(v):
        return re.sub(r"\s+", " ", str(v or "")).strip()
    for j in merged:
        if j.get("title"): j["title"] = _norm_ws(j["title"])
        if j.get("location"): j["location"] = _norm_ws(j["location"])
    # Security hardening: ATS/employer-supplied strings are untrusted input that
    # gets embedded in HTML pages, hrefs, sitemaps and MCP responses. Strip control
    # characters and angle brackets from free-text fields, cap lengths, and accept
    # only well-formed https:// URLs for outbound links.
    _CTRL = re.compile(r"[\x00-\x1f\x7f]")
    _ANGLE = re.compile(r"[<>]")
    def _sanitize(v, n=200):
        v = _ANGLE.sub("", _CTRL.sub(" ", str(v or "")))
        v = re.sub(r"\s+", " ", v).strip()
        return v[:n].rsplit(" ", 1)[0] if len(v) > n else v
    def _safe_url(u):
        u = str(u or "").strip()
        return u if re.match(r"^https://[^\s]+$", u) and len(u) <= 2048 else ""
    for j in merged:
        for f in ("title", "location", "salary", "seniority", "company", "sourceName"):
            if j.get(f): j[f] = _sanitize(j[f])
        for f in ("applyUrl", "sourceUrl", "companyUrl"):
            if j.get(f) and not _safe_url(j[f]): j[f] = ""
    data["jobs"] = merged
    data["updatedAt"] = TODAY
    data["lastVerifiedAt"] = NOW
    data["sourceSummary"] = build_source_summary(merged, hand_verified=hand_verified_count(old), rechecked_on=TODAY)
    # Minified JSON: same data, every field, ~25% fewer bytes for builders and agents.
    json.dump(data, open("data/jobs.json", "w"), separators=(",", ":"))
    print("counts per provider (boards, roles):", counts)
    print("dupes skipped:", dupes)
    print("non-engineering titles skipped:", non_eng)
    print("TOTAL merged:", len(merged))

if __name__ == "__main__":
    main()
