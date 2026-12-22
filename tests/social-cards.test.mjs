import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';

const SITE = 'https://agent-jobs.pages.dev';

const ROUTES = [
  { route: '/', files: ['out/index.html'], card: 'home.png' },
  { route: '/jobs', files: ['out/jobs.html', 'out/jobs/index.html'], card: 'jobs.png' },
  { route: '/companies', files: ['out/companies.html', 'out/companies/index.html'], card: 'companies.png' },
  { route: '/guides', files: ['out/guides.html', 'out/guides/index.html'], card: 'guides.png' },
  {
    route: '/guides/break-into-ai-agent-engineering-without-cs-degree',
    files: [
      'out/guides/break-into-ai-agent-engineering-without-cs-degree.html',
      'out/guides/break-into-ai-agent-engineering-without-cs-degree/index.html',
    ],
    card: 'guide-break-into-ai-agent-engineering-without-cs-degree.png',
  },
  {
    route: '/guides/portfolio-that-gets-replies',
    files: [
      'out/guides/portfolio-that-gets-replies.html',
      'out/guides/portfolio-that-gets-replies/index.html',
    ],
    card: 'guide-portfolio-that-gets-replies.png',
  },
  {
    route: '/guides/what-fde-interviews-test',
    files: [
      'out/guides/what-fde-interviews-test.html',
      'out/guides/what-fde-interviews-test/index.html',
    ],
    card: 'guide-what-fde-interviews-test.png',
  },
  { route: '/api', files: ['out/api.html'], card: 'api.png' },
  { route: '/salaries', files: ['out/salaries.html'], card: 'salaries.png' },
  { route: '/resume-checker', files: ['out/resume-checker.html'], card: 'resume-checker.png' },
  { route: '/mcp', files: ['out/mcp.html'], card: 'mcp.png' },
];

function parseMetaTags(html) {
  const tags = {};
  for (const m of html.matchAll(/<meta\s+[^>]*>/gi)) {
    const tag = m[0];
    const key = tag.match(/(?:property|name)="([^"]+)"/i);
    const content = tag.match(/content="([^"]*)"/i);
    if (key && content) tags[key[1]] = content[1];
  }
  return tags;
}

function pngDimensions(path) {
  const buf = readFileSync(path);
  // PNG signature (8 bytes) + length (4) + "IHDR" (4) + width (4 BE) + height (4 BE)
  expect(buf.subarray(0, 8).toString('hex'), `${path} PNG signature`).toBe('89504e470d0a1a0a');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

describe('social cards & OpenGraph/Twitter metadata', () => {
  it('all 11 shareable routes ship complete OG + Twitter card tags and valid 1200x630 PNGs', () => {
    for (const { route, files, card } of ROUTES) {
      const expectedImage = `${SITE}/og/cards/${card}`;
      for (const file of files) {
        expect(existsSync(file), `${route}: missing built file ${file}`).toBe(true);
        const tags = parseMetaTags(readFileSync(file, 'utf-8'));

        expect(tags['og:title'], `${file} og:title`).toBeTruthy();
        expect(tags['og:description'], `${file} og:description`).toBeTruthy();
        expect(tags['og:image'], `${file} og:image`).toBe(expectedImage);
        expect(tags['twitter:card'], `${file} twitter:card`).toBe('summary_large_image');
        expect(tags['twitter:title'], `${file} twitter:title`).toBeTruthy();
        expect(tags['twitter:description'], `${file} twitter:description`).toBeTruthy();
        expect(tags['twitter:image'], `${file} twitter:image`).toBe(expectedImage);

        const relPng = tags['og:image'].replace(`${SITE}/`, '');
        const outPng = `out/${relPng}`;
        expect(existsSync(outPng), `${file}: missing ${outPng}`).toBe(true);
        expect(pngDimensions(outPng), `${outPng} dimensions`).toEqual({ width: 1200, height: 630 });
      }
    }
  });
});
