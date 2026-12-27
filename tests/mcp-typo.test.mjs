import { describe, it, expect } from 'vitest';

async function searchRoles(args) {
  const mcp = await import('../functions/mcp.js');
  const result = await mcp.onRequest({
    request: new Request('https://agent-jobs.pages.dev/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search_roles', arguments: args } }),
    }),
    env: {},
  });
  const payload = await result.json();
  expect(payload.result.isError).toBeFalsy();
  return payload.result.structuredContent;
}

describe('MCP search_roles typo tolerance', () => {
  it('exact terms still match with no didYouMean noise', async () => {
    const r = await searchRoles({ role: 'evals' });
    expect(r.total).toBeGreaterThan(0);
    expect(r.didYouMean).toBeUndefined();
  });

  it('recovers a one-letter typo and suggests the correction', async () => {
    const r = await searchRoles({ role: 'evalz' });
    expect(r.total).toBeGreaterThan(0);
    expect(r.didYouMean).toMatch(/^eval/);
  });

  it('gibberish matches nothing and suggests nothing', async () => {
    const r = await searchRoles({ role: 'zzzzzq' });
    expect(r.total).toBe(0);
    expect(r.didYouMean).toBeUndefined();
  });
});
