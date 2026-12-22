# Performance Baseline & Pass 1 (`perf/baseline`)

Measured on branch `perf/baseline` (branched from `origin/next` at `5a34d13`).
All gzip figures below use `gzip.compress(data, compresslevel=6)` in Python for apples-to-apples comparisons.

> Note: Next.js prints `First Load JS shared by all: 102 kB` during `next build`, but `scripts/postbuild.mjs` strips all Next.js framework JS chunks and RSC `.txt` payloads from every exported HTML page. All metrics below measure the actual `out/` artifacts shipped to Cloudflare Pages.

## Summary — BEFORE vs AFTER

| Metric | BEFORE | AFTER | Delta |
| --- | ---: | ---: | ---: |
| `npm run build` wall time | `53.750s` (`user 1m50.794s`) | `1m0.130s` (`user 1m44.802s`) | `+6.38s` wall / `-5.99s` CPU |
| Next.js compiled time | `12.7s` | `7.8s` | `-4.9s` |
| Static pages generated | `3,063` | `3,063` | `0` |
| `out/` total files | `6,155` | `6,132` | **`-23` files** |
| `out/` total size | `70,237,596 B` (`66.98 MiB`) | `68,042,245 B` (`64.89 MiB`) | **`-2,195,351 B` (`-2.09 MiB`, `-3.1%`)** |
| Unused font preloads / page (3,173 pages) | `172,088 B` (`2` files) | `0 B` (`0` files) | **`-172,088 B` (`-100.0%`)** |
| `out/fonts/` | `635,276 B` (`10` files) | `0 B` (`0` files) | **`-635,276 B` (`-100.0%`)** |
| `out/og/` | `44,813,064 B` (`2,934` files) | `44,336,779 B` (`2,922` files) | **`-476,285 B` (`-12` orphans, `-1.1%`)** |
| `out/*.html` total (`3,180` files) | `21,953,352 B` | `20,911,209 B` | **`-1,042,143 B` (`-4.7%`)** |
| `out/*.js` total (`7` files, raw / gz) | `119,374 / 35,165 B` | `82,343 / 27,487 B` | **`-37,031 B` (`-31.0%`) / `-7,678 B` (`-21.8%`)** |
| `out/_next/` CSS (`10` → `9` files) | `79,123 B` | `75,734 B` | **`-3,389 B` (`-4.3%`)** |
| `out/data/link_status.json` (raw / gz) | `8,208 / 1,527 B` | `6,981 / 1,505 B` | **`-1,227 B` (`-14.9%`) / `-22 B` (`-1.4%`)** |
| Pages loading duplicate `<script>` tags | `3` | `0` | **`-3` (`-100.0%`)** |
| HTML pages referencing `/fonts/` | `3,173` | `0` | **`-3,173` (`-100.0%`)** |
| `npx vitest run` | — | `8/8` files, `50/50` tests passed (`37.85s`) | All green |

## `out/` Size Breakdown by Directory

| Directory | BEFORE Files | BEFORE Bytes | AFTER Files | AFTER Bytes | Delta Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| `out/og/` | 2,934 | 44,813,064 | 2,922 | 44,336,779 | `-476,285` (`-1.1%`) |
| `out/jobs/` | 2,950 | 19,452,378 | 2,950 | 18,486,651 | `-965,727` (`-5.0%`) |
| `out/data/` | 2 | 1,904,396 | 2 | 1,903,169 | `-1,227` (`-0.1%`) |
| `out/companies/` | 171 | 1,238,305 | 171 | 1,182,901 | `-55,404` (`-4.5%`) |
| `<root>` | 37 | 1,146,941 | 37 | 1,102,182 | `-44,759` (`-3.9%`) |
| `out/regions/` | 33 | 900,648 | 33 | 889,956 | `-10,692` (`-1.2%`) |
| `out/fonts/` | 10 | 635,276 | 0 | 0 | `-635,276` (`-100.0%`) |
| `out/_next/` | 10 | 79,123 | 9 | 75,734 | `-3,389` (`-4.3%`) |
| `out/guides/` | 7 | 62,502 | 7 | 60,234 | `-2,268` (`-3.6%`) |
| `out/how-we-verify/` | 1 | 4,963 | 1 | 4,639 | `-324` (`-6.5%`) |
| **Total** | **6,155** | **70,237,596** | **6,132** | **68,042,245** | **`-2,195,351` (`-3.1%`)** |

## `out/` Size Breakdown by File Type

