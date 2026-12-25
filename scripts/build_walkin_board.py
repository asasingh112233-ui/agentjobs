#!/usr/bin/env python3
# Python mirror of build_walkin_board.mjs (byte-parity regenerator).
# The Node script runs in CI (npm run build); this mirror exists so the
# committed board.json can be regenerated on a machine without Node and so
# parity between the two implementations can be diff-checked. It replicates
# the same canonical rule: the site's own open-job filter and matchers
# (lib/job-topics.mjs regexes for agent-systems/evals/infrastructure, the
# exact 'mcp' tag for MCP, workMode 'Remote' for Remote).
import json, re, math
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED_LAST_VERIFIED = '2026-12-10'
RANGE_RE = re.compile(r'^\$(?:US\$)?([\d,.]+)(K)?\s*-\s*\$(?:US\$)?([\d,.]+)(K)?$', re.I)

def usd_range(s):
    m = RANGE_RE.match(str(s or ''))
    if not m: return None
    lo = float(m.group(1).replace(',', '')) * (1000 if m.group(2) else 1)
    hi = float(m.group(3).replace(',', '')) * (1000 if m.group(4) else 1)
    if lo > hi: return None
    return (int(lo), int(hi))

def js_round(x):
    return int(math.floor(x + 0.5))

def median(vals):
    v = sorted(vals); n = len(v)
    if not n: return None
    m = n // 2
    return v[m] if n % 2 else js_round((v[m-1] + v[m]) / 2)

def fmt_k(n): return '$%dK' % js_round(n / 1000)

data = json.load(open(ROOT / 'data' / 'jobs.json'))
jobs = data['jobs']
now = datetime.now(timezone.utc)
def is_open(j):
    if j.get('status') == 'closed': return False
    exp = j.get('expiresAt')
    if exp:
        try:
            if datetime.fromisoformat(exp.replace('Z', '+00:00')) <= now: return False
        except Exception: pass
    return True
open_jobs = [j for j in jobs if is_open(j)]

TOPIC_PATTERNS = {
    'agent-systems': r'agents?|agentic|orchestration|context management|memory|harness|tool calling|rag',
    'evals': r'evals?|observability|traces|opentelemetry|answer quality|simulation',
    'infrastructure': r'infrastructure|platform|distributed|sandbox|kubernetes|cloud|ci/cd|devops|gpu',
}
def hay(j): return str(j.get('title','')) + ' ' + ' '.join(str(t) for t in (j.get('tags') or []))
WORLD_SETS = {
    'w-agents': [j for j in open_jobs if re.search(TOPIC_PATTERNS['agent-systems'], hay(j), re.I)],
    'w-mcp': [j for j in open_jobs if any(str(t).lower() == 'mcp' for t in (j.get('tags') or []))],
    'w-evals': [j for j in open_jobs if re.search(TOPIC_PATTERNS['evals'], hay(j), re.I)],
    'w-infra': [j for j in open_jobs if re.search(TOPIC_PATTERNS['infrastructure'], hay(j), re.I)],
    'w-remote': [j for j in open_jobs if j.get('workMode') == 'Remote'],
}
WORLD_DEFS = [
    {'id': 'w-agents', 'n': 'WORLD 01', 'label': 'Agent systems', 'href': 'https://agent-jobs.pages.dev/jobs/agent-systems/'},
    {'id': 'w-mcp', 'n': 'WORLD 02', 'label': 'MCP · protocol floor', 'href': 'https://agent-jobs.pages.dev/jobs/mcp-engineer/'},
    {'id': 'w-evals', 'n': 'WORLD 03', 'label': 'Evals & observability', 'href': 'https://agent-jobs.pages.dev/jobs/evals/'},
    {'id': 'w-infra', 'n': 'WORLD 04', 'label': 'Platform & infrastructure', 'href': 'https://agent-jobs.pages.dev/jobs/infrastructure/'},
    {'id': 'w-remote', 'n': 'WORLD 05', 'label': 'Remote', 'href': 'https://agent-jobs.pages.dev/jobs/remote/'},
]

def role_entry(j):
    r = usd_range(j.get('salary'))
    fs = (j.get('firstSeenAt') or j.get('verifiedAt') or '')[:10]
    return {
        'id': j['id'], 'company': j['company'], 'title': j['title'], 'location': j.get('location') or '',
        'salary': j.get('salary') or '', 'salMid': js_round((r[0] + r[1]) / 2) if r else None,
        'url': 'https://agent-jobs.pages.dev/jobs/' + j['id'],
        'sourceUrl': j.get('sourceUrl') or '', 'applyUrl': j.get('applyUrl') or '',
        'verifiedAt': j.get('verifiedAt') or '', 'firstSeenAt': fs, 'hand': fs <= SEED_LAST_VERIFIED,
    }

def dedupe(pool):
    seen, out = set(), []
    for r in pool:
        if r['id'] in seen: continue
        seen.add(r['id']); out.append(r)
    return out

def pick_top3(pool):
    withpay = sorted([j for j in pool if j['salMid'] is not None],
                     key=lambda j: (-j['salMid'], j['verifiedAt'], j['title']))
    rest = sorted([j for j in pool if j['salMid'] is None],
                  key=lambda j: (j['verifiedAt'], j['title']), reverse=True)
    return (withpay + rest)[:3]

