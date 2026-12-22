#!/usr/bin/env python3
"""Generate crisp branded 1200x630 static PNG social cards for AgentJobs routes.

Uses the emerald v2 palette from app/v2.css and the repo's local variable
webfonts under public/fonts/ (Newsreader + IBM Plex Sans), rendered at 2x
resolution and LANCZOS-downsampled to exact 1200x630 PNGs.

Usage:
    python3 scripts/generate_social_cards.py
"""
import math
import os
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS_DIR = os.path.join(ROOT, "public", "fonts")
OUT_DIR = os.path.join(ROOT, "public", "og", "cards")

SCALE = 2
W, H = 1200, 630
SW, SH = W * SCALE, H * SCALE

# AgentJobs v2 emerald dark palette (from app/v2.css)
BG = (12, 22, 17)            # --bg: #0c1611
SURFACE_1 = (18, 33, 26)     # --surface-1: #12211a
SURFACE_2 = (24, 43, 34)     # --surface-2: #182b22
SURFACE_3 = (31, 54, 43)     # --surface-3: #1f362b
BORDER = (40, 69, 58)        # --border: #28453a
BORDER_STRONG = (94, 132, 116)  # --border-strong: #5e8474
TEXT = (238, 248, 242)       # --text: #eef8f2
TEXT_2 = (178, 200, 189)     # --text-2: #b2c8bd
MUTED = (147, 171, 159)      # --muted: #93ab9f
ACCENT = (131, 229, 188)     # --live: #83e5bc
ACCENT_SOFT = (23, 53, 42)   # --live-soft: #17352a
ACCENT_BD = (53, 96, 79)     # --live-bd: #35604f
GLOW = (27, 74, 54)          # hero radial highlight: #1b4a36
HERO_TOP = (20, 42, 33)      # #142a21
HERO_BOT = (14, 26, 20)      # #0e1a14

SERIF_PATH = os.path.join(FONTS_DIR, "newsreader-500-latin.woff2")
SANS_PATH = os.path.join(FONTS_DIR, "ibm-plex-sans-600-latin.woff2")

