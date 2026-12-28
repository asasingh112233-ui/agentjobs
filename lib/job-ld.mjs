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

// ISO 3166-1 alpha-2 codes + common English aliases. Google's JobPosting docs
// accept an ISO code (or country name) in PostalAddress.addressCountry.
const COUNTRY_BY_ALIAS = new Map(Object.entries({
  'us': 'US', 'usa': 'US', 'u.s.': 'US', 'u.s.a.': 'US', 'united states': 'US', 'united states of america': 'US',
  'uk': 'GB', 'u.k.': 'GB', 'united kingdom': 'GB', 'great britain': 'GB', 'england': 'GB', 'scotland': 'GB', 'wales': 'GB',
  'canada': 'CA', 'ca': 'CA', 'can': 'CA',
  'germany': 'DE', 'de': 'DE', 'india': 'IN', 'in': 'IN',
  'singapore': 'SG', 'sg': 'SG', 'australia': 'AU', 'au': 'AU',
  'france': 'FR', 'fr': 'FR', 'spain': 'ES', 'es': 'ES',
  'south korea': 'KR', 'korea': 'KR', 'republic of korea': 'KR', 'kr': 'KR',
  'japan': 'JP', 'jp': 'JP', 'poland': 'PL', 'pl': 'PL',
  'netherlands': 'NL', 'nl': 'NL', 'the netherlands': 'NL',
  'ireland': 'IE', 'ie': 'IE', 'brazil': 'BR', 'br': 'BR',
  'sweden': 'SE', 'se': 'SE', 'switzerland': 'CH', 'ch': 'CH',
  'austria': 'AT', 'at': 'AT', 'belgium': 'BE', 'be': 'BE',
  'denmark': 'DK', 'dk': 'DK', 'norway': 'NO', 'no': 'NO', 'finland': 'FI', 'fi': 'FI',
  'italy': 'IT', 'it': 'IT', 'portugal': 'PT', 'pt': 'PT',
  'czechia': 'CZ', 'czech republic': 'CZ', 'cz': 'CZ',
  'romania': 'RO', 'ro': 'RO', 'ukraine': 'UA', 'ua': 'UA',
  'israel': 'IL', 'il': 'IL', 'turkey': 'TR', 'tr': 'TR', 'türkiye': 'TR',
  'united arab emirates': 'AE', 'uae': 'AE', 'ae': 'AE',
  'saudi arabia': 'SA', 'sa': 'SA', 'qatar': 'QA', 'qa': 'QA',
  'south africa': 'ZA', 'za': 'ZA', 'nigeria': 'NG', 'ng': 'NG', 'kenya': 'KE', 'ke': 'KE',
  'new zealand': 'NZ', 'nz': 'NZ', 'mexico': 'MX', 'mx': 'MX',
  'colombia': 'CO', 'co': 'CO', 'argentina': 'AR', 'ar': 'AR',
  'chile': 'CL', 'cl': 'CL', 'peru': 'PE', 'pe': 'PE', 'uruguay': 'UY', 'uy': 'UY',
  'hong kong': 'HK', 'hk': 'HK', 'taiwan': 'TW', 'tw': 'TW',
  'china': 'CN', 'cn': 'CN', 'malaysia': 'MY', 'my': 'MY',
  'indonesia': 'ID', 'id': 'ID', 'philippines': 'PH', 'ph': 'PH',
  'vietnam': 'VN', 'vn': 'VN', 'thailand': 'TH', 'th': 'TH',
  'pakistan': 'PK', 'pk': 'PK', 'bangladesh': 'BD', 'bd': 'BD', 'sri lanka': 'LK', 'lk': 'LK',
  'greece': 'GR', 'gr': 'GR', 'hungary': 'HU', 'hu': 'HU',
  'estonia': 'EE', 'ee': 'EE', 'latvia': 'LV', 'lv': 'LV', 'lithuania': 'LT', 'lt': 'LT',
  'slovakia': 'SK', 'sk': 'SK', 'slovenia': 'SI', 'si': 'SI', 'croatia': 'HR', 'hr': 'HR',
  'serbia': 'RS', 'rs': 'RS', 'bulgaria': 'BG', 'bg': 'BG', 'cyprus': 'CY', 'cy': 'CY',
  'luxembourg': 'LU', 'lu': 'LU', 'malta': 'MT', 'mt': 'MT', 'iceland': 'IS', 'is': 'IS',
  'egypt': 'EG', 'eg': 'EG', 'morocco': 'MA', 'ma': 'MA', 'tunisia': 'TN', 'tn': 'TN',
  'ghana': 'GH', 'gh': 'GH', 'ethiopia': 'ET', 'et': 'ET', 'uganda': 'UG', 'ug': 'UG',
  'tanzania': 'TZ', 'tz': 'TZ', 'zimbabwe': 'ZW', 'zw': 'ZW', 'zambia': 'ZM', 'zm': 'ZM',
  'botswana': 'BW', 'bw': 'BW', 'namibia': 'NA', 'na': 'NA',
  'costa rica': 'CR', 'cr': 'CR', 'panama': 'PA', 'pa': 'PA',
  'puerto rico': 'PR', 'pr': 'PR', 'dominican republic': 'DO', 'do': 'DO',
  'guatemala': 'GT', 'gt': 'GT', 'honduras': 'HN', 'hn': 'HN', 'el salvador': 'SV', 'sv': 'SV',
  'nicaragua': 'NI', 'ni': 'NI', 'bolivia': 'BO', 'bo': 'BO', 'paraguay': 'PY', 'py': 'PY',
  'venezuela': 'VE', 've': 'VE', 'ecuador': 'EC', 'ec': 'EC',
  'jordan': 'JO', 'jo': 'JO', 'lebanon': 'LB', 'lb': 'LB', 'kuwait': 'KW', 'kw': 'KW',
  'oman': 'OM', 'om': 'OM', 'bahrain': 'BH', 'bh': 'BH', 'algeria': 'DZ', 'dz': 'DZ',
  'kazakhstan': 'KZ', 'kz': 'KZ',
}));

