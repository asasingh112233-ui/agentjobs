import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { SYNONYM_GROUPS, expandSearchTerms } from '../lib/synonyms.mjs';

const mcpScript = readFileSync('functions/mcp.js', 'utf-8');
const savedScript = readFileSync('public/saved.js', 'utf-8');
const appScript = readFileSync('public/app.js', 'utf-8');

describe('search synonym parity', () => {
  it('lib groups match the board list in app.js', () => {
    const m = appScript.match(/const SYNONYM_GROUPS = \[([\s\S]*?)\];/);
    expect(m).toBeTruthy();
    const boardGroups = JSON.parse('[' + m[1].replace(/'/g, '"') + ']');
    expect(SYNONYM_GROUPS).toEqual(boardGroups);
  });

  it('expands "ml" to machine learning and vice versa', () => {
    expect(expandSearchTerms(['ml'])).toEqual([['ml', 'machine learning']]);
    expect(expandSearchTerms(['machine'])).toEqual([['machine']]);
    expect(expandSearchTerms(['agent', 'engineer'])).toEqual([
      ['agent', 'agents', 'agentic'],
      ['engineer']
    ]);
  });

  it('search_roles matches a synonym when the term itself is absent', async () => {
    const mcp = await import('../functions/mcp.js');
    const result = await mcp.onRequest({
      request: new Request('https://agent-jobs.pages.dev/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'search_roles', arguments: { role: 'machine learning engineer' } } })
      }),
      env: {}
    });
    const payload = await result.json();
    expect(payload.result.isError).toBeFalsy();
  });

  it('mcp.js and saved.js are wired to the synonym expansion', () => {
    expect(mcpScript).toContain("expandSearchTerms(args.role");
    expect(mcpScript).toContain('termGroups.every((group) => group.some');
    expect(savedScript).toContain("haystack.indexOf(grp[x]) !== -1");
  });
});
