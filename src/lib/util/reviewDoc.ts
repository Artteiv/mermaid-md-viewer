import { FENCE, isClosingFence, type MermaidBlock, type OpenFence } from './markdownBlocks';

/** Data of one diagram step, written as `<details id="S1-2"><summary>…</summary> … </details>`. */
export interface StepDetail {
  /** Markdown between the summary line and `</details>`. */
  body: string;
  id: string;
  title: string;
}

export interface TreeNode {
  children: TreeNode[];
  /** Index into the block list. */
  index: number;
}

/** Key of the data of step `step` in diagram `sid`: `S1-2` (the diagram zooming into it is `S1.2`). */
export const stepKey = (sid: string, step: string): string => `${sid}-${step}`;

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
