// This runs after the existing export. The legacy app.js source and existing
// Next.js templates stay available for independent changes to cards and apply UI.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { jobTopics, topicsFor } from '../lib/job-topics.mjs';

const output = process.argv[2] || 'out';

function replaceOnce(source, before, after) {
  const at = source.indexOf(before);
  if (at < 0 || source.indexOf(before, at + before.length) >= 0) {
    throw new Error('The exported homepage changed near: ' + before.split('\n')[0]);
  }
  return source.slice(0, at) + after + source.slice(at + before.length);
}

function installDiscoveryControls() {
  // The Next.js template renders this checkbox as controlled. The legacy
  // filter controller owns its checked state once the page is interactive.
  const checkbox = document.getElementById('finclunsal');
  checkbox.replaceWith(checkbox.cloneNode(true));

  const nav = document.querySelector('.top-nav');
  const remote = document.createElement('a');
  remote.className = 'navlink';
  remote.href = '/jobs/remote/';
  remote.textContent = 'Remote Jobs';
  nav.firstElementChild.after(remote);

  const group = document.createElement('div');
  group.className = 'field-group';
  const label = document.createElement('label');
  label.className = 'field-label';
  label.htmlFor = 'fcategory';
  label.textContent = 'Category';
  const select = document.createElement('select');
  select.id = 'fcategory';
  select.name = 'category';
  select.className = 'field';
  select.setAttribute('aria-label', 'Filter by category');
  select.add(new Option('All categories', ''));
  for (const [id, name] of discoveryTopics) select.add(new Option(name, id));
  group.append(label, select);
  document.querySelector('.controls .select-row').before(group);
}

function patchHomepage(source) {
  if (source.includes('function installDiscoveryControls()')) return source;
  const share = source.match(/function jobShareUrl\(j\) \{[\s\S]*?\n\}/)?.[0];
  if (!share) throw new Error('The job sharing function is missing from the export.');

  const edits = [
    [share, `function jobShareUrl(j) {
  const origin = location.origin === 'null' ? 'https://agent-jobs.pages.dev' : location.origin;
  return new URL('/jobs/' + encodeURIComponent(j.id), origin).href;
}`],
    ["    company: $('#fcompany').value,", "    company: $('#fcompany').value,\n    category: $('#fcategory').value,"],
    ["  $('#fcompany').value = state.company || '';",
      "  $('#fcompany').value = state.company || '';\n  $('#fcategory').value = state.category || '';"],
    ["    $('#fcompany').value ||", "    $('#fcompany').value ||\n    $('#fcategory').value ||"],
    ["  const qs = params.toString();", `  const category = $('#fcategory').value;
  if (category) params.set('category', category);
  if (sal) params.set('sal', sal);
  if (!$('#finclunsal').checked) params.set('unsal', '0');
  const qs = params.toString();`],
    ["  if (h !== targetHash) {\n    history.replaceState(null, '', location.pathname + location.search + targetHash);\n  }",
      `  const target = new URL(location.href);
  for (const key of ['q', 'mode', 'sen', 'company', 'loc', 'sort', 'sal', 'unsal', 'category']) {
    if (target.searchParams.has(key)) target.searchParams.delete(key);
  }
  target.hash = targetHash;
  if (target.href !== location.href) history.replaceState(history.state, '', target);`],
    ["  syncSegGroup('#mode-pills', 'mode', activeMode);\n  syncSegGroup('#sen-pills', 'sen', activeSen);\n}",
      `  const category = params.get('category') || '';
  $('#fcategory').value = discoveryTopics.some(([id]) => id === category) ? category : '';
  $('#finclunsal').checked = params.get('unsal') !== '0';
  syncSegGroup('#mode-pills', 'mode', activeMode);
  syncSegGroup('#sen-pills', 'sen', activeSen);
}`],
    ["['#q', '#sort', '#fcompany', '#floc', '#fsalary']",
      "['#q', '#sort', '#fcompany', '#floc', '#fsalary', '#fcategory']"],
    ["  if (activeSen) activeParts.push(esc(formatSenLabel(activeSen)));",
      `  if (activeSen) activeParts.push(esc(formatSenLabel(activeSen)));
  if ($('#fcategory').value) activeParts.push(esc($('#fcategory').selectedOptions[0].textContent));`],
    ["    if (loc && j.location !== loc) return false;",
      `    if (loc && j.location !== loc) return false;
    const category = $('#fcategory').value;
    if (category && !topicsFor(j, discoveryTopics).includes(category)) return false;`],
    ["    if (salTier) {", "    if (salTier || !$('#finclunsal').checked) {"],
    ["  $('#fcompany').value = '';", "  $('#fcompany').value = '';\n  $('#fcategory').value = '';"],
    ["['fcompany', 'floc', 'sort', 'fsalary']", "['fcompany', 'floc', 'sort', 'fsalary', 'fcategory']"],
    ["$('#q').addEventListener('input', () => render(true));",
      "installDiscoveryControls();\n\n$('#q').addEventListener('input', () => render(true));"],
    ["Could not copy link automatically — copy the URL from your browser address bar",
      "Could not copy the role link. X and LinkedIn shares still open the role page."],
  ];

  for (const [before, after] of edits) source = replaceOnce(source, before, after);
  return `const discoveryTopics = ${JSON.stringify(jobTopics)};\n${topicsFor}\n${installDiscoveryControls}\n` + source;
}

