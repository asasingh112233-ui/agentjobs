import { describe, it, expect } from 'vitest';
import {
  FAQ_PAGES,
  SKIPPED_AUDITED_PAGES,
  validateAllFaqPages,
  validateSingleFaqFile,
} from '../scripts/validate_faq_schema.mjs';

describe('FAQPage JSON-LD structured data', () => {
  it('each FAQ page has strictly one valid FAQPage block with verbatim Q&A copy', () => {
    for (const page of FAQ_PAGES) {
      const { errors, count } = validateSingleFaqFile(page.file, page.route);
      expect(errors, page.route).toEqual([]);
      expect(count, `${page.route} question count`).toBeGreaterThan(0);
    }
  });

  it('passes full site FAQPage audit (mirrors, skipped pages, and no unexpected blocks)', () => {
    const { rows, total, errors } = validateAllFaqPages();
    expect(errors).toEqual([]);
    expect(rows.length).toBe(FAQ_PAGES.length);
    expect(total).toBe(12);
    expect(SKIPPED_AUDITED_PAGES.length).toBeGreaterThan(0);
  });
});
