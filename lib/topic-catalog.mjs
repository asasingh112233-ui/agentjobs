import { jobTopics } from './job-topics.mjs';

// Narrow, question-shaped extras beyond the seven taxonomy topics.
const EXTRA_TOPICS = [
  {
    slug: 'mcp-engineer',
    label: 'MCP (Model Context Protocol)',
    h1: 'MCP engineer jobs',
    blurb: 'Roles building or integrating the Model Context Protocol: MCP servers, clients, and tool integrations.',
    matcher: (job) => (job.tags || []).some((t) => String(t).toLowerCase() === 'mcp'),
  },
  {
    slug: 'rag',
    label: 'RAG (Retrieval-Augmented Generation)',
    h1: 'RAG engineer jobs',
    blurb: 'Roles building retrieval and RAG systems: embeddings, vector search, grounding, and evaluation of grounded answers.',
    matcher: (job) => (job.tags || []).some((t) => String(t).toLowerCase() === 'rag'),
  },
];

export const TOPIC_CATALOG = [
  ...jobTopics.map(([id, label]) => ({ slug: id, label, h1: label + ' jobs', blurb: '', matcher: null })),
  ...EXTRA_TOPICS,
];

export function jobsForTopicFrom(jobs, topic) {
  if (!topic) return [];
  if (topic.matcher) return jobs.filter(topic.matcher);
  const entry = jobTopics.find(([id]) => id === topic.slug);
  if (!entry) return [];
  const pattern = new RegExp(entry[2], 'i');
  return jobs.filter((job) => pattern.test([job.title, ...(job.tags || [])].join(' ')));
}
