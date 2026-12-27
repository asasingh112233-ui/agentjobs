// Build-time helper. Input is the current production board JSON, never a stale QA snapshot.
// Writes data/role-fit-eligible.json (a plain array of eligible role IDs); regenerated on
// every deployment, never committed, and it does not touch data/jobs.json.
const fs = require('node:fs');
const { hasTerms } = require('../public/role-fit.js');
const filename = process.argv[2] || 'data/jobs.json';
if (!filename) { console.error('Usage: node scripts/role-fit-eligible.cjs [path/to/current/jobs.json]'); process.exit(1); }
const data = JSON.parse(fs.readFileSync(filename, 'utf8'));
const jobs = Array.isArray(data) ? data : data.jobs;
if (!Array.isArray(jobs)) throw new Error('Expected jobs array');
const ids = jobs.filter(j => j && typeof j.id === 'string' && hasTerms(j)).map(j => j.id);
fs.writeFileSync('data/role-fit-eligible.json', JSON.stringify(ids) + '\n');
console.log('role-fit eligible: ' + ids.length + ' of ' + jobs.length + ' roles');
