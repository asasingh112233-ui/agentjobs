export const jobTopics = [
  ['evals', 'Evals & observability', 'evals?|observability|traces|opentelemetry|answer quality|simulation'],
  ['infrastructure', 'Platform & infrastructure', 'infrastructure|platform|distributed|sandbox|kubernetes|cloud|ci/cd|devops|gpu'],
  ['developer-tools', 'Developer tools', 'coding agents?|sdk|developer tools?|developer relations|tooling|protocols|webmcp|mcp|webcontainers'],
  ['agent-systems', 'Agent systems', 'agents?|agentic|orchestration|context management|memory|harness|tool calling|rag'],
  ['models', 'Models & inference', 'model|inference|llm research|rl environments|training|scaling laws'],
  ['voice', 'Voice & multimodal', 'voice|multimodal|creative|streaming'],
  ['applied-ai', 'Applied AI & product', 'applied ai|product|forward deployed|enterprise|customer|full.stack'],
];

// Used by the static job routes and embedded in the legacy homepage script.
export function topicsFor(job, topics) {
  const searchable = [job.title, ...(job.tags || [])].join(' ');
  const matches = topics.filter(([, , pattern]) => new RegExp(pattern, 'i').test(searchable));
  return matches.length ? matches.map(([id]) => id) : ['agent-systems'];
}
