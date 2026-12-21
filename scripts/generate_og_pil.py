#!/usr/bin/env python3
"""PIL fallback for scripts/generate_og_images.py: renders the same 1200x630
poster for any job missing its PNG, no browser needed. Same look: dark card,
cream text, green accent, serif title."""
import json, os, sys, textwrap
from datetime import datetime, timezone
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "jobs.json")
OUT = os.path.join(ROOT, "public", "og", "jobs")
W, H = 1200, 630
BG, FG, DIM, GREEN = (11, 13, 18), (237, 236, 232), (237, 236, 232), (63, 185, 126)

F = "/usr/share/fonts/truetype/"
sans   = F + "dejavu/DejaVuSans.ttf"
sansb  = F + "dejavu/DejaVuSans-Bold.ttf"
serif  = F + "dejavu/DejaVuSerif.ttf"

def dim(c, a): return (c[0], c[1], c[2], a)

def draw_job(job, checked):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    x, y = 64, 56
    d.text((x, y), "Agent", font=ImageFont.truetype(sansb, 26), fill=FG)
    w1 = d.textlength("Agent", font=ImageFont.truetype(sansb, 26))
    d.text((x + w1, y), "Jobs", font=ImageFont.truetype(sansb, 26), fill=GREEN)
    kick = "VERIFIED ROLE"
    kf = ImageFont.truetype(sans, 18)
    kw = d.textlength(kick, font=kf)
    for i, ch in enumerate(kick):  # manual letterspacing
        d.text((W - 64 - kw + i * (kw / max(len(kick) - 1, 1)), y + 2), ch, font=kf, fill=GREEN)
    # salary
    sal = job.get("salary") or ""
    if sal:
        sf = ImageFont.truetype(sansb, 40)
        d.text((x, y + 92), sal, font=sf, fill=FG)
    else:
        sf = ImageFont.truetype(sans, 26)
        d.text((x, y + 98), "Salary not listed", font=sf, fill=(150, 150, 148))
    # title (serif, wrapped to 3 lines)
    tf = ImageFont.truetype(serif, 56)
    lines = []
    for word in job.get("title", "").split():
        cand = (lines[-1] + " " + word) if lines else word
        if d.textlength(cand, font=tf) <= W - 128:
            if lines: lines[-1] = cand
            else: lines.append(cand)
        else:
            if len(lines) >= 3: break
            lines.append(word)
    ty = y + 92 + (52 if sal else 44) + 16
    for i, line in enumerate(lines[:3]):
        d.text((x, ty + i * 62), line, font=tf, fill=FG)
    # meta near bottom
    meta_f = ImageFont.truetype(sans, 24)
    comp = job.get("company", "")
    loc = job.get("location", "")
    my = H - 48 - 84
    d.text((x, my), comp + "  ·  " + loc, font=meta_f, fill=dim(FG, 190))
    # foot rule + text + mode pill
    d.line((x, H - 104, W - 64, H - 104), fill=(60, 62, 68), width=1)
    foot_f = ImageFont.truetype(sans, 18)
    d.text((x, H - 84), f"agent-jobs.pages.dev  ·  apply link checked {checked}", font=foot_f, fill=(160, 160, 158))
    mode = (job.get("workMode") or "").upper()
    if mode:
        pf = ImageFont.truetype(sans, 16)
        pw = d.textlength(mode, font=pf)
        px1, py1 = W - 64 - pw - 24, H - 92
        d.rounded_rectangle((px1, py1, W - 64, H - 60), radius=16, outline=dim(GREEN, 128), width=1)
        d.text((px1 + 12, py1 + 5), mode, font=pf, fill=GREEN)
    return img

def main():
    import argparse
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int, default=0, help="render at most N missing images (0 = all)")
    args = ap.parse_args()
    data = json.load(open(DATA, encoding="utf-8"))
    jobs = data["jobs"]
    checked = ""
    lva = data.get("lastVerifiedAt", "")
    if lva:
        try:
            checked = datetime.strptime(lva, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc).strftime("%d %b")
        except ValueError:
            checked = lva[:10]
    os.makedirs(OUT, exist_ok=True)
    made = 0
    for job in jobs:
        if args.limit and made >= args.limit:
            break
        png = os.path.join(OUT, job["id"] + ".png")
        if os.path.isfile(png):
            continue
        img = draw_job(job, checked)
        # Palette PNG: flat dark card + text, so 256 colors is visually
        # identical and ~3x smaller than a truecolor PNG.
        img.quantize(colors=256, method=2).convert("P").save(png, "PNG", optimize=True)
        made += 1
        print("rendered", job["id"])
    print(f"OG PIL fallback: {made} rendered")

if __name__ == "__main__":
    main()
