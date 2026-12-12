/**
 * Minimal, safe Markdown → HTML for assistant answers.
 *
 * Supported: paragraphs, line breaks, **bold**, "- " / "* " / "1. " lists,
 * [text](https://…) links and bare http(s) URLs. Nothing else.
 *
 * Safety model: the input is model output, so it is treated as untrusted.
 * All text is HTML-escaped *before* any markup is added, the only tags ever
 * produced are the fixed set below, and link targets must parse as http(s)
 * URLs. Anything else (raw HTML, `javascript:` links, images…) is shown as
 * plain text.
 */

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

/** Returns the normalized URL if it is absolute http(s), otherwise `null`. */
export function safeHttpUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

function boldify(escaped: string): string {
  return escaped.replace(/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, '<strong>$1</strong>');
}

function link(href: string, labelHtml: string): string {
  return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer nofollow">${labelHtml}</a>`;
}

/**
 * Markdown links `[label](url)` or bare URLs. Trailing punctuation is not part
 * of a bare URL ("see https://x.com." → link to https://x.com).
 */
const LINK_PATTERN = /\[([^\]\n]+)\]\(([^)\s]+)\)|(https?:\/\/[^\s<>()[\]]*[^\s<>()[\].,;:!?'"])/g;

/** Renders inline markup for one line of raw text. */
export function renderInline(raw: string): string {
  let html = '';
  let last = 0;
  for (const match of raw.matchAll(LINK_PATTERN)) {
    const [whole, label, target, bare] = match;
    html += boldify(escapeHtml(raw.slice(last, match.index)));
    const href = safeHttpUrl(target ?? bare ?? '');
    if (href && label !== undefined) html += link(href, boldify(escapeHtml(label)));
    else if (href) html += link(href, escapeHtml(bare ?? href));
    else html += escapeHtml(whole); // e.g. [x](javascript:…) stays visible as text
    last = match.index + whole.length;
  }
  return html + boldify(escapeHtml(raw.slice(last)));
}

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d{1,3}[.)]\s+(.*)$/;

type Block = { kind: 'p'; lines: string[] } | { kind: 'ul' | 'ol'; items: string[] };

function toBlocks(text: string): Block[] {
  const blocks: Block[] = [];
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    const current = blocks.at(-1);
    const bullet = BULLET.exec(line);
    const numbered = bullet ? null : NUMBERED.exec(line);
    const listKind = bullet ? 'ul' : numbered ? 'ol' : null;

    if (listKind) {
      const item = (bullet ?? numbered)?.[1] ?? '';
      if (current?.kind === listKind) current.items.push(item);
      else blocks.push({ kind: listKind, items: [item] });
    } else if (line.trim() === '') {
      blocks.push({ kind: 'p', lines: [] }); // paragraph break
    } else if (current?.kind === 'p') {
      current.lines.push(line.trim());
    } else {
      blocks.push({ kind: 'p', lines: [line.trim()] });
    }
  }
  return blocks;
}

export function renderMarkdown(text: string): string {
  return toBlocks(text)
    .map((block) => {
      if (block.kind === 'p') {
        return block.lines.length ? `<p>${block.lines.map(renderInline).join('<br>')}</p>` : '';
      }
      const items = block.items.map((item) => `<li>${renderInline(item)}</li>`).join('');
      return `<${block.kind}>${items}</${block.kind}>`;
    })
    .join('');
}
