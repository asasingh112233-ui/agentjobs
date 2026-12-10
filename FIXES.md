# Mobile & Contrast Polish Pass

Scope: index.html (all CSS lives in its single inline <style> block). No markup structure, no fonts, no copy, no JSON, no JavaScript behaviour was changed.

## How the audits were run

Both audits were run in a real Chromium browser against a locally served copy of the page, at 375px and 768px viewports (plus 1280px as a regression check), on the job index, the #/post view, and the job-details sheet.

- Mobile audit — for every rendered element: horizontal position vs. viewport width, content clipped by a clipping ancestor, content clipped inside overflow: hidden, overlap between adjacent text leaves, and the rendered width/height of every interactive element (links, buttons, inputs, selects).
- Contrast audit — for every element containing text: the effective foreground colour (including alpha and the full inherited opacity chain) composited over the effective background (stacking all ancestor background colours), compared against WCAG AA — 4.5:1 for normal text, 3:1 for large text (≥24px, or ≥18.66px at weight ≥700).

### Results: mobile (375 / 768 / 1280)

| Check | Before | After |
| --- | --- | --- |
| Horizontal overflow | none found | none |
| Text clipped by an ancestor | none found | none |
| Overlapping text blocks | none found | none |
| Cards/tables overflowing instead of stacking | none found (pricing, filters, rows and sheet already stack) | none |
| Touch targets < 44px | 11 distinct control types | 0 non-exempt controls |

### Results: contrast

3 failing text/background pairs → 0. All other pairs already passed (for example --muted on --bg = 5.87:1, --text-2 on --surface-1 = 8.1:1, --live on --bg = 7.8:1, --featured-fg on --bg = 10.3:1).

## Contrast fixes (colour-only changes)

1. `.share-group` — `opacity: 0.55` → `0.9`
   The "Share" / "Copy" labels are --muted at 12px; the group was dimmed to 55% until hover, which composited to 2.54:1 (needs 4.5:1). At 90% opacity the dimmed state composites to 4.78:1 on both the page background and the hovered row background, while keeping the quiet-until-hover treatment.

2. `.ledger-tag-sep` — `color: var(--border-strong)` → `var(--muted)`
   The "·" separators between a job's stack tags were rgba(237,236,232,0.20), i.e. 1.70:1. They are now the same --muted as the tag text around them: 5.87:1 on --bg (5.62:1 on a hovered row).

3. `.btn-reset:disabled` — `opacity: 0.45` → `color: var(--muted); opacity: 1`
   "Reset Filters" is disabled until a filter is applied; the 45% opacity washed it out to 2.52:1. It now uses the muted text colour at full opacity: 5.62:1 on the controls surface, still visibly quieter than the enabled controls (muted vs. --text-2) and still non-interactive (`pointer-events: none`, `cursor: not-allowed`).

## Touch-target fixes (44 × 44 minimum)

The page already used 44px targets for its main controls at mobile widths, but shrank most secondary controls at the min-width: 768px breakpoint, and a few controls were narrow even at 375px. Fixes:

4. `.skip-link` — was 163.9 × 37.7px. Added min-height: 44px with inline-flex + align-items: center so the label stays optically centred.

5. `.co-filter-btn` (the clickable company name that applies a company filter) — was 24.6 × 44px at 375 (narrow names such as "n8n") and 24px tall at ≥768. Added min-width: 44px; the 768px rule now keeps min-height: 44px and only shrinks the type to --text-xs (the compact look is preserved, the target is not).

6. `.pill` (Work Mode / Seniority filters) — 36px tall at ≥768px → 44px. The compact 12px type and 4px/8px padding are unchanged.

7. `.btn-details`, `.btn-apply` — 36px tall at ≥768px → 44px.

8. `.share-btn` (X, LinkedIn, copy-link) — 32 × 32px at ≥768px → 44 × 44px (they were already 44px at mobile widths).

9. `.job-link` (the job title link) — was 24.3px tall for single-line titles. Added padding-block: 10px with margin-block: -10px, which raises the hit area to 44.3px without moving the title or changing row spacing; the two-line clamp is unaffected (measured 44.3px for one-line titles, 68.6px for two-line titles).

10. `.toast-undo`, `.toast-close` — 32px → 44px (height and min-width). Verified live by copying a job link: the toast renders and both buttons measure 44 × 44px.

11. `.rail-link` — 36px → 44px tall; `.rail-post-link` — added min-height: 44px. These are the desktop-only (≥1120px) section-rail links; changed for consistency with the 44px rule everywhere else.

## Reviewed and deliberately not changed

- Inline links inside running prose (footer links such as "Privacy", "Terms", "Browse Jobs", "@AIAgentUseCase", the email address, and the "use the submission form" link inside the curator sentence) measure 18.4–40.8px tall because they are inline text in a sentence. WCAG's target-size criteria explicitly exempt targets inline in a block of text, and enlarging them would mean changing the copy layout, which this pass must not do.
- Layout, type scale, colours other than the three pairs above, markup, copy and `data/jobs.json` are untouched.
- No horizontal overflow, clipping or overlap was found at any tested width, so no responsive/stacking rules were altered.

## 2026-12-09 (late evening): SEO launch pass from Ethan+'s brand-new-domain checklist
- 50 static per-role pages generated at `jobs/<id>.html` (title, meta description, self-referencing absolute canonical, full role detail, Apply button, verified/source line, prev/next + "All 50 roles" internal links). They were previously reachable only as JS-rendered rows on the homepage, invisible to crawlers as pages.
- `jobs/index.html` added: crawlable listing of all 50 roles with real `<a href>` links to every role page.
- Homepage footer gained a real link to `./jobs/` (homepage → all-roles → every role page within 2 clicks).
- Static WebSite + Organization JSON-LD added to the homepage head, with sameAs to X and GitHub profiles (schema was previously JS-injected ItemList only).
- `sitemap.xml` regenerated: 54 URLs (home, all-roles, privacy, terms, 50 role pages), lastmod set only because every URL changes today.
- IndexNow key file `9e5793adfa1c113a83b456f224fdfc36.txt` committed at root; IndexNow API pinged for all 54 URLs once the deploy is live.
- Source: checklist from x.com/ethanplusai/status/2130649166414336263 ("everything I do on a brand new domain").

## Thu Dec 10 ~11:50 PM IST (v2 skin follow-up, murphmaxxing "20 UI tips" pass)
- Stale-while-revalidate boot: jobs.json cached in localStorage (`agentjobs-jobs-cache-v1`); repeat visits paint instantly from cache, background revalidation re-renders only when `updatedAt` changes. First-load failure path unchanged.
- Command menu: Cmd/Ctrl+K now opens a real command palette (search-as-first-item, mode/seniority/sort filters, clear filters, post/section jumps). `/` still focuses the search field.
- View Transitions API on discrete filter changes (pills, selects, company chips, clear); search keystrokes stay plain renders. 140ms crossfade, reduced-motion aware.
- Swipe-to-dismiss on the job sheet for touch devices (<640px): 110px threshold, spring-back via existing class transitions, only engages when the scroll container is at top.
- Already on the site from earlier passes (verified, no change needed): skeleton rows while loading, undo toasts on filter actions, tabular-nums everywhere, text-wrap balance on headings, safe-area insets, keyboard arrow navigation on pill groups, focus trap in the overlay.
