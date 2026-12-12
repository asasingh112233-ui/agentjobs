import { readFile } from 'node:fs/promises';

const catalogue = JSON.parse(await readFile(new URL('../data/jobs.json', import.meta.url), 'utf8'));
const companies = new Map();
for (const job of catalogue.jobs) {
  if (!companies.has(job.company)) companies.set(job.company, job);
}

function jobKey(value) {
  const url = new URL(value);
  const path = url.pathname.toLowerCase().replace(/\/(?:application|apply)\/?$/, '').replace(/\/$/, '');
  if (url.searchParams.has('gh_jid')) return 'greenhouse:' + url.searchParams.get('gh_jid');
  if (url.hostname.includes('greenhouse.io')) return 'greenhouse:' + path.split('/').at(-1);
  return url.hostname + path;
}

const knownUrls = new Set(catalogue.jobs.flatMap((job) => [jobKey(job.sourceUrl), jobKey(job.applyUrl)]));
const knownTitles = new Set(catalogue.jobs.map((job) => job.company + ':' + job.title.toLowerCase()));
const engineering = /\b(?:engineer(?:ing)?|developer|researcher|scientist|architect)\b/i;
const specific = /\b(?:AI agents?|LLM agents?|voice agents?|agentic(?:\s+\w+)?|agent (?:engineering|frameworks?|infra(?:structure)?|platform|runtime|workflows?|evals?|evaluation|orchestration)|agents? and (?:LLMs?|tools)|MCP|model context protocol|tool.calling|function.calling|LLM evaluations?|LLM evals?|eval (?:platform|infrastructure|harness))\b/gi;

function text(value = '') {
  return value
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    .replace(/<\/?(?:p|br|div|li|h[1-6])\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '').replace(/&(?:#\d+|#x[\da-f]+|[a-z]+);/gi, ' ')
    .replace(/[^\S\n]+/g, ' ').replace(/ *\n+ */g, '\n').trim();
}

async function read(url, asJson = true) {
  const response = await fetch(url, { signal: AbortSignal.timeout(18_000) });
  if (!response.ok) throw new Error('HTTP ' + response.status + ' from ' + url);
  return asJson ? response.json() : response.text();
}

async function greenhouse(slug) {
  const url = 'https://boards-api.greenhouse.io/v1/boards/' + encodeURIComponent(slug) + '/jobs?content=true';
  const board = await read(url);
  return { url, jobs: board.jobs.map((job) => ({
    title: job.title,
    location: job.location?.name,
    url: job.absolute_url,
    description: text(job.content ?? ''),
    employerMetadata: job.metadata,
  })) };
}

async function loadBoard({ sourceName, sourceUrl }) {
  const source = new URL(sourceUrl);
  if (sourceName === 'Ashby') {
    const slug = source.pathname.split('/')[1];
    const url = 'https://api.ashbyhq.com/posting-api/job-board/' + encodeURIComponent(slug) + '?includeCompensation=true';
    const board = await read(url);
    return { url, jobs: board.jobs.filter((job) => job.isListed !== false).map((job) => ({
      title: job.title,
      location: job.location,
      secondaryLocations: job.secondaryLocations,
      url: job.jobUrl,
      applyUrl: job.applyUrl,
      description: job.descriptionPlain ?? text(job.descriptionHtml ?? ''),
      workMode: job.workplaceType ?? (job.isRemote ? 'Remote' : undefined),
      employmentType: job.employmentType,
      compensation: job.compensation?.compensationTierSummary,
    })) };
  }
  if (source.hostname.includes('greenhouse.io')) return greenhouse(source.pathname.split('/')[1]);
  if (source.searchParams.has('gh_jid')) {
    if (source.hostname === 'cline.bot') return greenhouse('cline');
    const careers = new URL(source);
    careers.search = '';
    const html = await read(careers, false);
    const boardUrl = html.match(/https?:\/\/(?:job-boards|boards)\.greenhouse\.io\/(?:embed\/job_board\?for=)?([\w-]+)/);
    if (!boardUrl) throw new Error('No Greenhouse board link found at ' + careers);
    return greenhouse(boardUrl[1]);
  }
  if (source.hostname === 'apply.workable.com') {
    const posting = await fetch(source, { signal: AbortSignal.timeout(12_000) });
    if (!posting.ok) throw new Error('HTTP ' + posting.status + ' from ' + source);
    const slug = new URL(posting.url).pathname.split('/')[1];
    if (!slug || slug === 'j') throw new Error('Workable posting does not identify its company board');
    const url = 'https://www.workable.com/api/accounts/' + encodeURIComponent(slug) + '?details=true';
    const board = await read(url);
    return { url, jobs: board.jobs.map((job) => ({
      title: job.title, location: job.location?.location_str, url: job.url,
      description: text(job.description ?? ''), workMode: job.telecommuting ? 'Remote' : undefined,
    })) };
  }
  throw new Error('Unsupported employer board for ' + source);
}

const coverage = [];
const candidates = [];
const queue = [...companies.values()];
await Promise.all(Array.from({ length: 8 }, async () => {
  while (queue.length) {
    const company = queue.shift();
    try {
      const board = await loadBoard(company);
      coverage.push({ company: company.company, feed: board.url, listings: board.jobs.length });
      for (const job of board.jobs) {
        if (!job.url || !job.title || !engineering.test(job.title) ||
            knownUrls.has(jobKey(job.url)) || knownTitles.has(company.company + ':' + job.title.toLowerCase())) continue;
        const titleSignals = Array.from(job.title.matchAll(specific));
        const evidence = job.description.split('\n').map((line) => line.trim())
          .filter((line) => line.match(specific)).slice(0, 8);
        if (!titleSignals.length && !evidence.length) continue;
        candidates.push({ company: company.company, source: company.sourceName, ...job, evidence,
          score: titleSignals.length * 10 + evidence.length });
      }
    } catch (error) {
      coverage.push({ company: company.company, error: error.message });
    }
  }
}));

coverage.sort((a, b) => a.company.localeCompare(b.company));
candidates.sort((a, b) => b.score - a.score || a.company.localeCompare(b.company) || a.title.localeCompare(b.title));
console.log(JSON.stringify({ checkedAt: new Date().toISOString(), coverage, candidates }, null, 2));
