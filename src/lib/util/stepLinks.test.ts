import { describe, expect, it, vi } from 'vitest';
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
});
