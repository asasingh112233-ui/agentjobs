import { describe, expect, it } from 'vitest';
import { buildJobPostingLd } from '../lib/job-ld.mjs';

const base = { id: 'x', title: 'X', company: 'C', summary: 'a'.repeat(60) };

describe('buildJobPostingLd validThrough', () => {
  it('derives a 30-day window from verifiedAt', () => {
    const ld = buildJobPostingLd({ ...base, verifiedAt: '2026-12-06' });
    expect(ld.validThrough).toBe('2027-01-05');
  });

  it('keeps an explicit validThrough when the record carries one', () => {
    const ld = buildJobPostingLd({ ...base, verifiedAt: '2026-12-06', validThrough: '2026-12-31' });
    expect(ld.validThrough).toBe('2026-12-31');
  });

  it('omits validThrough when the record has no verification date', () => {
    const ld = buildJobPostingLd({ ...base });
    expect(ld.validThrough).toBeUndefined();
  });
});