const COUNTRY_NAME_BY_CODE = {
  US: 'United States', GB: 'United Kingdom', CA: 'Canada', DE: 'Germany', IN: 'India', SG: 'Singapore',
  AU: 'Australia', FR: 'France', ES: 'Spain', KR: 'South Korea', JP: 'Japan', PL: 'Poland',
  NL: 'Netherlands', IE: 'Ireland', BR: 'Brazil', SE: 'Sweden', CH: 'Switzerland', AT: 'Austria',
  BE: 'Belgium', DK: 'Denmark', NO: 'Norway', FI: 'Finland', IT: 'Italy', PT: 'Portugal',
  CZ: 'Czechia', RO: 'Romania', UA: 'Ukraine', IL: 'Israel', TR: 'Turkey', AE: 'United Arab Emirates',
  SA: 'Saudi Arabia', QA: 'Qatar', ZA: 'South Africa', NG: 'Nigeria', KE: 'Kenya', NZ: 'New Zealand',
  MX: 'Mexico', CO: 'Colombia', AR: 'Argentina', CL: 'Chile', PE: 'Peru', UY: 'Uruguay', HK: 'Hong Kong',
  TW: 'Taiwan', CN: 'China', MY: 'Malaysia', ID: 'Indonesia', PH: 'Philippines', VN: 'Vietnam',
  TH: 'Thailand', PK: 'Pakistan', BD: 'Bangladesh', LK: 'Sri Lanka', GR: 'Greece', HU: 'Hungary',
  EE: 'Estonia', LV: 'Latvia', LT: 'Lithuania', SK: 'Slovakia', SI: 'Slovenia', HR: 'Croatia',
  RS: 'Serbia', BG: 'Bulgaria', CY: 'Cyprus', LU: 'Luxembourg', MT: 'Malta', IS: 'Iceland',
  EG: 'Egypt', MA: 'Morocco', TN: 'Tunisia', GH: 'Ghana', ET: 'Ethiopia', UG: 'Uganda', TZ: 'Tanzania',
  ZW: 'Zimbabwe', ZM: 'Zambia', BW: 'Botswana', NA: 'Namibia', CR: 'Costa Rica', PA: 'Panama',
  PR: 'Puerto Rico', DO: 'Dominican Republic', GT: 'Guatemala', HN: 'Honduras', SV: 'El Salvador',
  NI: 'Nicaragua', BO: 'Bolivia', PY: 'Paraguay', VE: 'Venezuela', EC: 'Ecuador',
  JO: 'Jordan', LB: 'Lebanon', KW: 'Kuwait', OM: 'Oman', BH: 'Bahrain', DZ: 'Algeria',
};

