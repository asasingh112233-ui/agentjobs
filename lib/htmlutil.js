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
