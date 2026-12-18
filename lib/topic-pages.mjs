// Question-shaped topic pages registry (ChatGPT-SEO playbook pass, Dec 2026).
// Each entry becomes /jobs/<slug>/ with a live count baked into its title,
// body and cross-links. Keep TOPIC_SLUGS in scripts/gen-sitemap.mjs in sync.
import { openJobs } from './job-discovery';
import { jobTopics } from './job-topics.mjs';
import { JOBS } from './data';

// Narrow, question-shaped extras beyond the seven taxonomy topics.
const EXTRA_TOPICS = [
  {
    slug: 'mcp-engineer',
    label: 'MCP (Model Context Protocol)',
    h1: 'MCP engineer jobs',
    blurb: 'Roles building or integrating the Model Context Protocol: MCP servers, clients, and tool integrations.',
    matcher: (job) => (job.tags || []).some((t) => String(t).toLowerCase() === 'mcp'),
  },
];

export const TOPIC_PAGES = [
  ...jobTopics.map(([id, label]) => ({ slug: id, label, h1: label + ' jobs', blurb: '', matcher: null })),
  ...EXTRA_TOPICS,
];

export function topicBySlug(slug) {
  return TOPIC_PAGES.find((t) => t.slug === slug) || null;
}

export function jobsForTopic(topic) {
  if (!topic) return [];
  if (topic.matcher) return openJobs.filter(topic.matcher);
  const entry = jobTopics.find(([id]) => id === topic.slug);
  if (!entry) return [];
  return openJobs.filter((job) =>
    new RegExp(entry[2], 'i').test([job.title, ...(job.tags || [])].join(' '))
  );
}

// "December 2026" style stamp derived from the dataset's updatedAt, so every
// page carries a fresh month without hand-edits.
export function monthStamp() {
  const iso = String(JOBS.updatedAt || '').slice(0, 10);
  const names = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    const [y, m] = iso.split('-').map(Number);
    return names[m - 1] + ' ' + y;
  }
  const now = new Date();
  return names[now.getUTCMonth()] + ' ' + now.getUTCFullYear();
}
