#!/usr/bin/env python3
"""Render one 1200x630 share image per job from data/jobs.json.

Each job URL previews as a mini-poster (role, company, salary) on X/WhatsApp
because its page points og:image at /og/<id>.png. Images are plain local
renders: a tiny HTML poster written to a temp file and screenshotted by the
Chrome already installed on the machine. No paid API, no network.

    python3 scripts/generate_og_images.py                  # only stale/missing images
    python3 scripts/generate_og_images.py --limit 250      # nightly batch: at most 250
    python3 scripts/generate_og_images.py --force          # re-render every image
"""
import argparse
import html
import json
import os
import subprocess
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "data", "jobs.json")
OUT = os.path.join(ROOT, "public", "og", "jobs")

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome", "/workspace/.local/bin/chrome",
    "/usr/bin/chromium",
]

POSTER = """<!doctype html>
<html><head><meta charset="utf-8" /><style>
  * {{ box-sizing: border-box; margin: 0; }}
  html, body {{ width: 1200px; height: 630px; overflow: hidden; }}
  body {{
    background: #0b0d12; color: #edece8;
    font-family: "IBM Plex Sans", Helvetica, Arial, sans-serif;
    padding: 56px 64px 48px; display: flex; flex-direction: column;
  }}
  .top {{ display: flex; align-items: center; justify-content: space-between; }}
  .brand {{ font-size: 26px; font-weight: 600; letter-spacing: -0.02em; }}
  .brand i {{ color: #3fb97e; font-style: normal; }}
  .kicker {{ font-size: 18px; letter-spacing: .16em; text-transform: uppercase; color: #3fb97e; }}
  .salary {{ margin-top: 46px; font-size: 40px; font-weight: 600; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }}
  .salary.unlisted {{ font-size: 26px; font-weight: 500; color: rgba(237,236,232,.62); }}
  h1 {{
    margin-top: 18px; font-family: Georgia, "Times New Roman", serif;
    font-size: 62px; line-height: 1.08; font-weight: 500; letter-spacing: -0.015em;
    display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden;
  }}
  .meta {{ margin-top: auto; padding-top: 26px; font-size: 24px; color: rgba(237,236,232,.68); }}
  .meta b {{ color: #edece8; font-weight: 500; }}
  .foot {{ margin-top: 16px; display: flex; justify-content: space-between; align-items: center;
           font-size: 18px; color: rgba(237,236,232,.5);
           border-top: 1px solid rgba(237,236,232,.14); padding-top: 16px; }}
  .mode {{ font-size: 16px; letter-spacing: .08em; text-transform: uppercase; color: #3fb97e;
           border: 1px solid rgba(63,185,126,.5); border-radius: 999px; padding: 4px 12px; }}
</style></head><body>
  <div class="top">
    <div class="brand">Agent<i>Jobs</i></div>
    <div class="kicker">Verified role</div>
  </div>
  <div class="salary{unlisted}">{salary}</div>
  <h1>{title}</h1>
  <div class="meta"><b>{company}</b> · {location}</div>
  <div class="foot">
    <span>agent-jobs.pages.dev · apply link checked {checked}</span>
    <span class="mode">{mode}</span>
  </div>
</body></html>
"""


def esc(s):
    return html.escape(str(s or ""), quote=True)


def find_chrome():
    for path in CHROME_CANDIDATES:
        if os.path.isfile(path) and os.access(path, os.X_OK):
            return path
    return None


def checked_label(iso):
    try:
        from datetime import datetime, timezone

        dt = datetime.strptime(iso, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)
        return dt.strftime("%-d %b")
    except Exception:
        return ""


def parse_args(argv=None):
    ap = argparse.ArgumentParser(description="Render 1200x630 OG share images for job pages.")
    ap.add_argument("--force", action="store_true", help="re-render every image")
    ap.add_argument(
        "--limit",
        type=int,
        default=0,
        help="render at most N pending images per run (0 = no limit); nightly batches use this until remaining reaches 0",
    )
    args = ap.parse_args(argv)
    if args.limit < 0:
        ap.error("--limit must be 0 or greater")
    return args


def main(argv=None):
    args = parse_args(argv)
    force = args.force
    data = json.load(open(DATA, encoding="utf-8"))
    jobs = data["jobs"]
    checked = checked_label(data.get("lastVerifiedAt", ""))
    chrome = find_chrome()
    if not chrome:
        sys.exit("No Chrome/Chromium found — cannot render OG images on this machine")
    os.makedirs(OUT, exist_ok=True)
    data_mtime = os.path.getmtime(DATA)

    # Missing cards first so a bounded nightly batch closes catalog gaps before
    # refreshing existing cards whose verification date moved.
    missing, stale = [], []
    for job in jobs:
        png = os.path.join(OUT, job["id"] + ".png")
        if not os.path.isfile(png):
            missing.append(job)
        elif force or os.path.getmtime(png) < data_mtime:
            stale.append(job)
        else:
            continue
    pending = missing + stale
    skipped = len(jobs) - len(pending)
    batch = pending[: args.limit] if args.limit else pending

    made = failed = 0
    for job in batch:
        png = os.path.join(OUT, job["id"] + ".png")
        page = POSTER.format(
            unlisted="" if job.get("salary") else " unlisted",
            salary=esc(job.get("salary") or "Salary not listed"),
            title=esc(job.get("title")),
            company=esc(job.get("company")),
            location=esc(job.get("location")),
            checked=esc(checked),
            mode=esc(job.get("workMode")),
        )
        fd, tmp = tempfile.mkstemp(suffix=".html")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            fh.write(page)
        try:
            subprocess.run(
                [
                    chrome,
                    "--headless=new",
                    "--disable-gpu",
                    "--hide-scrollbars",
                    "--force-device-scale-factor=1",
                    "--window-size=1200,630",
                    "--screenshot=" + png,
                    "file://" + tmp,
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=90,
            )
            made += 1
        except (subprocess.SubprocessError, OSError) as exc:
            failed += 1
            print("FAILED %s: %s" % (job["id"], exc))
        finally:
            os.unlink(tmp)
    remaining = len(pending) - len(batch)
    print(
        "OG images: %d rendered, %d up to date, %d remaining, %d failed → %s"
        % (made, skipped, remaining, failed, OUT)
    )
    if failed:
        sys.exit(1)


if __name__ == "__main__":
    main()
