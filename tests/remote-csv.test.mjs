import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  isVerifiedLinkStatus, isOpenJob, remoteVerifiedJobs, freshestCheckAt,
  csvCell, buildRemoteJobsCsv,
} from '../lib/remote-csv.mjs';

const job = (over = {}) => ({
  id: 'j1', title: 'AI Engineer', company: 'Acme', location: 'Remote',
  workMode: 'Remote', salary: '', employmentType: 'Full-time',
  applyUrl: 'https://ats.example/j1', sourceName: 'Greenhouse',
  sourceUrl: 'https://ats.example/j1', firstSeenAt: '2026-12-02',
  status: undefined, expiresAt: undefined, ...over,
});
const ls = (over = {}) => ({ status: '200', checkedAt: '2026-12-30T01:02:03Z', ...over });

describe('verified link-status filter', () => {
  it('accepts only final 2xx, never 202 or unknown shapes', () => {
    for (const good of ['200', '204', ' 200 ']) expect(isVerifiedLinkStatus(good)).toBe(true);
    for (const bad of ['202', '301', '302', '403', '404', '429', '500',
      'timeout: read timed out', 'error: URLError', 'closed', '', undefined, null]) {
      expect(isVerifiedLinkStatus(bad)).toBe(false);
    }
  });
});

describe('isOpenJob mirrors lib/job-discovery.js', () => {
  it('drops closed and expired roles', () => {
    expect(isOpenJob(job())).toBe(true);
    expect(isOpenJob(job({ status: 'closed' }))).toBe(false);
    expect(isOpenJob(job({ expiresAt: '2026-01-01' }))).toBe(false);
    expect(isOpenJob(job({ expiresAt: '2999-01-01' }))).toBe(true);
  });
});

describe('canonical remote + verified subset', () => {
  const data = {
    jobs: [
      job({ id: 'remote-ok', applyUrl: 'u-ok' }),
      job({ id: 'onsite', workMode: 'Onsite', location: 'San Francisco, CA', applyUrl: 'u-onsite' }),
      job({ id: 'hybrid', workMode: 'Hybrid', location: 'San Francisco, CA', applyUrl: 'u-hybrid' }),
      job({ id: 'onsite-spelled', workMode: 'On-site', location: 'San Francisco, CA', applyUrl: 'u-spelled' }),
      job({ id: 'remote-403', applyUrl: 'u-403' }),
      job({ id: 'remote-202', applyUrl: 'u-202' }),
      job({ id: 'remote-timeout', applyUrl: 'u-timeout' }),
      job({ id: 'remote-no-record', applyUrl: 'u-missing' }),
      job({ id: 'remote-closed', applyUrl: 'u-closed', status: 'closed' }),
      job({ id: 'remote-location', workMode: 'Onsite', location: 'Remote (US only)', applyUrl: 'u-loc' }),
      job({ id: 'remote-older', firstSeenAt: '2026-11-01', applyUrl: 'u-old' }),
    ],
  };
  const linkStatus = {
    'u-ok': ls(),
    'u-onsite': ls(),
    'u-hybrid': ls(),
    'u-spelled': ls(),
    'u-403': ls({ status: '403' }),
    'u-202': ls({ status: '202' }),
    'u-timeout': ls({ status: 'timeout: read timed out' }),
    'u-closed': ls(),
    'u-loc': ls(),
    'u-old': ls({ checkedAt: '2026-11-02T00:00:00Z' }),
  };

  it('keeps only remote roles with final-2xx evidence', () => {
    const rows = remoteVerifiedJobs(data.jobs, linkStatus);
    const ids = rows.map((r) => r.job.id);
    expect(ids).toEqual(['remote-location', 'remote-ok', 'remote-older']);
    expect(ids).not.toContain('remote-403');
    expect(ids).not.toContain('remote-202');
    expect(ids).not.toContain('remote-timeout');
    expect(ids).not.toContain('remote-no-record');
    expect(ids).not.toContain('remote-closed');
    expect(ids).not.toContain('onsite');
    expect(ids).not.toContain('hybrid');
    expect(ids).not.toContain('onsite-spelled');
  });

  it('carries the exact recorded evidence per row', () => {
    const [row] = remoteVerifiedJobs([job({ applyUrl: 'u-ok' })], { 'u-ok': ls() });
    expect(row.linkStatus).toBe('200');
    expect(row.linkCheckedAt).toBe('2026-12-30T01:02:03Z');
  });

  it('freshest date comes from the data, newest first sort', () => {
    const rows = remoteVerifiedJobs(data.jobs, linkStatus);
    expect(freshestCheckAt(rows)).toBe('2026-12-30');
    expect(rows[0].job.id).toBe('remote-location');
  });
});

