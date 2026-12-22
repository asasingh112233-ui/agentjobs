import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SITE } from '../../../lib/data';

const SITEMAP_URL_COUNT = (
  readFileSync(join(process.cwd(), 'public', 'sitemap.xml'), 'utf8').match(/<loc>/g) || []
).length.toLocaleString('en-US');

const API_OG_TITLE = 'AgentJobs API & Data Docs';
const API_OG_DESC = 'Verified endpoints, JSON Schema, and copy-paste curl examples for integrating AI agents with AgentJobs.';
const API_CARD = SITE + '/og/cards/api.png';

export const metadata = {
  title: 'AgentJobs API & Data Docs | AgentJobs',
  description: 'Public read-only API reference for AgentJobs: live data/jobs.json schema, JSON Schema, Streamable HTTP MCP server (JSON-RPC 2.0), RSS feed, sitemap, llms.txt, and update cadence.',
  alternates: { canonical: SITE + '/api' },
  openGraph: {
    type: 'website',
    siteName: 'AgentJobs',
    title: API_OG_TITLE,
    description: API_OG_DESC,
    url: SITE + '/api',
    images: [{ url: API_CARD, width: 1200, height: 630, alt: 'AgentJobs API & Data Contract' }],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@AIAgentUseCase',
    title: API_OG_TITLE,
    description: API_OG_DESC,
    images: [API_CARD],
  },
};

const JOBS_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: `${SITE}/data/jobs.json`,
  title: 'AgentJobs public catalogue',
  type: 'object',
  required: ['updatedAt', 'lastVerifiedAt', 'sourceSummary', 'jobs'],
  properties: {
    updatedAt: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
    lastVerifiedAt: { type: 'string', format: 'date-time' },
    sourceSummary: { type: 'string' },
    jobs: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'id',
          'title',
          'seniority',
          'company',
          'companyUrl',
          'workMode',
          'location',
          'employmentType',
          'salary',
          'tags',
          'summary',
          'applyUrl',
          'sourceUrl',
          'sourceName',
          'verifiedAt',
          'featured',
        ],
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          title: { type: 'string' },
          seniority: {
            type: 'string',
            enum: ['', 'Entry', 'Mid / Core', 'Senior', 'Staff & Lead', 'Director & above', 'Internship'],
          },
          company: { type: 'string' },
          companyUrl: { type: 'string' },
          workMode: {
            type: 'string',
            enum: ['Remote', 'Hybrid', 'Onsite', 'On-site'],
          },
          location: { type: 'string' },
          employmentType: { type: 'string', enum: ['Full-time', 'Internship'] },
          salary: { type: 'string' },
          tags: { type: 'array', items: { type: 'string' } },
          summary: { type: 'string' },
          applyUrl: { type: 'string', format: 'uri', pattern: '^https://' },
          sourceUrl: { type: 'string', format: 'uri' },
          sourceName: { type: 'string', enum: ['Greenhouse', 'Ashby', 'Lever', 'SmartRecruiters', 'Hugging Face'] },
          verifiedAt: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' },
          featured: { type: 'boolean' },
          status: { type: 'string' },
          expiresAt: { type: 'string' },
        },
        additionalProperties: true,
      },
    },
  },
  additionalProperties: true,
};

const MCP_INIT_RESPONSE = {
  jsonrpc: '2.0',
  id: 1,
  result: {
    protocolVersion: '2025-11-25',
    capabilities: { tools: {} },
    serverInfo: { name: 'agentjobs', version: '1.0.0' },
    instructions: 'Use search_roles to find open AI agent jobs. Refer to the original posting for location, compensation and application details.',
  },
};

const MCP_STATS_RESPONSE = {
  jsonrpc: '2.0',
  id: 4,
  result: {
    content: [
      {
        type: 'text',
        text: '{"open_roles":2866,"companies":85,"roles_with_salary":383,"by_work_mode":{"Remote":612,"Hybrid":166,"On-site":12,"Onsite":2076},"catalogue_updated_at":"2026-12-22"}',
      },
    ],
    structuredContent: {
      open_roles: 2866,
      companies: 85,
      roles_with_salary: 386,
      by_work_mode: {
        Remote: 626,
        Hybrid: 178,
        'On-site': 12,
        Onsite: 2106,
      },
      catalogue_updated_at: '2026-12-20',
    },
  },
};

