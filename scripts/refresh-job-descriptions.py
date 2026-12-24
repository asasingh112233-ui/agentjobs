#!/usr/bin/env python3
"""Refresh optional full-description search data from the board's public ATS APIs.

This is intentionally separate from the jobs ingest: never add, remove, or
edit roles, and only cache description text when the original ID and title
match data/jobs.json. No API keys or paid services are used.
"""
import collections
import concurrent.futures
import gzip
import html
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import threading
from urllib.parse import urlparse, parse_qs

from ingest_ats import GREENHOUSE

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "data" / "description-cache"
ALLOWED_BOARD = re.compile(r"^[A-Za-z0-9_-]+$")
blocked = set()
lock = threading.Lock()


class PlainText(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.parts = []
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style'):
            self.skip += 1
        elif tag in ('p', 'div', 'br', 'li', 'h1', 'h2', 'h3', 'h4', 'tr'):
            self.parts.append(' ')

    def handle_endtag(self, tag):
        if tag in ('script', 'style') and self.skip:
            self.skip -= 1
        elif tag in ('p', 'div', 'li', 'td', 'h1', 'h2', 'h3', 'h4'):
            self.parts.append(' ')

    def handle_data(self, data):
        if not self.skip:
            self.parts.append(data)


def plain(value):
    if not isinstance(value, str) or not value:
        return ''
    parser = PlainText()
    parser.feed(html.unescape(value))
    return re.sub(r'\s+', ' ', ''.join(parser.parts)).strip()


def title_key(s):
    return re.sub(r'[^\w]+', '', str(s or '').casefold())


def target(job):
    source = urlparse(job.get('sourceUrl', ''))
    parts = source.path.strip('/').split('/')
    jid = job.get('id', '')
    code = job.get('sourceName')
    if code == 'Greenhouse':
        if source.hostname in ('boards.greenhouse.io', 'job-boards.greenhouse.io') and len(parts) >= 3 and parts[1] == 'jobs':
            slug, role = parts[0], parts[2]
        else:
            slug, _, role = jid.rpartition('-')
            # Custom-domain boards use the explicitly configured ingest slug;
            # no guessed company identifiers or arbitrary source-host requests.
            if slug not in GREENHOUSE:
                return None
            qid = parse_qs(source.query).get('gh_jid', [role])[0]
            if qid != role:
                return None
        if ALLOWED_BOARD.fullmatch(slug) and role.isdigit():
            return code, slug, role
    if code in ('Ashby', 'Lever') and source.hostname in ('jobs.ashbyhq.com', 'jobs.lever.co') and len(parts) >= 2:
        slug, role = parts[:2]
        if ALLOWED_BOARD.fullmatch(slug) and re.fullmatch(r'[a-fA-F0-9-]{36}', role):
            return code, slug, role
    if code == 'SmartRecruiters' and source.hostname == 'jobs.smartrecruiters.com' and len(parts) >= 2:
        slug = parts[0]
        role = jid.rpartition('-')[2]
        if ALLOWED_BOARD.fullmatch(slug) and role.isdigit():
            return code, slug, role
    return None


def get_json(url, provider):
    with lock:
        if provider in blocked:
            return None
    # Public, documented board APIs only; cap bytes/time, no auth or retries.
    r = subprocess.run(['curl', '--silent', '--show-error', '--max-time', '25',
                        '--max-filesize', '35000000', '--write-out', '\n%{http_code}', url],
                       capture_output=True)
    body, _, status = r.stdout.rpartition(b'\n')
    if status in (b'429', b'403'):
        with lock:
            blocked.add(provider)
        return None
    if r.returncode or status != b'200':
        return None
    try:
        return json.loads(body)
    except (ValueError, UnicodeError):
        return None


def full_text(provider, item):
    if provider == 'Greenhouse':
        return plain(item.get('content'))
    if provider == 'Ashby':
        return plain(item.get('descriptionPlain') or item.get('descriptionHtml'))
    if provider == 'Lever':
        parts = [item.get('descriptionPlain') or item.get('description'),
                 item.get('openingPlain') or item.get('opening'),
                 item.get('descriptionBodyPlain') or item.get('descriptionBody')]
        parts += [v for block in item.get('lists', []) for v in (block.get('text'), block.get('content'))]
        parts += [item.get('additionalPlain') or item.get('additional')]
        return ' '.join(dict.fromkeys(text for text in map(plain, parts) if text))
    if provider == 'SmartRecruiters':
        sections = item.get('jobAd', {}).get('sections', {})
        return ' '.join(text for section in sections.values() if isinstance(section, dict)
                        for text in (plain(section.get('title')), plain(section.get('text'))) if text)
    return ''


def fetch_group(group):
    (provider, slug, unique_role), jobs = group
    if provider == 'Greenhouse':
        data = get_json(f'https://boards-api.greenhouse.io/v1/boards/{slug}/jobs?content=true', provider)
        records = data.get('jobs', []) if isinstance(data, dict) else []
    elif provider == 'Ashby':
        data = get_json(f'https://api.ashbyhq.com/posting-api/job-board/{slug}', provider)
        records = data.get('jobs', []) if isinstance(data, dict) else []
    elif provider == 'Lever':
        data = get_json(f'https://api.lever.co/v0/postings/{slug}?mode=json', provider)
        records = data if isinstance(data, list) else []
    else:
        data = get_json(f'https://api.smartrecruiters.com/v1/companies/{slug}/postings/{unique_role}', provider)
        records = [data] if isinstance(data, dict) else []
    by_id = {str(r.get('id')): r for r in records if isinstance(r, dict)}
    result = {}
    for role, job in jobs:
        item = by_id.get(role)
        if not item:
            continue
        source_title = item.get('title') or item.get('name') or item.get('text')
        if title_key(source_title) != title_key(job.get('title')):
            continue
        txt = full_text(provider, item)
        if txt and len(txt) <= 50000:
            result[job['id']] = {'sourceUrl': job['sourceUrl'], 'title': job['title'], 'text': txt}
    return result


def write_cache(records):
    OUT.mkdir(parents=True, exist_ok=True)
    # Small deterministic compressed shards keep repository transfers bounded.
    # Replace only files this script owns.
    for old in OUT.glob('part-*.json.gz'):
        old.unlink()
    items = sorted(records.items())
    shards = []
    def pack(chunk):
        blob = gzip.compress(json.dumps(dict(chunk), ensure_ascii=False, separators=(',', ':')).encode('utf-8'), mtime=0)
        if len(blob) > 110000 and len(chunk) > 1:
            center = len(chunk) // 2
            pack(chunk[:center])
            pack(chunk[center:])
        else:
            shards.append(blob)
    if items:
        pack(items)
    for i, blob in enumerate(shards):
        (OUT / f'part-{i:02d}.json.gz').write_bytes(blob)
    return len(shards), sum(map(len, shards))


def main():
    jobs = json.loads((ROOT / 'data' / 'jobs.json').read_text())['jobs']
    groups = collections.defaultdict(list)
    for job in jobs:
        address = target(job)
        if address:
            provider, slug, role = address
            groups[(provider, slug, role if provider == 'SmartRecruiters' else '')].append((role, job))
    # If an API is unavailable, preserve previous text only for the exact same
    # recorded source and title, never join across a different role.
    previous = {}
    for part in OUT.glob('part-*.json.gz'):
        previous.update(json.loads(gzip.decompress(part.read_bytes())))
    fetched = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for n, records in enumerate(pool.map(fetch_group, groups.items()), 1):
            fetched.update(records)
            if n % 20 == 0 or n == len(groups):
                print(f'Checked {n}/{len(groups)} API groups; {len(fetched)} exact matches', flush=True)
    for job in jobs:
        record = previous.get(job['id'])
        if record and record.get('sourceUrl') == job.get('sourceUrl') and record.get('title') == job.get('title'):
            fetched.setdefault(job['id'], record)
    shards, bytes_ = write_cache(fetched)
    print(json.dumps({'roles': len(jobs), 'full_descriptions': len(fetched),
                      'shards': shards, 'compressed_bytes': bytes_, 'blocked_providers': sorted(blocked)}))


if __name__ == '__main__':
    main()
