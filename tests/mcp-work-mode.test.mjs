import { describe, it, expect } from 'vitest';

async function rpc(method, params) {
  const mcp = await import('../functions/mcp.js');
  const result = await mcp.onRequest({
    request: new Request('https://agent-jobs.pages.dev/mcp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
    env: {},
  });
  return (await result.json()).result;
}

async function callTool(name, args = {}) {
  const payload = await rpc('tools/call', { name, arguments: args });
  expect(payload.isError).toBeFalsy();
  return payload.structuredContent;
}

async function getStats() {
  return callTool('get_stats');
}

describe('MCP work-mode normalization', () => {
  it('on-site filter total equals the merged stats bucket', async () => {
    const stats = await getStats();
    const search = await callTool('search_roles', { work_mode: 'on-site' });
    expect(stats.by_work_mode['On-site']).toBeGreaterThan(0);
    expect(search.total).toBe(stats.by_work_mode['On-site']);
  });

  it('stats exposes exactly one on-site key (spelling variants merged)', async () => {
    const { by_work_mode } = await getStats();
    const onsiteKeys = Object.keys(by_work_mode).filter(
      (key) => key.toLowerCase().replace(/[^a-z]/g, '') === 'onsite'
    );
    expect(onsiteKeys).toEqual(['On-site']);
  });

  it('remote and hybrid filter totals equal their stats buckets (no regression)', async () => {
    const stats = await getStats();
    for (const mode of ['remote', 'hybrid']) {
      const search = await callTool('search_roles', { work_mode: mode });
      const key = Object.keys(stats.by_work_mode).find((k) => k.toLowerCase() === mode);
      expect(key).toBeDefined();
      expect(search.total).toBe(stats.by_work_mode[key]);
    }
  });

  it('work-mode buckets account for every listed role', async () => {
    const stats = await getStats();
    const total = Object.values(stats.by_work_mode).reduce((sum, n) => sum + n, 0);
    expect(total).toBe(stats.open_roles);
  });

  it('tool copy says listed, never verified; three read-only tools with unchanged names', async () => {
    const { tools } = await rpc('tools/list', {});
    expect(tools.map((tool) => tool.name).sort()).toEqual(['get_role', 'get_stats', 'search_roles']);
    for (const tool of tools) {
      expect(tool.description).toMatch(/listed/i);
      expect(tool.description).not.toMatch(/verified/i);
      expect(tool.annotations?.readOnlyHint).toBe(true);
    }
  });
});
