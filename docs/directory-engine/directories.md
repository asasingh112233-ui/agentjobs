# Directory requirement list (v1 draft, Dec 8 2026)

Working list for the submission engine. Every field below is to be RE-VERIFIED
at submission time (this is a draft from prior knowledge, not a live read):
requirements change. "Fields" = what the submission needs ready from
templates.md. Status: TODO.

## Tier 1: high-traffic, free (do first)
| Directory | Method | Fields needed | Cost | Notes |
|---|---|---|---|---|
| Product Hunt | maker account, scheduled launch or Instant Feature | full checklist incl. gallery images, tagline <=60, maker bio, X account | free | review queue; pick Tue-Thu launch; pre-launch teaser page |
| Hacker News (Show HN) | account post, then engage replies in hour 1 | Show HN title, link, no marketing speak | free | text post + first-comment rule; titles matter most |
| There's An AI For That | submission form | name, URL, category, description, logo | free | largest AI directory; manual review days |
| Futurepedia | submission form | name, URL, category, pricing, description, logo | free | high traffic; review takes days |
| Toolify | submission form | name, URL, description, category, pricing | free | similar to TAAFT |
| dev.to | account post (article) | full article + cover image | free | authoritative post from maker voice |
| Indie Hackers | product page + post | product URL, story (sec 5) | free | story posts get the reach |
| SaaSHub | submit form | name, URL, description, alternatives list, logo | free | lists alternatives; good backlink |
| AlternativeTo | submit form | name, URL, "list as alternative to X" | free | SEO value |
| Peerlist | submit | tagline, description, maker, screenshots | free | dev-focused launch |
| DEV/deepblogs list, AIcyclopedia, Ben's Bites submit, The Rundown AI tools | forms | name, URL, description | free | smaller reach, cheap to file |

## Tier 2: niche / paid tiers exist
| Directory | Notes |
|---|---|
| BetaList | pre-launch only; needs beta signup live |
| AI Valley, AIcyclopedia, Futuretools | form submissions, review queues |
| Product Hunt alternatives: Uneed, Peerlist Launchpad, Microlaunch, 1000UserGuide | some paid fast-lanes; engine skips paid by default |

## Engine contract (picks-and-shovels design)
1. Input: product kit (templates.md section 8 filled) + target list.
2. Per directory: resolve the real submission route live (form URL, email, account post), fill fields from the kit, submit or hand to maker for account-gated ones.
3. Output: submissions ledger (directory, date, route, status, live URL when approved).
4. Never bypass an account requirement: those route to the client/maker.
5. Price per launch: [TBD by Ankush].

## Known gaps
- Per-directory fields unverified at draft time: mark all "verify at submission".
- Engine has no automated form-filler yet: browser session fills one directory at a time.
- No submissions ledger yet: to build with the first real client run.
