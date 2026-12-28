import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

// /post listing-type selector: native radio semantics kept, compact card
// layout with a normal 18px radio — the shared .post-field input sizing
// (width 100% / min-height 44px) must not stretch the tier radios.
describe('/post listing-type selector', () => {
  const raw = readFileSync('out/post.html', 'utf-8');
  const flat = raw.replace(/\s+/g, '');

  it('keeps two native tier radios with Standard preselected and Featured priced', () => {
    expect((raw.match(/type="radio" name="tier"/g) || []).length).toBe(2);
    expect(flat).toContain('name="tier"checked=""value="free"');
    expect(flat).toContain('value="featured"');
    expect(raw).toContain('Standard — free.');
    expect(raw).toContain('Featured —');
    expect(raw).toContain('$49 · 30 days');
  });

  it('sizes the radio normally instead of inheriting the field sizing', () => {
    expect(flat).toContain('.tier-choiceinput{width:18px;height:18px;max-width:18px;min-height:0;padding:0;');
    expect(flat).toContain('accent-color:var(--live');
  });

  it('lays the two choices out compactly: side-by-side desktop, stacked mobile', () => {
    expect(flat).toContain('.tier-choice{display:grid;gap:10px;}');
    expect(flat).toContain('@media(min-width:660px){.tier-choice{grid-template-columns:1fr1fr;}}');
    expect(flat).toContain('align-items:flex-start');
  });

  it('marks selection and keyboard focus with the green accent tokens', () => {
    expect(flat).toContain('.tier-choicelabel:has(input:checked){border-color:var(--live');
    expect(flat).toContain('background:var(--live-soft');
    expect(flat).toContain('.tier-choicelabel:has(input:focus-visible){outline:2pxsolidvar(--live');
  });

  it('keeps the description line and the form script untouched', () => {
    expect(flat).toContain('.tier-note{display:block;color:var(--muted');
    expect(raw).toContain('Reviewed and listed on the board like every role here.');
    expect(raw).toContain('Pinned to the top of the board with the Featured badge for 30 days.');
    expect(raw).toContain('/post-form.js');
  });
});
