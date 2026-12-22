import { describe, it, expect } from 'vitest';
import { usdRange, median, bandMid, marketStats } from '../lib/salary-stats.mjs';

describe('salary-stats', () => {
  it('parses posted USD bands, K and plain forms', () => {
    expect(usdRange({ salary: '$207K - $285K' })).toEqual({ low: 207000, high: 285000 });
    expect(usdRange({ salary: '$180,000 - $240,000' })).toEqual({ low: 180000, high: 240000 });
    expect(usdRange({ salary: '₹30L - ₹45L' })).toBeNull();
    expect(usdRange({ salary: '' })).toBeNull();
    expect(usdRange({ salary: '$300K - $200K' })).toBeNull();
  });

  it('medians odd and even sets, midpoint, formatting', () => {
    expect(median([1, 2, 3])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(3);
    expect(bandMid({ low: 200000, high: 300000 })).toBe(250000);
    expect(median([])).toBeNull();
    expect(median([0])).toBe(0);
    expect(usdRange({ salary: '$0 - $10K' })).toEqual({ low: 0, high: 10000 });
  });

  it('marketStats counts only clean bands', () => {
    const jobs = [
      { salary: '$200K - $300K' },
      { salary: '$100K - $200K' },
      { salary: '' },
      { salary: 'Competitive' },
    ];
    const stats = marketStats(jobs);
    expect(stats.count).toBe(2);
    expect(stats.medianMid).toBe(200000);
    expect(marketStats([]).medianMid).toBeNull();
  });
});