CARDS = [
    {
        "slug": "home",
        "eyebrow": "DIRECT ATS INDEX",
        "title": "AI & Engineering Jobs, Verified at the Source",
        "subtitle": "Direct ATS roles building agents, evals, and tool-use infrastructure — free to browse, free to post.",
        "url": "agent-jobs.pages.dev",
        "meta": "Ashby  ·  Greenhouse  ·  Lever  ·  SmartRecruiters",
        "motif": "ledger",
        "title_size": 60,
    },
    {
        "slug": "jobs",
        "eyebrow": "OPEN ROLES",
        "title": "Verified AI agent engineering roles",
        "subtitle": "Every role is verified against its original employer posting, with location, salary, and direct apply links.",
        "url": "agent-jobs.pages.dev/jobs",
        "meta": "Remote  ·  Topic & city pages  ·  RSS & JSON",
        "motif": "list",
        "title_size": 58,
    },
    {
        "slug": "companies",
        "eyebrow": "VERIFIED EMPLOYERS",
        "title": "Companies hiring AI agent engineers",
        "subtitle": "Verified employers, each linked to its own live openings page and re-checked against the company\u2019s job board.",
        "url": "agent-jobs.pages.dev/companies",
        "meta": "Employer indexes  ·  Open counts  ·  Direct ATS",
        "motif": "grid",
        "title_size": 58,
    },
    {
        "slug": "guides",
        "eyebrow": "FIELD GUIDES",
        "title": "Practical guides for AI agent engineers",
        "subtitle": "Direct field notes on getting hired into agent, evals, MCP, and forward-deployed engineering roles.",
        "url": "agent-jobs.pages.dev/guides",
        "meta": "Career  ·  Portfolio  ·  FDE interviews",
        "motif": "docs",
        "title_size": 58,
    },
    {
        "slug": "guide-break-into-ai-agent-engineering-without-cs-degree",
        "eyebrow": "GUIDE  ·  CAREER",
        "title": "Break into AI agent engineering without a CS degree",
        "subtitle": "Real skills hiring teams screen for, gaps worth closing first, entry lanes, and positioning prior work.",
        "url": "agent-jobs.pages.dev/guides",
        "meta": "Career  ·  Skills  ·  Applied AI",
        "motif": "steps",
        "title_size": 52,
    },
    {
        "slug": "guide-portfolio-that-gets-replies",
        "eyebrow": "GUIDE  ·  PORTFOLIO",
        "title": "The portfolio that gets replies",
        "subtitle": "Replace chat-wrapper demos with one narrow, testable repo featuring typed tools, evals, and failure traces.",
        "url": "agent-jobs.pages.dev/guides",
        "meta": "Portfolio  ·  Evals  ·  MCP",
        "motif": "checks",
        "title_size": 60,
    },
    {
        "slug": "guide-what-fde-interviews-test",
        "eyebrow": "GUIDE  ·  INTERVIEWS",
        "title": "What FDE interviews actually test",
        "subtitle": "What Forward Deployed Engineers own on AI agent teams, capabilities probed, formats, and pitfalls to avoid.",
        "url": "agent-jobs.pages.dev/guides",
        "meta": "Interviews  ·  FDE  ·  Systems",
        "motif": "signals",
        "title_size": 58,
    },
    {
        "slug": "api",
        "eyebrow": "DEVELOPER API",
        "title": "API & Data Contract",
        "subtitle": "Public, read-only endpoints for AI agents, scripts, and crawlers: jobs.json, JSON Schema, MCP, RSS, and sitemap.",
        "url": "agent-jobs.pages.dev/api",
        "meta": "Read-only  ·  No API key  ·  JSON-RPC 2.0",
        "motif": "braces",
        "title_size": 64,
    },
    {
        "slug": "salaries",
        "eyebrow": "COMPENSATION DATA",
        "title": "What AI agent engineering roles pay",
        "subtitle": "Posted annual USD ranges straight from original employer listings — never estimates, never converted.",
        "url": "agent-jobs.pages.dev/salaries",
        "meta": "Posted USD ranges  ·  By seniority  ·  Source-verified",
        "motif": "bars",
        "title_size": 58,
    },
    {
        "slug": "resume-checker",
        "eyebrow": "CANDIDATE TOOL",
        "title": "AI agent engineering resume checker",
        "subtitle": "See where your resume signals MCP, evals, tool calling, RAG, and agent frameworks. Runs in your browser.",
        "url": "agent-jobs.pages.dev/resume-checker",
        "meta": "Client-side  ·  Stays in browser  ·  Free tool",
        "motif": "scan",
        "title_size": 56,
    },
    {
        "slug": "mcp",
        "eyebrow": "MCP SERVER",
        "title": "Find AI agent jobs from your assistant",
        "subtitle": "Connect the AgentJobs MCP server to Claude, ChatGPT, or Cursor to search verified roles with no account.",
        "url": "agent-jobs.pages.dev/mcp",
        "meta": "Streamable HTTP  ·  No sign-in  ·  search_roles",
        "motif": "nodes",
        "title_size": 56,
    },
]


def s(v):
    return int(round(v * SCALE))


def serif(size, weight=500, opsz=None):
    f = ImageFont.truetype(SERIF_PATH, s(size))
    op = opsz if opsz is not None else max(6, min(72, size))
    f.set_variation_by_axes([weight, op])
    return f


def sans(size, weight=400):
    f = ImageFont.truetype(SANS_PATH, s(size))
    f.set_variation_by_axes([weight])
    return f


def wrap_lines(draw, text, font, max_w):
    lines = []
    for word in text.split():
        cand = f"{lines[-1]} {word}" if lines else word
        if draw.textlength(cand, font=font) <= max_w:
            if lines:
                lines[-1] = cand
            else:
                lines.append(word)
        else:
            lines.append(word)
    return lines


def draw_tracked(draw, x, y, text, font, fill, tracking=0):
    cx = x
    for i, ch in enumerate(text):
        draw.text((cx, y), ch, font=font, fill=fill)
        cx += draw.textlength(ch, font=font) + (s(tracking) if i < len(text) - 1 else 0)
    return cx - x


def tracked_width(draw, text, font, tracking=0):
    if not text:
        return 0
    return sum(draw.textlength(ch, font=font) for ch in text) + s(tracking) * (len(text) - 1)


