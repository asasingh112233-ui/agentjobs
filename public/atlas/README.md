# AgentJobs Hiring Atlas — Fo integration handoff

An original, scoped interactive geographic instrument to embed immediately after the existing **Where the roles are** section and before **Verified roles**. This is an independent design (not copied from Worklist). No changes to the deployed website have been made in this workspace.

## The four production files

Copy src/atlas.mjs, src/atlas-core.mjs, src/atlas-geometry.mjs, and src/atlas.css into one public folder, e.g. public/atlas/. Do not copy the QA snapshots or isolated demo into production.

Insert in the homepage markup (React JSX uses data-* attributes as normal and className if added). Prefer the existing job-discovery section rather than putting a second call to action ahead of the board:

    <link rel="stylesheet" href="/atlas/atlas.css">
    <!-- after the "Where the roles are" section -->
    <section data-agentjobs-atlas data-atlas-source="/data/jobs.json" data-role-base="/jobs/"></section>
    <script type="module" src="/atlas/atlas.mjs"></script>

The source paths are verified production paths; /jobs/<job.id> appears in the current production sitemap for all 2,261 snapshot records. Use the Next.js external-script mechanism already adopted by the homepage or a native module script emitted during export. Verify .mjs serves text/javascript or application/javascript; if hosting cannot do this, rename to .js and adjust imports (they remain ESM because script type is module). Existing strict CSP should keep script-src 'self', style-src 'self' and connect-src 'self'. No inline script or CDN allowed or needed.

**Optional and preferable performance integration**: if the board has a preexisting in-flight/resolved data promise, omit the data-agentjobs-atlas attribute and mount after it becomes available, avoiding a duplicate JSON request:

    import {mountAtlas} from '/atlas/atlas.mjs';
    mountAtlas(document.getElementById('agentjobs-hiring-atlas'), {
      loadBoard: () => existingBoardDataPromise, // returns {jobs:[...], ...}
      roleBase: '/jobs/'
    });

If you have the resolved object use payload: existingBoardData instead. Otherwise the default same-origin JSON request is lazy (300px before viewport), validates HTTP response, dedupes IDs, and never substitutes the shipped snapshot. It shows fallback/retry on failure. Only one mount per page.

## Truthfulness and behavior

- Each unique listing ID enters exactly one group. All counts derive from current board JSON; there are **no hardcoded live counts**.
- Remote comes exclusively from published workMode=Remote; country-restricted remote jobs remain remote and their verbatim location text is visible.
- Known single-market labels are matched conservatively using explicit country/city labels and a limited normalized alias dictionary. The atlas is a market exploration tool, not a location verifier. Unrecognized or conflicting strings, and ambiguous abbreviations, do not get invented geography. Explicit multi-city/multi-market/regional locations are grouped separately to avoid double-counting. New aliases should be reviewed against actual listings.
- The map is original orthographic Canvas line art using Natural Earth 1:110m public-domain geometry (source URL in geometry module). Marker coordinates are approximate geographic market centers; sizes depend on listing counts. Markers are not actual company locations. Hong Kong and Taiwan are geographic market labels; no political assertion is intended.
- Users drag the globe, click visible markers, use the east/west/north/south/reset controls, choose any mapped market in a native keyboard-friendly select, or click top-six market buttons. Selecting remote, multi/regional, or unmapped shows the corresponding roles without placing markers. Role links point to live production role-detail routes. Each group can be paginated through in six-role increments. No external network runtime request other than the same-origin data source; no sign-in, tracking, canvas animation loop, CDNs or paid services.
- Scoped styles and site serif/sans/mono variables maintain current editorial visual system. Labels and buttons are accessible, buttons min 44px, native select provides full textual alternative to canvas, pointer gestures; no auto-spin, motion is entirely user-driven. On touch, page retains vertical scrolling.

## Snapshot and tests

Captured https://agent-jobs.pages.dev/data/jobs.json and sitemap on Dec 27, 2026. Actual snapshot, not a site promise: 2,261 records/unique IDs, 1,340 mapped single-market roles in 48 geographic markets, 478 remote, 263 multi/regional, 180 not mapped. Sum = 2,261. Top mapped markets US 589, UK 94, India 92, Canada 86, Ireland 50, Spain 32. These will vary with dataset changes. The summary is deliberately limited to live JSON, not the older/larger separate source claimed elsewhere.

Tests:
- node --test test/core.test.mjs (31 explicit fixture rows, deduplication/new labels, whole-snapshot reconciliation and every canonical URL in sitemap).
- python -m http.server 8864 --bind 127.0.0.1, then node test/browser.cjs (requires Playwright and a system Chromium or CHROME_PATH pointing to an available browser).
- Browser tests cover default state and counts, canonical links, arrow rotation, drag, click on marker, selection and pagination, remote group, keyboard operation, no horizontal overflow at 360/390/768/1440px and HTTP-503 fallback/retry. Mobile + desktop screenshots in test/.
- After integration, rerun board's established regression suite, verify production JSON count and role links, verify public page contains feature and mobile controls, check console/CSP and no duplicated data requests. User's standing Anti Web Slop requirement: measure live site when legitimate free scan available; never claim a score not measured.

## Source/license note
Natural Earth 1:110m admin-0 geometry public domain (https://www.naturalearthdata.com/about/terms-of-use/). Data compacted from https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_admin_0_countries.geojson. The four atlas files are isolated original implementation; no competitor design/assets reused.
