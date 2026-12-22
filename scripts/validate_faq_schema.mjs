import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FAQ_PAGES = [
  { route: '/how-we-verify/', file: 'out/how-we-verify/index.html', mirrors: ['out/how-we-verify.html'] },
  {
    route: '/guides/break-into-ai-agent-engineering-without-cs-degree/',
    file: 'out/guides/break-into-ai-agent-engineering-without-cs-degree/index.html',
    mirrors: ['out/guides/break-into-ai-agent-engineering-without-cs-degree.html'],
  },
  {
    route: '/guides/portfolio-that-gets-replies/',
    file: 'out/guides/portfolio-that-gets-replies/index.html',
    mirrors: ['out/guides/portfolio-that-gets-replies.html'],
  },
  {
    route: '/guides/what-fde-interviews-test/',
    file: 'out/guides/what-fde-interviews-test/index.html',
    mirrors: ['out/guides/what-fde-interviews-test.html'],
  },
  {
    route: '/guides/remote-ai-agent-jobs-that-hire-from-india/',
    file: 'out/guides/remote-ai-agent-jobs-that-hire-from-india/index.html',
    mirrors: ['out/guides/remote-ai-agent-jobs-that-hire-from-india.html'],
  },
  { route: '/about', file: 'out/about.html', mirrors: [] },
  { route: '/mcp', file: 'out/mcp.html', mirrors: [] },
];

export const SKIPPED_AUDITED_PAGES = [
  { route: '/guides/', file: 'out/guides/index.html', mirrors: ['out/guides.html'] },
  { route: '/api', file: 'out/api.html', mirrors: [] },
  { route: '/contact', file: 'out/contact.html', mirrors: [] },
  { route: '/salaries', file: 'out/salaries.html', mirrors: [] },
];

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ldquo: '\u201c',
  rdquo: '\u201d',
  lsquo: '\u2018',
  rsquo: '\u2019',
  mdash: '\u2014',
  ndash: '\u2013',
  middot: '\u00b7',
  rarr: '\u2192',
  hellip: '\u2026',
  copy: '\u00a9',
  reg: '\u00ae',
};

const BLOCK_TAGS = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'details', 'div', 'dl', 'dt',
  'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'header', 'hgroup', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'summary',
  'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul',
]);

export function decodeHtmlEntities(input) {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (full, entity) => {
    if (entity.startsWith('#x') || entity.startsWith('#X')) {
      return String.fromCodePoint(parseInt(entity.slice(2), 16));
    }
    if (entity.startsWith('#')) {
      return String.fromCodePoint(parseInt(entity.slice(1), 10));
    }
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, entity) ? NAMED_ENTITIES[entity] : full;
  });
}

export function extractVisibleText(html) {
  const withoutNonVisible = html
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ');

  const withSpaces = withoutNonVisible.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (_m, tag) =>
    BLOCK_TAGS.has(tag.toLowerCase()) ? ' ' : ''
  );

  return decodeHtmlEntities(withSpaces).replace(/\s+/g, ' ').trim();
}

export function extractJsonLdBlocks(html) {
  const blocks = [];
  const re = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const match of html.matchAll(re)) {
    blocks.push(match[1]);
  }
  return blocks;
}

function validateFaqObject(parsed, label) {
  const errors = [];
  if (parsed['@context'] !== 'https://schema.org') {
    errors.push(`${label}: @context must be 'https://schema.org', got ${JSON.stringify(parsed['@context'])}`);
  }
  if (parsed['@type'] !== 'FAQPage') {
    errors.push(`${label}: @type must be 'FAQPage', got ${JSON.stringify(parsed['@type'])}`);
  }
  if (!Array.isArray(parsed.mainEntity) || parsed.mainEntity.length === 0) {
    errors.push(`${label}: mainEntity must be a non-empty array`);
    return errors;
  }

  const seenQuestions = new Set();
  parsed.mainEntity.forEach((item, idx) => {
    if (!item || typeof item !== 'object') {
      errors.push(`${label}: mainEntity[${idx}] is not an object`);
      return;
    }
    if (item['@type'] !== 'Question') {
      errors.push(`${label}: mainEntity[${idx}]['@type'] must be 'Question'`);
    }
    if (typeof item.name !== 'string' || !item.name.trim()) {
      errors.push(`${label}: mainEntity[${idx}].name must be a non-empty string`);
    } else if (seenQuestions.has(item.name)) {
      errors.push(`${label}: duplicate question ${JSON.stringify(item.name)}`);
    } else {
      seenQuestions.add(item.name);
    }
    const answer = item.acceptedAnswer;
    if (!answer || typeof answer !== 'object') {
      errors.push(`${label}: mainEntity[${idx}].acceptedAnswer is missing`);
      return;
    }
    if (answer['@type'] !== 'Answer') {
      errors.push(`${label}: mainEntity[${idx}].acceptedAnswer['@type'] must be 'Answer'`);
    }
    if (typeof answer.text !== 'string' || !answer.text.trim()) {
      errors.push(`${label}: mainEntity[${idx}].acceptedAnswer.text must be a non-empty string`);
    }
  });

  return errors;
}

