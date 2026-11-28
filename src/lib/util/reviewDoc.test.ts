import { describe, expect, it } from 'vitest';
import { extractMermaidBlocks } from './markdownBlocks';
import { buildBlockTree, extractStepDetails, stepKey } from './reviewDoc';

const fence = (code: string) => ['```mermaid', code, '```'];

describe('extractMermaidBlocks sid', () => {
  it('extracts sid from heading', () => {
    const markdown = [
      '## S1 — Lọc',
      ...fence('pie'),
      '### S1.7. Đọc đề',
      ...fence('pie'),
      '## Kết luận',
      ...fence('pie')
    ].join('\n');
    expect(extractMermaidBlocks(markdown).map((block) => block.sid)).toEqual([
      'S1',
      'S1.7',
      undefined
    ]);
  });

  it('inherits sid from parent heading', () => {
    const markdown = ['## S5. Dữ liệu', '### Bảng', ...fence('pie')].join('\n');
    expect(extractMermaidBlocks(markdown)[0]).toMatchObject({ sid: 'S5', sidInherited: true });
  });
});

describe('buildBlockTree', () => {
  it('builds tree by sid', () => {
    const markdown = [
      '## S0',
      ...fence('pie'),
      '## S1',
      ...fence('pie'),
      '## S0.5',
      ...fence('pie'),
      '## S1.7.5',
      ...fence('pie'),
      '## Ghi chú',
      ...fence('pie')
    ].join('\n');
    expect(buildBlockTree(extractMermaidBlocks(markdown))).toEqual([
      { children: [{ children: [], index: 2 }], index: 0 },
      { children: [{ children: [], index: 3 }], index: 1 },
      { children: [], index: 4 }
    ]);
  });

  it('puts a block under an untagged heading below the block of its tagged parent heading', () => {
    const markdown = ['## S5', ...fence('pie'), '### Bảng', ...fence('pie')].join('\n');
    expect(buildBlockTree(extractMermaidBlocks(markdown))).toEqual([
      { children: [{ children: [], index: 1 }], index: 0 }
    ]);
  });

  it('keeps a flat list when no heading has a sid', () => {
    const markdown = ['# A', ...fence('pie'), '# B', ...fence('pie')].join('\n');
    expect(buildBlockTree(extractMermaidBlocks(markdown))).toEqual([
      { children: [], index: 0 },
      { children: [], index: 1 }
    ]);
  });
});

describe('extractStepDetails', () => {
  it('extracts step details', () => {
    const markdown = [
      '<details id="S1-2"><summary>S1 › 2 — GET /questions</summary>',
      '',
      '```json',
      '{ "a": 1 }',
      '```',
      '</details>'
    ].join('\n');
    expect(extractStepDetails(markdown)).toEqual({
      'S1-2': { body: '\n```json\n{ "a": 1 }\n```', id: 'S1-2', title: 'S1 › 2 — GET /questions' }
    });
  });

  it('reads a summary on the line after the opening tag, as prettier writes it', () => {
    const markdown = [
      '<details id="S2-5">',
      '  <summary>S2 › 5 — usage</summary>',
      '',
      'body',
      '</details>'
    ].join('\n');
    expect(extractStepDetails(markdown)['S2-5']).toEqual({
      body: '\nbody',
      id: 'S2-5',
      title: 'S2 › 5 — usage'
    });
  });

  it('ignores details inside code fences', () => {
    const markdown = [
      '```html',
      '<details id="S1-2"><summary>x</summary>',
      '</details>',
      '```'
    ].join('\n');
    expect(extractStepDetails(markdown)).toEqual({});
  });

  it('builds the step key', () => {
    expect(stepKey('S1.4', '3')).toBe('S1.4-3');
  });
});
