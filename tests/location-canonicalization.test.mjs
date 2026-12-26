import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { canonLocationParts } from '../lib/locations.mjs';

const appScript = readFileSync('public/app.js', 'utf-8');
const data = JSON.parse(readFileSync('data/jobs.json', 'utf-8'));

describe('location canonicalization', () => {
  it('"City, ST" collapses into the bare city name', () => {
    expect(canonLocationParts('San Francisco, CA')).toEqual(['San Francisco']);
    expect(canonLocationParts('New York, NY')).toEqual(['New York']);
  });

  it('multi-city blobs split into every city', () => {
    expect(canonLocationParts('Seattle, WA; San Francisco, CA; New York City, NY'))
      .toEqual(['Seattle', 'San Francisco', 'New York']);
  });

  it('keeps non-city labels and dedupes', () => {
    expect(canonLocationParts('Hybrid')).toEqual(['Hybrid']);
    expect(canonLocationParts('Remote - USA')).toEqual(['Remote - USA']);
    expect(canonLocationParts('London, United Kingdom')).toEqual(['London, United Kingdom']);
    expect(canonLocationParts('Washington, D.C.')).toEqual(['Washington, D.C.']);
    expect(canonLocationParts('')).toEqual([]);
    expect(canonLocationParts('San Francisco, CA; San Francisco, CA')).toEqual(['San Francisco']);
  });

  it('"New York City, NY" and "New York, NY" land on the same label', () => {
    expect(canonLocationParts('New York City, NY')).toEqual(['New York']);
    expect(canonLocationParts('New York City, NY')[0]).toEqual(canonLocationParts('New York, NY')[0]);
  });

  it('canonical labels collapse the raw 462-location set', () => {
    const raw = new Set(data.jobs.map((j) => j.location).filter(Boolean));
    const canon = new Set(data.jobs.flatMap((j) => canonLocationParts(j.location)));
    expect(canon.size).toBeLessThan(raw.size);
    expect(canon.size).toBeGreaterThan(0);
  });

  it('the board uses canonical labels for both the filter options and matching', () => {
    expect(appScript).toContain('function canonLocationParts(raw)');
    expect(appScript).toContain('!canonLocationParts(j.location).includes(loc)');
    expect(appScript).toContain('canonLocationParts(j.location)) locCounts.set(l,');
  });
});
