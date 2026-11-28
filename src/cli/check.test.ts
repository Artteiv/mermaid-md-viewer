import { describe, expect, it } from 'vitest';
import { checkMarkdown, run } from './check';

const markdown = [
  '## S1 — Good',
  '```mermaid',
  'flowchart TD',
  '  A["1. Start"] --> B',
  '```',
  '## S2 — Broken',
  '```mermaid',
  'flowchart TD',
  '  A --> ',
  '```'
].join('\n');

describe('checkMarkdown', () => {
  it('reports only the blocks that do not parse, with their line', async () => {
    const errors = await checkMarkdown(markdown);
    expect(errors).toHaveLength(1);
    expect(errors[0].block).toMatchObject({ heading: 'S2 — Broken', line: 7 });
    expect(errors[0].message).toContain('Parse error');
  });

  it('exits 1 and names the broken block in the report', async () => {
    const lines: string[] = [];
    const code = await run([{ path: 'doc.md', text: markdown }], (line) => lines.push(line));
    expect(code).toBe(1);
    expect(lines[0]).toBe('doc.md: 1/2 diagrams OK');
    expect(lines[1]).toBe('  doc.md:7 S2 — Broken');
  });

  it('exits 0 when every block parses', async () => {
    const code = await run(
      [{ path: 'ok.md', text: '```mermaid\npie\n "a": 1\n```' }],
      () => undefined
    );
    expect(code).toBe(0);
  });
});
