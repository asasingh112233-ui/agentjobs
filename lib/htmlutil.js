export function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function atsLabel(applyUrl, company) {
  try {
    const host = new URL(applyUrl).host;
    for (const [key, name] of Object.entries({ 'ashbyhq.com': 'Ashby', 'greenhouse.io': 'Greenhouse', 'cline.bot': 'Greenhouse' })) {
      if (host === key || host.endsWith('.' + key)) return name;
    }
  } catch (e) {}
  return company;
}

// M-1 hardening: only http(s) absolute URLs leave the site. Rejects
// javascript:, data:, vbscript:, and protocol-relative ('//host') URLs.
export function safeUrl(u) {
  const raw = String(u || '').trim();
  if (!/^https?:\/\//i.test(raw)) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password) return '';
    return parsed.href;
  } catch {
    return '';
  }
}

// M-1 hardening: listing ids are slugs; anything else never reaches an href.
export function safeId(id) {
  const raw = String(id || '');
  return /^[a-z0-9-]+$/.test(raw) ? raw : '';
}
