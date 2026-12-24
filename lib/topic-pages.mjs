// Question-shaped topic pages registry (ChatGPT-SEO playbook pass, Dec 2026).
// Each entry becomes /jobs/<slug>/ with a live count baked into its title,
// body and cross-links. Keep TOPIC_SLUGS in scripts/gen-sitemap.mjs in sync.
import { openJobs } from './job-discovery';
import { TOPIC_CATALOG, jobsForTopicFrom } from './topic-catalog.mjs';
import { JOBS } from './data';

export const TOPIC_PAGES = TOPIC_CATALOG;

export function topicBySlug(slug) {
  return TOPIC_PAGES.find((t) => t.slug === slug) || null;
}

export function jobsForTopic(topic) {
  return jobsForTopicFrom(openJobs, topic);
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