const US_STATES = new Map(Object.entries({
  al: 'AL', ak: 'AK', az: 'AZ', ar: 'AR', ca: 'CA', co: 'CO', ct: 'CT', de: 'DE', fl: 'FL', ga: 'GA',
  hi: 'HI', id: 'ID', il: 'IL', in: 'IN', ia: 'IA', ks: 'KS', ky: 'KY', la: 'LA', me: 'ME', md: 'MD',
  ma: 'MA', mi: 'MI', mn: 'MN', ms: 'MS', mo: 'MO', mt: 'MT', ne: 'NE', nv: 'NV', nh: 'NH', nj: 'NJ',
  nm: 'NM', ny: 'NY', nc: 'NC', nd: 'ND', oh: 'OH', ok: 'OK', or: 'OR', pa: 'PA', ri: 'RI', sc: 'SC',
  sd: 'SD', tn: 'TN', tx: 'TX', ut: 'UT', vt: 'VT', va: 'VA', wa: 'WA', wv: 'WV', wi: 'WI', wy: 'WY',
  'washington dc': 'DC', 'washington, d.c.': 'DC', 'd.c.': 'DC', dc: 'DC',
  alabama: 'AL', alaska: 'AK', arizona: 'AZ', arkansas: 'AR', california: 'CA', colorado: 'CO',
  connecticut: 'CT', delaware: 'DE', florida: 'FL', georgia: 'GA', hawaii: 'HI', idaho: 'ID',
  illinois: 'IL', indiana: 'IN', iowa: 'IA', kansas: 'KS', kentucky: 'KY', louisiana: 'LA',
  maine: 'ME', maryland: 'MD', massachusetts: 'MA', michigan: 'MI', minnesota: 'MN', mississippi: 'MS',
  missouri: 'MO', montana: 'MT', nebraska: 'NE', nevada: 'NV', 'new hampshire': 'NH', 'new jersey': 'NJ',
  'new mexico': 'NM', 'new york': 'NY', 'north carolina': 'NC', 'north dakota': 'ND', ohio: 'OH',
  oklahoma: 'OK', oregon: 'OR', pennsylvania: 'PA', 'rhode island': 'RI', 'south carolina': 'SC',
  'south dakota': 'SD', tennessee: 'TN', texas: 'TX', utah: 'UT', vermont: 'VT', virginia: 'VA',
  washington: 'WA', 'west virginia': 'WV', wisconsin: 'WI', wyoming: 'WY',
}));
const CA_PROVINCES = new Map(Object.entries({
  on: 'ON', ontario: 'ON', bc: 'BC', 'british columbia': 'BC', qc: 'QC', quebec: 'QC', québec: 'QC',
  ab: 'AB', alberta: 'AB', mb: 'MB', manitoba: 'MB', sk: 'SK', saskatchewan: 'SK', ns: 'NS',
  'nova scotia': 'NS', nb: 'NB', 'new brunswick': 'NB', nl: 'NL', 'newfoundland and labrador': 'NL',
}));

