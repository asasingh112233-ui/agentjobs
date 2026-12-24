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

// Preserve real calendar dates from the input; never use the build date.
function schemaDate(value) {
  if (typeof value !== 'string') return null;
  const date = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const ms = Date.parse(date + 'T00:00:00Z');
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === date ? date : null;
}

const EMPLOYMENT_TYPES = {
  'full-time': 'FULL_TIME',
  'part-time': 'PART_TIME',
  internship: 'INTERN',
  contract: 'CONTRACTOR',
  temporary: 'TEMPORARY',
};

/** Build Schema.org JobPosting JSON-LD for a job detail page. */
export function buildJobPostingLd(job, site = 'https://agent-jobs.pages.dev') {
  const org = { '@type': 'Organization', name: job.company };
  if (job.companyUrl) org.sameAs = job.companyUrl;
  const url = site + '/jobs/' + job.id;

  // Original publication date is preferred. Where the employer does not
  // supply one, use the board's first recorded listing/verification date;
  // never substitute today's date or a site-wide timestamp.
  const datePosted = [job.publishedAt, job.datePosted, job.firstSeenAt, job.verifiedAt]
    .map(schemaDate).find(Boolean);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description: job.salary ? job.summary + ' Compensation: ' + job.salary + '.' : job.summary,
    ...(datePosted ? { datePosted } : {}),
    employmentType: EMPLOYMENT_TYPES[String(job.employmentType || '').toLowerCase()] || job.employmentType,
    hiringOrganization: org,
    url,
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    identifier: { '@type': 'PropertyValue', name: job.company, value: job.id },
    directApply: true,
  };

  if (String(job.workMode || '').trim().toLowerCase() === 'remote') {
    ld.jobLocationType = 'TELECOMMUTE';
  } else if (job.location) {
    // The dataset has free-text locations, which can name multiple places.
    // Preserve that actual text rather than inventing a country or street.
    ld.jobLocation = { '@type': 'Place', address: job.location };
  }

  const baseSalary = parseBaseSalary(job.salary);
  if (baseSalary) ld.baseSalary = baseSalary;

  const valid = [job.closedAt, job.validThrough, job.expiresAt, job.closeDate]
    .map(schemaDate).filter(Boolean).sort()[0];
  if (valid) ld.validThrough = valid;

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
