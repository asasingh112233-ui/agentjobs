// Static-export fixups: give /jobs/ a directory index next to the .html pages.
import { copyFileSync, mkdirSync, existsSync } from 'node:fs';
if (existsSync('out/jobs.html')) {
  mkdirSync('out/jobs', { recursive: true });
  copyFileSync('out/jobs.html', 'out/jobs/index.html');
}
