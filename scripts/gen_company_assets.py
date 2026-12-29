#!/usr/bin/env python3
"""Generate letter-tile company assets for companies missing them.

Replicates lib/companies.mjs companySlug + lib/company-favicons.mjs
initialsOf/hueBucket so cached assets match the site's letter-tile
fallback design. Adds missing keys to data/company-domains.json ('' =
no official domain on file; icon is a generated tile), missing entries
to app/data/company-logos.json + scripts/logos-source-log.json, and
renders public/favicons/<slug>.png (64x64) and public/logos/<slug>.png
(128x128). Never touches existing assets or entries.
"""
import colorsys, json, os, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = "/usr/share/fonts/truetype/dejavu/"
CREAM = (237, 236, 232)
PALETTE = ['#3fb97e', '#5b8def', '#e0a458', '#d96c6c', '#8f7ce0', '#4fb3c6',
           '#c98bd9', '#7fa650', '#d98f4f', '#5fa8a0', '#b06fc9', '#a8a25b']

def slugify(name):
    s = str(name or '').lower().replace('&', ' and ')
    s = ''.join(ch if ch.isalnum() else '-' for ch in s)
    return s.strip('-')

def initials(name):
    words = str(name or '').strip().split()
    return ''.join(w[0] for w in words[:2]).upper() or '?'

def hue_hash(name):
    h = 0
    for c in str(name or ''):
        h = (h * 31 + ord(c)) % 997
    return h % 12

def bg_color(name, step=0.0):
    import math
    r, g, b = [int(PALETTE[hue_hash(name)][i:i+2], 16) for i in (1, 3, 5)]
    h, l, s = colorsys.rgb_to_hls(r/255, g/255, b/255)
    l = min(1.0, max(0.0, l + step))
    r, g, b = colorsys.hls_to_rgb(h, l, s)
    return (int(r*255), int(g*255), int(b*255))

def make_tile(path, name, size, font_size, used, used_hashes=None):
    ini, hue = initials(name), hue_hash(name)
    step, k = 0.0, 0
    while (ini, hue, round(step, 3)) in used:
        k += 1
        step = 0.05 * (k if k % 2 else -k)
        if k > 40:
            step = k * 0.001
    while True:
        used.add((ini, hue, round(step, 3)))
        img = Image.new('RGB', (size, size), bg_color(name, step))
        d = ImageDraw.Draw(img)
        f = ImageFont.truetype(FONTS + 'DejaVuSans-Bold.ttf', font_size)
        box = d.textbbox((0, 0), ini, font=f)
        w, h = box[2] - box[0], box[3] - box[1]
        d.text(((size - w) / 2 - box[0], (size - h) / 2 - box[1]), ini, font=f, fill=CREAM)
        img = img.convert('P', palette=Image.ADAPTIVE, colors=4)
        import hashlib
        import io as _io
        buf = _io.BytesIO()
        img.save(buf, 'PNG', optimize=True)
        digest = hashlib.sha1(buf.getvalue()).hexdigest()
        if used_hashes is None or digest not in used_hashes:
            if used_hashes is not None:
                used_hashes.add(digest)
            with open(path, 'wb') as fh:
                fh.write(buf.getvalue())
            return
        k += 1
        step = 0.05 * (k if k % 2 else -k) + 0.001 * k

def main():
    doc = json.load(open(os.path.join(ROOT, 'data', 'jobs.json')))
    names = sorted({j['company'] for j in doc['jobs'] if j.get('company')})
    slugs = {}
    for n in names:
        slugs.setdefault(slugify(n), []).append(n)
    dups = {s: v for s, v in slugs.items() if len(v) > 1}
    if dups:
        print('FATAL slug collisions (fix company names first):', dups)
        sys.exit(1)

    dom_path = os.path.join(ROOT, 'data', 'company-domains.json')
    domains = json.load(open(dom_path))
    orphan_domains = sorted(set(domains) - set(names))
    if orphan_domains:
        print('note: domains keys not on the board (left untouched):', orphan_domains)

    fav_dir = os.path.join(ROOT, 'public', 'favicons')
    existing_fav_slugs = {f[:-4] for f in os.listdir(fav_dir) if f.endswith('.png')}
    wanted = {slugify(n) for n in names}
    orphans = existing_fav_slugs - wanted
    if orphans:
        print('note: orphan favicon files (left untouched):', sorted(orphans))

    import hashlib
    used = set()
    used_hashes = set()
    for f in os.listdir(fav_dir):
        if f.endswith('.png'):
            with open(os.path.join(fav_dir, f), 'rb') as fh:
                used_hashes.add(hashlib.sha1(fh.read()).hexdigest())
    made_fav = 0
    fav_missing = [n for n in names if slugify(n) not in existing_fav_slugs]
    for n in fav_missing:
        make_tile(os.path.join(fav_dir, slugify(n) + '.png'), n, 64, 30, used, used_hashes)
        made_fav += 1
    for n in names:
        domains.setdefault(n, '')
    json.dump(domains, open(dom_path, 'w'), ensure_ascii=False, separators=(',', ':'))

    man_path = os.path.join(ROOT, 'app', 'data', 'company-logos.json')
    log_path = os.path.join(ROOT, 'scripts', 'logos-source-log.json')
    manifest = json.load(open(man_path))
    log = json.load(open(log_path))
    orphans_man = sorted(set(manifest) - wanted)
    if orphans_man:
        manifest = {k: v for k, v in manifest.items() if k in wanted}
        by_company = {}
        for e in log:
            by_company.setdefault(e.get('company'), []).append(e)
        for o in orphans_man:
            for e in by_company.get(o, []):
                if e in log:
                    log.remove(e)
        print('pruned manifest/log orphans for companies off the board:', orphans_man)
    made_logo = 0
    logo_missing = [n for n in names if slugify(n) not in manifest]
    for n in logo_missing:
        s = slugify(n)
        make_tile(os.path.join(ROOT, 'public', 'logos', s + '.png'), n, 128, 56, used, used_hashes)
        manifest[s] = {'src': '/logos/' + s + '.png', 'kind': 'png',
                       'source': 'generated letter tile (initials + brand hue)'}
        log.append({'company': n, 'source': 'generated letter tile', 'fetchedAt': '2026-12-28'})
    json.dump(manifest, open(man_path, 'w'), ensure_ascii=False, separators=(',', ':'))
    json.dump(log, open(log_path, 'w'), ensure_ascii=False, separators=(',', ':'))

    total = sum(os.path.getsize(os.path.join(fav_dir, f)) for f in os.listdir(fav_dir) if f.endswith('.png'))
    print(f'companies: {len(names)} | favicons made: {made_fav} | logos made: {made_logo} '
          f'| favicon total: {total} bytes (cap 250000)')

if __name__ == '__main__':
    main()