def make_background():
    """Render BG + radial emerald glow + faint right-side grid."""
    base = Image.new("RGBA", (SW, SH), BG + (255,))
    # Vertical subtle card tint
    grad = Image.new("RGBA", (1, SH))
    for y in range(SH):
        t = y / max(SH - 1, 1)
        r = int(HERO_TOP[0] * (1 - t) + HERO_BOT[0] * t)
        g = int(HERO_TOP[1] * (1 - t) + HERO_BOT[1] * t)
        b = int(HERO_TOP[2] * (1 - t) + HERO_BOT[2] * t)
        grad.putpixel((0, y), (r, g, b, 255))
    card_bg = grad.resize((SW, SH), Image.Resampling.BILINEAR)

    # Radial glow near top-right (mirrors .aj-home .hero)
    glow = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    gp = glow.load()
    # Downsample mask generation for speed, then upsample smoothly
    mw, mh = 300, 158
    mask = Image.new("RGBA", (mw, mh), (0, 0, 0, 0))
    cx, cy = mw * 0.88, mh * 0.08
    rx, ry = mw * 0.56, mh * 0.82
    for yy in range(mh):
        for xx in range(mw):
            dx = (xx - cx) / rx
            dy = (yy - cy) / ry
            d = math.sqrt(dx * dx + dy * dy)
            if d < 1.0:
                a = int(175 * (1.0 - d) ** 2.1)
                mask.putpixel((xx, yy), GLOW + (a,))
    glow = mask.resize((SW, SH), Image.Resampling.BICUBIC)
    card_bg = Image.alpha_composite(card_bg, glow)

    # Faint emerald-white grid masked toward the right half
    grid = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grid)
    step = s(40)
    for x in range(s(360), SW, step):
        alpha = int(14 * max(0.0, min(1.0, (x - s(360)) / (SW * 0.45))))
        gd.line((x, 0, x, SH), fill=(238, 248, 242, alpha), width=1)
    for y in range(0, SH, step):
        gd.line((s(360), y, SW, y), fill=(238, 248, 242, 9), width=1)
    card_bg = Image.alpha_composite(card_bg, grid)

    # Compose rounded inner card over BG
    pad = s(38)
    radius = s(24)
    cmask = Image.new("L", (SW, SH), 0)
    ImageDraw.Draw(cmask).rounded_rectangle(
        (pad, pad, SW - pad, SH - pad), radius=radius, fill=255
    )
    base.paste(card_bg, (0, 0), cmask)

    # Crisp card border + subtle top-left accent rule
    bd = ImageDraw.Draw(base)
    bd.rounded_rectangle(
        (pad, pad, SW - pad, SH - pad), radius=radius, outline=BORDER + (255,), width=s(1.5)
    )
    # Soft emerald inner top highlight along the left portion
    bd.line((pad + s(48), pad + s(1), pad + s(260), pad + s(1)), fill=ACCENT + (110,), width=s(2))
    return base


