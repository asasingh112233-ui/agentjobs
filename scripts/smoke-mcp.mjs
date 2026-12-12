import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const origin = new URL(process.argv[2] ?? 'http://127.0.0.1:8791').origin;
const endpoint = origin + '/mcp';
const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
const catalogue = JSON.parse(await readFile(new URL('../data/jobs.json', import.meta.url)));
let nextId = 0;

function post(message, overrides) {
  return fetch(endpoint, { method: 'POST', headers: { ...headers, ...overrides }, body: JSON.stringify(message) });
}

async function rpc(method, params) {
  const id = ++nextId;
  const response = await post({ jsonrpc: '2.0', id, method, params });
  assert.equal(response.status, 200, method);
  const result = await response.json();
  assert.equal(result.id, id, method);
  assert.equal(result.jsonrpc, '2.0', method);
  return result;
}

const init = await rpc('initialize', {
  protocolVersion: '2025-11-25',
  capabilities: {},
  clientInfo: { name: 'agentjobs-smoke', version: '1.0.0' },
});
assert.equal(init.result.protocolVersion, '2025-11-25');
assert.deepEqual(init.result.capabilities.tools, {});
headers['MCP-Protocol-Version'] = init.result.protocolVersion;
console.log('PASS initialize and protocol version');
assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);

const list = await rpc('tools/list');
assert.deepEqual(list.result.tools.map((tool) => tool.name), ['search_roles', 'get_role', 'get_stats']);
assert.ok(list.result.tools.every((tool) => tool.annotations.readOnlyHint));
console.log('PASS tools/list returned three read-only tools');

const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const search = await call('search_roles', { role: 'evals', work_mode: 'remote', seniority: 'senior', salary_min: 150000, limit: 2 });
assert.equal(search.structuredContent.roles.length > 0, true);
assert.ok(search.structuredContent.roles.length <= 2);
assert.ok(search.structuredContent.roles.every((role) => role.workMode === 'Remote' && role.seniority === 'Senior'));
const match = search.structuredContent.roles[0];
assert.equal(match.url, origin + '/jobs/' + match.id);
assert.deepEqual(JSON.parse(search.content[0].text), search.structuredContent);

const single = await call('get_role', { id: match.id });
assert.equal(single.structuredContent.applyUrl, match.applyUrl);
assert.equal((await call('get_role', { id: 'unknown-role-123' })).isError, true);
assert.equal((await rpc('tools/call', { name: 'search_roles', arguments: { limit: -1 } })).error.code, -32602);

const stats = await call('get_stats');
const open = catalogue.jobs.filter((job) => job.status !== 'closed');
assert.equal(stats.structuredContent.open_roles, open.length);
assert.equal(stats.structuredContent.companies, new Set(open.map((job) => job.company)).size);
assert.equal((await fetch(match.url)).status, 200);
console.log('PASS tools/call for search, lookup and stats, including invalid arguments and missing IDs');

assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { Origin: 'https://example.org' })).status, 403);
assert.equal((await post({ jsonrpc: '2.0', id: 1, method: 'ping' }, { 'MCP-Protocol-Version': 'unsupported' })).status, 400);
assert.equal((await fetch(endpoint, { headers: { Accept: 'text/event-stream' } })).status, 405);
const guide = await fetch(endpoint, { headers: { Accept: 'text/html' } });
assert.equal(guide.status, 200);
assert.match(await guide.text(), /Claude Code.*Claude\.ai.*ChatGPT.*Cursor/s);
assert.match(await (await fetch(origin + '/llms.txt')).text(), /search_roles/);
console.log('PASS Origin rejection, invalid protocol, SSE status, setup guide and llms.txt');
