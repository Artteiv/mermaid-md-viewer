import { describe, expect, it, vi } from 'vitest';
import { buildApiStepIndex, extractStepDetails, resolveApiStepKeys } from './reviewDoc';
import { bindStepLinks, findStepElementInSvg, highlightStepInSvg } from './stepLinks';

const SVG_NS = 'http://www.w3.org/2000/svg';

const createSvg = (markup: string): SVGSVGElement => {
  const host = document.createElement('div');
  host.innerHTML = `<svg xmlns="${SVG_NS}">${markup}</svg>`;
  return host.firstElementChild as SVGSVGElement;
};

describe('bindStepLinks', () => {
  it('binds sequence numbers, adds hit-area badges, and binds matching message labels', () => {
    const svg = createSvg(`
      <g>
        <text class="messageText">Step one</text>
        <text class="messageText">GET /usage</text>
        <text class="sequenceNumber" x="10" y="20">1</text>
        <text class="sequenceNumber" x="10" y="60">2</text>
      </g>
    `);
    const onSelectKey = vi.fn();
    bindStepLinks(svg, {
      getStepRef: (step) => ({ key: `S1-${step}`, kind: step === '2' ? 'data' : 'none' }),
      onSelectKey
    });

    expect(svg.querySelectorAll('circle.step-seq-badge')).toHaveLength(1);
    const messages = svg.querySelectorAll('text.messageText');
    expect(messages[0].classList.contains('step-link')).toBe(false);
    expect(messages[1].classList.contains('step-message-link')).toBe(true);

    messages[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onSelectKey).toHaveBeenCalledWith('S1-2');
    expect(messages[1].classList.contains('step-selected')).toBe(true);
    expect(svg.querySelector('circle.step-seq-badge')?.classList.contains('step-selected')).toBe(
      true
    );
  });

  it('binds flowchart nodes by step number or API signature and binds edge labels', () => {
    const svg = createSvg(`
      <g class="node"><rect width="100" height="40"/><text>1. Plain</text></g>
      <g class="node"><rect width="100" height="40"/><text>3. GET /v1/admin/questions/:id/usage</text></g>
      <g class="node"><rect width="100" height="40"/><text>5. API</text></g>
      <g class="edgeLabel"><g class="label"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span class="edgeLabel">GET /v1/admin/questions + /facets</span></div></foreignObject></g></g>
    `);
    const onSelectKey = vi.fn();
    bindStepLinks(svg, {
      getStepRef: (step) => ({ key: `S0-${step}`, kind: step === '5' ? 'zoom' : 'none' }),
      onSelectKey,
      resolveTextKeys: (text) => {
        if (text.includes('/usage')) {
          return ['S2-5'];
        }
        if (text.includes('/facets')) {
          return ['S1-2', 'S1-6'];
        }
        return [];
      }
    });

    const nodes = svg.querySelectorAll('g.node');
    expect(nodes[0].classList.contains('step-link')).toBe(false);
    expect(nodes[1].classList.contains('step-link')).toBe(true);
    expect(nodes[2].classList.contains('step-link')).toBe(true);

    nodes[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S2-5');

    const edgeLabel = svg.querySelector('g.edgeLabel');
    expect(edgeLabel?.classList.contains('step-edge-link')).toBe(true);
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S1-2');
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S1-6');
  });

  it('syncs highlight when highlightStepInSvg is called from outside', () => {
    const svg = createSvg(`
      <g>
        <text class="messageText">One</text>
        <text class="messageText">Two</text>
        <text class="sequenceNumber" x="10" y="20">1</text>
        <text class="sequenceNumber" x="10" y="60">2</text>
      </g>
    `);
    bindStepLinks(svg, {
      getStepRef: (step) => ({ key: `S1-${step}`, kind: 'data' }),
      onSelectKey: vi.fn()
    });

    highlightStepInSvg(svg, 'S1-1');
    expect(svg.querySelectorAll('.step-selected').length).toBeGreaterThan(0);
    highlightStepInSvg(svg, undefined);
    expect(svg.querySelectorAll('.step-selected')).toHaveLength(0);
  });

  it('focuses on double-click without cycling selection and finds primary element by key', () => {
    const svg = createSvg(`
      <g class="edgeLabel"><g class="label"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span class="edgeLabel">GET /v1/admin/questions + /facets</span></div></foreignObject></g></g>
    `);
    const onSelectKey = vi.fn();
    const onFocusElement = vi.fn();
    bindStepLinks(svg, {
      getStepRef: () => ({ key: '', kind: 'none' }),
      onFocusElement,
      onSelectKey,
      resolveTextKeys: () => ['S1-2', 'S1-6']
    });

    const edgeLabel = svg.querySelector('g.edgeLabel');
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 2 }));
    edgeLabel?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));

    expect(onSelectKey).toHaveBeenLastCalledWith('S1-2');
    expect(onFocusElement).toHaveBeenCalledWith(edgeLabel);
    expect(findStepElementInSvg(svg, 'S1-6')).toBe(edgeLabel);
  });

  it('preserves word boundaries across <br> inside flowchart nodes and edge labels', () => {
    const steps = extractStepDetails(
      [
        '<details id="S1-2"><summary>S1 › 2 — GET /v1/admin/questions/units</summary>\na\n</details>',
        '<details id="S1-8"><summary>S1 › 8 — GET /v1/admin/questions/facets</summary>\nb\n</details>',
        '<details id="S2-5"><summary>S2 › 5 — GET /v1/admin/question-groups/:id/usage</summary>\nc\n</details>'
      ].join('\n')
    );
    const apiIndex = buildApiStepIndex(steps);
    const svg = createSvg(`
      <g class="node"><rect width="120" height="50"/><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel"><p>2. GET /v1/admin/questions/facets<br>(đặt trước :id)</p></span></div></foreignObject></g>
      <g class="node"><rect width="120" height="50"/><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span class="nodeLabel"><p>3. GET /v1/admin/questions/units<br>đặt trước :id</p></span></div></foreignObject></g>
      <g class="edgeLabel"><g class="label"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span class="edgeLabel">GET /v1/admin/question-groups/:id/usage<br>gom theo đề</span></div></foreignObject></g></g>
    `);
    const onSelectKey = vi.fn();
    bindStepLinks(svg, {
      getStepRef: () => ({ key: '', kind: 'none' }),
      onSelectKey,
      resolveTextKeys: (text) => resolveApiStepKeys(text, apiIndex)
    });

    const nodes = svg.querySelectorAll('g.node');
    expect(nodes[0].classList.contains('step-link')).toBe(true);
    expect(nodes[1].classList.contains('step-link')).toBe(true);
    const edgeLabel = svg.querySelector('g.edgeLabel');
    expect(edgeLabel?.classList.contains('step-edge-link')).toBe(true);

    nodes[0].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S1-8');
    nodes[1].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S1-2');
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S2-5');
  });

  it('cleans up badges and listeners on re-bind and syncs cycling with external selection', () => {
    const svg = createSvg(`
      <g>
        <text class="messageText">GET /v1/a</text>
        <text class="sequenceNumber" x="10" y="20">1</text>
      </g>
      <g class="edgeLabel"><g class="label"><foreignObject><div xmlns="http://www.w3.org/1999/xhtml"><span class="edgeLabel">GET /v1/a + /b</span></div></foreignObject></g></g>
    `);
    let selectedKey: string | undefined = 'S1-1';
    const onSelectKey = vi.fn((key: string) => {
      selectedKey = key;
    });

    const cleanup = bindStepLinks(svg, {
      getSelectedKey: () => selectedKey,
      getStepRef: (step) => ({ key: `S1-${step}`, kind: 'data' }),
      onSelectKey,
      resolveTextKeys: () => ['S1-1', 'S1-2']
    });

    // External selection is already S1-1, so first click on combined edge should advance to S1-2.
    const edgeLabel = svg.querySelector('g.edgeLabel');
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S1-2');

    // Click once more to select S1-1, then clear external selection to undefined:
    // next click must start fresh at keys[0] (S1-1), NOT advance to S1-2 via stale lastSelectedKey.
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S1-1');
    selectedKey = undefined;
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onSelectKey).toHaveBeenLastCalledWith('S1-1');

    // Cleanup removes injected badges and aborts old listeners (simulating Reload with removed details).
    cleanup();
    expect(svg.querySelectorAll('circle.step-seq-badge')).toHaveLength(0);
    expect(edgeLabel?.classList.contains('step-edge-link')).toBe(false);
    onSelectKey.mockClear();
    edgeLabel?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    expect(onSelectKey).not.toHaveBeenCalled();
  });
});
