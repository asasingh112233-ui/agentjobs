# AgentJobs: rules for agents working in this repo

## The invariant

`data/jobs.json` is the single source of truth. Every page in `jobs/` is a pure
function of it. Two scripts enforce this; CI (`.github/workflows/audit.yml`)
runs both on every push:

- `scripts/generate_pages.py` — writes `jobs/<id>.html` and `jobs/index.html`
  from the data. `--check` verifies the committed pages match byte for byte.
- `scripts/validate.py` — schema + cross-checks: field set and enums of every
  job, unique slugs, https URLs, date shapes, the counts inside
  `sourceSummary` / `jobs/index.html` / `llms.txt`, the sitemap, robots.txt,
  relative links, and the Post-a-Role mailto.

## Do

- Change job data by editing `data/jobs.json`, then run
  `python3 scripts/generate_pages.py` and commit data + regenerated pages
  together. Update `sourceSummary` (roles, companies, per-source counts,
  verified-on date) in the same edit; the validator fails if it drifts.
- Run `python3 scripts/validate.py` before pushing. If CI fails, fix the data
  or the generator; never regenerate to hide a real difference you do not
  understand.
- Keep the 15 canonical fields on every job. A job field that the generator
  does not render is dead weight; propose removing it rather than adding more.

## Do not

- Never hand-edit anything under `jobs/`. Hand-edits die at the next
  regeneration and CI flags them as drift.
- Never hardcode a job count anywhere new. Counts live in `sourceSummary`,
  `jobs/index.html`, `llms.txt` and the sitemap, all checked against the data.
- Never introduce a second copy of the job list (another JSON, an inline array
  in the SPA). The homepage reads `data/jobs.json` at runtime; keep it that way.
- Never change page markup in a hand pass. Change the template in
  `scripts/generate_pages.py`, review the regenerated diff, push.

## Data rules

- `id` is the page slug: `[a-z0-9-]+`, unique, stable forever (it is a URL).
- URLs are https. `verifiedAt` is `YYYY-MM-DD` and cannot be newer than the
  verification that actually happened.
- `salary` is a display string, empty when unknown. `featured` is reserved for
  the paid listing flow; keep it a boolean.
