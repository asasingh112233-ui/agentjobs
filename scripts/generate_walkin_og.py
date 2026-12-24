#!/usr/bin/env python3
"""Regenerates public/walkin/og/*.png (1200x630 share posters) from
public/walkin/data/board.json. Layout: dark card, cream Newsreader headline
with one italic accent word, per-world accent kicker, soft radial ellipse.
Headline segments are laid out sequentially (no overlap)."""
import json, os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1200, 630
BG = (5, 7, 13)
INK = (237, 236, 232)
BLUE = (159, 232, 112)
DIM = (160, 170, 190)
F = "/tmp/ogfonts"
sans   = F + "/IBMPlexSans-400.ttf"
sans600= F + "/IBMPlexSans-600.ttf"
serif  = F + "/Newsreader-600.ttf"
serifi = F + "/Newsreader-400-italic.ttf"

board = json.load(open(os.path.join(ROOT, "public/walkin/data/board.json")))
worlds = {w["id"]: w for w in board["worlds"]}
stats = board["stats"]

ACCENT = {
    "gateway":         (159, 232, 112),
    "agent-systems":   (159, 232, 112),
    "mcp":             (159, 232, 112),
    "evals":           (159, 232, 112),
    "infrastructure":  (159, 232, 112),
    "remote":          (159, 232, 112),
}

def fmt_usd(m):
    return "$%dK" % (m // 1000 + (1 if m % 1000 >= 500 else 0))

SPECS = []
SPECS.append({
    "file": "gateway.png", "accent": "gateway", "kicker": "GATEWAY",
    "segments": [("Walk ", 0), ("the floor", 1), (" where agents get built", 0)],
    "count": "%s verified open roles \u00b7 %d companies" % (f"{stats['roles']:,}", stats["companies"]),
    "sub": "Free, no signup. Every role links to the original posting.",
})
for wid, kicker, segs, sub in [
    ("w-agents", "AGENT SYSTEMS", [("Where ", 0), ("agent", 1), (" systems get built", 0)],
     "Orchestration, harnesses, multi-agent scale. Median posted pay %s."),
    ("w-mcp", "MCP", [("The ", 0), ("protocol", 1), (" floor", 0)],
     "Model Context Protocol: build the connective tissue. Median posted pay %s."),
    ("w-evals", "EVALS", [("Prove it ", 0), ("works", 1)],
     "Evals and observability: the roles that keep agents honest. Median posted pay %s."),
    ("w-infra", "INFRASTRUCTURE", [("The ", 0), ("machinery", 1), (" underneath", 0)],
     "Data, serving, security: what agents run on. Median posted pay %s."),
    ("w-remote", "REMOTE", [("Anywhere with a ", 0), ("terminal", 1)],
     "Remote-first agent engineering roles. Median posted pay %s."),
]:
    w = worlds[wid]
    SPECS.append({
        "file": {"w-agents":"agent systems","w-mcp":"mcp","w-evals":"evals","w-infra":"infrastructure","w-remote":"remote"}[wid] + ".png", "accent": {"w-agents":"agent-systems","w-mcp":"mcp","w-evals":"evals","w-infra":"infrastructure","w-remote":"remote"}[wid], "kicker": kicker,
        "segments": segs,
        "count": "%s verified roles" % f"{w['count']:,}",
        "sub": sub % fmt_usd(w["salary"]["median"]),
    })

def spaced(d, xy, text, font, fill, ls):
    x, y = xy
    for ch in text:
        d.text((x, y), ch, font=font, fill=fill)
        x += d.textlength(ch, font=font) + ls
    return x

def draw_card(spec):
    img = Image.new("RGB", (W, H), BG)
    acc = ACCENT[spec["accent"]]
    # soft radial ellipse
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    import math
    cx, cy, R = 620, 318, 505
    px = ov.load()
    for y in range(H):
        for x in range(W):
            dist = math.hypot(x - cx, y - cy)
            if dist < R:
                a = 26 * (1 - dist / R) ** 1.6
                px[x, y] = (acc[0], acc[1], acc[2], int(a))
    img = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
    d = ImageDraw.Draw(img)
    # border
    d.rectangle([24, 24, W - 25, H - 25], outline=(46, 52, 66), width=1)
    # masthead
    f_logo = ImageFont.truetype(sans600, 21)
    spaced(d, (64, 60), "AGENTJOBS", f_logo, INK, 3)
    f_sub = ImageFont.truetype(sans, 15)
    spaced(d, (64, 94), "WALK THE AI AGENT CAREER HUB", f_sub, DIM, 2)
    # headline: sequential layout, auto-fit width
    size = 88
    while True:
        fr = ImageFont.truetype(serif, size)
        fi = ImageFont.truetype(serifi, size + 4)
        total = sum(d.textlength(t, font=(fi if it else fr)) for t, it in spec["segments"])
        if total <= 1068 or size <= 40:
            break
        size -= 2
    x, ytop = 64, 218
    for t, it in spec["segments"]:
        f = fi if it else fr
        d.text((x, ytop), t, font=f, fill=BLUE if it else INK)
        x += d.textlength(t, font=f)
    # kicker
    f_kick = ImageFont.truetype(sans600, 20)
    spaced(d, (64, 396), spec["kicker"], f_kick, acc, 4)
    # count
    f_cnt = ImageFont.truetype(sans, 27)
    d.text((64, 434), spec["count"], font=f_cnt, fill=INK)
    # rule
    d.line([64, 490, 1136, 490], fill=(52, 58, 72), width=1)
    # subline (auto-shrink to one line)
    ssize = 31
    while True:
        fs = ImageFont.truetype(serifi, ssize)
        if d.textlength(spec["sub"], font=fs) <= 1068 or ssize <= 20:
            break
        ssize -= 1
    d.text((64, 512), spec["sub"], font=fs, fill=BLUE)
    # footer
    f_ft = ImageFont.truetype(sans, 17)
    d.text((64, 568), "agent-jobs.pages.dev/walkin  \u00b7  free, no signup", font=f_ft, fill=DIM)
    return img

out = os.path.join(ROOT, "public/walkin/og")
os.makedirs(out, exist_ok=True)
for spec in SPECS:
    draw_card(spec).save(os.path.join(out, spec["file"]), "PNG")
    print("wrote", spec["file"])
