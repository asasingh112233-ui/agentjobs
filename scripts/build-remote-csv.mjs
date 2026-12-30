// Generates out/remote-ai-jobs.csv at build time: the free, signup-free
// download of the board's verified remote AI engineering roles, straight from
// the same data the static pages render. Run by the postbuild hook, after
// `next build` has produced out/. Read-only against data/ - the 10am ingest
// loop remains the only writer of the dataset.
//
import { readFileSync, writeFileSync } from 'node:fs';
import { buildRemoteJobsCsv, isOpenJob } from '../lib/remote-csv.mjs';

const data = JSON.parse(readFileSync('data/jobs.json', 'utf8'));
const linkStatus = JSON.parse(readFileSync('data/link_status.json', 'utf8'));
const allJobs = data.jobs || [];
const openCount = allJobs.filter(isOpenJob).length;

const { csv, rows, freshest } = buildRemoteJobsCsv(allJobs, linkStatus);
writeFileSync('out/remote-ai-jobs.csv', csv);
console.log(`remote-ai-jobs.csv: ${rows.length} verified remote roles of ${openCount} open, apply links last checked ${freshest || 'n/a'}`);
