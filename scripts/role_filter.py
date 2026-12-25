#!/usr/bin/env python3
"""Engineering-only role gate for AgentJobs.

The board's promise (used in every directory/listing pitch) is that every
listing is an engineering role: software, AI/ML, data, infrastructure,
security engineering, QA, and engineering-track solutions/devrel roles.
Sales, marketing, product, design, program management, support, HR,
finance, legal, ops and physical-security roles never enter the dataset.

Evaluation order (first match wins):
  1. CONTEXT_EXEMPT  - unambiguous engineering titles that carry a
     non-engineering qualifier ("Engineering Manager, Accounting Products").
  2. EXACT_DROP      - hand-curated titles the patterns get wrong.
  3. SA gate         - solutions architect/architecture roles are kept unless
     the title itself tags them pre-/post-sales.
  4. ABSOLUTE_DROP   - role nouns that are never engineering work.
  5. EXEC + no hard engineering signal -> commercial leadership, drop.
  6. KEEP_SOFT signal -> keep.
  7. otherwise drop (fail closed: unknown titles stay out until reviewed).
"""
import re

CONTEXT_EXEMPT = re.compile(
    r"\bengineering manager\b|\bsoftware engineer\b|\bback-?end engineer\b"
    r"|\bforward deployed (engineer|architect)\b|\bdata engineer\b|\bsystems developer\b"
    r"|\bqa engineer\b|\btest engineer\b|\bux engineer\b|\bdesign engineer\b"
    r"|\bfront[- ]?end engineer\b|\bcloud engineer\b|\breliability engineer\b"
    r"|\bbusiness systems engineer\b|\bsystems integration engineer\b|\bbi engineer\b"
    r"|\banalytics engineer\b|\bapplied ai architect\b|\bsecurity research\b|\bcompliance tech\b"
    r"|\bservicenow developer\b|\b(java|python|golang|rust|c\+\+|node|react|senior java)\s+(senior\s+)?developer\b",
    re.I,
)

# Solutions architects / solutions-architecture leadership are engineering-track
# roles; only ones the title itself tags as pre-/post-sales stay out.
SA_KEEP = re.compile(r"solutions?[- ]architect|solutions architecture", re.I)
PRESALES = re.compile(r"pre[- ]?sales|post[- ]?sales", re.I)

EXACT_DROP = {
    "sovereign ai lead, europe & uk",
    "manager, applied ai, beneficial deployments (global education & economic mobility)",
    "manager, product - ai builder experience",
    "member of technical staff (analyst, search crawler)",
    "member of technical staff (search quality analyst)",
    "member of technical staff (tpm, compute)",
    "member of technical staff (tpm, inference)",
    "senior platform manager, api supply",
    "senior platform manager, luxe supply",
    "[쿠팡cfs] 물류센터 물리보안 담당자(security&loss prevention) (안산2센터)",
    "[쿠팡cfs] 물류센터 물리보안 담당자(security&loss prevention) (이천2센터)",
    "[쿠팡cfs] 물류센터 물리보안 담당자(security&loss prevention) (인천4센터)",
    "[쿠팡] 로켓프레시 qa 담당자 (육아휴직 대체 계약직)",
    "[쿠팡페이] it & ai compliance 담당자",
    "【ps-sc/eby3-jp】internship: web applications for vehicle-to-cloud connectivity solutions" ,
}

