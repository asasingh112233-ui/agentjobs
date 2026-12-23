const CURRENCY_MAP = {
  'CA$': 'CAD',
  'US$': 'USD',
  'SGD': 'SGD',
  '$': 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '₹': 'INR',
};

/** Parse a posted salary range string into a Schema.org MonetaryAmount, or null. */
export function parseBaseSalary(salary) {
  const raw = String(salary || '').trim();
  if (!raw) return null;
  const m = raw.match(/^(CA\$|US\$|SGD|[$€£₹])\s*([\d,.]+)\s*([KM])?\s*[-–]\s*(?:CA\$|US\$|SGD|[$€£₹])?\s*([\d,.]+)\s*([KM])?/i);
  if (!m) return null;
  const curKey = m[1].toUpperCase();
  const currency = CURRENCY_MAP[curKey] || CURRENCY_MAP[m[1]];
  if (!currency) return null;
  const scale = (numStr, unit) => {
    const val = Number(String(numStr).replaceAll(',', ''));
    if (!Number.isFinite(val)) return null;
    const u = String(unit || '').toUpperCase();
    const mult = u === 'M' ? 1e6 : u === 'K' ? 1e3 : 1;
    return Math.round(val * mult);
  };
  const minValue = scale(m[2], m[3]);
  const maxValue = scale(m[4], m[5]);
  if (minValue === null || maxValue === null || minValue > maxValue) return null;
  return {
    '@type': 'MonetaryAmount',
    currency,
    value: {
      '@type': 'QuantitativeValue',
      minValue,
      maxValue,
      unitText: 'YEAR',
    },
  };
}

/** Build Schema.org JobPosting JSON-LD for a job detail page. */
export function buildJobPostingLd(job, site = 'https://agent-jobs.pages.dev') {
  const org = { '@type': 'Organization', name: job.company };
  if (job.companyUrl) org.sameAs = job.companyUrl;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: job.salary ? job.summary + ' Compensation: ' + job.salary + '.' : job.summary,
    datePosted: String(job.publishedAt || job.verifiedAt || '').slice(0, 10),
    employmentType: job.employmentType,
    hiringOrganization: org,
    url: site + '/jobs/' + job.id,
    directApply: true,
  };

  if (String(job.workMode || '').toLowerCase().includes('remote')) {
    ld.jobLocationType = 'TELECOMMUTE';
  }

  const baseSalary = parseBaseSalary(job.salary);
  if (baseSalary) ld.baseSalary = baseSalary;

  const valid = job.validThrough || job.expiresAt;
  if (valid) ld.validThrough = String(valid).slice(0, 10);

  return ld;
}

/** Build Schema.org BreadcrumbList JSON-LD from ordered { name, item } crumbs. */
export function buildBreadcrumbListLd(crumbs) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: (crumbs || []).map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: crumb.item,
    })),
  };
}

/** Build Schema.org Organization JSON-LD for a company profile page. */
export function buildOrganizationLd({ name, website, pageUrl, description }) {
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name,
    url: website || pageUrl,
    mainEntityOfPage: pageUrl,
  };
  if (website) ld.sameAs = [website];
  if (description) ld.description = description;
  return ld;
}
