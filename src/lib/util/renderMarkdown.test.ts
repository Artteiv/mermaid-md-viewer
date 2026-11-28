import { describe, expect, it } from 'vitest';
import { renderMarkdown } from './renderMarkdown';

describe('renderMarkdown', () => {
  it('passes mermaid block code (case-insensitive lang) to the mermaidBlock callback', () => {
    const seen: { code: string; index: number }[] = [];
    const html = renderMarkdown('```Mermaid\nflowchart TD\n  A-->B\n```\n', (code, index) => {
      seen.push({ code, index });
      return `<button data-block="${index}">Show</button>`;
    });
    expect(seen).toEqual([{ code: 'flowchart TD\n  A-->B', index: 0 }]);
    expect(html).toContain('data-block="0"');
  });

  it('opens external http(s) links in a new tab with rel="noopener noreferrer"', () => {
    const html = renderMarkdown('[Docs](https://example.com) and [Local](#s1)');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toMatch(/href="#s1"[^>]*target="_blank"/);
  });

  it('escapes link titles safely and handles raw HTML anchors without allowing arbitrary target', () => {
    const html = renderMarkdown(
      '[a](https://example.com "x\\" style=\\"position:fixed\\"") <a href="#local" target="_blank">local</a>'
    );
    expect(html).not.toContain('style="position:fixed"');
    expect(html).not.toMatch(/href="#local"[^>]*target="_blank"/);
  });
});
