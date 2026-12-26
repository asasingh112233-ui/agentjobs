// Mobile-viewport render check for the assembled export.
// Loads out/index.html at 320x568, 375x667 and 412x915 (and 768x1024 as the
// desktop control) and fails when the primary nav or its CTA overflow the viewport.
// Uses puppeteer-core + a local Chrome; skips with exit 0 when neither is
// installed so CI without a browser still passes (the other checks stay hard).
import { existsSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'out');

async function loadPuppeteer() {
  for (const dir of [join(OUT, '..', 'node_modules'), '/tmp/pptr/node_modules']) {
    try {
      const pkg = JSON.parse(await readFile(join(dir, 'puppeteer-core', 'package.json'), 'utf-8'));
      const entry = pkg.main || 'index.js';
      const mod = await import('file://' + join(dir, 'puppeteer-core', entry));
      if (mod) return mod.default || mod;
    } catch {}
  }
  return null;
}

function findChrome() {
  for (const p of ['/workspace/.local/bin/chrome_v', '/usr/bin/google-chrome', '/usr/bin/chromium-browser', '/usr/bin/chromium']) {
    if (existsSync(p)) return p;
  }
  return null;
}

const puppeteer = await loadPuppeteer();
const executablePath = findChrome();
if (!puppeteer || !executablePath) {
  console.log('SKIP check_mobile: puppeteer-core or chrome not available');
  process.exit(0);
}

const server = createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  let path = url === '/' ? '/index.html' : url.endsWith('/') ? url + 'index.html' : url;
  try {
    const data = await readFile(join(OUT, path));
    const type = path.endsWith('.html') ? 'text/html' : path.endsWith('.css') ? 'text/css' : path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream';
    res.writeHead(200, { 'content-type': type });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await puppeteer.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const problems = [];
for (const width of [320, 375, 412, 768]) {
  const page = await browser.newPage();
  await page.setViewport({ width, height: 667 });
  await page.goto(base, { waitUntil: 'networkidle2', timeout: 30000 });
  const m = await page.evaluate(() => {
    const d = document.documentElement;
    const cta = document.querySelector('.nav-cta');
    const r = cta ? cta.getBoundingClientRect() : null;
    return {
      scrollWidth: d.scrollWidth,
      clientWidth: d.clientWidth,
      ctaRight: r ? Math.round(r.right) : null,
      ctaVisible: r ? r.right <= d.clientWidth + 1 && r.left >= -1 : false,
    };
  });
  if (m.scrollWidth > m.clientWidth) problems.push(`at ${width}px the page overflows horizontally (${m.scrollWidth} > ${m.clientWidth})`);
  if (!m.ctaVisible) problems.push(`at ${width}px the "Post a Role" CTA clips out of view (right edge ${m.ctaRight} > ${m.clientWidth})`);
  await page.close();
}
await browser.close();
server.close();
if (problems.length) {
  console.error('FAIL check_mobile:');
  for (const p of problems) console.error(' -', p);
  process.exit(1);
}
console.log('OK check_mobile: nav and CTA fully visible at 375/412/768px');