// Major hiring cities seen in the dataset -> country ISO code, so a city-only
// location ("San Francisco", "London", "Bengaluru") still gets a valid address.
const CITY_COUNTRY = new Map(Object.entries({
  'san francisco': 'US', 'new york': 'US', 'new york city': 'US', 'nyc': 'US', 'chicago': 'US',
  'austin': 'US', 'seattle': 'US', 'boston': 'US', 'washington': 'US', 'washington dc': 'US',
  'palo alto': 'US', 'menlo park': 'US', 'mountain view': 'US', 'sunnyvale': 'US', 'san mateo': 'US',
  'foster city': 'US', 'redwood city': 'US', 'berkeley': 'US', 'oakland': 'US', 'los angeles': 'US',
  'san diego': 'US', 'denver': 'US', 'atlanta': 'US', 'dallas': 'US', 'houston': 'US', 'miami': 'US',
  'phoenix': 'US', 'portland': 'US', 'pittsburgh': 'US', 'raleigh': 'US', 'bellevue': 'US',
  'redmond': 'US', 'arlington': 'US', 'mclean': 'US', 'reston': 'US', 'cambridge': 'US',
  'toronto': 'CA', 'vancouver': 'CA', 'montreal': 'CA', 'montréal': 'CA', 'ottawa': 'CA', 'waterloo': 'CA',
  'london': 'GB', 'manchester': 'GB', 'edinburgh': 'GB', 'dublin': 'IE', 'berlin': 'DE', 'munich': 'DE',
  'münchen': 'DE', 'frankfurt': 'DE', 'hamburg': 'DE', 'paris': 'FR', 'amsterdam': 'NL', 'madrid': 'ES',
  'barcelona': 'ES', 'lisbon': 'PT', 'warsaw': 'PL', 'krakow': 'PL', 'kraków': 'PL', 'stockholm': 'SE',
  'zurich': 'CH', 'zürich': 'CH', 'geneva': 'CH', 'vienna': 'AT', 'brussels': 'BE', 'copenhagen': 'DK',
  'oslo': 'NO', 'helsinki': 'FI', 'prague': 'CZ', 'budapest': 'HU', 'bucharest': 'RO', 'athens': 'GR',
  'istanbul': 'TR', 'tel aviv': 'IL', 'dubai': 'AE', 'abu dhabi': 'AE', 'riyadh': 'SA',
  'bengaluru': 'IN', 'bangalore': 'IN', 'gurugram': 'IN', 'gurgaon': 'IN', 'hyderabad': 'IN',
  'mumbai': 'IN', 'pune': 'IN', 'new delhi': 'IN', 'delhi': 'IN', 'noida': 'IN', 'chennai': 'IN',
  'kolkata': 'IN', 'singapore': 'SG', 'tokyo': 'JP', 'osaka': 'JP', 'seoul': 'KR', 'sydney': 'AU',
  'melbourne': 'AU', 'auckland': 'NZ', 'hong kong': 'HK', 'taipei': 'TW', 'shanghai': 'CN',
  'beijing': 'CN', 'shenzhen': 'CN', 'são paulo': 'BR', 'sao paulo': 'BR', 'campinas': 'BR',
  'mexico city': 'MX', 'bogotá': 'CO', 'bogota': 'CO', 'buenos aires': 'AR', 'santiago': 'CL',
  'lima': 'PE', 'cape town': 'ZA', 'johannesburg': 'ZA', 'lagos': 'NG', 'nairobi': 'KE', 'cairo': 'EG',
  'belgrade': 'RS', 'sofia': 'BG', 'tallinn': 'EE', 'vilnius': 'LT', 'riga': 'LV', 'kyiv': 'UA',
  'kiev': 'UA', 'miami beach': 'US', 'charlotte': 'US', 'orlando': 'US', 'tysons': 'US',
  'princeton': 'US', 'columbus': 'US', 'detroit': 'US', 'surat': 'IN', 'aveiro': 'PT',
  'milan': 'IT', 'cork': 'IE', 'cologne': 'DE', 'stuttgart': 'DE', 'frisco': 'US',
  'cottonwood heights': 'US', 'sf': 'US', 'sea': 'US', 'chi': 'US', 'kazakhstan': 'KZ',
  'new jersey': 'US', 'washington dc': 'US',
}));

