// A role's modification date must come from that role, never a site-wide date.
export function roleLastmod(job) {
  return [job.lastVerifiedAt, job.updatedAt, job.verifiedAt]
    .filter((v) => typeof v === 'string')
    .map((v) => v.slice(0, 10))
    .filter((v) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
      const ms = Date.parse(v + 'T00:00:00Z');
      return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === v;
    })
    .sort().at(-1) || null;
}
