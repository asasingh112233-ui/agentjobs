import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { JSDOM } from 'jsdom';

const appJs = readFileSync('public/app.js', 'utf-8');
const fullData = JSON.parse(readFileSync('data/jobs.json', 'utf-8'));
// Bounded sample, plus every row for the companies the search/suggest tests
// pin (n8n, Anthropic) and a few retrieval-tagged rows: a dedupe pass can shift
// which rows land in the first 300, so the fixture must not depend on position.
const fixtureCompanies = ['n8n', 'Anthropic'];
const fixtureExtras = fullData.jobs
  .filter((j) => fixtureCompanies.includes(j.company) || /retrieval/i.test(j.title))
  .filter((j) => !fullData.jobs.slice(0, 300).some((k) => k.id === j.id));
const domData = { ...fullData, jobs: [...fullData.jobs.slice(0, 300), ...fixtureExtras] };

function loadDom(url = 'https://agent-jobs.pages.dev/', scriptSource = appJs, dataset = domData) {
  if (url && !url.includes('#')) url += '#/?view=all'; // legacy board assertions run under the reversible all-jobs view
  const html = readFileSync('out/index.html', 'utf-8');
  const dom = new JSDOM(html, { url, runScripts: 'outside-only' });
  const { window } = dom;
  window.fetch = async () => ({ ok: true, status: 200, json: async () => dataset });
  window.HTMLElement.prototype.scrollIntoView = () => {};
  window.eval(scriptSource);
  return window;
}

describe('search helpers (normalization, Levenshtein, synonyms)', () => {
  it('normalizes diacritics, casing, and punctuation cleanly', () => {
    const w = loadDom();
    expect(w.normalizeSearchText('Développeur(se) — São Paulo, Brazil!')).toBe('developpeur se sao paulo brazil');
    expect(w.normalizeSearchText('  LLM / RAG / CI-CD  ')).toBe('llm rag ci cd');
    expect(w.normalizeSearchText('n8n.')).toBe('n8n');
    expect(w.normalizeSearchText('...')).toBe('');
    expect(w.tokenizeSearchText('Next.js, Python/Rust!')).toEqual(['next', 'js', 'python', 'rust']);
  });

  it('computes exact and bounded banded Levenshtein distances', () => {
    const w = loadDom();
    expect(w.levenshtein('', '')).toBe(0);
    expect(w.levenshtein('agent', 'agent')).toBe(0);
    expect(w.levenshtein('enginer', 'engineer')).toBe(1);
    expect(w.levenshtein('agnet', 'agent')).toBe(2);
    expect(w.levenshtein('anthorpic', 'anthropic')).toBe(2);
    expect(w.levenshtein('kitten', 'sitting')).toBe(3);
    expect(w.levenshtein('kitten', 'sitting', 2)).toBe(3);
    expect(w.levenshtein('agent', 'kubernetes', 2)).toBe(3);
    expect(w.levenshtein('anthroppppic', 'anthropic', 2)).toBe(3);
    expect(w.levenshtein('anthroppppic', 'anthropic', 3)).toBe(3);
  });

  it('expands core agent synonyms bidirectionally', () => {
    const w = loadDom();
    expect(w.expandSynonyms('agentic')).toEqual(expect.arrayContaining(['agentic', 'agent', 'agents']));
    expect(w.expandSynonyms('agent')).toEqual(expect.arrayContaining(['agent', 'agents', 'agentic']));
    expect(w.expandSynonyms('LLM')).toEqual(expect.arrayContaining(['llm', 'llms', 'language model', 'large language model']));
    expect(w.expandSynonyms('language model')).toEqual(expect.arrayContaining(['language model', 'llm', 'llms', 'large language model']));
    expect(w.expandSynonyms('large language model')).toEqual(expect.arrayContaining(['large language model', 'llm', 'language model']));
    expect(w.expandSynonyms('RAG')).toEqual(expect.arrayContaining(['rag', 'retrieval', 'retrieval augmented']));
    expect(w.expandSynonyms('retrieval augmented')).toEqual(expect.arrayContaining(['retrieval augmented', 'rag', 'retrieval']));
    expect(w.expandSynonyms('evals')).toEqual(expect.arrayContaining(['evals', 'eval', 'evaluation', 'evaluations']));
    expect(w.expandSynonyms('MCP')).toEqual(expect.arrayContaining(['mcp', 'model context protocol']));
    expect(w.expandSynonyms('model context protocol')).toEqual(expect.arrayContaining(['model context protocol', 'mcp']));
    expect(w.expandSynonyms('ML')).toEqual(expect.arrayContaining(['ml', 'machine learning']));
    expect(w.expandSynonyms('k8s')).toEqual(expect.arrayContaining(['k8s', 'kubernetes']));
    expect(w.expandSynonyms('nonexistentterm')).toEqual(['nonexistentterm']);
  });
});

