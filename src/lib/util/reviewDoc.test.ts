import { describe, expect, it } from 'vitest';
import { extractMermaidBlocks } from './markdownBlocks';
import {
  buildApiStepIndex,
  buildBlockTree,
  extractApiSignatures,
  extractStepDetails,
  resolveApiStepKeys,
  resolveReloadedBlockIndex,
  stepKey,
  stepRefsForBlock
} from './reviewDoc';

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

describe('stepRefsForBlock', () => {
  it('merges step details and direct zoom diagrams sorted numerically', () => {
    const markdown = [
      '## S1 — Main',
      ...fence('sequenceDiagram\n  autonumber\n  A->>B: x'),
      '<details id="S1-11"><summary>S1 › 11 — Deep-link</summary>\nbody\n</details>',
      '<details id="S1-2"><summary>S1 › 2 — GET /questions</summary>\nbody\n</details>',
      '### S1.2 — Zoom step 2',
      ...fence('flowchart TD\n  A-->B'),
      '### S1.5 — Zoom only',
      ...fence('flowchart TD\n  C-->D'),
      '#### S1.5.1 — Deeper zoom (not direct child of S1)',
      ...fence('flowchart TD\n  E-->F')
    ].join('\n');

    const blocks = extractMermaidBlocks(markdown);
    const steps = extractStepDetails(markdown);
    expect(stepRefsForBlock('S1', steps, blocks)).toEqual([
      {
        detail: steps['S1-2'],
        key: 'S1-2',
        label: 'GET /questions',
        step: '2',
        zoomIndex: 1,
        zoomSid: 'S1.2'
      },
      {
        detail: undefined,
        key: 'S1-5',
        label: 'Zoom only',
        step: '5',
        zoomIndex: 2,
        zoomSid: 'S1.5'
      },
      {
        detail: steps['S1-11'],
        key: 'S1-11',
        label: 'Deep-link',
        step: '11',
        zoomIndex: -1,
        zoomSid: undefined
      }
    ]);
  });

  it('includes cross-diagram API references from block code without duplicates', () => {
    const markdown = [
      '## S0 — Container',
      ...fence('flowchart LR\n  W2 -->|"GET /v1/admin/questions + /facets"| A1'),
      '## S1 — List',
      ...fence('sequenceDiagram\n  autonumber\n  A->>B: GET /v1/admin/questions'),
      '<details id="S1-2"><summary>S1 › 2 — GET /v1/admin/questions</summary>\nbody\n</details>',
      '<details id="S1-6"><summary>S1 › 6 — GET /v1/admin/questions/facets</summary>\nbody\n</details>'
    ].join('\n');

    const blocks = extractMermaidBlocks(markdown);
    const steps = extractStepDetails(markdown);
    expect(stepRefsForBlock('S0', steps, blocks, blocks[0].code)).toEqual([
      {
        detail: steps['S1-2'],
        key: 'S1-2',
        label: 'GET /v1/admin/questions',
        step: 'API',
        zoomIndex: -1,
        zoomSid: undefined
      },
      {
        detail: steps['S1-6'],
        key: 'S1-6',
        label: 'GET /v1/admin/questions/facets',
        step: 'API',
        zoomIndex: -1,
        zoomSid: undefined
      }
    ]);
  });
});

describe('API signature extraction and resolution', () => {
  it('expands combined shorthand paths with and without overlapping segments', () => {
    expect(extractApiSignatures('GET /v1/admin/questions + /facets')).toEqual([
      'GET /v1/admin/questions',
      'GET /v1/admin/questions/facets'
    ]);
    expect(extractApiSignatures('GET /v1/admin/questions/:id + /:id/usage')).toEqual([
      'GET /v1/admin/questions/:id',
      'GET /v1/admin/questions/:id/usage'
    ]);
  });

  it('stops path extraction before opening brackets/parens and handles br tags', () => {
    expect(extractApiSignatures('2. GET /v1/admin/questions/facets(đặt trước :id)')).toEqual([
      'GET /v1/admin/questions/facets'
    ]);
    expect(extractApiSignatures('10. GET /v1/admin/question-groups/:id(+ imageMedia)')).toEqual([
      'GET /v1/admin/question-groups/:id'
    ]);
    expect(
      extractApiSignatures(
        '5. GET /v1/admin/questions/:id + /:id/usage<br/>PATCH /v1/admin/questions/:id'
      )
    ).toEqual([
      'GET /v1/admin/questions/:id',
      'GET /v1/admin/questions/:id/usage',
      'PATCH /v1/admin/questions/:id'
    ]);
  });

  it('preserves {id} params, strips pipe/trailing punctuation, ignores lowercase prose, and keeps full +paths', () => {
    expect(extractApiSignatures('GET /users/{id}')).toEqual(['GET /users/{id}']);
    expect(extractApiSignatures('A -->|GET /users| B')).toEqual(['GET /users']);
    expect(extractApiSignatures('Gọi GET /users. hoặc POST /v1/items;')).toEqual([
      'GET /users',
      'POST /v1/items'
    ]);
    expect(extractApiSignatures('we get /tmp files and post /notes')).toEqual([]);
    expect(extractApiSignatures('GET /v1/orders + /v1/stats')).toEqual([
      'GET /v1/orders',
      'GET /v1/stats'
    ]);
  });

  it('indexes step details by API signature and resolves keys from edge text', () => {
    const steps = extractStepDetails(
      [
        '<details id="S2-3"><summary>S2 › 3 — GET /v1/admin/questions/:id</summary>\na\n</details>',
        '<details id="S2-5"><summary>S2 › 5 — GET /v1/admin/questions/:id/usage</summary>\nb\n</details>'
      ].join('\n')
    );
    const index = buildApiStepIndex(steps);
    expect(resolveApiStepKeys('GET /v1/admin/questions/:id + /:id/usage', index)).toEqual([
      'S2-3',
      'S2-5'
    ]);
  });
});

describe('resolveReloadedBlockIndex', () => {
  it('stays on the second block under the same heading when reloading in place', () => {
    const blocks = extractMermaidBlocks(
      ['## S1 — Flow', ...fence('pie'), ...fence('gantt')].join('\n')
    );
    expect(resolveReloadedBlockIndex(blocks[1], 1, blocks)).toBe(1);
  });

  it('follows the same sid when a new block is inserted above it', () => {
    const before = extractMermaidBlocks(['## S2 — Target', ...fence('pie')].join('\n'));
    const after = extractMermaidBlocks(
      ['## S1 — Added', ...fence('gantt'), '## S2 — Target', ...fence('pie')].join('\n')
    );
    expect(resolveReloadedBlockIndex(before[0], 0, after)).toBe(1);
  });
});
