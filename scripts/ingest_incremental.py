#!/usr/bin/env python3
"""Incremental daily ingest for AgentJobs (official, public, free ATS APIs only).

Extends scripts/ingest_ats.py for the daily verification loop. Every source in
data/ingest_sources.json is a company's own ATS job-board API endpoint
(Greenhouse board API, Lever postings API, Ashby posting API, SmartRecruiters
public API): one polite GET per source per run, no auth, no anti-bot
workarounds, no paid services. Because every listing is read live from the
ATS, a listing that disappears from its source board on two consecutive
successful polls is closed, and only then removed. Transient link failures
(404s, timeouts, rate limits) never remove or invalidate anything.

Per run it:
  1. selects a bounded slice of sources: boards that currently hold members
     in data/jobs.json first (so removal detection stays fresh), then
     never-polled boards (largest estimated supply first), then the
     least-recently-polled, up to --budget,
  2. fetches each selected source once, applies the unchanged
     engineering-only gate (scripts/role_filter.py) and the dedupe keys
     (normalized apply URL + normalized company/title/location),
  3. inserts at most --max-insert net-new roles (round-robin across boards
     so growth spreads over many employers, never one giant board),
  4. removes roles whose source board no longer lists them (two consecutive
     successful polls; hand-verified seed roles are exempt),
  5. writes data/jobs.json atomically, updates the source registry,
     data/ingest_membership.json (per-source member snapshots) and
     data/ingest_log.json (per-run new/removed/rejected/unknown/net ledger),
  6. prints one machine-readable summary line.

Run order in the daily loop: ingest_incremental.py -> check_apply_links.py
-> refresh_verified.py. A candidate is published only after its own apply
link returns a final 2xx (200-299 except 202) at ingest time; anything else
is quarantined in data/ingest_pending.json with evidence and rechecked on
later runs (>=48h apart, small per-run cap, max 5 attempts then
data/ingest_dead.json). "Verified" always means a live, tested apply link.
Role ids follow a URL-safe route-id contract (provider token + native id, or
token + sha1 of the canonical URL when the board has no native id): never a
raw URL, never a slash or percent sign (Dec 27 2026 fix, Dot CI audit).

Usage:
  python3 scripts/ingest_incremental.py [--budget 1000] [--max-insert 300]
        [--enrich 1500] [--concurrency 20] [--dry-run]
"""
import json, os, re, sys, time, datetime, socket, hashlib, urllib.parse, urllib.request, urllib.error, concurrent.futures as cf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from ingest_ats import clean, pretty, seniority, work_mode, lever_jobs, ashby_jobs, smart_jobs, UA
from role_filter import is_engineering
from source_summary import build_source_summary, hand_verified_count

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TODAY = datetime.date.today().isoformat()
NOW = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
SOURCES = os.path.join(HERE, "data", "ingest_sources.json")
MEMBERSHIP = os.path.join(HERE, "data", "ingest_membership.json")
LOG = os.path.join(HERE, "data", "ingest_log.json")
PENDING = os.path.join(HERE, "data", "ingest_pending.json")
DEADQ = os.path.join(HERE, "data", "ingest_dead.json")
SEED_LAST_VERIFIED = "2026-12-10"  # hand-verified seed cutoff (source_summary.py)

CTRL = re.compile(r"[\x00-\x1f\x7f]")
ANGLE = re.compile(r"[<>]")


def safe_id(raw):
    """Slug-safe id: lowercase, [a-z0-9-] only. The /jobs/[slug] route is a single
    segment, so an id must never contain a slash or % (a slash id breaks the id
    lookup at render time and crashes the whole build)."""
    s = re.sub(r"[^a-z0-9-]+", "-", str(raw).lower()).strip("-")
    return s[:120].rstrip("-")


def derive_id(u):
    """Fallback id from an apply URL: drop scheme+host, join path segments with '-'
    (jobs.lever.co/palantir/<uuid> -> palantir-<uuid>). Keeps the {token}-{atsId}
    shape so source_of() membership mapping keeps working."""
    try:
        path = urllib.parse.urlparse(u).path.strip("/")
    except Exception:
        path = str(u)
    return safe_id(path)


def sanitize(v, n=200):
    v = ANGLE.sub("", CTRL.sub(" ", str(v or "")))
    v = re.sub(r"\s+", " ", v).strip()
    return v[:n].rsplit(" ", 1)[0] if len(v) > n else v


def safe_url(u):
    u = str(u or "").strip()
    return u if re.match(r"^https://[^\s]+$", u) and len(u) <= 2048 else ""