def draw_motif(base, kind):
    """Minimal geometric motif strictly inside x=858..1112, y=188..452."""
    layer = Image.new("RGBA", (SW, SH), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = s(860), s(192), s(1108), s(452)
    w = x1 - x0
    h = y1 - y0

    # Soft backing frame for cohesive visual weight
    d.rounded_rectangle(
        (x0, y0, x1, y1),
        radius=s(18),
        fill=SURFACE_1 + (210,),
        outline=BORDER + (220,),
        width=s(1.5),
    )

    if kind == "ledger":
        for i in range(3):
            ry = y0 + s(28 + i * 74)
            rx0, rx1 = x0 + s(22), x1 - s(22)
            d.rounded_rectangle(
                (rx0, ry, rx1, ry + s(56)),
                radius=s(10),
                fill=SURFACE_2 + (240,),
                outline=(ACCENT_BD if i == 0 else BORDER) + (255,),
                width=s(1.2),
            )
            d.ellipse((rx0 + s(14), ry + s(21), rx0 + s(28), ry + s(35)), fill=ACCENT + (235,))
            d.rounded_rectangle((rx0 + s(40), ry + s(16), rx1 - s(46), ry + s(25)), radius=s(4), fill=TEXT + (200,))
            d.rounded_rectangle((rx0 + s(40), ry + s(33), rx1 - s(88), ry + s(40)), radius=s(3), fill=MUTED + (140,))

    elif kind == "list":
        for i in range(4):
            ry = y0 + s(29 + i * 54)
            rx0, rx1 = x0 + s(22), x1 - s(22)
            d.rounded_rectangle(
                (rx0, ry, rx1, ry + s(40)),
                radius=s(9),
                fill=(ACCENT_SOFT if i == 0 else SURFACE_2) + (235,),
                outline=(ACCENT_BD if i == 0 else BORDER) + (255,),
                width=s(1),
            )
            d.rounded_rectangle((rx0 + s(14), ry + s(15), rx1 - s(64 + (i % 2) * 28), ry + s(24)), radius=s(4), fill=(ACCENT if i == 0 else TEXT_2) + (210,))
            d.ellipse((rx1 - s(24), ry + s(15), rx1 - s(14), ry + s(25)), fill=(ACCENT if i < 2 else BORDER_STRONG) + (220,))

    elif kind == "grid":
        gap = s(14)
        cw = (w - s(44) - gap * 2) // 3
        ch = (h - s(44) - gap * 2) // 3
        for r in range(3):
            for c in range(3):
                tx = x0 + s(22) + c * (cw + gap)
                ty = y0 + s(22) + r * (ch + gap)
                hi = (r + c) in (0, 2, 4)
                d.rounded_rectangle(
                    (tx, ty, tx + cw, ty + ch),
                    radius=s(10),
                    fill=(ACCENT_SOFT if hi else SURFACE_2) + (240,),
                    outline=(ACCENT_BD if hi else BORDER) + (255,),
                    width=s(1.2),
                )
                dot_r = s(5)
                cx, cy = tx + cw // 2, ty + ch // 2
                d.ellipse((cx - dot_r, cy - dot_r, cx + dot_r, cy + dot_r), fill=(ACCENT if hi else BORDER_STRONG) + (220,))

    elif kind == "docs":
        for i in reversed(range(3)):
            ox = x0 + s(26 + i * 20)
            oy = y0 + s(28 + i * 22)
            dx1, dy1 = ox + s(152), oy + s(162)
            d.rounded_rectangle(
                (ox, oy, dx1, dy1),
                radius=s(12),
                fill=(SURFACE_2 if i == 0 else SURFACE_3 if i == 1 else ACCENT_SOFT) + (245,),
                outline=(ACCENT_BD if i == 0 else BORDER) + (255,),
                width=s(1.4),
            )
            if i == 0:
                d.rounded_rectangle((ox + s(20), oy + s(24), ox + s(74), oy + s(32)), radius=s(4), fill=ACCENT + (235,))
                for ln, lw in enumerate((112, 96, 108, 72)):
                    ly = oy + s(54 + ln * 22)
                    d.rounded_rectangle((ox + s(20), ly, ox + s(20 + lw), ly + s(8)), radius=s(4), fill=(TEXT_2 if ln == 0 else MUTED) + (185,))

    elif kind == "steps":
        pts = [
            (x0 + s(46), y1 - s(54)),
            (x0 + s(96), y1 - s(98)),
            (x0 + s(148), y1 - s(142)),
            (x0 + s(200), y1 - s(190)),
        ]
        # Vertical guides
        for px, py in pts:
            d.line((px, y1 - s(36), px, py), fill=BORDER + (190,), width=s(1.5))
        d.line(pts, fill=ACCENT + (210,), width=s(3))
        for i, (px, py) in enumerate(pts):
            rr = s(10 if i == 3 else 7)
            d.ellipse((px - rr, py - rr, px + rr, py + rr), fill=(ACCENT if i == 3 else ACCENT_SOFT) + (255,), outline=ACCENT + (255,), width=s(2))

    elif kind == "checks":
        # Terminal/repo card with clean checkmarks
        for i in range(4):
            ry = y0 + s(55 + i * 50)
            cx = x0 + s(38)
            d.rounded_rectangle((cx - s(12), ry - s(12), cx + s(12), ry + s(12)), radius=s(6), fill=ACCENT_SOFT + (255,), outline=ACCENT_BD + (255,), width=s(1.2))
            # Check stroke
            d.line((cx - s(6), ry, cx - s(1), ry + s(5), cx + s(6), ry - s(5)), fill=ACCENT + (255,), width=s(2.4), joint="curve")
            bw = (128, 102, 138, 92)[i]
            d.rounded_rectangle((cx + s(26), ry - s(5), cx + s(26 + bw), ry + s(5)), radius=s(4), fill=(TEXT if i == 0 else TEXT_2) + (195,))

    elif kind == "signals":
        # Five horizontal bars representing the five FDE interview capabilities
        widths = [180, 146, 168, 132, 158]
        for i, bw in enumerate(widths):
            ry = y0 + s(41 + i * 40)
            d.rounded_rectangle((x0 + s(28), ry, x1 - s(28), ry + s(18)), radius=s(9), fill=SURFACE_2 + (240,))
            fill_c = ACCENT if i in (0, 2) else BORDER_STRONG
            d.rounded_rectangle((x0 + s(28), ry, x0 + s(28 + bw), ry + s(18)), radius=s(9), fill=fill_c + (220 if i in (0, 2) else 190,))

    elif kind == "braces":
        # Crisp "{ }" code motif
        bf = serif(108, weight=400, opsz=72)
        d.text((x0 + s(30), y0 + s(58)), "{", font=bf, fill=ACCENT + (220,))
        d.text((x1 - s(70), y0 + s(58)), "}", font=bf, fill=ACCENT + (220,))
        for i, (lw, c) in enumerate(((78, TEXT), (96, TEXT_2), (62, ACCENT), (88, MUTED))):
            ly = y0 + s(86 + i * 26)
            lx = x0 + s(82)
            d.rounded_rectangle((lx, ly, lx + s(lw), ly + s(8)), radius=s(4), fill=c + (210,))

    elif kind == "bars":
        # Abstract clean horizontal salary distribution bars (no fake numbers)
        widths = [54, 108, 164, 184, 124, 68]
        for i, bw in enumerate(widths):
            ry = y0 + s(39 + i * 33)
            d.rounded_rectangle((x0 + s(32), ry, x1 - s(32), ry + s(16)), radius=s(6), fill=SURFACE_2 + (215,))
            hi = i in (2, 3)
            d.rounded_rectangle((x0 + s(32), ry, x0 + s(32 + bw), ry + s(16)), radius=s(6), fill=(ACCENT if hi else BORDER_STRONG) + (235 if hi else 185,))

    elif kind == "scan":
        # Document + emerald scan highlight + keyword pills
        doc_x0, doc_y0, doc_x1, doc_y1 = x0 + s(30), y0 + s(26), x1 - s(30), y1 - s(26)
        d.rounded_rectangle((doc_x0, doc_y0, doc_x1, doc_y1), radius=s(12), fill=SURFACE_2 + (245,), outline=BORDER + (255,), width=s(1.4))
        for i, lw in enumerate((136, 112, 146, 98, 124)):
            ly = doc_y0 + s(26 + i * 24)
            d.rounded_rectangle((doc_x0 + s(20), ly, doc_x0 + s(20 + lw), ly + s(8)), radius=s(4), fill=(TEXT_2 if i != 2 else ACCENT) + (210,))
        # Scan beam across row 2
        sy = doc_y0 + s(78)
        d.line((doc_x0 - s(8), sy, doc_x1 + s(8), sy), fill=ACCENT + (255,), width=s(2.5))
        # Small signal pills at bottom of doc
        pf = sans(12, weight=600)
        px = doc_x0 + s(20)
        for label in ("MCP", "Evals", "RAG"):
            tw = d.textlength(label, font=pf)
            pw = tw + s(18)
            d.rounded_rectangle((px, doc_y1 - s(42), px + pw, doc_y1 - s(16)), radius=s(8), fill=ACCENT_SOFT + (255,), outline=ACCENT_BD + (255,), width=s(1))
            d.text((px + pw / 2, doc_y1 - s(29)), label, font=pf, fill=ACCENT + (255,), anchor="mm")
            px += pw + s(8)

    elif kind == "nodes":
        # Central MCP hub wired to 3 assistant nodes
        hub = (x0 + s(72), (y0 + y1) // 2)
        targets = [
            (x1 - s(60), y0 + s(58)),
            (x1 - s(60), (y0 + y1) // 2),
            (x1 - s(60), y1 - s(58)),
        ]
        for tx, ty in targets:
            d.line((hub[0], hub[1], tx, ty), fill=ACCENT_BD + (255,), width=s(2.5))
        hr = s(30)
        d.ellipse((hub[0] - hr, hub[1] - hr, hub[0] + hr, hub[1] + hr), fill=ACCENT_SOFT + (255,), outline=ACCENT + (255,), width=s(2.2))
        hf = sans(14, weight=600)
        d.text((hub[0], hub[1]), "MCP", font=hf, fill=ACCENT + (255,), anchor="mm")
        tr = s(18)
        for tx, ty in targets:
            d.ellipse((tx - tr, ty - tr, tx + tr, ty + tr), fill=SURFACE_2 + (255,), outline=BORDER_STRONG + (255,), width=s(2))
            ir = s(6)
            d.ellipse((tx - ir, ty - ir, tx + ir, ty + ir), fill=ACCENT + (235,))

    return Image.alpha_composite(base, layer)


def render_card(spec):
    img = make_background()
    img = draw_motif(img, spec["motif"])
    d = ImageDraw.Draw(img)

    # Top bar: AJ mark + AgentJobs + by @AIAgentUseCase | right eyebrow pill
    lx, ty = s(86), s(82)
    mark_sz = s(52)
    d.rounded_rectangle(
        (lx, ty, lx + mark_sz, ty + mark_sz),
        radius=s(13),
        fill=ACCENT_SOFT,
        outline=ACCENT_BD,
        width=s(1.5),
    )
    mf = sans(21, weight=700)
    mw = d.textlength("AJ", font=mf)
    d.text((lx + (mark_sz - mw) / 2, ty + s(13)), "AJ", font=mf, fill=ACCENT)

    d.text((lx + mark_sz + s(16), ty + s(2)), "AgentJobs", font=sans(23, weight=700), fill=TEXT)
    d.text((lx + mark_sz + s(16), ty + s(30)), "by @AIAgentUseCase", font=sans(14.5, weight=400), fill=MUTED)

    ef = sans(12.5, weight=600)
    eyebrow = spec["eyebrow"]
    ew = tracked_width(d, eyebrow, ef, tracking=1.6)
    px0 = s(1112) - ew - s(32)
    py0 = ty + s(9)
    d.rounded_rectangle(
        (px0, py0, s(1112), py0 + s(34)),
        radius=s(17),
        fill=ACCENT_SOFT,
        outline=ACCENT_BD,
        width=s(1.2),
    )
    draw_tracked(d, px0 + s(16), py0 + s(9), eyebrow, ef, ACCENT, tracking=1.6)

    # Headline + subtitle strictly inside left text column x=86..818 (max_w=732)
    max_w = s(732)
    tf = serif(spec["title_size"], weight=540, opsz=60)
    title_lines = wrap_lines(d, spec["title"], tf, max_w)
    # Auto-shrink slightly if a title wraps beyond 3 lines
    cur_size = spec["title_size"]
    while len(title_lines) > 3 and cur_size > 44:
        cur_size -= 2
        tf = serif(cur_size, weight=540, opsz=60)
        title_lines = wrap_lines(d, spec["title"], tf, max_w)

    sf = sans(21.5, weight=400)
    sub_lines = wrap_lines(d, spec["subtitle"], sf, max_w)

    title_lh = s(cur_size * 1.12)
    sub_lh = s(32)
    gap = s(22)
    block_h = len(title_lines) * title_lh + gap + len(sub_lines) * sub_lh
    # Vertically center text block in main content band y=168..476
    band_top, band_bot = s(168), s(476)
    cur_y = band_top + (band_bot - band_top - block_h) // 2

    for line in title_lines:
        d.text((lx, cur_y), line, font=tf, fill=TEXT)
        cur_y += title_lh

    cur_y += gap
    for line in sub_lines:
        d.text((lx, cur_y), line, font=sf, fill=TEXT_2)
        cur_y += sub_lh

    # Footer divider + live dot + URL | section meta
    fy = s(504)
    d.line((lx, fy, s(1112), fy), fill=BORDER, width=s(1.2))
    dot_y = fy + s(32)
    d.ellipse((lx, dot_y, lx + s(11), dot_y + s(11)), fill=ACCENT)
    d.text((lx + s(22), fy + s(26)), spec["url"], font=sans(16.5, weight=600), fill=TEXT)

    meta_f = sans(16, weight=400)
    meta_text = spec["meta"]
    mw_txt = d.textlength(meta_text, font=meta_f)
    d.text((s(1112) - mw_txt, fy + s(26)), meta_text, font=meta_f, fill=MUTED)

    return img.convert("RGB").resize((W, H), Image.Resampling.LANCZOS)


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    for spec in CARDS:
        out = os.path.join(OUT_DIR, f"{spec['slug']}.png")
        img = render_card(spec)
        assert img.size == (W, H), f"expected {(W, H)}, got {img.size}"
        img.save(out, "PNG", optimize=True)
        print(f"wrote {os.path.relpath(out, ROOT)} ({img.size[0]}x{img.size[1]}, {os.path.getsize(out):,} bytes)")
    print(f"done: {len(CARDS)} cards")


if __name__ == "__main__":
    main()