describe('field-weighted ranking, typo tolerance, and diacritics', () => {
  const sampleJobs = [
    {
      id: 'job-title',
      title: 'Agent Platform Engineer',
      company: 'Acme',
      tags: ['TypeScript'],
      summary: 'Build core backend services.',
      location: 'Berlin',
      workMode: 'Remote',
      sourceName: 'Ashby',
      featured: false,
      status: 'open',
      verifiedAt: '2026-12-06',
    },
    {
      id: 'job-company',
      title: 'Backend Engineer',
      company: 'Agent Labs',
      tags: ['Go'],
      summary: 'Build distributed queues.',
      location: 'Berlin',
      workMode: 'Remote',
      sourceName: 'Ashby',
      featured: false,
      status: 'open',
      verifiedAt: '2026-12-06',
    },
    {
      id: 'job-tags',
      title: 'Backend Engineer',
      company: 'Acme',
      tags: ['Agent'],
      summary: 'Build distributed queues.',
      location: 'Berlin',
      workMode: 'Remote',
      sourceName: 'Ashby',
      featured: false,
      status: 'open',
      verifiedAt: '2026-12-06',
    },
    {
      id: 'job-summary',
      title: 'Backend Engineer',
      company: 'Acme',
      tags: ['Go'],
      summary: 'Support internal agent workflows.',
      location: 'Berlin',
      workMode: 'Remote',
      sourceName: 'Ashby',
      featured: false,
      status: 'open',
      verifiedAt: '2026-12-06',
    },
    {
      id: 'job-meta',
      title: 'Backend Engineer',
      company: 'Acme',
      tags: ['Go'],
      summary: 'Build distributed queues.',
      location: 'Agent City',
      workMode: 'Remote',
      sourceName: 'Ashby',
      featured: false,
      status: 'open',
      verifiedAt: '2026-12-06',
    },
    {
      id: 'job-synonym-title',
      title: 'Agentic Workflow Engineer',
      company: 'Acme',
      tags: ['Go'],
      summary: 'Ship reliable systems.',
      location: 'Berlin',
      workMode: 'Remote',
      sourceName: 'Ashby',
      featured: false,
      status: 'open',
      verifiedAt: '2026-12-06',
    },
    {
      id: 'job-closed-title',
      title: 'Agent Architect',
      company: 'Acme',
      tags: ['Agent'],
      summary: 'Closed role.',
      location: 'Berlin',
      workMode: 'Remote',
      sourceName: 'Ashby',
      featured: true,
      status: 'closed',
      verifiedAt: '2026-12-06',
    },
  ];

  it('ranks title > company > tags > summary > meta and exact > synonym > typo', () => {
    const w = loadDom();
    const sTitle = w.scoreJobMatch(sampleJobs[0], 'agent');
    const sCompany = w.scoreJobMatch(sampleJobs[1], 'agent');
    const sTags = w.scoreJobMatch(sampleJobs[2], 'agent');
    const sSummary = w.scoreJobMatch(sampleJobs[3], 'agent');
    const sMeta = w.scoreJobMatch(sampleJobs[4], 'agent');
    const sSynTitle = w.scoreJobMatch(sampleJobs[5], 'agent');
    const sTypoTitle = w.scoreJobMatch(sampleJobs[0], 'agnet'); // distance 2

    expect(sTitle).toBeGreaterThan(sCompany);
    expect(sCompany).toBeGreaterThan(sTags);
    expect(sTags).toBeGreaterThan(sSummary);
    expect(sSummary).toBeGreaterThan(sMeta);
    expect(sMeta).toBeGreaterThan(0);

    expect(sTitle).toBeGreaterThan(sSynTitle);
    expect(sSynTitle).toBeGreaterThan(sTypoTitle);
    expect(sTypoTitle).toBeGreaterThan(0);

    w.applyData({ ...fullData, jobs: sampleJobs });
    w.document.querySelector('#q').value = 'agent';
    const ids = w.visible().map((j) => j.id);
    expect(ids).toEqual([
      'job-title',
      'job-synonym-title',
      'job-company',
      'job-tags',
      'job-summary',
      'job-meta',
      'job-closed-title',
    ]);
  });

  it('supports diacritic-free matching and guards short tokens like n8n, rag, ml, and eval', () => {
    const dataset = {
      ...fullData,
      jobs: [
        {
          id: 'sp',
          title: 'Développeur Logiciel',
          company: 'Lyft',
          tags: ['Android'],
          summary: 'Build mobile transit products.',
          location: 'São Paulo, Brazil',
          workMode: 'Hybrid',
          sourceName: 'Greenhouse',
          verifiedAt: '2026-12-06',
        },
        {
          id: 'rag-true',
          title: 'Retrieval Platform Engineer',
          company: 'Acme',
          tags: ['Vector DB'],
          summary: 'Build retrieval-augmented pipelines.',
          location: 'Remote',
          workMode: 'Remote',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-06',
        },
        {
          id: 'rag-false',
          title: 'Storage Platform Engineer',
          company: 'Acme',
          tags: ['Brokerage'],
          summary: 'Seamless streaming systems.',
          location: 'Remote',
          workMode: 'Remote',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-06',
        },
        {
          id: 'llm-true',
          title: 'Senior LLM Engineer',
          company: 'Acme',
          tags: ['AI'],
          summary: 'Production language model inference.',
          location: 'Remote',
          workMode: 'Remote',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-06',
        },
        {
          id: 'eval-true',
          title: 'AI Evaluation Engineer',
          company: 'Acme',
          tags: ['Evals'],
          summary: 'Benchmark harness.',
          location: 'Remote',
          workMode: 'Remote',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-06',
        },
        {
          id: 'n8n-true',
          title: 'Platform Engineer',
          company: 'n8n',
          tags: ['MCP'],
          summary: 'Workflow automation.',
          location: 'Remote',
          workMode: 'Remote',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-06',
        },
        {
          id: 'n8n-false',
          title: 'Data Engineer',
          company: 'nan',
          tags: ['SQL'],
          summary: 'Non-agent analytics run.',
          location: 'Remote',
          workMode: 'Remote',
          sourceName: 'Ashby',
          verifiedAt: '2026-12-06',
        },
      ],
    };

    const w = loadDom('https://agent-jobs.pages.dev/', appJs, dataset);
    w.applyData(dataset);

    w.document.querySelector('#q').value = 'sao paulo';
    expect(w.visible().map((j) => j.id)).toEqual(['sp']);

    w.document.querySelector('#q').value = 'developpeur';
    expect(w.visible().map((j) => j.id)).toEqual(['sp']);

    w.document.querySelector('#q').value = 'rag';
    expect(w.visible().map((j) => j.id)).toEqual(['rag-true']);

    w.document.querySelector('#q').value = 'ml';
    expect(w.visible().map((j) => j.id)).toEqual([]);

    w.document.querySelector('#q').value = 'large language model';
    expect(w.visible().map((j) => j.id)).toEqual(['llm-true']);

    w.document.querySelector('#q').value = 'eval';
    expect(w.visible().map((j) => j.id)).toEqual(['eval-true']);

    w.document.querySelector('#q').value = 'n8n';
    expect(w.visible().map((j) => j.id)).toEqual(['n8n-true']);

    // Typo tolerance: distance 1 & 2 on len >= 5, distance 1 on len 4, exact-only on len <= 3
    w.document.querySelector('#q').value = 'evalution'; // distance 1 from 'evaluation'
    expect(w.visible().map((j) => j.id)).toEqual(['eval-true']);

    w.document.querySelector('#q').value = 'evlution'; // distance 2 from 'evaluation'
    expect(w.visible().map((j) => j.id)).toEqual(['eval-true']);

    w.document.querySelector('#q').value = 'evas'; // len 4, distance 1 from 'evals'
    expect(w.visible().map((j) => j.id)).toEqual(['eval-true']);

    w.document.querySelector('#q').value = 'evak'; // len 4, distance 2 from 'evals' -> rejected
    expect(w.visible().map((j) => j.id)).toEqual([]);

    w.document.querySelector('#q').value = 'n9n'; // len 3, distance 1 from 'n8n' -> rejected
    expect(w.visible().map((j) => j.id)).toEqual([]);
  });
});

