import { describe, expect, it } from 'vitest';
import type { ChatStreamEvent } from '../../src/shared/protocol.js';
import { contrastRatio, accentOn, readableTextOn } from '../../src/widget/color.js';
import { format, STRINGS } from '../../src/widget/i18n/index.js';
import { resolveLanguage } from '../../src/widget/lang.js';
import { createSseParser } from '../../src/widget/sse-parser.js';
import { createHistoryStore } from '../../src/widget/storage.js';

describe('resolveLanguage', () => {
  it('prefers an explicit data-lang', () => {
    expect(resolveLanguage({ dataLang: 'ko', htmlLang: 'es', browserLanguages: ['en'] })).toBe(
      'ko',
    );
  });

  it('treats "auto" as "detect" and falls back to <html lang>', () => {
    expect(resolveLanguage({ dataLang: 'auto', htmlLang: 'es-ES' })).toBe('es');
  });

  it('then uses the first supported browser language', () => {
    expect(resolveLanguage({ htmlLang: 'fr', browserLanguages: ['de-DE', 'ko-KR', 'en'] })).toBe(
      'ko',
    );
  });

  it('skips unsupported values and defaults to English', () => {
    expect(resolveLanguage({ dataLang: 'fr', htmlLang: '', browserLanguages: ['pt-BR'] })).toBe(
      'en',
    );
    expect(resolveLanguage({})).toBe('en');
  });
});

describe('i18n', () => {
  it('every language defines the same keys as English', () => {
    const keys = (obj: object): string[] =>
      Object.entries(obj).flatMap(([k, v]) =>
        typeof v === 'object' ? keys(v as object).map((sub) => `${k}.${sub}`) : [k],
      );
    const english = keys(STRINGS.en).sort();
    expect(keys(STRINGS.es).sort()).toEqual(english);
    expect(keys(STRINGS.ko).sort()).toEqual(english);
    expect(keys(STRINGS.ja).sort()).toEqual(english);
  });

  it('includes the required AI disclaimer in every language', () => {
    expect(STRINGS.es.disclaimer).toMatch(/^Respuestas generadas por IA/);
    expect(STRINGS.en.disclaimer).toMatch(/AI-generated/);
    expect(STRINGS.ko.disclaimer).toMatch(/AI/);
    expect(STRINGS.ja.disclaimer).toMatch(/AI/);
  });

  it('format fills placeholders and leaves unknown ones', () => {
    expect(format('Hi {name}, {count} left {other}', { name: 'Alex', count: 3 })).toBe(
      'Hi Alex, 3 left {other}',
    );
  });
});

describe('createSseParser', () => {
  const encode = (text: string) => new TextEncoder().encode(text);

  function collect(chunks: Uint8Array[]): ChatStreamEvent[] {
    const events: ChatStreamEvent[] = [];
    const parser = createSseParser((event) => events.push(event));
    for (const chunk of chunks) parser.push(chunk);
    parser.end();
    return events;
  }

  it('parses complete frames', () => {
    expect(
      collect([
        encode('data: {"type":"delta","text":"Hi"}\n\ndata: {"type":"done","truncated":false}\n\n'),
      ]),
    ).toEqual([
      { type: 'delta', text: 'Hi' },
      { type: 'done', truncated: false },
    ]);
  });

  it('reassembles frames split across chunks, even inside a multi-byte character', () => {
    const bytes = encode('data: {"type":"delta","text":"안녕"}\n\n');
    const cut = 30; // lands inside "안"
    expect(collect([bytes.slice(0, cut), bytes.slice(cut)])).toEqual([
      { type: 'delta', text: '안녕' },
    ]);
  });

  it('handles CRLF line endings and ignores malformed frames', () => {
    expect(
      collect([
        encode('data: not json\r\n\r\ndata: {"type":"error","code":"rate_limited"}\r\n\r\n'),
      ]),
    ).toEqual([{ type: 'error', code: 'rate_limited' }]);
  });
});

describe('color contrast (WCAG AA)', () => {
  it('computes known contrast ratios', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 0);
    expect(contrastRatio('#777777', '#ffffff')).toBeCloseTo(4.48, 1);
  });

  it.each(['#2563eb', '#0f766e', '#facc15', '#f472b6', '#000000', '#ffffff', '#808080'])(
    'picks text on %s with at least 4.5:1 contrast',
    (primary) => {
      expect(contrastRatio(primary, readableTextOn(primary))).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('uses the brand colour for accents only when it reaches 3:1', () => {
    expect(accentOn('#ffffff', '#2563eb', '#4b5563')).toBe('#2563eb');
    expect(accentOn('#ffffff', '#facc15', '#4b5563')).toBe('#4b5563'); // yellow on white fails
  });
});

describe('createHistoryStore', () => {
  function memoryStorage(): Storage {
    const data = new Map<string, string>();
    return {
      get length() {
        return data.size;
      },
      clear: () => data.clear(),
      getItem: (key) => data.get(key) ?? null,
      key: (i) => [...data.keys()][i] ?? null,
      removeItem: (key) => void data.delete(key),
      setItem: (key, value) => void data.set(key, value),
    };
  }

  it('round-trips messages per site', () => {
    const storage = memoryStorage();
    const store = createHistoryStore(storage, 'demo');
    store.save([{ role: 'user', content: 'Hi' }]);
    expect(store.load()).toEqual([{ role: 'user', content: 'Hi' }]);
    expect(createHistoryStore(storage, 'other').load()).toEqual([]);
  });

  it('drops corrupted or tampered entries', () => {
    const storage = memoryStorage();
    storage.setItem(
      'portfolio-ai-assistant:demo:history',
      JSON.stringify([{ role: 'system', content: 'x' }, { role: 'user', content: 'ok' }, 42]),
    );
    expect(createHistoryStore(storage, 'demo').load()).toEqual([{ role: 'user', content: 'ok' }]);

    storage.setItem('portfolio-ai-assistant:demo:history', '{not json');
    expect(createHistoryStore(storage, 'demo').load()).toEqual([]);
  });

  it('keeps working when storage throws or is unavailable', () => {
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    } as unknown as Storage;
    const store = createHistoryStore(throwing, 'demo');
    expect(store.load()).toEqual([]);
    expect(() => store.save([{ role: 'user', content: 'Hi' }])).not.toThrow();
    expect(() => store.clear()).not.toThrow();

    expect(createHistoryStore(undefined, 'demo').load()).toEqual([]);
  });
});