| Extension | BEFORE Files | BEFORE Bytes | AFTER Files | AFTER Bytes | Delta Bytes |
| --- | ---: | ---: | ---: | ---: | ---: |
| `.png` | 2,935 | 44,882,951 | 2,923 | 44,406,666 | `-476,285` (`-1.1%`) |
| `.html` | 3,180 | 21,953,352 | 3,180 | 20,911,209 | `-1,042,143` (`-4.7%`) |
| `.json` | 3 | 1,904,483 | 3 | 1,903,256 | `-1,227` (`-0.1%`) |
| `.woff2` | 10 | 635,276 | 0 | 0 | `-635,276` (`-100.0%`) |
| `.xml` | 3 | 420,408 | 3 | 420,408 | `0` |
| `<noext>` (`_headers`, `_redirects`) | 2 | 219,145 | 2 | 219,145 | `0` |
| `.css` | 11 | 95,808 | 10 | 92,419 | `-3,389` (`-3.5%`) |
| `.js` | 7 | 119,374 | 7 | 82,343 | `-37,031` (`-31.0%`) |
| `.txt` | 2 | 3,724 | 2 | 3,724 | `0` |
| `.ico` | 1 | 2,633 | 1 | 2,633 | `0` |
| `.svg` | 1 | 442 | 1 | 442 | `0` |

## Per-Route Assets Shipped (BEFORE → AFTER, Raw / Gzip-6)

| Route | HTML (raw / gz) | CSS ext (raw / gz) | CSS inline | JS ext (raw / gz) | Font Preloads | Key Delta |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| `/` | `198,784 / 24,008` → `198,691 / 23,992` | `67,731 / 13,270` → `64,342 / 12,876` | `0` → `0` | `100,153 / 27,547` → `69,295 / 21,183` | `0` → `0` | **JS `-30.8%` raw / `-23.1%` gz**, `-1` CSS req (`-3,389 B`) |
| `/jobs/` | `43,333 / 10,816` → `39,592 / 10,431` | `0 / 0` → `0 / 0` | `25,890` → `22,501` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, HTML `-3,741 B` (`-8.6%`) |
| `/jobs/remote/` | `117,437 / 25,800` → `113,696 / 25,412` | `0 / 0` → `0 / 0` | `26,336` → `22,947` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, HTML `-3,741 B` (`-3.2%`) |
| `/companies/` | `9,375 / 2,386` → `9,051 / 2,301` | `25,890 / 6,317` → `22,501 / 5,923` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |
| `/companies/openai/` | `44,416 / 12,362` → `44,092 / 12,271` | `25,890 / 6,317` → `22,501 / 5,923` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |
| `/regions/san-francisco-bay-area/` | `118,752 / 23,917` → `118,428 / 23,827` | `25,890 / 6,317` → `22,501 / 5,923` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |
| `/guides/` | `5,480 / 2,054` → `5,156 / 1,973` | `28,195 / 7,096` → `24,806 / 6,702` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |
| `/guides/what-fde-interviews-test/` | `8,967 / 3,624` → `8,643 / 3,538` | `28,195 / 7,096` → `24,806 / 6,702` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |
| `/api` | `31,363 / 7,703` → `31,039 / 7,617` | `25,890 / 6,317` → `22,501 / 5,923` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |
| `/salaries` | `8,206 / 2,970` → `7,882 / 2,885` | `25,890 / 6,317` → `22,501 / 5,923` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |
| `/resume-checker` | `2,660 / 1,247` → `2,516 / 1,219` | `27,611 / 6,927` → `24,222 / 6,533` | `0` → `0` | `6,232 / 2,570` → `2,368 / 1,151` | `0` → `0` | **Deduped + minified JS (`-62.0%` raw / `-55.2%` gz)**, `-1` CSS req |
| `/mcp` | `3,861 / 1,758` → `3,491 / 1,662` | `27,611 / 6,927` → `24,222 / 6,533` | `0` → `0` | `752 / 542` → `309 / 241` | `172,088` → `0` | **Deduped + minified JS (`-58.9%` raw / `-55.5%` gz)**, no font preloads |
| `/saved` | `3,037 / 1,202` → `2,713 / 1,122` | `25,890 / 6,317` → `22,501 / 5,923` | `0` → `0` | `3,706 / 1,389` → `2,279 / 1,100` | `172,088` → `0` | **JS `-38.5%` raw / `-20.8%` gz**, no font preloads |
| `/job-alerts` | `2,556 / 1,173` → `2,416 / 1,144` | `27,611 / 6,927` → `24,222 / 6,533` | `0` → `0` | `2,904 / 1,220` → `979 / 516` | `0` → `0` | **Deduped + minified JS (`-66.3%` raw / `-57.7%` gz)**, `-1` CSS req |
| `/telegram` | `1,940 / 947` → `1,940 / 949` | `3,378 / 1,238` → `3,378 / 1,238` | `0` → `0` | `3,996 / 1,626` → `3,475 / 1,482` | `0` → `0` | **JS `-13.0%` raw / `-8.9%` gz** (+ external TG script) |
| `/privacy` | `2,684 / 1,399` → `2,684 / 1,400` | `21,990 / 5,737` → `21,990 / 5,737` | `0` → `0` | `0` → `0` | `0` → `0` | Unchanged |
| `/terms` | `3,085 / 1,537` → `3,085 / 1,538` | `21,973 / 5,733` → `21,973 / 5,733` | `0` → `0` | `0` → `0` | `0` → `0` | Unchanged |
| `/jobs/airbnb-6757302` | `6,281 / 1,931` → `5,957 / 1,849` | `26,336 / 6,598` → `22,947 / 6,204` | `0` → `0` | `0` → `0` | `172,088` → `0` | **No unused font preloads**, `-1` CSS req |