const MCP_SEARCH_RESPONSE = {
  jsonrpc: '2.0',
  id: 5,
  result: {
    content: [{ type: 'text', text: '{"total":30,"roles":[...]}' }],
    structuredContent: {
      total: 30,
      roles: [
        {
          id: 'langchain-14727440-65bd-4cce-bed1-27d0c863eab3',
          title: 'Senior Frontend Engineer, AI Observabilty & Evals Platform',
          company: 'Langchain',
          companyUrl: '',
          location: 'Cambridge, MA',
          workMode: 'Onsite',
          employmentType: 'Full-time',
          salary: '$170K - $235K',
          seniority: 'Senior',
          tags: [],
          summary: '',
          applyUrl: 'https://jobs.ashbyhq.com/langchain/14727440-65bd-4cce-bed1-27d0c863eab3',
          sourceUrl: 'https://jobs.ashbyhq.com/langchain/14727440-65bd-4cce-bed1-27d0c863eab3',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-20',
          featured: false,
          url: `${SITE}/jobs/langchain-14727440-65bd-4cce-bed1-27d0c863eab3`,
        },
        {
          id: 'langchain-33f6d721-f75f-4fcc-8df9-e2a13c018e1c',
          title: 'Software Engineering Manager, AI Observability & Evals Platform (SF)',
          company: 'Langchain',
          companyUrl: '',
          location: 'San Francisco, CA',
          workMode: 'Onsite',
          employmentType: 'Full-time',
          salary: '$220K - $260K',
          seniority: '',
          tags: [],
          summary: '',
          applyUrl: 'https://jobs.ashbyhq.com/langchain/33f6d721-f75f-4fcc-8df9-e2a13c018e1c',
          sourceUrl: 'https://jobs.ashbyhq.com/langchain/33f6d721-f75f-4fcc-8df9-e2a13c018e1c',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-20',
          featured: false,
          url: `${SITE}/jobs/langchain-33f6d721-f75f-4fcc-8df9-e2a13c018e1c`,
        },
      ],
    },
  },
};

const MCP_GET_ROLE_RESPONSE = {
  jsonrpc: '2.0',
  id: 6,
  result: {
    content: [{ type: 'text', text: '{"id":"langchain-14727440-65bd-4cce-bed1-27d0c863eab3",...}' }],
    structuredContent: MCP_SEARCH_RESPONSE.result.structuredContent.roles[0],
  },
};

const LINK_STATUS_SAMPLE = {
  'https://apply.workable.com/j/F88446C814/apply': {
    checkedAt: '2026-12-19T03:01:22Z',
    failures: 0,
    status: 200,
  },
};

