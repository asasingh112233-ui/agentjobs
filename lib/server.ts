import fs from 'fs';
import path from 'path';
import type { Dataset } from './site';

/**
 * Build-only helpers. Imported inside getStaticProps so the `fs` dependency
 * never reaches the client bundle; the exported site has no client React.
 */
const DATA = path.join(process.cwd(), 'data', 'jobs.json');

export function readDataset(): Dataset {
  return JSON.parse(fs.readFileSync(DATA, 'utf8')) as Dataset;
}

export function readContent(name: string): string {
  return fs.readFileSync(path.join(process.cwd(), 'content', name), 'utf8');
}

/** Read a stylesheet/asset from the repo root (e.g. agentjobs-v2.css). */
export function readAsset(name: string): string {
  return fs.readFileSync(path.join(process.cwd(), name), 'utf8');
}