describe('did you mean suggestions & URL parameter compatibility', () => {
  it('shows a clickable did-you-mean suggestion ONLY when a non-empty search returns 0 results', () => {
    const w = loadDom();
    w.applyData(domData);

    // Non-empty query with hits -> no did-you-mean
    w.document.querySelector('#q').value = 'n8n';
    w.render(false);
    expect(w.visible().length).toBeGreaterThan(0);
    expect(w.document.querySelector('#did-you-mean-btn')).toBeNull();

    // Empty query with impossible filter combination -> no did-you-mean
    w.document.querySelector('#q').value = '';
    w.document.querySelector('#fcompany').value = 'n8n';
    w.document.querySelector('#floc').value = 'Nonexistent City';
    w.render(false);
    expect(w.document.querySelector('#did-you-mean-btn')).toBeNull();

    // Reset filter, test distance-3 typo "anthroppppic" -> 0 hits -> suggests "anthropic"
    w.document.querySelector('#fcompany').value = '';
    w.document.querySelector('#floc').value = '';
    w.document.querySelector('#q').value = 'anthroppppic';
    w.render(false);
    expect(w.visible().length).toBe(0);
    const btn = w.document.querySelector('#did-you-mean-btn');
    expect(btn).toBeTruthy();
    expect(btn.getAttribute('data-suggest-query')).toBe('anthropic');

    // Clicking the suggestion populates #q, renders >0 hits, and hides the prompt
    btn.click();
    expect(w.document.querySelector('#q').value).toBe('anthropic');
    expect(w.visible().length).toBeGreaterThan(0);
    expect(w.document.querySelector('#did-you-mean-btn')).toBeNull();

    // Valid vocab term blocked by restrictive filter -> no misleading suggestion
    w.document.querySelector('#q').value = 'n8n';
    w.document.querySelector('#fcompany').value = 'Anthropic';
    w.render(false);
    expect(w.visible().length).toBe(0);
    expect(w.document.querySelector('#did-you-mean-btn')).toBeNull();

    // Pure gibberish -> no suggestion
    w.document.querySelector('#fcompany').value = '';
    w.document.querySelector('#q').value = 'zzzzqqqqxxxx';
    w.render(false);
    expect(w.visible().length).toBe(0);
    expect(w.document.querySelector('#did-you-mean-btn')).toBeNull();
  });

  it('preserves q, mode, sen, company, loc, sort, sal, unsal, and category URL params on the built out/app.js', () => {
    const builtAppJs = readFileSync('out/app.js', 'utf-8');
    const url = 'https://agent-jobs.pages.dev/#/?q=agent&mode=Remote&sen=Senior&company=n8n&loc=Germany%20(Remote)&sort=1&sal=100&unsal=0&category=agent-systems';
    const w = loadDom(url, builtAppJs, domData);
    w.applyData(domData);

    expect(w.document.querySelector('#q').value).toBe('agent');
    expect(w.document.querySelector('#mode-pills .pill.active')?.dataset.mode).toBe('Remote');
    expect(w.document.querySelector('#sen-pills .pill.active')?.dataset.sen).toBe('Senior');
    expect(w.document.querySelector('#fcompany').value).toBe('n8n');
    expect(w.document.querySelector('#floc').value).toBe('Germany (Remote)');
    expect(w.document.querySelector('#sort').value).toBe('1');
    expect(w.document.querySelector('#fsalary').value).toBe('100');
    expect(w.document.querySelector('#finclunsal').checked).toBe(false);
    expect(w.document.querySelector('#fcategory').value).toBe('agent-systems');
  });
});

