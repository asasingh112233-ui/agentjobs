import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { AJ_SEED_LAST_VERIFIED, ajIsHandVerified, ajIsAgentRole, ajRoleTier, ajRankStable } from '../lib/role-class.mjs';

const dataPath = existsSync('out/data/jobs.json') ? 'out/data/jobs.json' : 'data/jobs.json';
const data = JSON.parse(readFileSync(dataPath, 'utf-8'));
const jobs = data.jobs;

function canonBlock(text) {
  const parts = text.split('/* ROLE-CLASS:CANON-BEGIN */');
  expect(parts.length, 'exactly one CANON-BEGIN marker').toBe(2);
  return parts[1].split('/* ROLE-CLASS:CANON-END */')[0];
}

describe('role classification (shared canonical block)', () => {
  it('is byte-identical in lib/, public/app.js and public/home-v3.js (no drift)', () => {
    const lib = canonBlock(readFileSync('lib/role-class.mjs', 'utf-8'));
    const app = canonBlock(readFileSync('public/app.js', 'utf-8'));
    expect(app).toBe(lib);
    const home = canonBlock(readFileSync('public/home-v3.js', 'utf-8'));
    expect(home).toBe(lib);
  });

  it('uses the same seed cutoff the shipped sourceSummary is built from', () => {
    expect(AJ_SEED_LAST_VERIFIED).toBe('2026-12-10');
    const m = data.sourceSummary.match(/(\d+) hand-verified AI agent/);
    expect(m).toBeTruthy();
    expect(jobs.filter(ajIsHandVerified).length).toBe(Number(m[1]));
  });

  it('marks exactly the hand-verified seed (first seen on or before the cutoff)', () => {
    const hv = jobs.filter(ajIsHandVerified);
    for (const j of hv) {
      expect((j.firstSeenAt || j.verifiedAt || '').slice(0, 10) <= AJ_SEED_LAST_VERIFIED, j.id).toBe(true);
    }
    const cutoffCount = jobs.filter((j) => (j.firstSeenAt || j.verifiedAt || '').slice(0, 10) <= AJ_SEED_LAST_VERIFIED).length;
    expect(hv.length).toBe(cutoffCount);
  });
});

describe('agent-role classification (conservative, from real data)', () => {
  it('classifies every explicit AI/agent/MCP/evals/LLM/inference title as an agent role', () => {
    const tokens = [/\bagents?\b/i, /\bagentic\b/i, /\bmcp\b/i, /\bevals?\b/i, /\bllms?\b/i,
      /machine learning/i, /\binference\b/i, /generative ai/i, /\bprompt\b/i,
      /\bml\b/i, /research (engineer|scientist)/i];
    for (const t of tokens) {
      const withToken = jobs.filter((j) => t.test(j.title));
      const missed = withToken.filter((j) => !ajIsAgentRole(j));
      expect(missed.map((j) => j.title), `token ${t}`).toEqual([]);
    }
  });

  it('leaves sampled general-engineering titles out of the agent view', () => {
    const general = [
      'Android BSP Engineer',
      'Senior Solutions Architect',
      'Full-Stack Engineer (f/m/d)',
      'Staff Software Engineer, Native Mobile',
      'Electrical Engineer',
      'Security Systems Engineer',
      'Software Engineering Manager - Search Relevance - Elasticsearch',
    ];
    for (const title of general) {
      expect(ajIsAgentRole({ title, tags: [] }), title).toBe(false);
    }
  });

  it('keeps the hand-verified seed inside the default AI-agent view', () => {
    expect(jobs.filter(ajIsHandVerified).every(ajIsAgentRole)).toBe(true);
  });

  it('classifies from title and tags, not from company or summary wording', () => {
    expect(ajIsAgentRole({ title: 'Software Engineer', company: 'OpenAI', summary: 'You will build AI agents and evals.', tags: [] })).toBe(false);
    expect(ajIsAgentRole({ title: 'Software Engineer', summary: '', tags: ['agents'] })).toBe(true);
  });
});

