import { describe, expect, it } from 'vitest';
import { detectDirection, setBlockDirection, withDirection } from './diagramDirection';
import { extractMermaidBlocks } from './markdownBlocks';

describe('detectDirection', () => {
  it('reads the flowchart header, defaulting to top-down', () => {
    expect(detectDirection('flowchart LR\n  A --> B')).toBe('LR');
    expect(detectDirection('graph RL;\n  A --> B')).toBe('LR');
    expect(detectDirection('flowchart TD\n  A --> B')).toBe('TD');
    expect(detectDirection('flowchart\n  A --> B')).toBe('TD');
  });

  it('skips front matter, blank lines and comments before the header', () => {
    expect(detectDirection('---\ntitle: x\n---\n\n%% note\nflowchart LR\n A')).toBe('LR');
  });

  it('reads the top-level direction statement, not a nested one', () => {
    const code = 'stateDiagram-v2\n  state A {\n    direction LR\n  }\n  direction TB';
    expect(detectDirection(code)).toBe('TD');
    expect(detectDirection('classDiagram\n  direction RL\n  A <|-- B')).toBe('LR');
  });

  it('is undefined for diagrams without a direction', () => {
    expect(detectDirection('sequenceDiagram\n  A->>B: hi')).toBeUndefined();
    expect(detectDirection('pie\n "a": 1')).toBeUndefined();
  });
});

describe('withDirection', () => {
  it('rewrites the flowchart header and keeps the rest of the line', () => {
    expect(withDirection('flowchart LR;\n  A --> B', 'TD')).toBe('flowchart TB;\n  A --> B');
    expect(withDirection('graph\n  A --> B', 'LR')).toBe('graph LR\n  A --> B');
  });

  it('replaces only the top-level direction statement', () => {
    const code = 'stateDiagram-v2\n  state A {\n    direction LR\n  }\n  direction TB';
    expect(withDirection(code, 'LR')).toBe(
      'stateDiagram-v2\n  state A {\n    direction LR\n  }\n  direction LR'
    );
  });

  it('adds a direction statement when there is none', () => {
    expect(withDirection('erDiagram\n  A ||--o{ B : has', 'LR')).toBe(
      'erDiagram\n  direction LR\n  A ||--o{ B : has'
    );
  });

  it('leaves diagrams without a direction unchanged', () => {
    const code = 'sequenceDiagram\n  A->>B: hi';
    expect(withDirection(code, 'LR')).toBe(code);
  });
});

describe('setBlockDirection', () => {
  const markdown = [
    '# Doc',
    '```mermaid',
    'flowchart LR',
    '  A --> B',
    '```',
    '- item',
    '   ```mermaid',
    '   flowchart LR',
    '     C --> D',
    '   ```',
    'end'
  ].join('\r\n');

  it('changes only the direction line of the chosen block, keeping CRLF', () => {
    const [, second] = extractMermaidBlocks(markdown);
    const result = setBlockDirection(markdown, second, 'TD');
    expect(result).toBe(markdown.replace('   flowchart LR', '   flowchart TB'));
    expect(result.split('\r\n')[2]).toBe('flowchart LR');
  });

  it('round-trips: the re-read block has the new direction', () => {
    const [first] = extractMermaidBlocks(markdown);
    const [changed] = extractMermaidBlocks(setBlockDirection(markdown, first, 'TD'));
    expect(detectDirection(changed.code)).toBe('TD');
  });

  it('adds a direction line inside the fence for state diagrams', () => {
    const doc = 'x\n```mermaid\nstateDiagram-v2\n  A --> B\n```\ny';
    const [block] = extractMermaidBlocks(doc);
    expect(setBlockDirection(doc, block, 'LR')).toBe(
      'x\n```mermaid\nstateDiagram-v2\n  direction LR\n  A --> B\n```\ny'
    );
  });
});