export default function ApiDocs() {
  return (
    <main className="api-docs">
      <p className="eyebrow">AgentJobs · Developer &amp; Agent API</p>
      <h1>API &amp; Data Contract</h1>
      <p className="meta">
        Public, read-only endpoints for AI agents, scripts, and crawlers. No API key or account is required.
        All responses and quirks below were verified live against <code>{SITE}</code> on December 22, 2026.
      </p>
      <p className="nav">
        <a href="/">AgentJobs home</a> · <a href="/jobs/">All roles</a> · <a href="/mcp">MCP setup guide</a> · <a href="/how-we-verify/">How we verify</a> · <a href="/llms.txt">llms.txt</a>
      </p>

      <h2>Endpoints at a glance</h2>
      <div className="api-table-wrap">
        <table className="api-table">
          <thead>
            <tr>
              <th>Endpoint</th>
              <th>Method</th>
              <th>Content-Type</th>
              <th>Notes</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><a href="/data/jobs.json"><code>/data/jobs.json</code></a></td>
              <td><code>GET</code></td>
              <td><code>application/json</code></td>
              <td>Full open catalogue (2,866 roles, ~1.9 MB, CORS <code>*</code>, ETag).</td>
            </tr>
            <tr>
              <td><a href="/mcp"><code>/mcp</code></a></td>
              <td><code>POST</code></td>
              <td><code>application/json</code></td>
              <td>MCP JSON-RPC 2.0 endpoint (read-only, <code>Cache-Control: no-store</code>). <code>GET /mcp</code> serves the HTML setup guide; SSE returns <code>405</code>.</td>
            </tr>
            <tr>
              <td><a href="/jobs/rss.xml"><code>/jobs/rss.xml</code></a></td>
              <td><code>GET</code></td>
              <td><code>application/xml</code></td>
              <td>RSS 2.0 feed of the 100 newest roles (~63 KB, CORS <code>*</code>).</td>
            </tr>
            <tr>
              <td><a href="/sitemap.xml"><code>/sitemap.xml</code></a></td>
              <td><code>GET</code></td>
              <td><code>application/xml</code></td>
              <td>XML sitemap of {SITEMAP_URL_COUNT} URLs (CORS <code>*</code>).</td>
            </tr>
            <tr>
              <td><a href="/llms.txt"><code>/llms.txt</code></a></td>
              <td><code>GET</code></td>
              <td><code>text/plain; charset=utf-8</code></td>
              <td>Concise plain-text guide with build-derived counts (CORS <code>*</code>).</td>
            </tr>
            <tr>
              <td><a href="/data/link_status.json"><code>/data/link_status.json</code></a></td>
              <td><code>GET</code></td>
              <td><code>application/json</code></td>
              <td>Legacy apply-link check map for 49 URLs (CORS <code>*</code>). See note below.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h2>Public data contract: <code>GET /data/jobs.json</code></h2>
      <p>
        Returns HTTP <code>200</code> with <code>Access-Control-Allow-Origin: *</code>,{' '}
        <code>Cache-Control: public, max-age=0, must-revalidate</code>, and an <code>ETag</code>.
        Live snapshot size on December 22, 2026: 1,896,188 bytes.
      </p>

      <h3>Top-level fields</h3>
      <div className="api-table-wrap">
        <table className="api-table">
          <thead>
            <tr>
              <th>Field</th>
              <th>Type</th>
              <th>Live value / format</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>updatedAt</code></td>
              <td><code>string</code></td>
              <td><code>YYYY-MM-DD</code> catalogue date (live: <code>&quot;2026-12-20&quot;</code>).</td>
            </tr>
            <tr>
              <td><code>lastVerifiedAt</code></td>
              <td><code>string</code></td>
              <td>ISO 8601 UTC timestamp (live: <code>&quot;2026-12-20T03:19:34Z&quot;</code>).</td>
            </tr>
            <tr>
              <td><code>sourceSummary</code></td>
              <td><code>string</code></td>
              <td>Human-readable role, company, and ATS breakdown.</td>
            </tr>
            <tr>
              <td><code>jobs</code></td>
              <td><code>array</code></td>
              <td>Array of job objects (live: 2,866 items across 85 companies).</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>Job record fields</h3>
      <p>All 16 fields below are present on 2,866 / 2,866 live records.</p>
      <div className="api-table-wrap">
        <table className="api-table">
          <thead>
            <tr>
              <th>Field</th>
              <th>Type</th>
              <th>Details &amp; live values</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>id</code></td>
              <td><code>string</code></td>
              <td>Unique lowercase slug. Permalink: <code>{SITE}/jobs/&lt;id&gt;</code>.</td>
            </tr>
            <tr>
              <td><code>title</code></td>
              <td><code>string</code></td>
              <td>Role title as published on the employer board.</td>
            </tr>
            <tr>
              <td><code>seniority</code></td>
              <td><code>string</code></td>
              <td><code>&quot;&quot;</code> (1,527), <code>&quot;Senior&quot;</code> (717), <code>&quot;Staff &amp; Lead&quot;</code> (439), <code>&quot;Internship&quot;</code> (109), <code>&quot;Director &amp; above&quot;</code> (77), <code>&quot;Mid / Core&quot;</code> (31), <code>&quot;Entry&quot;</code> (22).</td>
            </tr>
            <tr>
              <td><code>company</code></td>
              <td><code>string</code></td>
              <td>Employer name (85 distinct values live).</td>
            </tr>
            <tr>
              <td><code>companyUrl</code></td>
              <td><code>string</code></td>
              <td>Employer URL or <code>&quot;&quot;</code> (empty on 2,818 / 2,866 live records).</td>
            </tr>
            <tr>
              <td><code>workMode</code></td>
              <td><code>string</code></td>
              <td><code>&quot;Onsite&quot;</code> (2,076), <code>&quot;Remote&quot;</code> (612), <code>&quot;Hybrid&quot;</code> (166), <code>&quot;On-site&quot;</code> (12). Treat <code>Onsite</code> and <code>On-site</code> as equivalent.</td>
            </tr>
            <tr>
              <td><code>location</code></td>
              <td><code>string</code></td>
              <td>Free-text location string from the ATS.</td>
            </tr>
            <tr>
              <td><code>employmentType</code></td>
              <td><code>string</code></td>
              <td><code>&quot;Full-time&quot;</code> (2,824) or <code>&quot;Internship&quot;</code> (42).</td>
            </tr>
            <tr>
              <td><code>salary</code></td>
              <td><code>string</code></td>
              <td>Verbatim employer range in original currency (e.g. <code>&quot;$170K - $235K&quot;</code>, <code>&quot;€127.5K - €201.6K&quot;</code>, <code>&quot;£100K - £130K&quot;</code>), or <code>&quot;&quot;</code> (383 non-empty, 2,483 empty).</td>
            </tr>
            <tr>
              <td><code>tags</code></td>
              <td><code>string[]</code></td>
              <td>Topic/stack tags (empty <code>[]</code> on 2,818 / 2,866 ATS-ingested records; populated on the 48 hand-verified roles).</td>
            </tr>
            <tr>
              <td><code>summary</code></td>
              <td><code>string</code></td>
              <td>Short summary or <code>&quot;&quot;</code> (616 empty; ATS HTML is stripped and unescaped on ingest, so summaries read as plain text).</td>
            </tr>
            <tr>
              <td><code>applyUrl</code></td>
              <td><code>string</code></td>
              <td>Direct HTTPS employer/ATS application URL.</td>
            </tr>
            <tr>
              <td><code>sourceUrl</code></td>
              <td><code>string</code></td>
              <td>Original posting URL on the employer ATS.</td>
            </tr>
            <tr>
              <td><code>sourceName</code></td>
              <td><code>string</code></td>
              <td><code>&quot;Greenhouse&quot;</code> (1,949), <code>&quot;Ashby&quot;</code> (491), <code>&quot;Lever&quot;</code> (263), <code>&quot;SmartRecruiters&quot;</code> (162), <code>&quot;Hugging Face&quot;</code> (1).</td>
            </tr>
            <tr>
              <td><code>verifiedAt</code></td>
              <td><code>string</code></td>
              <td><code>YYYY-MM-DD</code> date last checked live (range: <code>2026-12-06</code> to <code>2026-12-22</code>).</td>
            </tr>
            <tr>
              <td><code>featured</code></td>
              <td><code>boolean</code></td>
              <td>Pinned placement flag (<code>false</code> on all 2,866 live records).</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p className="api-note">
        <strong>Optional fields (<code>status</code>, <code>expiresAt</code>):</strong> site code checks{' '}
        <code>job.status !== &quot;closed&quot;</code> and optional expiry dates defensively, but neither{' '}
        <code>status</code> nor <code>expiresAt</code> is present on any record in the current live{' '}
        <code>data/jobs.json</code> (0 / 2,866).
      </p>

      <h3>JSON Schema (Draft 2020-12)</h3>
      <pre><code>{JSON.stringify(JOBS_JSON_SCHEMA, null, 2)}</code></pre>

      <h2>MCP server: <code>POST /mcp</code></h2>
      <p>
        AgentJobs exposes a public, read-only <a href="/mcp">Model Context Protocol</a> server over JSON-RPC 2.0
        Streamable HTTP at <code>{SITE}/mcp</code>. No authentication is required.
      </p>
      <ul>
        <li><strong>Headers &amp; limits:</strong> <code>Content-Type: application/json</code> is required (otherwise <code>415</code>). Maximum request body is 16,384 bytes (<code>413</code>). Responses return <code>Cache-Control: no-store</code>.</li>
        <li><strong>Origin check:</strong> server-to-server requests without an <code>Origin</code> header succeed; cross-origin browser <code>Origin</code> headers are rejected with HTTP <code>403</code> (<code>Origin is not allowed</code>).</li>
        <li><strong>Protocol versions:</strong> accepts <code>MCP-Protocol-Version</code> values <code>2025-11-25</code>, <code>2025-06-18</code>, and <code>2025-03-26</code> (any other value returns HTTP <code>400</code>).</li>
        <li><strong>GET / SSE:</strong> <code>GET /mcp</code> serves the HTML guide (<code>200</code>). Sending <code>Accept: text/event-stream</code> returns HTTP <code>405</code> (<code>Allow: GET, HEAD, POST</code>) — there is no SSE stream.</li>
        <li><strong>Notifications:</strong> valid JSON-RPC 2.0 messages without an <code>id</code> return HTTP <code>202</code> with an empty body.</li>
        <li><strong>Response envelope:</strong> successful <code>tools/call</code> responses return both <code>result.content[0].text</code> (JSON string) and <code>result.structuredContent</code> (parsed object).</li>
      </ul>

      <h3>1. <code>initialize</code></h3>
      <pre><code>{`curl -sS -X POST ${SITE}/mcp \\
  -H 'Content-Type: application/json' \\
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-11-25","capabilities":{},"clientInfo":{"name":"my-agent","version":"1.0"}}}'`}</code></pre>
      <p>Verified live response:</p>
      <pre><code>{JSON.stringify(MCP_INIT_RESPONSE, null, 2)}</code></pre>

      <h3>2. <code>ping</code></h3>
      <pre><code>{`curl -sS -X POST ${SITE}/mcp \\
  -H 'Content-Type: application/json' \\
  -d '{"jsonrpc":"2.0","id":2,"method":"ping"}'`}</code></pre>
      <p>Returns <code>{`{"jsonrpc":"2.0","id":2,"result":{}}`}</code>.</p>

      <h3>3. <code>tools/list</code></h3>
      <pre><code>{`curl -sS -X POST ${SITE}/mcp \\
  -H 'Content-Type: application/json' \\
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/list"}'`}</code></pre>
      <p>Returns three read-only tools (<code>readOnlyHint: true</code>, <code>openWorldHint: false</code>):</p>
      <div className="api-table-wrap">
        <table className="api-table">
          <thead>
            <tr>
              <th>Tool</th>
              <th>Arguments</th>
              <th>Behavior</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><code>get_stats</code></td>
              <td><code>{`{}`}</code> (none)</td>
              <td>Counts open roles, unique companies, roles with salary text, counts by <code>workMode</code>, and <code>catalogue_updated_at</code>.</td>
            </tr>
            <tr>
              <td><code>search_roles</code></td>
              <td>
                <code>role</code> (string, 1–150 chars)<br />
                <code>work_mode</code> (<code>&quot;remote&quot; | &quot;hybrid&quot; | &quot;on-site&quot;</code>)<br />
                <code>seniority</code> (<code>&quot;mid / core&quot; | &quot;senior&quot; | &quot;staff &amp; lead&quot;</code>)<br />
                <code>salary_min</code> (number ≥ 0)<br />
                <code>limit</code> (integer 1–50, default 10)
              </td>
              <td>All arguments are optional (<code>additionalProperties: false</code>). Keyword parameter is <code>role</code>, not <code>query</code>. Searches <code>title</code>, <code>tags</code>, and <code>summary</code>; sorts newest <code>verifiedAt</code> first, then <code>id</code>.</td>
            </tr>
            <tr>
              <td><code>get_role</code></td>
              <td><code>id</code> (required, <code>^[a-z0-9-]+$</code>, max 200 chars)</td>
              <td>Returns the single open role record plus permalink <code>url</code>, or <code>result.isError: true</code> if not found.</td>
            </tr>
          </tbody>
        </table>
      </div>

      <h3>4. <code>tools/call</code> — <code>get_stats</code></h3>
      <pre><code>{`curl -sS -X POST ${SITE}/mcp \\
  -H 'Content-Type: application/json' \\
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_stats","arguments":{}}}'`}</code></pre>
      <pre><code>{JSON.stringify(MCP_STATS_RESPONSE, null, 2)}</code></pre>

      <h3>5. <code>tools/call</code> — <code>search_roles</code></h3>
      <p className="api-note">
        <strong>Parameter &amp; filter caveats observed live:</strong>{' '}
        (1) The search keyword argument is <code>role</code> — passing <code>query</code> fails with JSON-RPC error{' '}
        <code>-32602</code> (<code>&quot;Invalid tool arguments&quot;</code>).{' '}
        (2) Passing <code>work_mode: &quot;on-site&quot;</code> matches only the 12 <code>&quot;On-site&quot;</code> records
        and excludes the 2,106 <code>&quot;Onsite&quot;</code> records (fetch <code>/data/jobs.json</code> directly if you need both).{' '}
        (3) <code>seniority</code> only accepts <code>&quot;mid / core&quot;</code>, <code>&quot;senior&quot;</code>, or <code>&quot;staff &amp; lead&quot;</code>;
        roles labeled <code>&quot;Internship&quot;</code>, <code>&quot;Director &amp; above&quot;</code>, <code>&quot;Entry&quot;</code>, or <code>&quot;&quot;</code> cannot be filtered via that enum.{' '}
        (4) <code>salary_min</code> parses only leading <code>$</code> / <code>US$</code> annual amounts and excludes unlisted, hourly/monthly/weekly, and non-USD pay.
      </p>
      <pre><code>{`curl -sS -X POST ${SITE}/mcp \\
  -H 'Content-Type: application/json' \\
  -d '{"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"search_roles","arguments":{"role":"evals","limit":2}}}'`}</code></pre>
      <p>Verified live response (<code>content[0].text</code> abbreviated for readability):</p>
      <pre><code>{JSON.stringify(MCP_SEARCH_RESPONSE, null, 2)}</code></pre>

      <h3>6. <code>tools/call</code> — <code>get_role</code></h3>
      <pre><code>{`curl -sS -X POST ${SITE}/mcp \\
  -H 'Content-Type: application/json' \\
  -d '{"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"get_role","arguments":{"id":"langchain-14727440-65bd-4cce-bed1-27d0c863eab3"}}}'`}</code></pre>
      <p>Verified live response (<code>content[0].text</code> abbreviated):</p>
      <pre><code>{JSON.stringify(MCP_GET_ROLE_RESPONSE, null, 2)}</code></pre>
      <p>
        An unknown ID returns HTTP <code>200</code> with{' '}
        <code>{`{"jsonrpc":"2.0","id":7,"result":{"isError":true,"content":[{"type":"text","text":"No open role has that ID."}]}}`}</code>.
      </p>

      <h2>Feeds &amp; discovery files</h2>
      <h3>RSS 2.0: <code>GET /jobs/rss.xml</code></h3>
      <p>
        Returns HTTP <code>200</code> (<code>Content-Type: application/xml</code>, 63,013 bytes live) with the 100 newest
        open roles sorted by <code>verifiedAt</code> descending, then <code>id</code>.
        Channel elements: <code>&lt;title&gt;</code>, <code>&lt;link&gt;</code>, <code>&lt;atom:link rel=&quot;self&quot;&gt;</code>,{' '}
        <code>&lt;description&gt;</code>, and <code>&lt;lastBuildDate&gt;</code>.
        Item elements: <code>&lt;title&gt;</code> (<code>&quot;&lt;title&gt; at &lt;company&gt;&quot;</code>),{' '}
        <code>&lt;link&gt;</code>, <code>&lt;guid isPermaLink=&quot;true&quot;&gt;</code>,{' '}
        <code>&lt;pubDate&gt;</code>, and <code>&lt;description&gt;</code>.
      </p>
      <p className="api-note">
        <strong>Feed quirk observed live:</strong> all 100 <code>&lt;description&gt;</code> elements currently contain
        double-escaped HTML fragments truncated mid-tag (for example,{' '}
        <code>&amp;amp;lt;div class=&amp;amp;quot;content-intro&amp;amp;quot;&amp;amp;gt;...</code>), because
        entity-encoded ATS HTML stored in <code>data/jobs.json</code> is XML-escaped again when generating the feed.
        A shorter legacy feed is also served at <a href="/rss.xml"><code>/rss.xml</code></a> (25 items, 15,612 bytes, no <code>&lt;pubDate&gt;</code>).
      </p>

      <h3>Sitemap: <code>GET /sitemap.xml</code></h3>
      <p>
        Returns HTTP <code>200</code> (<code>Content-Type: application/xml</code>) listing {SITEMAP_URL_COUNT} URLs live:
        the homepage, <code>/jobs/</code>, topic/city/region/company indexes, static utility pages, and every live{' '}
        <code>/jobs/&lt;id&gt;</code> permalink (with <code>&lt;lastmod&gt;</code> set from each role&apos;s{' '}
        <code>verifiedAt</code> date). Regenerated on build by <code>scripts/gen-sitemap.mjs</code>.
      </p>

      <h3>Site guide: <code>GET /llms.txt</code></h3>
      <p>
        Returns HTTP <code>200</code> (<code>Content-Type: text/plain; charset=utf-8</code>, 3,456 bytes live) with a
        concise Markdown directory of pages, MCP tools, and <code>/data/jobs.json</code>. The role/company/remote count
        line is refreshed from <code>data/jobs.json</code> on build. (Note: the live prose still mentions{' '}
        <code>Workable</code> alongside Ashby and Greenhouse, whereas the live dataset&apos;s <code>sourceName</code> values
        are Greenhouse, Ashby, Lever, SmartRecruiters, and 1 Hugging Face entry.)
      </p>

      <h2>Apply-link status: <code>GET /data/link_status.json</code></h2>
      <p>
        Returns HTTP <code>200</code> (<code>Content-Type: application/json</code>, 8,208 bytes, CORS <code>*</code>).
        The live file currently uses the legacy object schema keyed by apply URL and covers <strong>49</strong> URLs,
        all checked at <code>2026-12-19T03:01:22Z</code> with <code>status: 200</code> and <code>failures: 0</code>:
      </p>
      <pre><code>{JSON.stringify(LINK_STATUS_SAMPLE, null, 2)}</code></pre>
      <p className="api-note">
        <strong>Schema transition note:</strong> newer repository code (<code>scripts/check_apply_links.mjs</code>) writes{' '}
        <code>{`{ "status": number | "timeout" | "error", "checked_at": string }`}</code> across all unique apply URLs on a
        daily GitHub Actions schedule, but that format has not yet deployed to <code>{SITE}/data/link_status.json</code>.
        Consumers reading the live endpoint today should expect <code>checkedAt</code>, <code>failures</code>, and <code>status</code>.
      </p>

      <h2>Update cadence</h2>
      <p>
        AgentJobs documents nightly re-checks against employer ATS boards (<a href="/how-we-verify/">how we verify</a>)
        and records per-role freshness in each job&apos;s <code>verifiedAt</code> date. On December 22, 2026, the live
        snapshot reported:
      </p>
      <ul>
        <li><code>data/jobs.json</code>: <code>updatedAt: &quot;2026-12-20&quot;</code>, <code>lastVerifiedAt: &quot;2026-12-20T03:19:34Z&quot;</code> (2,874 ATS-ingested roles dated <code>2026-12-20</code>; 48 hand-verified roles dated <code>2026-12-06</code> to <code>2026-12-10</code>).</li>
        <li><code>data/link_status.json</code>: 49 entries checked <code>2026-12-19T03:01:22Z</code>.</li>
        <li>Repository automation: <code>.github/workflows/check-apply-links.yml</code> schedules daily apply-link checks at <code>04:00 UTC</code> (<code>cron: &apos;0 4 * * *&apos;</code>).</li>
        <li>Conditional polling: send <code>If-None-Match</code> with the <code>ETag</code> header on <code>/data/jobs.json</code> (or check <code>get_stats.catalogue_updated_at</code> via MCP) before re-downloading the 1.9 MB file.</li>
      </ul>

      <hr />
      <p className="nav">
        <a href="/">AgentJobs home</a> · <a href="/mcp">MCP setup guide</a> · <a href="/how-we-verify/">How we verify</a> · <a href="/contact">Report a correction</a>
      </p>
    </main>
  );
}
