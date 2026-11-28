import { FENCE, isClosingFence, type MermaidBlock, type OpenFence } from './markdownBlocks';

/** Data of one diagram step, written as `<details id="S1-2"><summary>…</summary> … </details>`. */
export interface StepDetail {
  /** Markdown between the summary line and `</details>`. */
  body: string;
  id: string;
  title: string;
}

/** One step of a diagram that carries `<details>` data, a zoom-in diagram, or both. */
export interface StepRef {
  detail?: StepDetail;
  /** Key in `steps`, e.g. `S1-2`. */
  key: string;
  /** Short label without the leading `S1 › 2 — ` prefix. */
  label: string;
  /** Step number string, e.g. `2`. */
  step: string;
  /** Index of the zoom-in diagram (`S1.2`) in `blocks`, or `-1`. */
  zoomIndex: number;
  /** Sid of the zoom-in diagram, e.g. `S1.2`. */
  zoomSid?: string;
}

export interface TreeNode {
  children: TreeNode[];
  /** Index into the block list. */
  index: number;
}

/** Key of the data of step `step` in diagram `sid`: `S1-2` (the diagram zooming into it is `S1.2`). */
export const stepKey = (sid: string, step: string): string => `${sid}-${step}`;

const API_BASE_RE = /\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\/[^\s,()+?"'`<>|[\]]*)/g;
const API_PLUS_SUFFIX_RE = /^\s*\+\s*(\/[^\s,()+?"'`<>|[\]]*)/;

const cleanApiPath = (raw: string): string =>
  raw.replace(/[.,;:]+$/, '').replace(/\/+$/, '') || '/';

const joinApiPath = (basePath: string, suffix: string): string => {
  const firstSegment = /^\/[^/]*/.exec(suffix)?.[0];
  const baseRoot = /^\/[^/]*/.exec(basePath)?.[0];
  if (
    firstSegment &&
    baseRoot &&
    firstSegment === baseRoot &&
    suffix.length > firstSegment.length
  ) {
    return suffix;
  }
  if (firstSegment && basePath.endsWith(firstSegment)) {
    return `${basePath.slice(0, -firstSegment.length)}${suffix}`;
  }
  return `${basePath.replace(/\/+$/, '')}${suffix}`;
};

/**
 * Extracts normalized HTTP endpoint signatures (`METHOD /path`) from free text,
 * expanding combined shorthand such as `GET /v1/admin/questions + /facets` or
 * `GET /v1/admin/questions/:id + /:id/usage`.
 */
export const extractApiSignatures = (text: string): string[] => {
  const normalized = text.replaceAll(/<br\s*\/?>/gi, ' ').replaceAll(/\s+/g, ' ');
  const results: string[] = [];
  const seen = new Set<string>();
  const add = (signature: string) => {
    if (!seen.has(signature)) {
      seen.add(signature);
      results.push(signature);
    }
  };

  for (const match of normalized.matchAll(API_BASE_RE)) {
    const method = match[1];
    const basePath = cleanApiPath(match[2]);
    add(`${method} ${basePath}`);

    let cursor = (match.index ?? 0) + match[0].length;
    while (cursor < normalized.length) {
      const plus = API_PLUS_SUFFIX_RE.exec(normalized.slice(cursor));
      if (!plus) {
        break;
      }
      const suffix = cleanApiPath(plus[1]);
      if (suffix !== '/') {
        add(`${method} ${joinApiPath(basePath, suffix)}`);
      }
      cursor += plus[0].length;
    }
  }
  return results;
};

/** Maps each `METHOD /path` found in `<details><summary>` titles to its step key. */
export const buildApiStepIndex = (steps: Record<string, StepDetail>): Record<string, string> => {
  const index: Record<string, string> = {};
  for (const [key, detail] of Object.entries(steps)) {
    for (const signature of extractApiSignatures(detail.title)) {
      index[signature] ??= key;
    }
  }
  return index;
};

/** Resolves all unique step keys whose API signature appears in `text`. */
export const resolveApiStepKeys = (text: string, apiIndex: Record<string, string>): string[] => {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (const signature of extractApiSignatures(text)) {
    const key = apiIndex[signature];
    if (key && !seen.has(key)) {
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
};

const DETAILS_OPEN = /^\s*<details\s+id="([^"]+)"[^>]*>\s*(?:<summary>(.*?)<\/summary>)?\s*$/;
const DETAILS_CLOSE = /^\s*<\/details>\s*$/;
const SUMMARY = /^\s*<summary>(.*?)<\/summary>\s*$/;

/** Finds every `<details id>` step block outside code fences. */
export const extractStepDetails = (markdown: string): Record<string, StepDetail> => {
  const steps: Record<string, StepDetail> = {};
  let fence: Pick<OpenFence, 'marker'> | undefined;
  let step: { id: string; lines: string[]; title?: string } | undefined;

  for (const text of markdown.split(/\r?\n/)) {
    if (fence) {
      if (isClosingFence(text, fence)) {
        fence = undefined;
      }
      step?.lines.push(text);
      continue;
    }
    if (step && DETAILS_CLOSE.test(text)) {
      steps[step.id] = {
        body: step.lines.join('\n').trimEnd(),
        id: step.id,
        title: step.title ?? step.id
      };
      step = undefined;
      continue;
    }
    const opened = step ? undefined : DETAILS_OPEN.exec(text);
    if (opened) {
      step = { id: opened[1], lines: [], title: opened[2]?.trim() || undefined };
      continue;
    }
    // Prettier moves the summary to its own line.
    const summary = step && !step.title && step.lines.length === 0 ? SUMMARY.exec(text) : undefined;
    if (step && summary) {
      step.title = summary[1].trim();
      continue;
    }
    const fenceMatch = FENCE.exec(text);
    if (fenceMatch) {
      fence = { marker: fenceMatch[2] };
    }
    step?.lines.push(text);
  }
  return steps;
};

/** Index of the block whose own heading carries `sid`, or -1. */
export const blockIndexBySid = (blocks: MermaidBlock[], sid: string): number =>
  blocks.findIndex((block) => block.sid === sid && !block.sidInherited);

/**
 * Picks which block to keep selected after Reload: stays at `previousIndex` if
 * the block there still matches the previous identity (preserving position when
 * multiple diagrams share a heading), otherwise follows `sid`, `heading` or `code`.
 */
export const resolveReloadedBlockIndex = (
  previous: MermaidBlock | undefined,
  previousIndex: number,
  nextBlocks: MermaidBlock[]
): number => {
  if (nextBlocks.length === 0) {
    return 0;
  }
  if (!previous) {
    return previousIndex < nextBlocks.length ? previousIndex : 0;
  }
  const atSameIndex = nextBlocks[previousIndex];
  if (atSameIndex && atSameIndex.sid === previous.sid && atSameIndex.heading === previous.heading) {
    return previousIndex;
  }
  if (previous.sid && !previous.sidInherited) {
    const bySid = nextBlocks.findIndex((b) => b.sid === previous.sid && !b.sidInherited);
    if (bySid !== -1) {
      return bySid;
    }
  }
  const byCode = nextBlocks.findIndex((b) => b.code === previous.code);
  if (byCode !== -1) {
    return byCode;
  }
  if (previous.heading) {
    const byHeading = nextBlocks.findIndex((b) => b.heading === previous.heading);
    if (byHeading !== -1) {
      return byHeading;
    }
  }
  return previousIndex < nextBlocks.length ? previousIndex : 0;
};

const STEP_TITLE_PREFIX = /^S\d+(?:\.\d+)*\s*[›>]\s*\d+\s*[—–-]\s*/;
const ZOOM_HEADING_PREFIX = /^S\d+(?:\.\d+)*\s*[—–.:-]\s*/;

const shortStepLabel = (
  detail: StepDetail | undefined,
  zoomBlock: MermaidBlock | undefined,
  zoomSid: string | undefined,
  step: string
): string => {
  if (detail) {
    return detail.title.replace(STEP_TITLE_PREFIX, '').trim() || detail.title;
  }
  if (zoomBlock?.heading) {
    return zoomBlock.heading.replace(ZOOM_HEADING_PREFIX, '').trim() || zoomBlock.heading;
  }
  return zoomSid ?? `Step ${step}`;
};

/**
 * Lists every step of diagram `sid` that has `<details>` data or a direct
 * zoom-in diagram (`S1.2`), sorted numerically by step number, followed by any
 * cross-diagram API `<details>` referenced in `blockCode`.
 */
export const stepRefsForBlock = (
  sid: string | undefined,
  steps: Record<string, StepDetail>,
  blocks: MermaidBlock[],
  blockCode = '',
  apiIndex: Record<string, string> = buildApiStepIndex(steps)
): StepRef[] => {
  const stepNumbers = new Set<string>();
  if (sid) {
    const detailPrefix = `${sid}-`;
    for (const key of Object.keys(steps)) {
      if (key.startsWith(detailPrefix)) {
        const step = key.slice(detailPrefix.length);
        if (/^\d+$/.test(step)) {
          stepNumbers.add(step);
        }
      }
    }
    const zoomPrefix = `${sid}.`;
    for (const block of blocks) {
      if (!block.sid || block.sidInherited || !block.sid.startsWith(zoomPrefix)) {
        continue;
      }
      const step = block.sid.slice(zoomPrefix.length);
      if (/^\d+$/.test(step)) {
        stepNumbers.add(step);
      }
    }
  }
  const refs = sid
    ? [...stepNumbers]
        .toSorted((a, b) => Number(a) - Number(b))
        .map((step): StepRef => {
          const key = stepKey(sid, step);
          const detail = steps[key];
          const zoomSid = `${sid}.${step}`;
          const zoomIndex = blockIndexBySid(blocks, zoomSid);
          return {
            detail,
            key,
            label: shortStepLabel(
              detail,
              zoomIndex === -1 ? undefined : blocks[zoomIndex],
              zoomSid,
              step
            ),
            step,
            zoomIndex,
            zoomSid: zoomIndex === -1 ? undefined : zoomSid
          };
        })
    : [];

  if (blockCode) {
    const existingKeys = new Set(refs.map((ref) => ref.key));
    for (const key of resolveApiStepKeys(blockCode, apiIndex)) {
      if (existingKeys.has(key)) {
        continue;
      }
      const detail = steps[key];
      if (!detail) {
        continue;
      }
      existingKeys.add(key);
      refs.push({
        detail,
        key,
        label: shortStepLabel(detail, undefined, undefined, key),
        step: 'API',
        zoomIndex: -1,
        zoomSid: undefined
      });
    }
  }
  return refs;
};

/**
 * Nests blocks by sid: `S0.5` under `S0`, `S1.7.5` under `S1` when `S1.7`
 * has no diagram. A block under an untagged heading goes under the block of
 * the tagged heading above it. Blocks without a parent stay at the root, in
 * file order.
 */
export const buildBlockTree = (blocks: MermaidBlock[]): TreeNode[] => {
  const nodes = blocks.map((_, index): TreeNode => ({ children: [], index }));
  const ownerOf = (sid: string) => blockIndexBySid(blocks, sid);

  const parentOf = (block: MermaidBlock): number => {
    if (!block.sid) {
      return -1;
    }
    if (block.sidInherited) {
      const owner = ownerOf(block.sid);
      if (owner !== -1) {
        return owner;
      }
    }
    const parts = block.sid.split('.');
    while (parts.length > 1) {
      parts.pop();
      const owner = ownerOf(parts.join('.'));
      if (owner !== -1) {
        return owner;
      }
    }
    return -1;
  };

  const roots: TreeNode[] = [];
  for (const [index, block] of blocks.entries()) {
    const parent = parentOf(block);
    (parent === -1 ? roots : nodes[parent].children).push(nodes[index]);
  }
  return roots;
};
