const SVG_NS = 'http://www.w3.org/2000/svg';
const STEP_LABEL = /^(\d+)\./;

export type StepRefKind = 'both' | 'data' | 'none' | 'zoom';

export interface StepLinkOptions {
  /** Returns the currently selected step key from the host store so cycling stays in sync. */
  getSelectedKey?: () => string | undefined;
  /** Resolves a diagram-local step number (e.g. `2`) to its target key and kind. */
  getStepRef: (step: string) => { key: string; kind: StepRefKind };
  /** Called on double-click to pan/zoom the viewport to the clicked SVG element. */
  onFocusElement?: (element: Element) => void;
  /** Called with the step key to display (may belong to another diagram when matched by API). */
  onSelectKey: (key: string) => void;
  /** Optional resolver matching text (edge labels, node labels) to `<details>` keys by API signature. */
  resolveTextKeys?: (text: string) => string[];
}

const BREAK_TAGS = new Set(['BR', 'DIV', 'LI', 'P', 'TSPAN']);

/** Reads text from an SVG/HTML subtree while preserving spaces across `<br>` and block boundaries. */
const extractReadableText = (root: Element): string => {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === 3) {
      if (node.textContent) {
        parts.push(node.textContent);
      }
      return;
    }
    if (node.nodeType !== 1) {
      return;
    }
    const el = node as Element;
    const isBreak = BREAK_TAGS.has(el.tagName.toUpperCase());
    if (isBreak) {
      parts.push(' ');
    }
    for (const child of el.childNodes) {
      walk(child);
    }
    if (isBreak) {
      parts.push(' ');
    }
  };
  walk(root);
  return parts.join('').replaceAll(/\s+/g, ' ').trim();
};

const safeBBox = (element: SVGGraphicsElement): DOMRect | undefined => {
  try {
    const box = element.getBBox();
    return box.width > 0 || box.height > 0 ? box : undefined;
  } catch {
    return undefined;
  }
};

const createSvgElement = <K extends keyof SVGElementTagNameMap>(
  doc: Document,
  tag: K,
  attrs: Record<string, number | string>
): SVGElementTagNameMap[K] => {
  const el = doc.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attrs)) {
    el.setAttribute(name, String(value));
  }
  return el;
};

/** Finds the primary SVG element bound to `key` for focusing the viewport on it. */
export const findStepElementInSvg = (svg: SVGSVGElement, key: string): Element | undefined => {
  const matches = [...svg.querySelectorAll('[data-step-keys]')].filter((el) =>
    (el.getAttribute('data-step-keys')?.split(' ') ?? []).includes(key)
  );
  return (
    matches.find((el) => el.matches('g.node, g.edgeLabel, text.messageText')) ??
    matches.find((el) => el.matches('circle.step-seq-badge')) ??
    matches[0]
  );
};

/** Highlights every SVG element bound to `selectedKey`, clearing previous selection. */
export const highlightStepInSvg = (svg: SVGSVGElement, selectedKey: string | undefined): void => {
  for (const selected of svg.querySelectorAll('.step-selected')) {
    selected.classList.remove('step-selected');
  }
  if (!selectedKey) {
    return;
  }
  for (const target of svg.querySelectorAll('[data-step-keys]')) {
    const keys = target.getAttribute('data-step-keys')?.split(' ') ?? [];
    if (keys.includes(selectedKey)) {
      target.classList.add('step-selected');
    }
  }
};

const addSequenceBadge = (
  numberEl: SVGTextElement,
  keyAttr: string
): SVGCircleElement | undefined => {
  const parent = numberEl.parentElement;
  if (!parent) {
    return undefined;
  }
  const box = safeBBox(numberEl);
  const cx = box ? box.x + box.width / 2 : Number(numberEl.getAttribute('x') ?? '0');
  const cy = box ? box.y + box.height / 2 : Number(numberEl.getAttribute('y') ?? '0');
  const badge = createSvgElement(numberEl.ownerDocument, 'circle', {
    class: 'step-link step-has-data step-seq-badge',
    cx,
    cy,
    'data-step-keys': keyAttr,
    r: 14
  });
  parent.insertBefore(badge, numberEl);
  return badge;
};

const addNodeBadge = (
  node: SVGGElement,
  keyAttr: string,
  kind: Exclude<StepRefKind, 'none'>
): SVGGElement | undefined => {
  const shape = node.querySelector<SVGGraphicsElement>(':scope > :is(rect, polygon, circle, path)');
  const box = (shape && safeBBox(shape)) ?? safeBBox(node);
  if (!box) {
    return undefined;
  }
  const label = kind === 'zoom' ? '↗' : kind === 'both' ? 'i↗' : 'i';
  const width = label.length > 1 ? 26 : 18;
  const height = 18;
  const x = box.x + box.width - width / 2 - 2;
  const y = box.y - height / 2 + 2;

  const group = createSvgElement(node.ownerDocument, 'g', {
    class: 'step-node-badge',
    'data-step-keys': keyAttr
  });
  const text = createSvgElement(node.ownerDocument, 'text', {
    'dominant-baseline': 'central',
    'text-anchor': 'middle',
    x: x + width / 2,
    y: y + height / 2
  });
  text.textContent = label;
  group.append(
    createSvgElement(node.ownerDocument, 'rect', {
      height,
      rx: 9,
      ry: 9,
      width,
      x,
      y
    }),
    text
  );
  node.append(group);
  return group;
};