ABSOLUTE_DROP = re.compile(
    r"\baccount executive\b|\bbusiness development\b|\bsales\b|\btelesales\b|\bbrokerage\b|\bcustoms\b"
    r"|\baccount (manager|director|executive)\b|\baccount director\b|\bregional vice president\b"
    r"|\bpartnership|\balliances?\b|\brecruit(er|ing)\b|\btalent acquisition\b|\bpeople (business partner|ops|partner)\b"
    r"|\bhuman resources\b|\bhr technology\b|\bpartenaire d'affaires rh\b|\brh\b"
    r"|\bcustomer (success|support|experience)\b|\bcustomer solutions\b|\btechnical support\b|\bclient success\b"
    r"|\boutcomes manager\b|\benablement\b|\bonboarding\b|\bimplementation consultant\b|\btechnical deployment\b"
    r"|\btechnical services\b|\btechnical account\b"
    r"|\bmarketing\b|\bbrand\b|\bcommunications\b|\bcopywriter\b|\bseo\b|\bsocial media\b|\bcommunity manager\b"
    r"|\bdemand generation\b|\bcontent (writer|strategist|creator|marketer)\b"
    r"|\bproduct (manager|owner|design|finance|solutions|builder|management)\b|\bproduct management\b"
    r"|\bux\b|\bui designer\b|\bdesigner\b|\bgraphic design\b|\bcreative director\b|\banimator\b"
    r"|\b(program|project) (manager|assistent|assistant)\b|\btechnical program\b|\btpm\b|\bscrum master\b"
    r"|\bprogramme\b|\bgestionnaire de programme\b|\bchief of staff\b|\btransformation\b|\bauditor\b"
    r"|\bbusiness analyst\b|\bdata analyst\b|\bfinancial analyst\b|\bstrategy analyst\b|\boperations analyst\b"
    r"|\banalyst, \b|\baudit\b|\bcompliance\b|\bgrc\b|\blegal (counsel|specialist|assistant|operations|reviewer|department)\b"
    r"|\bcounsel\b|\bparalegal\b|\baccountant\b|\baccounting\b|\bpayroll\b|\brevenue\b|\brevops\b|\bfinance\b|\bcapital\b"
    r"|\bprocurement\b|\bexecutive assistant\b|\badministrative\b|\bworkplace\b|\boffice manager\b|\bfacilities\b"
    r"|\basset management\b|\bsupply chain\b|\blogistics\b|\bindustry solutions\b"
    r"|\bphysical security\b|\bfacility security\b|\bdata center security\b|\bsecurity operations center\b"
    r"|\bloss prevention\b|\bsecurity & investigation\b|\bcorporate security\b|\bindustrial security\b"
    r"|\bcrisis management\b|\bfood safety\b|\bwelding\b|\bmdsap\b"
    r"|\btechnical writer\b|\bdocs lead\b|\bhead of technical training\b|\bgovernment relations\b"
    r"|\bpolicy lead\b|\bpolicy, \b"
    r"|\bsovereign ai\b|\bbeneficial deployments\b|\bproject lead\b|\btechnical operations\b|담당자",
    re.I,
)

EXEC = re.compile(r"\b(head of|director|vice president|president|chief|vp)\b", re.I)

KEEP_HARD = re.compile(
    r"\bengineer(s)?\b|\bengineering\b|\bdeveloper\b|\bprogrammer\b|\bsoftware\b|\bsre\b|\bdevops\b"
    r"|\bmachine learning\b|\bresearch (scientist|engineer)\b|\bapplied scientist\b"
    r"|\bmember of technical staff\b|\bdata (engineer|scientist)\b|\bqa engineer\b|\btest engineer\b"
    r"|\bdeveloper (advocate|relations)\b|\bscientist\b|\bresearcher\b|\bsolutions architecture\b",
    re.I,
)

KEEP_SOFT = re.compile(
    r"\bengineer(s)?\b|\bengineering\b|\bdeveloper\b|\bprogrammer\b|\bsoftware\b|\bsre\b|\bdevops\b"
    r"|\bml\b|\bai\b|\bllms?\b|\bnlp\b|\bmachine learning\b|\bdeep learning\b|\bcomputer vision\b"
    r"|\bscientist\b|\bresearcher\b|\bdata (engineer|scientist|infrastructure)\b|\bqa engineer\b|\btest engineer\b"
    r"|\bsolutions architecture\b|\bforward deployed\b|\bevals?\b|\bapplied ai\b|\bapplied research\b"
    r"|\bmember of technical staff\b|\btechnical staff\b|\barchitect\b|\btechnical lead\b|\btechnical solutions\b"
    r"|\bsolutions engineer\b|\bsolutions architect\b|\bautomation\b|\bcloud\b|\bweb application\b"
    r"|\bmicrocontroller\b|\bfirmware\b|\bembedded\b|\bplatform\b"
    r"|\binformation security\b|\bsecurity\b|\bai safety\b|\bfellows program\b|\bciso\b"
    r"|\bdata science\b|\bfull[- ]?stack\b|\btech lead\b"
    r"|d\u00e9veloppeur|ing\u00e9nieur|logiciel|entwicklung",
    re.I,
)


def is_engineering(title):
    """Return (keep: bool, reason: str) for a job title."""
    t = " ".join(str(title).split()).strip()
    tl = t.lower()
    if CONTEXT_EXEMPT.search(tl):
        return True, "context-exempt engineering title"
    if tl in EXACT_DROP:
        return False, "exact drop"
    if SA_KEEP.search(tl) and not PRESALES.search(tl):
        return True, "solutions architecture"
    m = ABSOLUTE_DROP.search(tl)
    if m:
        return False, "non-engineering role: %s" % m.group(0)
    if EXEC.search(tl) and not KEEP_HARD.search(tl):
        return False, "commercial/executive leadership role"
    if KEEP_SOFT.search(tl):
        return True, "engineering role"
    return False, "no engineering signal"
