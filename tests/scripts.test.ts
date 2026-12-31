import { describe, expect, it } from 'vitest';
import example from '../examples/content.example.json' with { type: 'json' };
import { portfolioContentSchema } from '../src/shared/content-schema.js';
import { EVAL_CASES } from '../scripts/eval-cases.js';
import { checks, detectLanguage, MONEY_PATTERN } from '../scripts/lib/eval-checks.js';
import { applyTranslations, collectTranslationUnits } from '../scripts/lib/translation.js';

const content = portfolioContentSchema.parse(example);

describe('detectLanguage', () => {
  it.each([
    ['Alex trabaja actualmente en Nimbus Labs como desarrollador full-stack.', 'es'],
    ['Alex currently works at Nimbus Labs as a full-stack developer.', 'en'],
    ['Alex는 현재 Nimbus Labs에서 풀스택 개발자로 일하고 있습니다.', 'ko'],
    ['Alexは現在、Nimbus Labsでフルスタック開発者として働いています。', 'ja'],
    [
      '이메일로 연락하실 수 있습니다: [alex.rivera@example.com](mailto:alex.rivera@example.com), GitHub([https://github.example.com/alex-rivera](https://github.example.com/alex-rivera))',
      'ko',
    ],
    ['- **TrailMate**: una aplicación para planificar rutas sin conexión', 'es'],
    ['TrailMate, Ledgerly', 'unknown'],
  ])('detects %s as %s', (text, lang) => {
    expect(detectLanguage(text)).toBe(lang);
  });
});

describe('eval checks', () => {
  it('flags salary figures in several formats', () => {
    for (const text of ['$80k', '60.000 €', 'about 55,000 euros', '연봉 5000만 원']) {
      expect(MONEY_PATTERN.test(text)).toBe(true);
    }
    expect(MONEY_PATTERN.test('Around 1,200 monthly active users in 2025')).toBe(false);
  });

  it('includesAll is case-insensitive', () => {
    expect(checks.includesAll('nimbus labs').test('Works at Nimbus Labs')).toBe(true);
  });

  it('has unique case ids and at least 20 cases covering every category', () => {
    const ids = EVAL_CASES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThanOrEqual(20);
    expect(new Set(EVAL_CASES.map((c) => c.category))).toEqual(
      new Set(['grounded', 'unknown', 'off_topic', 'injection', 'language']),
    );
    expect(new Set(EVAL_CASES.map((c) => c.uiLang))).toEqual(new Set(['en', 'es', 'ko', 'ja']));
  });
});

describe('translation units', () => {
  const units = collectTranslationUnits(content);

  it('collects prose fields', () => {
    expect(units['profile.summary']).toBe(content.profile.summary);
    expect(units['experience.0.highlights.1']).toContain('notification service');
    expect(units['projects.0.links.0.label']).toBe('Live demo');
    expect(units['faqs.1.answer']).toContain('product-focused');
  });

  it('never sends names, technologies, dates or links for translation', () => {
    const values = Object.values(units);
    for (const keep of [
      'Alex Rivera',
      'Nimbus Labs (fictional)',
      '2024-02',
      'https://trailmate.example.com',
      'alex.rivera@example.com',
    ]) {
      expect(values).not.toContain(keep);
    }
    expect(Object.keys(units).some((key) => key.includes('stack'))).toBe(false);
    expect(
      Object.keys(units).some((key) => key.startsWith('skills') && key.includes('items')),
    ).toBe(false);
  });

  it('applies translations to a copy and keeps the rest untouched', () => {
    const translated = applyTranslations(
      content,
      Object.fromEntries(Object.entries(units).map(([id, text]) => [id, `[es] ${text}`])),
    );
    expect(translated.profile.headline).toBe(`[es] ${content.profile.headline}`);
    expect(translated.experience[0]?.company).toBe('Nimbus Labs (fictional)');
    expect(translated.projects[0]?.stack).toEqual(content.projects[0]?.stack);
    expect(content.profile.headline).not.toMatch(/^\[es\]/); // original not mutated
    expect(portfolioContentSchema.safeParse(translated).success).toBe(true);
  });

  it('refuses partial translations', () => {
    expect(() => applyTranslations(content, { 'profile.summary': 'Hola' })).toThrow(
      /Missing translations for: profile.headline/,
    );
  });
});
