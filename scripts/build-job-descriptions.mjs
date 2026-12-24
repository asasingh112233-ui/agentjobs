// Generate a lazy, same-origin search-only payload. The homepage's default
// dataset stays unchanged and describes exactly the roles in data/jobs.json.
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const jobs = JSON.parse(readFileSync('data/jobs.json', 'utf8')).jobs;
const cache = Object.create(null);
const folder = 'data/description-cache';
if (existsSync(folder)) {
  for (const file of readdirSync(folder).filter((f) => /^part-\d+\.json\.gz$/.test(f)).sort()) {
    Object.assign(cache, JSON.parse(gunzipSync(readFileSync(folder + '/' + file))));
  }
}
const descriptions = Object.create(null);
for (const job of jobs) {
  const record = cache[job.id];
  // Also support a future ingest that includes actual full plain-text descriptions.
  const direct = typeof job.descriptionPlain === 'string' ? job.descriptionPlain : null;
  const cached = record?.sourceUrl === job.sourceUrl && record?.title === job.title ? record.text : null;
  const text = direct || cached;
  if (typeof text === 'string' && text.trim()) descriptions[job.id] = {
    sourceUrl: job.sourceUrl, title: job.title, text: text.trim()
  };
}
mkdirSync('out/data', { recursive: true });
writeFileSync('out/data/job-descriptions.json', JSON.stringify({ descriptions }));
console.log('Full job descriptions:', Object.keys(descriptions).length, '/', jobs.length);
