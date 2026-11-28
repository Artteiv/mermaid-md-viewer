import { describe, expect, it } from 'vitest';
import { extractMermaidBlocks } from './markdownBlocks';

describe('extractMermaidBlocks', () => {
  it('returns every mermaid block with its code and opening line', () => {
    const markdown = [
      '# Title',
      '',
      '```mermaid',
      'flowchart TD',
      '  A --> B',
      '```',
      '',
      'text',
      '',
      '```mermaid',
      'sequenceDiagram',
      '  A->>B: hi',
      '```'
    ].join('\n');

    expect(extractMermaidBlocks(markdown)).toEqual([
      { code: 'flowchart TD\n  A --> B', heading: 'Title', line: 3 },
      { code: 'sequenceDiagram\n  A->>B: hi', heading: 'Title', line: 10 }
    ]);
  });

  it('ignores fenced blocks in other languages', () => {
    const markdown = '```js\nconsole.log(1)\n```\n\n```\nplain\n```\n';
    expect(extractMermaidBlocks(markdown)).toEqual([]);
  });

  it('uses the nearest heading above each block', () => {
    const markdown = [
      '# One',
      '```mermaid',
      'pie',
      '```',
      '## Two ##',
      '```mermaid',
      'gantt',
      '```'
    ].join('\n');

    expect(extractMermaidBlocks(markdown).map((block) => block.heading)).toEqual(['One', 'Two']);
  });

  it('leaves the heading undefined when no heading precedes the block', () => {
    expect(extractMermaidBlocks('```mermaid\npie\n```')[0].heading).toBeUndefined();
  });

  it('does not read headings or fences that are inside another code block', () => {
    const markdown = [
      '# Real',
      '````md',
      '# Fake',
      '```mermaid',
      'pie',
      '```',
      '````',
      '```mermaid',
      'gantt',
      '```'
    ].join('\n');

    expect(extractMermaidBlocks(markdown)).toEqual([{ code: 'gantt', heading: 'Real', line: 8 }]);
  });

  it('supports tilde fences, longer fences, info-string extras and any letter case', () => {
    const markdown = [
      '~~~Mermaid',
      'pie',
      '~~~',
      '````mermaid title="x"',
      'gantt',
      '```',
      'still inside',
      '````'
    ].join('\n');

    expect(extractMermaidBlocks(markdown).map((block) => block.code)).toEqual([
      'pie',
      'gantt\n```\nstill inside'
    ]);
  });

  it('removes the indentation of an indented fence, such as one inside a list item', () => {
    const markdown = ['- item', '', '  ```mermaid', '  flowchart TD', '    A --> B', '  ```'].join(
      '\n'
    );
    expect(extractMermaidBlocks(markdown)[0].code).toBe('flowchart TD\n  A --> B');
  });

  it('handles Windows line endings', () => {
    expect(extractMermaidBlocks('```mermaid\r\npie\r\n```\r\n')[0].code).toBe('pie');
  });

  it('reads an unclosed block up to the end of the file', () => {
    expect(extractMermaidBlocks('```mermaid\npie\n  title x')[0].code).toBe('pie\n  title x');
  });

  it('ignores headings inside <details> step data blocks', () => {
    const markdown = [
      '## S1 — Main',
      '```mermaid',
      'sequenceDiagram',
      '  A->>B: hi',
      '```',
      '<details id="S1-1"><summary>S1 › 1 — GET /a</summary>',
      '#### Params',
      '#### Errors',
      '</details>',
      '```mermaid',
      'pie',
      '```'
    ].join('\n');

    const blocks = extractMermaidBlocks(markdown);
    expect(blocks[1]).toMatchObject({ heading: 'S1 — Main', sid: 'S1' });
    expect(blocks[1].sidInherited).toBeUndefined();
  });

  it('closes details depth when </details> appears inline on the same line', () => {
    const markdown = [
      '## S1 — Main',
      '<details id="S1-1"><summary>x</summary>inline body</details>',
      '## S2 — Next',
      '```mermaid',
      'pie',
      '```'
    ].join('\n');

    expect(extractMermaidBlocks(markdown)[0]).toMatchObject({
      heading: 'S2 — Next',
      sid: 'S2'
    });
  });
});