/**
 * Makes steps and API references in a rendered diagram clickable and visually distinct:
 * - Sequence diagrams: expands hit target around `text.sequenceNumber` with a badge
 *   circle and binds the matching arrow label (`text.messageText`).
 * - Flowcharts: binds numbered `g.node` blocks (by step or API signature) with a
 *   corner badge, and binds `g.edgeLabel` elements whose text matches an API signature.
 */
export const bindStepLinks = (svg: SVGSVGElement, options: StepLinkOptions): (() => void) => {
  const { getSelectedKey, getStepRef, onFocusElement, onSelectKey, resolveTextKeys } = options;
  const controller = new AbortController();
  const { signal } = controller;
  const injected: Element[] = [];
  const bound: Element[] = [];
  let lastSelectedKey: string | undefined;

  const currentKey = () => (getSelectedKey ? getSelectedKey() : lastSelectedKey);

  const attach = (element: Element, keys: string[], extraClass?: string) => {
    const keyAttr = keys.join(' ');
    element.classList.add('step-link', 'step-has-data');
    if (extraClass) {
      element.classList.add(extraClass);
    }
    element.setAttribute('data-step-keys', keyAttr);
    bound.push(element);
    element.addEventListener(
      'click',
      (event) => {
        event.stopPropagation();
        // Ignore the second click of a double-click so dblclick focuses without cycling/unselecting.
        if (event instanceof MouseEvent && event.detail > 1) {
          return;
        }
        const active = currentKey();
        const currentIndex = active ? keys.indexOf(active) : -1;
        const nextKey = keys[(currentIndex + 1) % keys.length];
        lastSelectedKey = nextKey;
        highlightStepInSvg(svg, nextKey);
        onSelectKey(nextKey);
      },
      { signal }
    );
    element.addEventListener(
      'dblclick',
      (event) => {
        event.stopPropagation();
        event.preventDefault();
        const active = currentKey();
        const activeKey = active && keys.includes(active) ? active : keys[0];
        lastSelectedKey = activeKey;
        highlightStepInSvg(svg, activeKey);
        onSelectKey(activeKey);
        onFocusElement?.(element);
      },
      { signal }
    );
  };

  const sequenceNumbers = [...svg.querySelectorAll<SVGTextElement>('text.sequenceNumber')];
  const messageTexts = [...svg.querySelectorAll<SVGTextElement>('text.messageText')];
  const pairMessages = messageTexts.length === sequenceNumbers.length;

  for (const [index, numberEl] of sequenceNumbers.entries()) {
    const step = numberEl.textContent?.trim() ?? '';
    if (!step) {
      continue;
    }
    const ref = getStepRef(step);
    const matchedKeys =
      ref.kind !== 'none'
        ? [ref.key]
        : pairMessages && resolveTextKeys
          ? resolveTextKeys(extractReadableText(messageTexts[index]))
          : [];
    if (matchedKeys.length === 0) {
      continue;
    }
    const badge = addSequenceBadge(numberEl, matchedKeys.join(' '));
    if (badge) {
      injected.push(badge);
      attach(badge, matchedKeys);
    }
    attach(numberEl, matchedKeys);
    if (pairMessages) {
      attach(messageTexts[index], matchedKeys, 'step-message-link');
    }
  }

  for (const node of svg.querySelectorAll<SVGGElement>('g.node')) {
    const text = extractReadableText(node);
    const step = STEP_LABEL.exec(text)?.[1];
    const ref = step ? getStepRef(step) : undefined;
    if (ref && ref.kind !== 'none') {
      const badge = addNodeBadge(node, ref.key, ref.kind);
      if (badge) {
        injected.push(badge);
      }
      attach(node, [ref.key]);
      continue;
    }
    const apiKeys = resolveTextKeys?.(text) ?? [];
    if (apiKeys.length > 0) {
      const badge = addNodeBadge(node, apiKeys.join(' '), 'data');
      if (badge) {
        injected.push(badge);
      }
      attach(node, apiKeys);
    }
  }

  if (resolveTextKeys) {
    for (const edgeLabel of svg.querySelectorAll<SVGGElement>('g.edgeLabel')) {
      const apiKeys = resolveTextKeys(extractReadableText(edgeLabel));
      if (apiKeys.length > 0) {
        attach(edgeLabel, apiKeys, 'step-edge-link');
      }
    }
  }

  return () => {
    controller.abort();
    for (const el of injected) {
      el.remove();
    }
    for (const el of bound) {
      el.classList.remove(
        'step-link',
        'step-has-data',
        'step-message-link',
        'step-edge-link',
        'step-selected'
      );
      el.removeAttribute('data-step-keys');
    }
  };
};
