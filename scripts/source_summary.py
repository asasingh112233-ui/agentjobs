#!/usr/bin/env python3
"""The single source of truth for the shipped sourceSummary wording.

Every writer (scripts/ingest_ats.py, scripts/assemble_export.py) calls
build_source_summary() so the string can never drift from the jobs array it
summarizes; scripts/validate.py, scripts/validate_next.py and
tests/data.test.mjs re-derive the same numbers independently, so a broken
writer still gets caught.

Canonical wording (validate.py owns the pattern):

  "<N> verified open roles across <M> companies: <H> hand-verified AI agent
  engineering roles plus open roles ingested live from company ATS boards
  (Greenhouse <g>, Ashby <a>, Lever <l>, SmartRecruiters <s>) and re-checked
  <date>."

<H> counts the hand-verified seed and the four board counts the roles
ingested live from each ATS provider, so H + g + a + l + s adds up to N.
"""
import collections

# The hand-verified seed was last touched 2026-12-10; the live ATS ingest
# began 2026-12-20. Everything verified on or before the cutoff is seed.
SEED_LAST_VERIFIED = "2026-12-10"
ATS_SOURCES = ("Greenhouse", "Ashby", "Lever", "SmartRecruiters")


def hand_verified_count(jobs):
    """Roles verified on or before the seed cutoff (the hand-verified set)."""
    return sum(1 for j in jobs if (j.get("firstSeenAt") or j.get("verifiedAt", ""))[:10] <= SEED_LAST_VERIFIED)


def ingested_by_source(jobs):
    """Roles ingested live from each ATS provider (seed roles excluded, so the
    board counts stay additive with the hand-verified count)."""
    return {
        name: sum(1 for j in jobs
                  if j.get("sourceName") == name
                  and (j.get("firstSeenAt") or j.get("verifiedAt", ""))[:10] > SEED_LAST_VERIFIED)
        for name in ATS_SOURCES
    }


def build_source_summary(jobs, hand_verified=None, rechecked_on=None):
    """The canonical sourceSummary string, derived from the jobs array."""
    if hand_verified is None:
        hand_verified = hand_verified_count(jobs)
    if rechecked_on is None:
        rechecked_on = max((j.get("verifiedAt", "") for j in jobs), default="")[:10]
    boards = ", ".join("%s %d" % (name, ingested_by_source(jobs)[name]) for name in ATS_SOURCES)
    return (
        "%d verified open roles across %d companies: %d hand-verified AI agent "
        "engineering roles plus open roles ingested live from company ATS boards "
        "(%s) and re-checked %s."
        % (len(jobs), len({j["company"] for j in jobs}), hand_verified, boards, rechecked_on)
    )
