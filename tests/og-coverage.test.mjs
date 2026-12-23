import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const data = JSON.parse(readFileSync('data/jobs.json', 'utf-8'));
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('OG share-image coverage', () => {
  it('every role in the dataset has a real PNG share image in source and export', () => {
    const failures = [];
    for (const job of data.jobs) {
      for (const dir of ['public/og/jobs', 'out/og/jobs']) {
        const file = `${dir}/${job.id}.png`;
        if (!existsSync(file)) { failures.push(`${file}: missing`); continue; }
        if (statSync(file).size < 5000) failures.push(`${file}: suspiciously small (${statSync(file).size} bytes)`);
        const head = readFileSync(file).subarray(0, 8);
        if (!head.equals(PNG_SIGNATURE)) failures.push(`${file}: not a PNG`);
      }
      const page = `out/jobs/${job.id}.html`;
      if (existsSync(page)) {
        const html = readFileSync(page, 'utf-8');
        if (!html.includes(`https://agent-jobs.pages.dev/og/jobs/${job.id}.png`)) failures.push(`${page}: og:image not wired to role PNG`);
      }
    }
    expect(failures.slice(0, 20), `${failures.length} OG image defects`).toEqual([]);
    expect(data.jobs.length).toBeGreaterThan(2500);
  });

  it('the generator accepts --limit/--force batching flags', () => {
    const help = execFileSync('python3', ['scripts/generate_og_images.py', '--help'], { encoding: 'utf-8' });
    expect(help).toContain('--limit');
    expect(help).toContain('--force');
    const limit = execFileSync('python3', ['-c', [
      'import importlib.util',
      'spec = importlib.util.spec_from_file_location("og", "scripts/generate_og_images.py")',
      'm = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)',
      'a = m.parse_args(["--limit", "25", "--force"])',
      'print(a.limit, a.force)',
    ].join('; ')], { encoding: 'utf-8' }).trim();
    expect(limit).toBe('25 True');
  });
});