def get(url, timeout=25):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode("utf-8", "ignore"))


def gh_list(token):
    """Greenhouse board API, metadata only (no ?content=true): light on the ATS."""
    d = get(f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs")
    out = []
    for j in d.get("jobs", []):
        loc = (j.get("location") or {}).get("name", "")
        url = j.get("absolute_url", "")
        out.append({"token": token, "atsId": str(j.get("id", "")), "title": j.get("title", ""),
                    "location": loc, "applyUrl": url, "summary": None,
                    "workMode": work_mode(j.get("title", ""), loc), "employmentType": "Full-time",
                    "salary": "", "sourceName": "Greenhouse"})
    return out


def gh_detail(token, ghid):
    d = get(f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs/{ghid}")
    return clean((d.get("content") or "")[:400])


def recruitee_list(token):
    d = get(f"https://{token}.recruitee.com/api/offers/")
    return [{"token": token, "atsId": str(o.get("id", "")), "title": o.get("title", ""),
             "location": ", ".join(x for x in [o.get("city"), o.get("country")] if x),
             "applyUrl": o.get("careers_url", ""), "summary": None,
             "workMode": work_mode(o.get("title", ""), (o.get("location") or o.get("country") or "")),
             "employmentType": "Full-time", "salary": "", "sourceName": "Recruitee"}
            for o in d.get("offers", [])]


FETCHERS = {"greenhouse": gh_list, "lever": lambda t: [_std(j, "Lever") for j in lever_jobs(t)],
            "ashby": lambda t: [_std(j, "Ashby") for j in ashby_jobs(t)],
            "smartrecruiters": lambda t: [_std(j, "SmartRecruiters") for j in smart_jobs(t)],
            "recruitee": recruitee_list}
PLATFORM_LABEL = {"greenhouse": "Greenhouse", "lever": "Lever", "ashby": "Ashby",
                  "smartrecruiters": "SmartRecruiters", "recruitee": "Recruitee"}


def _std(j, label):
    """Normalize a record built by ingest_ats helpers into a candidate row."""
    return {"token": "", "atsId": "", "title": j.get("title", ""), "location": j.get("location", ""),
            "applyUrl": j.get("applyUrl") or j.get("sourceUrl", ""), "summary": j.get("summary") or None,
            "workMode": j.get("workMode", ""), "employmentType": j.get("employmentType", "Full-time"),
            "salary": j.get("salary", ""), "seniority": j.get("seniority", ""), "sourceName": label}


def fetch_one(src):
    fn = FETCHERS.get(src["platform"])
    if not fn:
        return src, None, "unsupported_platform"
    try:
        return src, fn(src["token"]), None
    except urllib.error.HTTPError as e:
        return src, None, "http_%d" % e.code
    except Exception as e:
        return src, None, type(e).__name__


def norm_url(u):
    u = str(u or "").strip()
    u = re.sub(r"/application/?$", "", u)
    u = re.sub(r"/+$", "", u)
    return u.lower()


def key_of(j):
    return (j.get("company", ""), re.sub(r"\s+", " ", j.get("title", "")).strip().lower(),
            (j.get("location") or "").strip().lower())


VERIFY_UA = (UA.get("User-Agent") if isinstance(UA, dict) else UA) + " AgentJobsLinkCheck/1.0"

def verify_apply(url, timeout=10):
    """One polite GET. Returns the int HTTP status, or a short error string.
    A redirect that lands on a job-board error page (URL contains error=true)
    is NOT a success: it is returned as "redirect-error-page" (unknown), never
    as a 2xx, so it can never pass the verification gate."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": VERIFY_UA, "Accept": "*/*"}, method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            final = ""
            try:
                final = resp.geturl() or ""
            except Exception:
                final = ""
            if "error=true" in final.lower():
                return "redirect-error-page"
            return resp.status
    except urllib.error.HTTPError as exc:
        try:
            final = exc.geturl() or ""
        except Exception:
            final = ""
        if "error=true" in final.lower():
            return "redirect-error-page"
        return exc.code
    except (socket.timeout, TimeoutError):
        return "timeout"
    except Exception as exc:
        return "error: %s" % type(exc).__name__

def verified_code(status):
    """Verified = a final 2xx. 202 is nonfinal; 3xx/4xx/5xx/errors never are."""
    return isinstance(status, int) and 200 <= status < 300 and status != 202

def verify_batch(urls, conc):
    urls = list(urls)
    out = {}
    with cf.ThreadPoolExecutor(max_workers=conc) as ex:
        for u, st in zip(urls, ex.map(verify_apply, urls)):
            out[u] = st
    return out

def ats_closure_receipt(job, reg, k):
    """Official ATS statement that a role is gone, required before removal.
    Greenhouse: the per-job board API returning 404 (Job not found). Boards
    without a verified per-job endpoint: the receipt is the role's absence
    from two consecutive successful GETs of the official board listing, and
    the receipt row names that endpoint. Any unclear or still-listed official
    answer returns None, which holds the job (never removed) until evidence
    exists."""
    platform, token = k.split(":", 1)
    jid = str(job.get("id", ""))
    if not jid.lower().startswith(token.lower() + "-"):
        return None
    ats_id = jid[len(token) + 1:]
    if platform == "greenhouse":
        st = verify_apply(f"https://boards-api.greenhouse.io/v1/boards/{token}/jobs/{ats_id}", timeout=10)
        if st == 404:
            return {"kind": "greenhouse-job-api-404", "http": 404}
        return None
    return {"kind": "official-board-list-absence-x2", "platform": platform,
            "endpoint": f"official {platform} board listing (two consecutive successful polls)"}


def canonical_slug(name):
    """Company-page slug (lib/companies.mjs companySlug). One display name per slug."""
    s = str(name or '').lower().replace('&', ' and ')
    s = ''.join(ch if ch.isalnum() else '-' for ch in s)
    return s.strip('-')


def urlsafe_id(tok, url):
    """Deterministic URL-safe id: provider token + 16 hex chars of sha1 of the
    canonical URL. Route-id contract: ids never contain '/', '%' or spaces."""
    h = hashlib.sha1(str(norm_url(url)).encode()).hexdigest()[:16]
    tok = re.sub(r"[^A-Za-z0-9_-]", "-", str(tok))[:40].strip("-") or "src"
    return "%s-%s" % (tok, h)

def main():
    a = sys.argv[1:]
    def opt(flag, default):
        return int(a[a.index(flag) + 1]) if flag in a else default
    budget, max_insert, enrich, conc = opt("--budget", 1000), opt("--max-insert", 300), opt("--enrich", 1500), opt("--concurrency", 20)
    recheck_n, link_conc = opt("--recheck", 150), opt("--link-conc", 16)
    dry = "--dry-run" in a
    t0 = time.time()

    reg = {f'{e["platform"]}:{e["token"]}': e for e in json.load(open(SOURCES))}
    data = json.load(open(os.path.join(HERE, "data", "jobs.json")))
    jobs = data["jobs"]
    try: membership = json.load(open(MEMBERSHIP))
    except (OSError, ValueError): membership = {}
    try: log = json.load(open(LOG))
    except (OSError, ValueError): log = []
    try:
        _praw = json.load(open(PENDING))
    except (OSError, ValueError):
        _praw = []
    if isinstance(_praw, dict):
        pending_meta = {"updatedAt": _praw.get("updatedAt", ""), "note": _praw.get("note", "")}
        pending = _praw.get("entries", [])
    else:
        pending_meta = None
        pending = _praw
    try:
        _draw = json.load(open(DEADQ))
    except (OSError, ValueError):
        _draw = []
    if isinstance(_draw, dict):
        dead_meta = {"updatedAt": _draw.get("updatedAt", ""), "note": _draw.get("note", "")}
        deadq = _draw.get("entries", [])
    else:
        dead_meta = None
        deadq = _draw

    # Bounded recheck of quarantined candidates: rate-limit friendly (small
    # per-run cap, >=48h between attempts, max 5 attempts then dead-letter).
    now = datetime.datetime.now(datetime.timezone.utc)
    now_s = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    due = [q for q in pending if str(q.get("nextRecheckAt", "")) <= now_s][:recheck_n]
    promoted, dead_entries = [], []
    if due:
        statuses = verify_batch([q["job"]["applyUrl"] for q in due], link_conc)
        existing_ids = {j["id"] for j in jobs}
        existing_keys = {key_of(j) for j in jobs}
        promote_skipped_dupes = 0
        keep = []
        for q in due:
            st = statuses.get(q["job"]["applyUrl"])
            if verified_code(st):
                j = dict(q["job"]); j["verifiedAt"] = TODAY; j["verificationHistory"] = [TODAY]
                if j["id"] in existing_ids or key_of(j) in existing_keys:
                    # The board already holds this role from an earlier sighting:
                    # promoting the quarantined copy again would duplicate the row
                    # (the fresh-roles dedupe never sees the pending path). Drop
                    # the pending entry; the existing row keeps its own history.
                    promote_skipped_dupes += 1
                    continue
                existing_ids.add(j["id"]); existing_keys.add(key_of(j))
                promoted.append(j)
            else:
                q["attempts"] = int(q.get("attempts", 0)) + 1
                q["lastStatus"] = st if isinstance(st, int) else str(st)[:60]
                q["lastCheckedAt"] = NOW
                if q["attempts"] >= 5:
                    dead_entries.append(q)
                else:
                    q["nextRecheckAt"] = (now + datetime.timedelta(hours=48)).strftime("%Y-%m-%dT%H:%M:%SZ")
                    keep.append(q)
        due_ids = {id(q) for q in due}
        pending = [q for q in pending if id(q) not in due_ids] + keep
        deadq = (deadq + dead_entries)[-2000:]
    jobs = jobs + promoted

    # Map every existing job to its registry source by longest id prefix.
    by_token = {}
    for k, e in reg.items():
        by_token.setdefault(e["token"].lower(), []).append(k)
    def source_of(job):
        jid = str(job.get("id", "")).lower()
        for tok, keys in by_token.items():
            if jid.startswith(tok + "-"):
                return keys[0]
        return None
    held = {}
    for j in jobs:
        k = source_of(j)
        if k: held.setdefault(k, 0); held[k] += 1

    # Selection: sources holding members first, then unpolled (big boards first), then stalest.
    polled = [(k, e) for k, e in reg.items() if e.get("lastPolled")]
    fresh = [k for k in reg if k not in dict(polled)]
    fresh.sort(key=lambda k: -reg[k].get("roles", 0))
    polled.sort(key=lambda kv: kv[1]["lastPolled"])
    ordered, seen_sel = [], set()
    for k in held:
        if k in reg and k not in seen_sel: ordered.append(k); seen_sel.add(k)
    for k in fresh + [k for k, _ in polled]:
        if k not in seen_sel: ordered.append(k); seen_sel.add(k)
    selected = ordered[:budget]

    fetched, results, errors = 0, [], {}
    with cf.ThreadPoolExecutor(max_workers=conc) as ex:
        for src, rows, err in ex.map(fetch_one, [reg[k] for k in selected]):
            k = f'{src["platform"]}:{src["token"]}'
            if err:
                errors[k] = err
                e = reg[k]
                e["fails"] = int(e.get("fails", 0)) + 1
                e["lastError"] = err
                if e["fails"] >= 3: e["active"] = False
                continue
            fetched += 1
            e = reg[k]
            e["fails"] = 0; e["lastOk"] = TODAY; e["lastPolled"] = TODAY
            e["roles"] = len(rows)
            results.append((k, rows))

    # Engineering gate + dedupe.
    seen_urls = {norm_url(j.get("applyUrl") or j.get("sourceUrl")) for j in jobs}
    seen_keys = {key_of(j) for j in jobs}
    cands = []
    rejected = 0
    for k, rows in results:
        for r in rows:
            if not r.get("applyUrl") or not r.get("title"): continue
            if not r.get("seniority"): r["seniority"] = seniority(r["title"])
            if not is_engineering(r["title"])[0]:
                rejected += 1; continue
            r["_src"] = k
            cands.append(r)
    cands.sort(key=lambda r: (r["_src"], str(r.get("atsId") or r.get("applyUrl"))))
    fresh_roles, dupes = [], 0
    batch_urls, batch_keys = set(), set()
    for r in cands:
        nu, key = norm_url(r["applyUrl"]), (pretty(reg[r["_src"]]["token"]), re.sub(r"\s+", " ", r["title"]).strip().lower(), (r.get("location") or "").strip().lower())
        if nu in seen_urls or nu in batch_urls or key in seen_keys or key in batch_keys:
            dupes += 1; continue
        batch_urls.add(nu); batch_keys.add(key)
        fresh_roles.append(r)

    # Round-robin across boards, then cap.
    per_src, capped = {}, []
    for r in fresh_roles: per_src.setdefault(r["_src"], []).append(r)
    pools = list(per_src.values())
    i = 0
    while len(capped) < max_insert and any(pools):
        for p in pools:
            if p and len(capped) < max_insert:
                capped.append(p.pop(0))
        i += 1

    # Greenhouse detail enrichment (descriptions) for a bounded subset of new roles.
    gh_new = [r for r in capped if r["sourceName"] == "Greenhouse" and r.get("token") and r.get("atsId")]
    to_enrich = gh_new[:enrich]

    def _try(r):
        try:
            return gh_detail(r["token"], r["atsId"])
        except Exception:
            return None

    enrich_skipped = len(gh_new) - len(to_enrich)
    if to_enrich:
        with cf.ThreadPoolExecutor(max_workers=8) as ex:
            for r, got in zip(to_enrich, ex.map(_try, to_enrich)):
                if got:
                    r["summary"] = got

    def _try(r):
        try:
            return gh_detail(r["token"], r["atsId"])
        except Exception:
            return None

    # Pre-publication apply-link gate (Dec 27 2026, Dot audit): a candidate is
    # published only after its own apply link returns a final 2xx in this
    # run. Anything else (202/3xx/403/429/404/timeout) is quarantined in
    # data/ingest_pending.json with its evidence and rechecked on later
    # runs; it is never published unverified.
    company_by_slug = {}
    for _j in jobs:
        company_by_slug.setdefault(canonical_slug(_j.get("company", "")), _j.get("company", ""))
    link_status = verify_batch([r["applyUrl"] for r in capped], link_conc)
    taken_ids = {str(j.get("id", "")) for j in jobs}
    built = []
    for r in capped:
        tok = reg[r["_src"]]["token"]
        summary = r.get("summary")
        j = {"id": safe_id(f'{tok}-{r["atsId"]}' if r.get("atsId") else derive_id(r["applyUrl"])),
             "title": sanitize(r["title"]), "company": pretty(tok), "companyUrl": "",
             "location": sanitize(r.get("location") or ""), "workMode": r.get("workMode") or "Onsite",
             "employmentType": r.get("employmentType") or "Full-time", "salary": sanitize(r.get("salary") or "", 100),
             "seniority": r.get("seniority") or "", "tags": [], "summary": sanitize(summary or "", 400),
             "applyUrl": safe_url(r["applyUrl"]), "sourceUrl": safe_url(r["applyUrl"]),
             "sourceName": r["sourceName"], "verifiedAt": "", "featured": False,
             "firstSeenAt": TODAY, "verificationHistory": []}
        if not j["id"] or not j["applyUrl"] or not j["title"]: continue
        if j["id"] in taken_ids: continue
        taken_ids.add(j["id"])
        # Company-name canonicalization: two display names must never map to one
        # company page. Adopt the name the live board already uses for this slug.
        _slug = canonical_slug(j["company"])
        if _slug in company_by_slug and company_by_slug[_slug] != j["company"]:
            j["company"] = company_by_slug[_slug]
        built.append((r, j))
    new_jobs, quarantined_now = [], []
    for r, j in built:
        st = link_status.get(r["applyUrl"])
        if verified_code(st):
            j["verifiedAt"] = TODAY; j["verificationHistory"] = [TODAY]
            new_jobs.append(j)
        else:
            q = dict(j); q["verifiedAt"] = ""; q["verificationHistory"] = []
            quarantined_now.append({"job": q, "firstSeenAt": TODAY,
                "lastStatus": st if isinstance(st, int) else str(st)[:60], "lastCheckedAt": NOW,
                "attempts": 0,
                "nextRecheckAt": (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=48)).strftime("%Y-%m-%dT%H:%M:%SZ")})
    pending.extend(quarantined_now)

    # Removal: source-absence on TWO CONSECUTIVE SUCCESSFUL polls. Errored
    # sources never enter `results`, so their membership row (ids + absence
    # map) is left untouched and none of their roles can be called absent.
    # First absence on a successful poll is recorded with its date; reappearance
    # clears it; a second consecutive absence on a later successful poll makes
    # the role a removal candidate, which is then gated on an official ATS
    # closure receipt (no receipt = held, kept listed). Per-job evidence is
    # recorded in the ingest log either way. The pre-seed hand-verified set is
    # never touched (firstSeenAt <= SEED_LAST_VERIFIED).
    removed, removal_evidence = [], []
    for k, rows in results:
        cur_ids = {f'{reg[k]["token"]}-{r["atsId"]}' for r in rows if r.get("atsId")}
        prev = membership.get(k) or {}
        prev_ids = {str(i).lower() for i in (prev.get("ids") or [])}
        prev_absent = {str(i).lower(): d for i, d in (prev.get("absent") or {}).items()}
        cur_lower = {str(i).lower() for i in cur_ids}
        newly_absent, confirmed_gone = {}, []
        for g in prev_ids - cur_lower:
            newly_absent[g] = TODAY
        for g, d in prev_absent.items():
            if g in cur_lower:
                continue  # reappeared: absence record cleared
            if d and d != TODAY:
                confirmed_gone.append(g)
            else:
                newly_absent.setdefault(g, d or TODAY)
        membership[k] = {"lastOk": TODAY, "ids": sorted(cur_ids), "absent": newly_absent}
        if not confirmed_gone:
            continue
        gone_set = set(confirmed_gone)
        cand = [j for j in jobs
                if j["id"].lower() in gone_set
                and (j.get("firstSeenAt") or "")[:10] > SEED_LAST_VERIFIED]
        for j in cand:
            last_st = j.get("linkStatus")
            last_st_s = last_st if isinstance(last_st, int) else (str(last_st)[:60] if last_st else "none")
            receipt = ats_closure_receipt(j, reg, k)
            if receipt:
                removed.append(j["id"])
                removal_evidence.append({"id": j["id"], "company": j.get("company", ""),
                    "title": j.get("title", ""), "firstSeenAt": j.get("firstSeenAt", ""),
                    "absenceFirstSeen": prev_absent.get(j["id"].lower(), ""), "absenceConfirmed": TODAY,
                    "lastStatus": last_st_s, "receipt": receipt})
            else:
                removal_evidence.append({"id": j["id"], "held": "no official ATS closure receipt; kept listed",
                    "absenceFirstSeen": prev_absent.get(j["id"].lower(), ""), "absenceConfirmed": TODAY,
                    "lastStatus": last_st_s})
    removed_set = {r.lower() for r in removed}
    if removed_set:
        jobs = [j for j in jobs if j["id"].lower() not in removed_set]

    # Insert with per-role summary already set above.
    merged = jobs + new_jobs
    for j in merged:
        for f in ("title", "location", "salary", "seniority", "company", "sourceName"):
            if j.get(f): j[f] = sanitize(j[f])
        for f in ("applyUrl", "sourceUrl", "companyUrl"):
            if j.get(f) and not safe_url(j[f]): j[f] = ""

    net = len(new_jobs) + len(promoted) - len(removed)
    data["jobs"] = merged
    data["updatedAt"] = TODAY
    data["lastVerifiedAt"] = NOW
    data["sourceSummary"] = build_source_summary(merged, hand_verified=hand_verified_count(jobs), rechecked_on=TODAY)

    entry = {"runAt": NOW, "budget": len(selected), "polled": fetched, "errors": len(errors),
             "errorKinds": {},
             "fetched": fetched, "rejected": rejected, "dupes": dupes, "new": len(new_jobs),
             "removed": len(removed), "net": net, "total": len(merged), "enrichSkipped": enrich_skipped,
             "linkOk": len(new_jobs), "linkQuarantined": len(quarantined_now),
             "pendingRechecked": len(due), "promotedFromPending": len(promoted),
             "deadLettered": len(dead_entries), "pendingTotal": len(pending),
             "promoteSkippedDuplicates": len(due) and (promote_skipped_dupes if due else 0) or 0,
             "removalEvidence": removal_evidence,
             "seconds": round(time.time() - t0, 1)}
    log.append(entry); log[:] = log[-60:]

    if dry:
        print(json.dumps(entry))
        return
    for path, payload in ((os.path.join(HERE, "data", "jobs.json"), data), (SOURCES, list(reg.values())),
                          (MEMBERSHIP, membership), (LOG, log),
                    (PENDING, ({"updatedAt": now_s, "note": pending_meta.get("note", "") if pending_meta else "", "entries": pending} if pending_meta is not None else pending)),
                    (DEADQ, ({"updatedAt": now_s, "note": dead_meta.get("note", "") if dead_meta else "Dead-letter queue: quarantined candidates that exhausted max 5 recheck attempts", "entries": deadq} if dead_meta is not None else deadq))):
        tmp = path + ".tmp"
        with open(tmp, "w") as f:
            json.dump(payload, f, separators=(",", ":") if path.endswith("jobs.json") else None)
            f.write("\n")
        os.replace(tmp, path)
    print("INGEST %s polled=%d ok=%d err=%d rejected=%d dupes=%d new=%d(verified) quarantined=%d promoted=%d deadLettered=%d removed=%d net=%d total=%d" %
          (TODAY, len(selected), fetched, len(errors), rejected, dupes, len(new_jobs), len(quarantined_now), len(promoted), len(dead_entries), len(removed), net, len(merged)))


if __name__ == "__main__":
    main()
