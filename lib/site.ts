export const SITE = 'https://agent-jobs.pages.dev';
export const SITE_NAME = 'AgentJobs';
export const EMAIL = 'asasingh112233@fo.wajo.ai';
export const X_HANDLE = '@AIAgentUseCase';
export const OG_IMAGE = `${SITE}/og-image.png`;
export const FONTS =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=Newsreader:opsz,wght@6..72,400;6..72,500&display=swap';

export type Job = {
  id: string;
  title: string;
  company: string;
  companyUrl: string;
  workMode: string;
  location: string;
  employmentType: string;
  seniority: string;
  salary: string;
  tags: string[];
  summary: string;
  applyUrl: string;
  sourceUrl: string;
  sourceName: string;
  verifiedAt: string;
  featured: boolean;
  status?: 'closed';
  /** Publication date (ISO) when the source ATS exposes one. Never inferred:
   * a record without one simply has no known publication date. */
  publishedAt?: string;
  /** After this ISO date the role is treated as expired: hidden from the
   * boards, still reachable on its own URL and clearly marked there. */
  expiresAt?: string;
  /** ISO date a live check confirmed the role closed. Only ever set from a
   * real verification result, never invented. */
  closedAt?: string;
};

export type Dataset = {
  updatedAt: string;
  /** ISO timestamp of the last live check of every apply link. */
  lastVerifiedAt?: string;
  sourceSummary: string;
  jobs: Job[];
};

export const ATS_BY_HOST: Record<string, string> = {
  'ashbyhq.com': 'Ashby',
  'greenhouse.io': 'Greenhouse',
  'cline.bot': 'Greenhouse',
};

export function atsLabel(applyUrl: string, company: string): string {
  let host = '';
  try {
    host = new URL(applyUrl).hostname;
  } catch {
    return company;
  }
  for (const [key, name] of Object.entries(ATS_BY_HOST)) {
    if (host === key || host.endsWith('.' + key)) return name;
  }
  return company;
}

export function hostLabel(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Same 157-char cut the Python generator used. */
export function metaDescription(summary: string): string {
  return summary.slice(0, 157).trimEnd();
}

/** "10 Dec" from an ISO timestamp, for the dated apply-link badge. */
export function checkedLabel(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}
