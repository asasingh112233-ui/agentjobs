import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';

export default function setup() {
  // Rebuild only when out/ is missing or stale; CI builds fresh anyway.
  if (!existsSync('out/index.html')) {
    execSync('npm run build', { stdio: 'inherit', timeout: 400000 });
  }
}