export function validateSingleFaqFile(filePath, label = filePath) {
  const errors = [];
  if (!existsSync(filePath)) {
    return { errors: [`${label}: file missing (${filePath})`], count: 0 };
  }
  const html = readFileSync(filePath, 'utf-8');
  const rawBlocks = extractJsonLdBlocks(html);
  const faqBlocks = [];

  rawBlocks.forEach((raw, idx) => {
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      errors.push(`${label}: JSON-LD block #${idx} is unparseable (${err.message})`);
      return;
    }
    if (parsed && parsed['@type'] === 'FAQPage') {
      faqBlocks.push(parsed);
    }
  });

  if (faqBlocks.length !== 1) {
    errors.push(`${label}: expected strictly 1 FAQPage JSON-LD block, found ${faqBlocks.length}`);
    return { errors, count: 0 };
  }

  const ld = faqBlocks[0];
  errors.push(...validateFaqObject(ld, label));

  const mainMatch = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i);
  const visibleText = extractVisibleText(mainMatch ? mainMatch[1] : html);

  if (Array.isArray(ld.mainEntity)) {
    ld.mainEntity.forEach((item, idx) => {
      if (typeof item?.name === 'string' && !visibleText.includes(item.name)) {
        errors.push(`${label}: mainEntity[${idx}].name not found verbatim in rendered visible text: ${JSON.stringify(item.name)}`);
      }
      const answerText = item?.acceptedAnswer?.text;
      if (typeof answerText === 'string' && !visibleText.includes(answerText)) {
        errors.push(`${label}: mainEntity[${idx}].acceptedAnswer.text not found verbatim in rendered visible text: ${JSON.stringify(answerText.slice(0, 100))}`);
      }
    });
  }

  return { errors, count: Array.isArray(ld.mainEntity) ? ld.mainEntity.length : 0 };
}

function walkHtmlFiles(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) walkHtmlFiles(p, acc);
    else if (entry.name.endsWith('.html')) acc.push(p);
  }
  return acc;
}

export function validateAllFaqPages() {
  const errors = [];
  const rows = [];
  const allowedFaqFiles = new Set();

  for (const page of FAQ_PAGES) {
    const res = validateSingleFaqFile(page.file, page.route);
    errors.push(...res.errors);
    rows.push({ route: page.route, file: page.file, count: res.count });
    allowedFaqFiles.add(page.file);
    for (const mirror of page.mirrors) {
      const mRes = validateSingleFaqFile(mirror, `${page.route} (mirror ${mirror})`);
      errors.push(...mRes.errors);
      if (mRes.count !== res.count) {
        errors.push(`${page.route}: mirror ${mirror} question count ${mRes.count} != ${res.count}`);
      }
      allowedFaqFiles.add(mirror);
    }
  }

  for (const page of SKIPPED_AUDITED_PAGES) {
    for (const file of [page.file, ...page.mirrors]) {
      if (!existsSync(file)) {
        errors.push(`${page.route}: skipped audited file missing (${file})`);
        continue;
      }
      const html = readFileSync(file, 'utf-8');
      const count = extractJsonLdBlocks(html).filter((raw) => {
        try { return JSON.parse(raw)?.['@type'] === 'FAQPage'; } catch { return false; }
      }).length;
      if (count !== 0) {
        errors.push(`${page.route} (${file}): expected 0 FAQPage blocks on skipped page, found ${count}`);
      }
    }
  }

  if (existsSync('out')) {
    for (const file of walkHtmlFiles('out')) {
      const rel = relative('.', file).split('\\').join('/');
      if (allowedFaqFiles.has(rel)) continue;
      const html = readFileSync(file, 'utf-8');
      if (!html.includes('FAQPage')) continue;
      const count = extractJsonLdBlocks(html).filter((raw) => {
        try { return JSON.parse(raw)?.['@type'] === 'FAQPage'; } catch { return false; }
      }).length;
      if (count > 0) {
        errors.push(`${rel}: unexpected FAQPage JSON-LD block outside audited FAQ_PAGES (${count})`);
      }
    }
  }

  const total = rows.reduce((sum, r) => sum + r.count, 0);
  return { rows, total, errors };
}

function printTable(rows, total) {
  const pathHeader = 'Page';
  const countHeader = 'Questions';
  const width = Math.max(pathHeader.length, 'Total'.length, ...rows.map((r) => r.route.length));
  const cWidth = Math.max(countHeader.length, String(total).length);
  const sep = `+-${'-'.repeat(width)}-+-${'-'.repeat(cWidth)}-+`;
  console.log(sep);
  console.log(`| ${pathHeader.padEnd(width)} | ${countHeader.padStart(cWidth)} |`);
  console.log(sep);
  for (const r of rows) {
    console.log(`| ${r.route.padEnd(width)} | ${String(r.count).padStart(cWidth)} |`);
  }
  console.log(sep);
  console.log(`| ${'Total'.padEnd(width)} | ${String(total).padStart(cWidth)} |`);
  console.log(sep);
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const { rows, total, errors } = validateAllFaqPages();
  printTable(rows, total);
  if (errors.length > 0) {
    console.error(`\nFAQPage validation failed (${errors.length} error(s)):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }
  console.log(`\nFAQPage validation passed: ${rows.length} pages, ${total} Q&A pairs verified verbatim.`);
}