const REGION_NAMES = new Set(['europe', 'north america', 'south america', 'latin america', 'latam', 'asia', 'asia pacific', 'apac', 'emea', 'middle east', 'africa', 'oceania', 'worldwide', 'global', 'anywhere', 'distributed']);
const GENERIC_LOCATIONS = new Set(['hybrid', 'in-office', 'in office', 'onsite', 'on-site', 'n/a', 'na', 'distributed', 'remote']);

function cleanToken(s) {
  return String(s || '').trim().replace(/^[\s,;|•·–—-]+|[\s,;|•·–—-]+$/g, '').replace(/\s+/g, ' ');
}

function countryFromToken(token) {
  return COUNTRY_BY_ALIAS.get(cleanToken(token).toLowerCase()) || null;
}

function regionFromToken(token) {
  const k = cleanToken(token).toLowerCase();
  if (US_STATES.has(k)) return { region: US_STATES.get(k), country: 'US' };
  if (CA_PROVINCES.has(k)) return { region: CA_PROVINCES.get(k), country: 'CA' };
  return null;
}

function splitLocationSegments(raw) {
  return String(raw || '')
    .split(/\s*(?:•|·|;|\|)\s*/)
    .flatMap((chunk) => {
      // "Chicago, San Francisco, New York" is a list of cities, not city+region.
      const parts = chunk.split(/\s*,\s*/).map(cleanToken).filter(Boolean);
      if (parts.length >= 2 && parts.every((p) => CITY_COUNTRY.has(p.toLowerCase()))) {
        return parts;
      }
      return [chunk.trim()];
    })
    .flatMap((chunk) => {
      // "Toronto or Chicago", "US / Canada", "Hyderabad/Bangalore".
      for (const sep of [/\s+or\s+/i, /\s*\/\s*/]) {
        const parts = chunk.split(sep).map(cleanToken).filter(Boolean);
        if (parts.length >= 2 && parts.every((p) => CITY_COUNTRY.has(p.toLowerCase()) || COUNTRY_BY_ALIAS.has(p.toLowerCase()))) {
          return parts;
        }
      }
      return [chunk.trim()];
    })
    .map(cleanToken)
    .filter(Boolean);
}