describe('full-dataset search performance benchmark', () => {
  it('stays under 50ms per query across every row in data/jobs.json', () => {
    // Dataset size drifts with the nightly ingest; pin the floor, not a frozen count.
    expect(fullData.jobs.length).toBeGreaterThan(2000);
    const start = appJs.indexOf('/* Search quality engine:');
    const end = appJs.indexOf('function formatBrandNbsp');
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);

    const ctx = { console, performance, JOBS: fullData.jobs };
    vm.createContext(ctx);
    vm.runInContext(appJs.slice(start, end), ctx);

    const tIdx0 = performance.now();
    ctx.buildSearchIndex(fullData.jobs);
    const idxMs = performance.now() - tIdx0;

    // Warm JIT once
    vm.runInContext(
      `(() => {
        const c = compileSearchQuery('engineer', SEARCH_EXACT_TOKENS, SEARCH_VOCAB_BY_LEN, SEARCH_POSTINGS);
        for (let i = 0; i < JOBS.length; i++) {
          if (c.candidateSet.has(JOBS[i])) scoreCompiledQuery(SEARCH_INDEX.get(JOBS[i]), c);
        }
      })()`,
      ctx,
    );

    const cases = [
      ['exact single', 'n8n'],
      ['exact broad', 'engineer'],
      ['exact multi', 'staff platform engineer'],
      ['diacritic', 'sao paulo'],
      ['synonym agentic', 'agentic'],
      ['synonym llm', 'large language model'],
      ['synonym rag', 'rag'],
      ['synonym evals', 'evals'],
      ['synonym mcp', 'model context protocol'],
      ['typo d=1', 'enginer'],
      ['typo d=2', 'anthorpic'],
      ['typo d=2 len5', 'agnet'],
      ['0-result d=3', 'anthroppppic'],
      ['0-result n9n', 'n9n'],
      ['0-result retrvll', 'retrvll'],
      ['0-result gibberish', 'zzzzqqqqxxxx'],
    ];

    const timings = [];
    for (const [label, q] of cases) {
      const res = vm.runInContext(
        `(() => {
          const t0 = performance.now();
          const compiled = compileSearchQuery(${JSON.stringify(q)}, SEARCH_EXACT_TOKENS, SEARCH_VOCAB_BY_LEN, SEARCH_POSTINGS);
          const candSet = compiled ? compiled.candidateSet : null;
          const hits = [];
          if (!candSet || candSet.size > 0) {
            for (let i = 0; i < JOBS.length; i++) {
              const j = JOBS[i];
              if (candSet && !candSet.has(j)) continue;
              const sc = scoreCompiledQuery(SEARCH_INDEX.get(j), compiled);
              if (sc > 0) hits.push({ j, sc });
            }
            hits.sort((a, b) => b.sc - a.sc);
          }
          const searchMs = performance.now() - t0;
          let suggestMs = 0;
          let suggestion = '';
          if (hits.length === 0) {
            const ts = performance.now();
            suggestion = suggestQuery(${JSON.stringify(q)}, JOBS, { hasOtherFilters: false, useGlobalIndex: true });
            suggestMs = performance.now() - ts;
          }
          return { count: hits.length, searchMs, suggestMs, suggestion };
        })()`,
        ctx,
      );
      timings.push({ label, q, ...res });
      expect(res.searchMs, `${label} (${q}) searchMs`).toBeLessThan(50);
      if (res.count === 0) {
        expect(res.searchMs + res.suggestMs, `${label} (${q}) search+suggestMs`).toBeLessThan(50);
      }
    }

    const byLabel = Object.fromEntries(timings.map((t) => [t.label, t]));
    expect(byLabel['exact single'].count).toBeGreaterThan(10);
    expect(byLabel['diacritic'].count).toBeGreaterThan(0);
    expect(byLabel['synonym rag'].count).toBeGreaterThan(5);
    expect(byLabel['synonym evals'].count).toBeGreaterThan(20);
    expect(byLabel['typo d=2'].count).toBeGreaterThan(0);
    expect(byLabel['0-result d=3'].suggestion).toBe('anthropic');
    expect(byLabel['0-result n9n'].suggestion).toBe('n8n');
    expect(byLabel['0-result retrvll'].suggestion).toBe('retrieval');
    expect(byLabel['0-result gibberish'].suggestion).toBe('');

    console.log(`[search-bench] buildSearchIndex(${fullData.jobs.length})=${idxMs.toFixed(2)}ms`);
    for (const t of timings) {
      const extra = t.count === 0 ? ` suggest=${t.suggestMs.toFixed(2)}ms -> ${JSON.stringify(t.suggestion)}` : '';
      console.log(`[search-bench] ${t.label.padEnd(20)} q=${JSON.stringify(t.q).padEnd(25)} hits=${String(t.count).padStart(4)} search=${t.searchMs.toFixed(2)}ms${extra}`);
    }
  });
});
