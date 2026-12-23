import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, statSync } from 'node:fs';

const data = JSON.parse(readFileSync('out/data/jobs.json', 'utf-8'));
const generator = readFileSync('scripts/generate_og_images.py', 'utf-8');

function pngSize(path) {
  const fd = readFileSync(path);
  if (fd.length < 24 || fd.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') return null;
  if (fd.subarray(12, 16).toString('ascii') !== 'IHDR') return null;
  return { width: fd.readUInt32BE(16), height: fd.readUInt32BE(20) };
}

describe('OG share-image coverage', () => {
  it('ships a 1200x630 PNG share card for every role in the catalog', () => {
    const failures = [];
    for (const job of data.jobs) {
      const path = `out/og/jobs/${job.id}.png`;
      if (!existsSync(path)) {
        failures.push(`${job.id}: missing`);
        continue;
      }
      if (statSync(path).size === 0) failures.push(`${job.id}: empty`);
      const size = pngSize(path);
      if (!size || size.width !== 1200 || size.height !== 630) {
        failures.push(`${job.id}: not a 1200x630 PNG`);
      }
    }
    expect(failures, 'missing or invalid share cards').toEqual([]);
  });

  it('keeps the bounded --limit batch path in the generator', () => {
    expect(generator).toContain('"--limit"');
    expect(generator).toContain('remaining = len(pending) - len(batch)');
  });
});