async function inlineCatalogueStyles(html) {
  if (html.includes('data-agentjobs-catalogue-css')) return html;

  // Inline the compiled CSS in place and keep its precedence so React can reuse
  // the styles if the exported page hydrates. Leave the role and home layouts alone.
  const links = [...html.matchAll(/<link rel="stylesheet" href="(\/_next\/static\/(?:css|chunks)\/[\w.-]+\.css)" data-precedence="([^"]+)"\/?\s*>/g)];
  if (!links.length) throw new Error('The static catalogue export has no compiled stylesheet links.');

  for (const [tag, href, precedence] of links) {
    const css = await readFile(join(output, href.slice(1)), 'utf8');
    if (/<\/style/i.test(css)) throw new Error('Unexpected closing style tag in compiled CSS.');
    const inline = `<style data-agentjobs-catalogue-css="" data-precedence="${precedence}" data-href="${href}">${css}</style>`;
    html = replaceOnce(html, tag, inline);
  }
  // The v2 catalogue uses system fonts. Its legacy Google Fonts stylesheet
  // does not contribute to the first paint, and the homepage keeps its preloads.
  return html.replace(
    /<link rel="stylesheet" href="https:\/\/fonts\.googleapis\.com\/[^"]*"\s*\/?>(?!<\/noscript>)/g,
    (tag) => tag.replace('rel="stylesheet"', 'rel="stylesheet" media="not all"'),
  );
}

const app = patchHomepage(await readFile(join(output, 'app.js'), 'utf8'));
const jobs = await inlineCatalogueStyles(await readFile(join(output, 'jobs.html'), 'utf8'));
const remote = await inlineCatalogueStyles(await readFile(join(output, 'jobs', 'remote.html'), 'utf8'));
await mkdir(join(output, 'jobs', 'remote'), { recursive: true });

await Promise.all([
  writeFile(join(output, 'app.js'), app),
  writeFile(join(output, 'jobs.html'), jobs),
  writeFile(join(output, 'jobs', 'index.html'), jobs),
  writeFile(join(output, 'jobs', 'remote.html'), remote),
  writeFile(join(output, 'jobs', 'remote', 'index.html'), remote),
]);

// Every directory the sitemap lists needs an index.html on disk (companies/, how-we-verify/, future routes).
const sitemapText = await readFile(join(output, 'sitemap.xml'), 'utf8');
let ensuredIdx = 0;
for (const m of sitemapText.matchAll(/<loc>([^<]+)<\/loc>/g)) {
  const path = m[1].replace('https://agent-jobs.pages.dev/', '');
  if (!path || !path.endsWith('/')) continue;
  const name = path.replace(/\/+$/, '');
  const dir = join(output, name);
  const dirHtml = join(output, `${name}.html`);
  if (existsSync(dirHtml) && !existsSync(join(dir, 'index.html'))) {
    await mkdir(dir, { recursive: true });
    await copyFile(dirHtml, join(dir, 'index.html'));
    ensuredIdx += 1;
  }
}
if (ensuredIdx) console.log(`directory indexes ensured from sitemap: ${ensuredIdx}`);