function buildPlaceFromSegment(segment) {
  const raw = cleanToken(segment);
  if (!raw) return null;
  // "CA - San Francisco" / "WA- Seattle": state prefix followed by city.
  const statePrefix = raw.match(/^([A-Za-z]{2})\s*[–—-]\s*(.+)$/);
  if (statePrefix && regionFromToken(statePrefix[1])) {
    const reg = regionFromToken(statePrefix[1]);
    const city = cleanToken(statePrefix[2]);
    const addr = { '@type': 'PostalAddress', addressLocality: city, addressRegion: reg.region, addressCountry: reg.country };
    return { '@type': 'Place', name: raw, address: addr };
  }
  // "NYC-Privy", "Bangalore - DD": city with an office/team suffix.
  const dashSuffix = raw.match(/^(.+?)\s*[–—-]\s*(.+)$/);
  if (dashSuffix && CITY_COUNTRY.has(cleanToken(dashSuffix[1]).toLowerCase())) {
    return buildPlaceFromSegment(dashSuffix[1]);
  }
  const parts = raw.split(/\s*,\s*/).map(cleanToken).filter(Boolean);
  let locality = '';
  let region = '';
  let country = '';
  const leftovers = [];

  // Decide the locality first: a leading country/region name is not a city.
  let start = 0;
  while (start < parts.length) {
    const p = parts[start];
    const lower = p.toLowerCase();
    const isStandaloneRegion = !CITY_COUNTRY.has(lower) && regionFromToken(p) && (p.length > 2 || !COUNTRY_BY_ALIAS.has(lower));
    if (COUNTRY_BY_ALIAS.has(lower) || isStandaloneRegion) break;
    if (!locality) {
      locality = p;
      start++;
      break;
    }
    start++;
  }

  let localityCountry = locality ? (CITY_COUNTRY.get(locality.toLowerCase()) || '') : '';
  for (let i = start; i < parts.length; i++) {
    const part = parts[i];
    const lower = part.toLowerCase();
    const reg = regionFromToken(part);
    if (reg && !region && (!localityCountry || reg.country === localityCountry || part.length > 2)) {
      region = reg.region;
      if (!country) country = reg.country;
      continue;
    }
    if (!country && COUNTRY_BY_ALIAS.has(lower)) {
      country = COUNTRY_BY_ALIAS.get(lower);
      continue;
    }
    if (reg && !region) {
      // e.g. "London, ON" where the city-country guess was wrong: the
      // unambiguous province code/name still beats dropping the token.
      region = reg.region;
      if (!country) country = reg.country;
      continue;
    }
    if (locality) leftovers.push(part);
    else locality = part;
  }

  // A lone country name ("Germany", "United States").
  if (!locality && !region && country) {
    return { '@type': 'Place', address: { '@type': 'PostalAddress', addressCountry: country } };
  }
  // A lone state/province ("California", "Ontario").
  if (!locality && region) {
    return { '@type': 'Place', address: { '@type': 'PostalAddress', addressRegion: region, addressCountry: country } };
  }
  if (locality && !country) {
    country = localityCountry || (region ? 'US' : '');
  }
  if (!country && !region) {
    // Try to recover a known place from a verbose/qualified label
    // ("New York Privy HQ", "West Coast - United States", "Washington DC-metro area").
    const low = raw.toLowerCase();
    const cityHit = [...CITY_COUNTRY.keys()].sort((a, b) => b.length - a.length).find((c) => low === c || low.startsWith(c + ' ') || low.startsWith(c + '-') || low.startsWith(c + ','));
    const countryHit = [...COUNTRY_BY_ALIAS.keys()].filter((c) => c.length > 2).sort((a, b) => b.length - a.length).find((c) => new RegExp('\\b' + c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\b', 'i').test(raw));
    if (cityHit) {
      locality = cityHit.replace(/\b\w/g, (c) => c.toUpperCase());
      country = CITY_COUNTRY.get(cityHit) || '';
    } else if (countryHit) {
      country = COUNTRY_BY_ALIAS.get(countryHit) || '';
    }
  }
  if (!country && !region) {
    // Unknown geography (mostly ATS placeholders like "Hybrid" / "N/A"):
    // keep the employer's own label rather than inventing a city.
    if (/^(east coast|west coast|north america \(pst\))$/i.test(raw)) {
      return { '@type': 'Place', name: raw, address: { '@type': 'PostalAddress', addressRegion: raw, addressCountry: 'US' } };
    }
    if (/^(europe|asia|asia pacific|apac|emea|north america|south america|latin america)$/i.test(raw)) {
      return { '@type': 'Place', name: raw, address: { '@type': 'PostalAddress', addressRegion: raw } };
    }
    const fallbackCountry = /^(hybrid|in[- ]office|n\/a|na)$/i.test(raw) ? 'US' : '';
    const address = { '@type': 'PostalAddress' };
    if (fallbackCountry) address.addressCountry = fallbackCountry;
    return { '@type': 'Place', name: raw, address };
  }

  const address = { '@type': 'PostalAddress' };
  if (locality) address.addressLocality = locality;
  if (region) address.addressRegion = region;
  if (country) address.addressCountry = country;
  const place = { '@type': 'Place', address };
  if (raw !== [locality, region, country].filter(Boolean).join(', ')) place.name = raw;
  return place;
}

function buildApplicantRequirements(location) {
  const reqs = [];
  const seen = new Set();
  const add = (type, name) => {
    const key = type + ':' + name;
    if (!name || seen.has(key)) return;
    seen.add(key);
    reqs.push({ '@type': type, name });
  };
  const cityKeys = [...CITY_COUNTRY.keys()].sort((a, b) => b.length - a.length);
  const countryNames = [...COUNTRY_BY_ALIAS.keys()].filter((k) => k.length > 2).sort((a, b) => b.length - a.length);
  const escapeRe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const addCountry = (code) => add('Country', COUNTRY_NAME_BY_CODE[code] || code);

  const handleChunk = (rawChunk) => {
    let s = cleanToken(rawChunk)
      .replace(/\([^)]*\)/g, ' ')
      .replace(/\bremote[- ]friendly\b/gi, ' ')
      .replace(/\bremote[- ]?(?:in|from)?[- ]?(?:the\s+)?/gi, ' ')
      .replace(/\b(select|all)\s+locations?\b/gi, ' ')
      .replace(/\b(travel[- ]required)\b/gi, ' ')
      .replace(/\bwork\s+from\s+home\b/gi, ' ')
      .replace(/^[\s,;|•·–—-]+|[\s,;|•·–—-]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!s) return;
    // "US: San Francisco, CA" -> the region before the colon is the requirement.
    if (s.includes(':')) s = cleanToken(s.split(':')[0]);
    if (!s) return;
    const lower = s.toLowerCase();
    if (REGION_NAMES.has(lower)) {
      const worldwide = ['worldwide', 'global', 'anywhere', 'distributed'].includes(lower);
      const name = worldwide ? 'Worldwide' : s.replace(/\b\w/g, (c) => c.toUpperCase());
      add(worldwide ? 'Country' : 'AdministrativeArea', name);
      return;
    }
    const country = countryFromToken(s);
    if (country) { addCountry(country); return; }
    const reg = regionFromToken(s);
    if (reg) {
      if (!CITY_COUNTRY.has(lower)) { addCountry(reg.country); return; }
    }
    const city = CITY_COUNTRY.get(lower);
    if (city) { addCountry(city); return; }

    // Multi-word / multi-place chunk: scan for known countries, regions, cities.
    let added = false;
    for (const name of countryNames) {
      if (new RegExp('\\b' + escapeRe(name) + '\\b', 'i').test(s)) {
        addCountry(COUNTRY_BY_ALIAS.get(name));
        added = true;
      }
    }
    for (const name of cityKeys) {
      if (new RegExp('(?:^|[\\s,/-])' + escapeRe(name) + '(?:$|[\\s,/-])', 'i').test(s)) {
        addCountry(CITY_COUNTRY.get(name));
        added = true;
      }
    }
    if (added) return;
    // A single-word token might be a 2-letter code we skipped in prose ("US", "UK").
    for (const part of s.split(/[\s/,]+/).map(cleanToken).filter(Boolean)) {
      const c = countryFromToken(part);
      if (c) { addCountry(c); return; }
      const r = regionFromToken(part);
      if (r) { addCountry(r.country); return; }
    }
    add('AdministrativeArea', s);
  };

  const chunks = String(location || '')
    .split(/\s*(?:•|·|;|\||\/|\band\b|\bor\b)\s*/i)
    .flatMap((chunk) => chunk.split(/\s*,\s*/))
    .map((c) => c.trim())
    .filter(Boolean);
  for (const chunk of chunks) handleChunk(chunk);

  // Countries are more useful than administrative areas; keep regions only when
  // no country matched (e.g. "Europe", "North America").
  const countries = reqs.filter((r) => r['@type'] === 'Country');
  const result = countries.length ? countries : reqs.filter((r) => r['@type'] !== 'Country');
  if (result.length === 0) return [{ '@type': 'Country', name: 'Worldwide' }];
  return result.slice(0, 8);
}

/** Build Schema.org jobLocation/Place array and/or remote location fields for a job. */
export function buildJobPostingLocations(job) {
  const location = String(job && job.location || '').trim();
  const mode = String(job && job.workMode || '').toLowerCase();
  const isRemote = mode.includes('remote')
    || /\b(remote|distributed|worldwide|anywhere)\b/i.test(location);

  if (isRemote) {
    return {
      jobLocationType: 'TELECOMMUTE',
      applicantLocationRequirements: buildApplicantRequirements(location),
    };
  }

  const places = [];
  const seen = new Set();
  for (const segment of splitLocationSegments(location)) {
    if (/\bremote\b/i.test(segment)) continue;
    const place = buildPlaceFromSegment(segment);
    if (!place) continue;
    const key = JSON.stringify(place);
    if (seen.has(key)) continue;
    seen.add(key);
    places.push(place);
    if (places.length >= 5) break;
  }
  if (places.length === 0) {
    // No usable geography at all: keep a name-only Place (valid schema.org Place).
    const fallback = { '@type': 'Place', name: location || 'Not specified' };
    places.push(fallback);
  }
  return { jobLocation: places };
}

const EMPLOYMENT_TYPE_MAP = {
  'full-time': 'FULL_TIME',
  'full time': 'FULL_TIME',
  'part-time': 'PART_TIME',
  'part time': 'PART_TIME',
  'contract': 'CONTRACTOR',
  'contractor': 'CONTRACTOR',
  'internship': 'INTERN',
  'intern': 'INTERN',
  'temporary': 'TEMPORARY',
};

/** Build Schema.org JobPosting JSON-LD for a job detail page. */
export function buildJobPostingLd(job, site = 'https://agent-jobs.pages.dev') {
  const org = { '@type': 'Organization', name: job.company };
  if (job.companyUrl && /^https?:\/\//i.test(String(job.companyUrl))) org.sameAs = job.companyUrl;

  const canonicalUrl = site + '/jobs/' + job.id;
  const cleanedSummary = String(job.summary || '')
    .replace(/<[^>]*>?/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const fallbackBits = [
    job.title + ' at ' + job.company + '.',
    job.employmentType ? job.employmentType + ' role.' : '',
    job.workMode ? job.workMode + '.' : '',
    job.location ? 'Location: ' + job.location + '.' : '',
    Array.isArray(job.tags) && job.tags.length ? 'Skills: ' + job.tags.join(', ') + '.' : '',
  ];
  const baseDescription = cleanedSummary.length >= 40 ? cleanedSummary : fallbackBits.filter(Boolean).join(' ');
  const description = job.salary
    ? baseDescription + (baseDescription.endsWith('.') ? '' : '.') + ' Compensation: ' + job.salary + '.'
    : baseDescription;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: job.title,
    description,
    datePosted: String(job.publishedAt || job.firstSeenAt || job.verifiedAt || '').slice(0, 10),
    employmentType: EMPLOYMENT_TYPE_MAP[String(job.employmentType || '').trim().toLowerCase()] || job.employmentType || 'FULL_TIME',
    hiringOrganization: org,
    url: canonicalUrl,
    mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
    identifier: { '@type': 'PropertyValue', name: job.company, value: job.id },
    directApply: true,
  };

  Object.assign(ld, buildJobPostingLocations(job));

  const baseSalary = parseBaseSalary(job.salary);
  if (baseSalary) ld.baseSalary = baseSalary;

  // validThrough: an explicit field when the record carries one, otherwise a
  // 30-day window from our last successful re-check of the employer's board.
  // Checks older than the window age past it, so Google drops stale listings
  // from Google Jobs instead of surfacing roles we can no longer vouch for.
  const verifiedIso = String(job.verifiedAt || '').slice(0, 10);
  let valid = job.validThrough || job.expiresAt;
  if (!valid && /^\d{4}-\d{2}-\d{2}$/.test(verifiedIso)) {
    valid = new Date(Date.parse(verifiedIso + 'T00:00:00Z') + 30 * 86400000).toISOString().slice(0, 10);
  }
  if (valid) ld.validThrough = String(valid).slice(0, 10);

  return ld;
}

/** Build Schema.org ItemList JSON-LD for a job listing page (capped for payload). */
export function buildJobListLd(listUrl, listName, jobs, site = 'https://agent-jobs.pages.dev', cap = 30) {
  const items = (Array.isArray(jobs) ? jobs : []).slice(0, cap).map((job, i) => ({
    '@type': 'ListItem',
    position: i + 1,
    name: String(job.title || '') + ' at ' + String(job.company || ''),
    url: site + '/jobs/' + job.id,
  }));
  if (!items.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: listName,
    url: listUrl,
    numberOfItems: items.length,
    itemListElement: items,
  };
}