updated = data.get('updatedAt') or ''
updated_dt = datetime.fromisoformat(updated.replace('Z', '+00:00'))
rechecked_on = sorted((j.get('verifiedAt') or '')[:10] for j in jobs)[-1] if jobs else ''
cutoff = datetime.fromisoformat(updated.replace('Z', '+00:00'))
from datetime import timedelta
cutoff = (updated_dt - timedelta(days=7)).strftime('%Y-%m-%d')
hand = sum(1 for j in jobs if (j.get('firstSeenAt') or j.get('verifiedAt') or '')[:10] <= SEED_LAST_VERIFIED)
companies = sorted({j['company'] for j in jobs})
new_week = [j for j in jobs if (j.get('firstSeenAt') or '')[:10] >= cutoff]

worlds = []
for w in WORLD_DEFS:
    pool = dedupe([role_entry(j) for j in WORLD_SETS[w['id']]])
    mids = [usd_range(j['salary']) for j in pool]
    mids = [m for m in mids if m]
    stats = None
    if mids:
        mids_int = [js_round((lo + hi) / 2) for lo, hi in mids]
        stats = {'count': len(mids), 'median': median(mids_int),
                 'min': min(lo for lo, hi in mids), 'max': max(hi for lo, hi in mids)}
    worlds.append({
        **w, 'count': len(pool), 'salary': stats,
        'median': stats['median'] if stats else None,
        'rangeLow': stats['min'] if stats else None, 'rangeHigh': stats['max'] if stats else None,
        'postedBands': stats['count'] if stats else 0,
        'newCount': sum(1 for j in pool if j['firstSeenAt'] >= cutoff),
        'roles': pick_top3(pool),
    })

CURATED = {
    'w-agents': ['anthropic-staff-research-engineer-multi-agent-scaling', 'openai-software-engineer-cloud-agents', 'harvey-staff-software-engineer-agents'],
    'w-mcp': ['notion-staff-software-engineer-ai-agents', 'replit-staff-software-engineer-agent-platform', 'n8n-staff-platform-engineer-agentic-engineering'],
    'w-evals': ['cartesia-researcher-evals-sf', 'perplexity-mts-answer-quality-evals', 'firecrawl-research-engineer-evals'],
    'w-infra': ['openai-f763c6b3-5167-4a67-b691-4c3fa2c44156', 'openai-8f1b8c6b-b414-4026-a434-6ca32c3b3e0d', 'dropbox-8469714'],
    'w-remote': ['linear-12f8f208-0b9c-4569-bb3d-41c8a197029e', 'deepgram-research-staff-llms-remote', 'livekit-software-engineer-agents'],
}
by_id = {j['id']: j for j in jobs}
set_ids = {w: {j['id'] for j in s} for w, s in WORLD_SETS.items()}
cards, missing, foreign = {}, [], []
for wid, ids in CURATED.items():
    for jid in ids:
        j = by_id.get(jid)
        if not j:
            missing.append(jid); continue
        if jid not in set_ids[wid]:
            foreign.append(wid + ':' + jid); continue
        cards[jid] = {'world': wid, **role_entry(j), 'workMode': j.get('workMode') or '', 'seniority': j.get('seniority') or ''}
if missing: print('MISSING CURATED JOBS:', missing)
if foreign: print('CURATED CARD OUTSIDE ITS CANONICAL WORLD SET:', foreign)

by_co = {}
for j in jobs: by_co[j['company']] = by_co.get(j['company'], 0) + 1
hall = []
for name, count in sorted(by_co.items(), key=lambda kv: (-kv[1], kv[0]))[:12]:
    pool = dedupe([role_entry(j) for j in jobs if j['company'] == name])
    t3 = pick_top3(pool)
    hall.append({'name': name, 'count': count,
                 'url': 'https://agent-jobs.pages.dev/companies/' + re.sub(r'[^a-z0-9]', '', name.lower()) + '/', 'top3': t3})

board = {
    'updatedAt': updated, 'recheckedOn': rechecked_on,
    'stats': {'roles': len(open_jobs), 'companies': len(companies), 'hand': hand},
    'newThisWeek': len(new_week), 'newCutoff': cutoff,
    'worlds': worlds, 'hall': hall, 'cards': cards,
    'salaryNote': "Medians use one posted midpoint per unique role in that world's canonical set, US$ posted bands only; non-USD pay excluded, never converted.",
    'countNote': "World counts and role sets match the live category pages exactly: same open-job filter, same matchers the site itself uses (title+tags regexes for agent systems, evals and infrastructure, the mcp tag for MCP, work mode Remote for Remote). Topical worlds and Remote overlap by design; each count is that page's own listing size, unique by job id. Source of truth: the nightly ingest joined by job id.",
}
out = ROOT / 'public' / 'walkin' / 'data'
out.mkdir(parents=True, exist_ok=True)
(out / 'board.json').write_text(json.dumps(board, indent=1, ensure_ascii=False))

print('roles', board['stats']['roles'], 'companies', board['stats']['companies'], 'hand', hand)
print('updatedAt', updated, 'rechecked', rechecked_on, 'newThisWeek', board['newThisWeek'], 'cutoff', cutoff)
for w in worlds:
    s = w['salary']
    sal = ('median %s n=%d range %s-%s' % (fmt_k(s['median']), s['count'], fmt_k(s['min']), fmt_k(s['max']))) if s else 'no posted USD bands'
    print('%s %-24s count=%-5d new=%-4d %s' % (w['id'], w['label'], w['count'], w['newCount'], sal))
print('hall:', ', '.join('%s %d' % (h['name'], h['count']) for h in hall[:6]))
