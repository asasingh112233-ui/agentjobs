import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { TOPIC_CATALOG, jobsForTopicFrom } from '../lib/topic-catalog.mjs';

const SITE = 'https://agent-jobs.pages.dev';
const jobs = JSON.parse(readFileSync('data/jobs.json', 'utf8')).jobs
  .filter((j) => j.status !== 'closed' && !(j.expiresAt && new Date(j.expiresAt) <= new Date()));
const manifest = JSON.parse(readFileSync('out/og/topics/manifest.json'));

describe('topic OG share images', () => {
  it('ships distinct 1200x630 cards with counts from the identical topic matcher', () => {
    expect(manifest.map(x => x.slug).sort()).toEqual(TOPIC_CATALOG.map(x => x.slug).sort());
    expect(manifest).toHaveLength(TOPIC_CATALOG.length);
    const hashes = new Set();
    for (const topic of TOPIC_CATALOG) {
      const row = manifest.find(x => x.slug === topic.slug);
      expect(row.count).toBe(jobsForTopicFrom(jobs, topic).length);
      const path = '/og/topics/' + topic.slug + '.png';
      expect(row.image).toBe(path);
      const png = readFileSync('out' + path);
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.readUInt32BE(16)).toBe(1200);
      expect(png.readUInt32BE(20)).toBe(630);
      hashes.add(createHash('sha256').update(png).digest('hex'));
      for (const file of ['out/jobs/' + topic.slug + '.html', 'out/jobs/' + topic.slug + '/index.html']) {
        const html = readFileSync(file, 'utf8');
        expect(html).toContain('property="og:image" content="' + SITE + path + '"');
        expect(html).toContain('name="twitter:image" content="' + SITE + path + '"');
        expect(html).toContain('property="og:image:width" content="1200"');
        expect(html).toContain('property="og:image:height" content="630"');
      }
    }
    expect(hashes.size).toBe(TOPIC_CATALOG.length);
  });
});
