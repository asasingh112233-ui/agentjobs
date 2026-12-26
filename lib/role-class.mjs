/* Role classification + board ranking for AgentJobs.
 *
 * Shared canonical block (ROLE-CLASS:CANON) — the identical text is pasted into
 * public/app.js (classic script, no ESM) between the same markers. tests/role-class.test.mjs
 * asserts the two blocks never drift and exercises the logic end-to-end.
 *
 * Classification is conservative and derived from real data at render time
 * (title text + hand-verified tags): a title only counts as an AI-agent role
 * when it carries an explicit AI/agent/MCP/evals/infra signal. Everything else
 * stays "general engineering" (the dataset itself is already gated to
 * engineering roles by scripts/role_filter.py). No hardcoded job ids, no
 * stale counts: the seed cutoff below is the same canonical one
 * scripts/source_summary.py uses for the shipped hand-verified number.
 */
/* ROLE-CLASS:CANON-BEGIN */
const AJ_SEED_LAST_VERIFIED = '2026-12-10';

/* Explicit AI/agent signals only; generic engineering titles stay out. */
const AJ_AGENT_TITLE_RE = new RegExp([
  '\\bagentic\\b', '\\bagents?\\b', 'multi[- ]agent',
  '\\bmcp\\b', 'model context protocol',
  '\\bevals?\\b', '\\bevaluations?\\b',
  '\\bllms?\\b', 'large language models?', 'llmops', '\\bllm\\s?ops\\b',
  '\\bprompt\\b',
  'generative ai', '\\bgenai\\b', '\\bgen\\s?ai\\b',
  'ai engineer', 'ai infra', 'ai infrastructure', 'ai platform', 'ai research',
  'ai scientist', 'applied ai', 'ai safety', 'ai alignment', 'ai tooling',
  'ai systems', 'ai solutions?', 'ai training', 'ai automation', 'ai/ml',
  '[,(]\\s*ai(/ml)?\\s*$',
  'gpu (infra|infrastructure|cluster|fleet|serving)',
  '\\bchatgpt\\b', '\\bgpt-?\\d', '\\bgpt\\b', '\bclaude\\b', '\bgemini\\b',
  '\bcopilot\\b', '\bopenai\\b', '\banthropic\\b', 'sagemaker', '\bbedrock\\b',
  'vertex\\s?ai', 'hugging ?face', 'together ai', '\bfireworks ai\\b',
  'machine learning', '\\bml\\b', 'ml engineer', 'mlops', 'deep learning',
  '\\binference\\b',
  'fine[- ]?tun', 'rlhf', 'post[- ]?train', 'pre[- ]?train',
  '\\brag\\b', 'retrieval[- ]augmented', '\\bembeddings?\\b', 'vector (database|search|store)',
  'research engineer', 'research scientist', 'research software engineer',
  'computer vision',
  '\\bnlp\\b', 'natural language processing',
  'model (serving|deployment|optimization|training|quality|hosting)',
].join('|'), 'i');

/* Tag rule only ever fires on the hand-verified seed (ATS records ship empty tags). */
const AJ_AGENT_TAG_RE = /agent|mcp|eval|llm|\brag\b|prompt|inference|retriev|generative|machine learn|deep learn|\bnlp\b|vision|embedd|infra/i;

function ajIsHandVerified(job) {
  const seen = String((job && (job.firstSeenAt || job.verifiedAt)) || '');
  const day = seen.slice(0, 10);
  return day !== '' && day <= AJ_SEED_LAST_VERIFIED;
}

function ajIsAgentRole(job) {
  if (!job) return false;
  if (AJ_AGENT_TITLE_RE.test(String(job.title || ''))) return true;
  const tags = Array.isArray(job.tags) ? job.tags : [];
  return tags.some((t) => AJ_AGENT_TAG_RE.test(String(t || '')));
}

/* 0 = hand-verified seed, 1 = agent-classified ATS roles, 2 = everything else. */
function ajRoleTier(job) {
  if (ajIsHandVerified(job)) return 0;
  if (ajIsAgentRole(job)) return 1;
  return 2;
}

/* Stable relevance order: tiers ascend, original array order kept inside a tier. */
function ajRankStable(jobs) {
  return jobs
    .map((j, i) => ({ j, i }))
    .sort((a, b) => (ajRoleTier(a.j) - ajRoleTier(b.j)) || (a.i - b.i))
    .map((x) => x.j);
}
/* ROLE-CLASS:CANON-END */

export { AJ_SEED_LAST_VERIFIED, AJ_AGENT_TITLE_RE, AJ_AGENT_TAG_RE, ajIsHandVerified, ajIsAgentRole, ajRoleTier, ajRankStable };