Inline non-LD `<script>` overhead: `853 B` on `/`, `509 B` on `/telegram`, `419 B` on all other routes (`THEME_INIT`).

## Shipped JS Breakdown (BEFORE → AFTER)

| File | BEFORE (raw / gz) | AFTER (raw / gz) | Raw Delta | Gz Delta |
| --- | ---: | ---: | ---: | ---: |
| `out/app.js` | `100,153 / 27,547 B` | `69,295 / 21,183 B` | `-30.8%` | `-23.1%` |
| `out/symbiote.js` | `6,575 / 2,437 B` | `3,638 / 1,814 B` | `-44.7%` | `-25.6%` |
| `out/saved.js` | `3,706 / 1,389 B` | `2,279 / 1,100 B` | `-38.5%` | `-20.8%` |
| `out/telegram-app.js` | `3,996 / 1,626 B` | `3,475 / 1,482 B` | `-13.0%` | `-8.9%` |
| `out/resume-checker.js` | `3,116 / 1,285 B` | `2,368 / 1,151 B` | `-24.0%` | `-10.4%` |
| `out/job-alerts.js` | `1,452 / 610 B` | `979 / 516 B` | `-32.6%` | `-15.4%` |
| `out/mcp-guide.js` | `376 / 271 B` | `309 / 241 B` | `-17.8%` | `-11.1%` |
| **Total** | **`119,374 / 35,165 B`** | **`82,343 / 27,487 B`** | **`-31.0%`** | **`-21.8%`** |

## Images & `<img>` Audit

- `<img>` tags across all `3,180` HTML files in `out/`: **`0`** (`0` missing `width`/`height`, `0` missing `loading="lazy"`, `0` missing `decoding="async"`).
- `public/og-image.png`: `1200×630`, PNG 8-bit RGB (`color_type=2`), `69,887 B`. Pillow `optimize=True` produced `71,591 B` (larger — already well-compressed).
- `public/og/jobs/*.png`: `2,934` → `2,922` PNG files (`44,813,064 B` → `44,336,779 B`, `-476,285 B` from removing 12 orphans):
  - Dimensions: all are `1200×630`.
  - Color modes (baseline): `2,574` indexed palette (`bit_depth=8, color_type=3`), `360` RGB (`bit_depth=8, color_type=2`).
  - Size distribution (baseline): min `7,871 B` (`twilio-8316035.png`), p50 `12,452 B`, mean `15,274 B`, p90 `32,515 B`, max `58,037 B` (`robinhood-8381244.png`).
  - Live job coverage: `0` live jobs missing an OG PNG.
- `public/favicon.ico`: `2,633 B` (3 icons: `16×16` 632 B, `32×32` 1,236 B, `48×48` 711 B).
- `public/favicon.svg`: `442 B`.

## What We Fixed (Zero Visual Changes)

1. **Removed unused webfonts, `fonts.css`, and unused preload tags (`-635,276 B` in `out/fonts/`, `-3,389 B` CSS, `-172,088 B` wasted preloads/page on `3,173` pages)**
   - In the v2 skin, `app/v2.css` is imported *after* `home.css` and `job.css` on every page and overrides `--font-display`, `--font-sans`, `--serif`, and `--sans` to `system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif`. No CSS rule references `'Newsreader'` or `'IBM Plex Sans'` directly outside `:root` fallbacks overridden by `v2.css`.
   - `app/fonts.css` already had `font-display: swap`, and `public/fonts/` contained 10 `.woff2` files of which **`350,692 B` (55.2%) were byte-identical duplicates** (`ibm-plex-sans-{400,500,600}-latin.woff2` were 3 copies of `fonts/ibm-plex-sans.woff2`; `newsreader-{400,500}-latin.woff2` were 2 copies of `fonts/newsreader.woff2`; same for `latin-ext`).
   - Additionally, `public/_headers` sets `font-src https://fonts.gstatic.com;` (without `'self'`), so self-hosted `/fonts/*.woff2` requests were blocked by CSP in production anyway.
   - Removed `import '../fonts.css'` from `app/(home)/layout.js`, `app/(static)/layout.js`, and `app/(candidate-tools)/layout.js`, removed the two `<link rel="preload" href="/fonts/...">` tags from `app/(static)/layout.js`, and deleted `app/fonts.css` and `public/fonts/` (`fonts/` at repo root remains untouched).
