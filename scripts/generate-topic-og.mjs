import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { TOPIC_CATALOG, jobsForTopicFrom } from '../lib/topic-catalog.mjs';

const data = JSON.parse(readFileSync('data/jobs.json', 'utf8'));
// Same open-role rule as lib/job-discovery.js; no invented totals.
const jobs = data.jobs.filter((job) => job.status !== 'closed' &&
  !(job.expiresAt && new Date(job.expiresAt) <= new Date()));
const DIR = 'out/og/topics';
mkdirSync(DIR, { recursive: true });

const design = {
  'evals': [['Evals &', 'observability'], 'Prove agents work.'],
  'infrastructure': [['Platform &', 'infrastructure'], 'Build the machinery behind agents.'],
  'developer-tools': [['Developer', 'tools'], 'Build the tools developers reach for.'],
  'agent-systems': [['Agent', 'systems'], 'Build systems that reason and act.'],
  'models': [['Models &', 'inference'], 'Work on models and inference.'],
  'voice': [['Voice &', 'multimodal'], 'Build beyond the text box.'],
  'applied-ai': [['Applied AI', '& product'], 'Bring AI into real products.'],
  'mcp-engineer': [['MCP', 'engineer jobs'], 'Connect agents to tools and data.'],
  'rag': [['RAG', 'engineer jobs'], 'Ground agents in real data.'],
};
const esc = (value) => String(value).replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));

function svgCard(topic, count) {
  const [lines, hook] = design[topic.slug];
  const n = new Intl.NumberFormat('en-US').format(count);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <rect width="1200" height="630" fill="#0b1712"/>
    <rect x="32" y="32" width="1136" height="566" rx="20" fill="#101f18" stroke="#436355"/>
    <path d="M795 80v425 M72 513h1056" stroke="#426256" stroke-width="1"/>
    <path d="M1128 95h-107 m107 0v107" stroke="#83e5bc" stroke-width="2" opacity=".7"/>
    <circle cx="990" cy="300" r="142" fill="none" stroke="#335746" stroke-width="1"/>
    <circle cx="990" cy="300" r="161" fill="none" stroke="#335746" stroke-width="1" opacity=".55"/>
    <rect x="72" y="66" width="48" height="48" rx="10" fill="none" stroke="#83e5bc" stroke-width="1.5"/>
    <text x="96" y="98" text-anchor="middle" fill="#83e5bc" font-size="21" font-family="DejaVu Sans,sans-serif" font-weight="700">AJ</text>
    <text x="137" y="98" fill="#ecf1ed" font-size="27" font-family="DejaVu Sans,sans-serif" font-weight="700">AgentJobs</text>
    <text x="72" y="166" fill="#83e5bc" font-size="18" font-family="DejaVu Sans,sans-serif" letter-spacing="3">AI ENGINEERING · CAREER INDEX</text>
    <text x="72" y="254" fill="#f0f4ef" font-family="DejaVu Serif,serif" font-size="67" font-weight="400">${esc(lines[0])}</text>
    <text x="72" y="330" fill="#83e5bc" font-family="DejaVu Serif,serif" font-size="67" font-weight="400" font-style="italic">${esc(lines[1])}</text>
    <text x="75" y="412" fill="#c1d2c8" font-family="DejaVu Sans,sans-serif" font-size="27">${esc(hook)}</text>
    <text x="990" y="318" font-family="DejaVu Sans,sans-serif" font-weight="700" font-size="${n.length > 4 ? 80 : 108}" text-anchor="middle" fill="#f0f4ef">${esc(n)}</text>
    <text x="990" y="361" font-family="DejaVu Sans,sans-serif" font-size="20" text-anchor="middle" fill="#83e5bc" letter-spacing="1">VERIFIED ROLES</text>
    <text x="75" y="559" font-family="DejaVu Sans,sans-serif" font-size="23" fill="#c1d2c8">agent-jobs.pages.dev/jobs/${esc(topic.slug)}/</text>
    <text x="1125" y="559" font-family="DejaVu Sans,sans-serif" font-size="23" text-anchor="end" font-weight="600" fill="#83e5bc">Direct employer links</text>
  </svg>`;
}

const manifest = [];
for (const topic of TOPIC_CATALOG) {
  if (!design[topic.slug]) throw new Error('Missing card layout for ' + topic.slug);
  const count = jobsForTopicFrom(jobs, topic).length;
  const image = '/og/topics/' + topic.slug + '.png';
  await sharp(Buffer.from(svgCard(topic, count))).png({ compressionLevel: 9 }).toFile('out' + image);
  manifest.push({ slug: topic.slug, count, image });
}
writeFileSync(DIR + '/manifest.json', JSON.stringify(manifest, null, 2) + '\n');
console.log('Topic OG cards:', manifest.map((t) => t.slug + '=' + t.count).join(', '));