describe('board ordering', () => {
  it('ranks hand-verified first, then agent-classified, then everything else, stably', () => {
    const mk = (id, title, firstSeenAt) => ({ id, title, firstSeenAt, verifiedAt: firstSeenAt, tags: [] });
    const tier2a = mk('g1', 'Android BSP Engineer', '2026-12-20');
    const tier1a = mk('a1', 'Agent Platform Engineer', '2026-12-20');
    const tier0a = mk('h1', 'Software Engineer', '2026-12-06'); // hv by date, agent by tags rule needs tags; keep tags empty and rely on hv tier
    const tier1b = mk('a2', 'Machine Learning Engineer', '2026-12-22');
    const tier2b = mk('g2', 'Senior Solutions Architect', '2026-12-24');
    const tier0b = mk('h2', 'QA Engineer', '2026-12-08');
    const out = ajRankStable([tier2a, tier1a, tier0a, tier1b, tier2b, tier0b]);
    expect(out.map((j) => j.id)).toEqual(['h1', 'h2', 'a1', 'a2', 'g1', 'g2']);
    expect(out.map(ajRoleTier)).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it('keeps original order inside a tier', () => {
    const mk = (id, title) => ({ id, title, firstSeenAt: '2026-12-25', verifiedAt: '2026-12-25', tags: [] });
    const a = mk('1', 'Backend Engineer');
    const b = mk('2', 'Platform Engineer');
    expect(ajRankStable([a, b]).map((j) => j.id)).toEqual(['1', '2']);
  });

  it('does not mutate the input array', () => {
    const input = [{ id: 'x', title: 'Backend Engineer', firstSeenAt: '2026-12-25', verifiedAt: '2026-12-25', tags: [] }];
    const copy = [...input];
    ajRankStable(input);
    expect(input).toEqual(copy);
  });
});

describe('shipped homepage (when built)', () => {
  const hasBuild = existsSync('out/index.html');
  const itBuilt = hasBuild ? it : it.skip;
  const home = hasBuild ? readFileSync('out/index.html', 'utf-8') : '';

  itBuilt('defaults to the AI-agent view with a reversible toggle', () => {
    expect(home).toContain('role="group" aria-label="Board view"');
    expect(home).toMatch(/aria-pressed="true"[^>]*data-view="agent"|data-view="agent"[^>]*aria-pressed="true"/);
    expect(home).toMatch(/aria-pressed="false"[^>]*data-view="all"|data-view="all"[^>]*aria-pressed="false"/);
    expect(home).toContain('All Engineering Jobs');
  });

  itBuilt('shows the default view count, not the full count, in the result line', () => {
    const agentN = jobs.filter(ajIsAgentRole).length;
    expect(home).toContain(`<b data-shown="1">${agentN}</b>`);
    expect(home).not.toContain(`<b data-shown="1">${jobs.length}</b>`);
  });

  itBuilt('badges the no-JS featured cards, which are all hand-verified seed roles', () => {
    const badges = home.match(/class="badge"/g) || [];
    // 24 featured cards + 10 Top 10 strip cards (audit item 2) + 1 real-case
    // panel in the about section (item 8), all hand-verified seed roles.
    expect(badges.length).toBe(35);
    const cards = home.slice(home.indexOf('data-cards'));
    const ids = [...cards.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids.length).toBe(24);
    const hvIds = new Set(jobs.filter(ajIsHandVerified).map((j) => j.id));
    expect(ids.every((id) => hvIds.has(id)), 'every featured card is a hand-verified seed').toBe(true);
  });

  itBuilt('renders the no-JS featured set ranked with the hand-verified seed first', () => {
    const cards = home.slice(home.indexOf('data-cards'));
    const ids = [...cards.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1]);
    const hvIds = new Set(jobs.filter(ajIsHandVerified).map((j) => j.id));
    expect(hvIds.has(ids[0]), 'first featured card is hand-verified').toBe(true);
  });

  itBuilt('keeps the reversible filter wording and sort labels truthful', () => {
    expect(home).toContain('Relevance (hand-verified first)');
    expect(home).not.toContain('Verified Order');
  });
});