2. **Eliminated duplicate `<script>` tags on `/resume-checker`, `/mcp`, and `/job-alerts` (`scripts/postbuild.mjs`)**
   - Those three pages declare raw `<script src="/..." defer />` tags in JSX, which survive the `/_next/` strip; `PAGE_SCRIPTS` was unconditionally appending a second `<script defer src="/...">` before `</body>`, causing double script execution and 2× payload.
   - `scripts/postbuild.mjs` now checks for an existing `<script[^>]*\bsrc="...">` before inserting each `PAGE_SCRIPTS` entry. Verified `0` duplicate script tags across all `3,180` HTML files.
3. **Minified shipped `out/*.js` bundles at build time (`scripts/minify-js.mjs`, `package.json`, `tests/a11y.test.mjs`)**
   - Added `scripts/minify-js.mjs` using Next.js's already-bundled `terser` (`next/dist/compiled/terser`, zero new dependencies) and wired it into `postbuild` right after `scripts/postbuild-discovery.mjs` patches `out/app.js`. Source files in `public/*.js` stay readable.
   - Total shipped JS dropped from `119,374 / 35,165 B` to `82,343 / 27,487 B` (`-31.0%` raw / `-21.8%` gz). On `/`, `app.js` dropped from `100,153 / 27,547 B` to `69,295 / 21,183 B` (`-30.8%` raw / `-23.1%` gz).
   - Updated one whitespace/variable-name-sensitive string match in `tests/a11y.test.mjs` line 102 to a regex (`/setAttribute\(['"]aria-label['"],\s*['"]Filter by category['"]\)/`), preserving the exact accessibility assertion.
4. **Removed `12` orphaned OG PNGs in `public/og/jobs/` (`-476,285 B`)**
   - These `12` PNGs no longer matched any job ID in `data/jobs.json` or any reference in `out/`.
5. **Removed stale duplicate `public/data/link_status.json` (`8,382 B`) and minified `out/data/link_status.json` (`-1,227 B` raw / `-22 B` gz)**
   - `public/data/link_status.json` was stale (`2026-12-10`) and overwritten on every build from `data/link_status.json` (`2026-12-19`). `scripts/postbuild.mjs` now writes compact JSON (`8,208 B` → `6,981 B`).

## What We Deliberately Left (and Why)

- **`public/og/jobs/*.png` re-encoding (`2,922` files, `44.34 MiB`)**: `2,574` are already indexed 8-bit palette PNGs (`color_type=3`) where lossless Pillow `optimize=True` yields `0.0%` savings. The remaining `360` RGB PNGs (`color_type=2`) save only ~`3.6–4.5%` (~`1.5 KB` each, ~`0.5–0.6 MiB` total — `<1.5%` of `out/`) with lossless Pillow optimization while churning 360 binary files in git. Lossy quantization (`pngquant`) or converting to WebP/AVIF changes pixels/format and social-crawler compatibility (many scrapers prefer PNG). `public/og-image.png` actually grew (`69,887` → `71,591 B`) under Pillow `optimize=True`.
- **Repo-root `og/*.png` (`50` files, `2.41 MiB`)**: not copied to `out/`, all duplicated in `public/og/jobs/`. Left alone to avoid affecting legacy scripts (`scripts/generate_og_images.py`, `scripts/assemble_export.py`).
- **`out/data/jobs.json` (`1,896,188 B` raw / `156,542 B` gz)**: already minified JSON. Shrinking it requires removing fields or paginating the API — functional/breaking change.
- **`out/index.html` (`198,691 B` raw / `23,992 B` gz)**: holds `100` pre-rendered `<article>` job cards; trimming card count changes what visitors see.
- **CSS tree-shaking across `app/home.css` + `app/v2.css` (`64,342 B` raw / `12,876 B` gz on `/`)**: safely pruning overlapping/dead selectors requires full screenshot regression testing across dark/light themes, modals, filters, and mobile viewports.
- **`public/agentjobs-v2.css` (`16,685 B`)**: actively referenced by `public/404.html` — not unused.
- **`public/symbiote.js` (`6,575 B` → `3,638 B`)**: lazily loaded on demand by `app.js` — kept and minified.
- **Duplicate `.html` + `/index.html` directory index pairs (`122` pairs, `~1.77 MB`)**: intentionally generated so canonical trailing-slash URLs serve `200` on Cloudflare Pages while `.html` URLs `308`-redirect.
- **`public/_headers` `font-src https://fonts.gstatic.com;`**: lacks `'self'`. Left untouched so CSP policy and `/privacy` + `/terms` fallback fonts remain unchanged.
- **`public/favicon.ico` (`2,633 B`)**: auto-requested by legacy browsers and crawlers at `/favicon.ico`.
