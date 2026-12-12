import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import example from '../examples/content.example.json' with { type: 'json' };
import {
  toPortfolioJsonSchema,
  validatePortfolioContent,
  type PortfolioContentInput,
} from '../src/shared/content-schema.js';

const minimal: PortfolioContentInput = {
  schemaVersion: 1,
  profile: { name: 'Test Person', headline: 'Developer', summary: 'Builds things.' },
  contact: { email: 'test@example.com' },
};

describe('validatePortfolioContent', () => {
  it('accepts the bundled example content', () => {
    const result = validatePortfolioContent(example);
    expect(result).toMatchObject({ success: true });
  });

  it('accepts minimal content and fills optional sections with empty arrays', () => {
    const result = validatePortfolioContent(minimal);
    expect(result.success).toBe(true);
    if (!result.success) return;
    expect(result.data.projects).toEqual([]);
    expect(result.data.faqs).toEqual([]);
    expect(result.data.contact.other).toEqual([]);
  });

  it('trims strings', () => {
    const result = validatePortfolioContent({
      ...minimal,
      profile: { ...minimal.profile, name: '  Test Person  ' },
    });
    expect(result.success && result.data.profile.name).toBe('Test Person');
  });

  it('rejects content without a profile and reports the path', () => {
    const { profile: _profile, ...withoutProfile } = minimal;
    const result = validatePortfolioContent(withoutProfile);
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.some((issue) => issue.startsWith('profile'))).toBe(true);
  });

  it('rejects ambiguous dates', () => {
    const result = validatePortfolioContent({
      ...minimal,
      experience: [{ role: 'Dev', company: 'Acme', start: 'March 2024' }],
    });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues[0]).toMatch(/^experience\.0\.start: Use "YYYY" or "YYYY-MM"/);
  });

  it.each(['javascript:alert(1)', 'ftp://example.com/file', 'not a url'])(
    'rejects non-http(s) project link %s',
    (url) => {
      const result = validatePortfolioContent({
        ...minimal,
        projects: [{ name: 'P', description: 'D', links: [{ label: 'L', url }] }],
      });
      expect(result.success).toBe(false);
    },
  );

  it('requires at least one contact channel', () => {
    const result = validatePortfolioContent({ ...minimal, contact: {} });
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.issues.join()).toContain('at least one contact channel');
  });

  it('rejects unknown schema versions', () => {
    expect(validatePortfolioContent({ ...minimal, schemaVersion: 2 }).success).toBe(false);
  });

  it('rejects over-long fields that would bloat the prompt', () => {
    const result = validatePortfolioContent({
      ...minimal,
      profile: { ...minimal.profile, summary: 'x'.repeat(2001) },
    });
    expect(result.success).toBe(false);
  });
});

describe('JSON Schema', () => {
  it('matches the committed schema file (run `npm run schema` if this fails)', () => {
    const committed = JSON.parse(
      readFileSync(new URL('../schema/portfolio-content.schema.json', import.meta.url), 'utf8'),
    ) as unknown;
    expect(committed).toEqual(toPortfolioJsonSchema());
  });

  it('marks the required top-level sections', () => {
    expect(toPortfolioJsonSchema().required).toEqual(['schemaVersion', 'profile', 'contact']);
  });
});
