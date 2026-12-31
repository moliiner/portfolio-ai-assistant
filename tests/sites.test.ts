import { describe, expect, it } from 'vitest';
import type { SiteConfigInput } from '../src/server/site-schema.js';
import { getSite, parseSites, SiteConfigError } from '../src/server/sites.js';
import { SITES } from '../src/server/sites.config.js';

const valid: SiteConfigInput = {
  ownerName: 'Test',
  content: { url: 'https://example.com/content.json' },
  allowedOrigins: ['https://example.com'],
  suggestedQuestions: { en: ['Q?'], es: ['¿P?'], ko: ['질문?'], ja: ['質問?'] },
  primaryColor: '#123abc',
  contact: { email: 'test@example.com' },
};

describe('sites.config.ts', () => {
  it('every registered site is valid', () => {
    expect(() => parseSites(SITES)).not.toThrow();
  });

  it('getSite finds registered sites and ignores unknown ones', () => {
    expect(getSite('demo')?.ownerName).toBe('Alex Rivera');
    expect(getSite('does-not-exist')).toBeUndefined();
  });
});

describe('parseSites', () => {
  it('attaches the id to each site', () => {
    expect(parseSites({ 'my-site': valid }).get('my-site')?.id).toBe('my-site');
  });

  it.each([
    ['origin with path', { allowedOrigins: ['https://example.com/'] }, 'allowedOrigins'],
    ['wildcard origin', { allowedOrigins: ['*'] }, 'allowedOrigins'],
    ['plain-http content', { content: { url: 'http://example.com/c.json' } }, 'content'],
    ['bad color', { primaryColor: 'blue' }, 'primaryColor'],
    ['missing language', { suggestedQuestions: { en: ['Q?'], es: ['P?'] } }, 'suggestedQuestions'],
    [
      'too many questions',
      { suggestedQuestions: { en: ['1', '2', '3', '4'], es: ['1'], ko: ['1'], ja: ['1'] } },
      'suggestedQuestions',
    ],
    ['no contact', { contact: {} }, 'contact'],
  ])('rejects %s', (_name, override, field) => {
    expect(() => parseSites({ bad: { ...valid, ...override } as SiteConfigInput })).toThrow(
      new RegExp(`"bad"\\.${field}`),
    );
  });

  it('allows plain-http content on localhost', () => {
    expect(() =>
      parseSites({ local: { ...valid, content: { url: 'http://localhost:3000/c.json' } } }),
    ).not.toThrow();
  });

  it('rejects ids that are not URL-safe', () => {
    expect(() => parseSites({ 'My Site': valid })).toThrow(SiteConfigError);
  });

  it('reports every problem at once', () => {
    const run = () =>
      parseSites({ a: { ...valid, primaryColor: 'x' }, b: { ...valid, contact: {} } });
    expect(run).toThrow(/"a"\.primaryColor[\s\S]*"b"\.contact/);
  });
});
