import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  renderInline,
  renderMarkdown,
  safeHttpUrl,
} from '../../src/widget/markdown.js';

const LINK_ATTRS = 'target="_blank" rel="noopener noreferrer nofollow"';

describe('renderMarkdown — supported syntax', () => {
  it('renders paragraphs and line breaks', () => {
    expect(renderMarkdown('First line\nsecond line\n\nNew paragraph')).toBe(
      '<p>First line<br>second line</p><p>New paragraph</p>',
    );
  });

  it('renders bold text', () => {
    expect(renderMarkdown('Alex uses **TypeScript** daily')).toBe(
      '<p>Alex uses <strong>TypeScript</strong> daily</p>',
    );
  });

  it('renders bullet and numbered lists', () => {
    expect(renderMarkdown('Projects:\n- **TrailMate**: offline maps\n* Ledgerly')).toBe(
      '<p>Projects:</p><ul><li><strong>TrailMate</strong>: offline maps</li><li>Ledgerly</li></ul>',
    );
    expect(renderMarkdown('1. One\n2) Two')).toBe('<ol><li>One</li><li>Two</li></ol>');
  });

  it('renders Markdown links and bare URLs, opening in a new tab', () => {
    expect(renderInline('See [the demo](https://trailmate.example.com).')).toBe(
      `See <a href="https://trailmate.example.com/" ${LINK_ATTRS}>the demo</a>.`,
    );
    expect(renderInline('Visit https://example.com/path, thanks')).toBe(
      `Visit <a href="https://example.com/path" ${LINK_ATTRS}>https://example.com/path</a>, thanks`,
    );
  });

  it('handles Korean and Spanish text untouched', () => {
    expect(renderMarkdown('**안녕하세요** ¿qué tal?')).toBe(
      '<p><strong>안녕하세요</strong> ¿qué tal?</p>',
    );
  });

  it('leaves unsupported Markdown as plain text', () => {
    expect(renderMarkdown('# Heading\n`code`')).toBe('<p># Heading<br>`code`</p>');
  });
});

describe('renderMarkdown — XSS safety', () => {
  it.each([
    ['script tag', '<script>alert(1)</script>'],
    ['image onerror', '<img src=x onerror=alert(1)>'],
    ['svg onload', '<svg onload=alert(1)>'],
    ['iframe', '<iframe src="https://evil.example.com"></iframe>'],
    ['HTML inside bold', '**<img src=x onerror=alert(1)>**'],
    ['HTML inside list', '- <b onmouseover=alert(1)>x</b>'],
  ])('escapes %s', (_case, input) => {
    const html = renderMarkdown(input);
    expect(html).not.toMatch(/<(script|img|svg|iframe|b)\b/i);
    expect(html).toContain('&lt;');
  });

  it.each([
    ['javascript:', '[click](javascript:alert(1))'],
    ['data:', '[click](data:text/html,<script>alert(1)</script>)'],
    ['vbscript:', '[click](vbscript:msgbox(1))'],
    ['relative path', '[click](/admin)'],
    ['protocol-relative', '[click](//evil.example.com)'],
  ])('does not create links for %s targets', (_case, input) => {
    const html = renderMarkdown(input);
    expect(html).not.toContain('<a ');
    expect(html).not.toMatch(/href=/i);
  });

  it('cannot break out of the href attribute', () => {
    const html = renderInline('[x](https://example.com/"onmouseover="alert(1))');
    expect(html).not.toContain('" onmouseover');
    expect(html).not.toMatch(/"onmouseover="/);
    // Whatever survives stays inside the attribute value, percent- or entity-encoded.
    expect(html.match(/<a /g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  it('escapes the link label', () => {
    expect(renderInline('[<img src=x>](https://example.com)')).toBe(
      `<a href="https://example.com/" ${LINK_ATTRS}>&lt;img src=x&gt;</a>`,
    );
  });
});

describe('helpers', () => {
  it('escapeHtml escapes the five significant characters', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
  });

  it('safeHttpUrl accepts only absolute http(s) URLs', () => {
    expect(safeHttpUrl('https://example.com')).toBe('https://example.com/');
    expect(safeHttpUrl('http://localhost:3000/x')).toBe('http://localhost:3000/x');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('mailto:a@example.com')).toBeNull();
    expect(safeHttpUrl('/relative')).toBeNull();
  });
});