describe('csvCell', () => {
  it('quotes commas, quotes and newlines (RFC 4180)', () => {
    expect(csvCell('Engineer, Backend')).toBe('"Engineer, Backend"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('a\nb')).toBe('"a\nb"');
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell(null)).toBe('');
  });

  it('neutralizes spreadsheet formula injection', () => {
    for (const probe of ['=SUM(A1)', '+cmd|/C', '@x', '-1', '\t=2']) {
      expect(csvCell(probe).startsWith("'")).toBe(true);
    }
    expect(csvCell('\rcmd')).toContain("'\rcmd");
    expect(csvCell('$100,000 - $175,000')).toBe('"$100,000 - $175,000"');
  });
});

describe('buildRemoteJobsCsv', () => {
  it('emits a BOM, CRLF rows, the fixed header and one row per verified remote role', () => {
    const { csv, rows, freshest } = buildRemoteJobsCsv(
      [job({ salary: '$100,000 - $175,000', title: 'Eng, Agent' })],
      { 'https://ats.example/j1': ls() });
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('Title,Company,Location,Work mode,Salary,Employment type,Apply URL,Source,Source URL,First seen,Link check status,Link checked at,Job page');
    expect(lines[1]).toContain('"Eng, Agent"');
    expect(lines[1]).toContain('"$100,000 - $175,000"');
    expect(lines[1]).toContain('https://agent-jobs.pages.dev/jobs/j1');
    expect(rows).toHaveLength(1);
    expect(freshest).toBe('2026-12-30');
  });

  it('empty selection yields header only', () => {
    const { csv, rows } = buildRemoteJobsCsv([job({ workMode: 'Onsite', location: 'New York, NY' })], {});
    expect(rows).toHaveLength(0);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv.slice(1).trimEnd().split('\r\n')).toHaveLength(1);
  });
});

describe('live dataset invariants', () => {
  const data = JSON.parse(readFileSync('data/jobs.json', 'utf8'));
  const linkStatus = JSON.parse(readFileSync('data/link_status.json', 'utf8'));
  const rows = remoteVerifiedJobs(data.jobs || [], linkStatus);

  it('every shipped row is remote, open and carries final-2xx evidence', () => {
    expect(rows.length).toBeGreaterThan(0);
    for (const { job: j, linkStatus: s, linkCheckedAt } of rows) {
      expect(['Remote'].includes(j.workMode) || /^remote\b/i.test(String(j.location || '').trim())).toBe(true);
      expect(isOpenJob(j)).toBe(true);
      expect(isVerifiedLinkStatus(s)).toBe(true);
      expect(String(linkStatus[j.applyUrl].status)).toBe(s);
      expect(/^\d{4}-\d{2}-\d{2}T/.test(linkCheckedAt)).toBe(true);
      expect(j.applyUrl).toMatch(/^https?:\/\//);
    }
  });

  it('every excluded remote role fails only on evidence, never on remote-ness', () => {
    const included = new Set(rows.map((r) => r.job.id));
    const remoteOpen = (data.jobs || []).filter((j) => isOpenJob(j) && (j.workMode === 'Remote' || /^remote\b/i.test(String(j.location || '').trim())));
    for (const j of remoteOpen) {
      if (!included.has(j.id)) {
        const rec = linkStatus[j.applyUrl];
        expect(!rec || !isVerifiedLinkStatus(rec.status)).toBe(true);
      }
    }
    expect(remoteOpen.length).toBeGreaterThanOrEqual(rows.length);
  });
});
