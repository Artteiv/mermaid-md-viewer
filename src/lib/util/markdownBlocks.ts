export interface MermaidBlock {
  code: string;
  /** Text of the nearest heading above the block, if any. */
  heading?: string;
  /** 1-based line of the opening fence in the markdown file. */
  line: number;
  /** Review id such as `S1.4`, from the block's heading or, failing that, the nearest tagged heading above it. */
  sid?: string;
  /** Set when `sid` comes from a parent heading, not the block's own heading. */
  sidInherited?: true;
}

export const FENCE = /^(\s*)(`{3,}|~{3,})\s*(\S*)/;
const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
const SID = /^(S\d+(?:\.\d+)*)\b/;
const DETAILS_OPEN_TAG = /^\s*<details(?:\s|>|$)/i;
const DETAILS_CLOSE_TAG = /^\s*<\/details\s*>/i;

export interface OpenFence {
  indent: number;
  isMermaid: boolean;
  line: number;
  lines: string[];
  marker: string;
}

export const isClosingFence = (text: string, open: Pick<OpenFence, 'marker'>): boolean => {
  const trimmed = text.trim();
  return (
    trimmed.length >= open.marker.length &&
    trimmed[0] === open.marker[0] &&
    trimmed === trimmed[0].repeat(trimmed.length)
  );
};

const stripIndent = (text: string, indent: number): string => {
  let index = 0;
  while (index < indent && index < text.length && (text[index] === ' ' || text[index] === '\t')) {
    index++;
  }
  return text.slice(index);
};

/**
 * Finds every fenced code block whose language is `mermaid` in a markdown
 * document. Fences nested inside another code block are not treated as blocks.
 */
export const extractMermaidBlocks = (markdown: string): MermaidBlock[] => {
  const blocks: MermaidBlock[] = [];
  let heading: string | undefined;
  let open: OpenFence | undefined;
  let detailsDepth = 0;
  // Headings above the current line, outermost first.
  let headings: { level: number; sid?: string }[] = [];

  const close = (fence: OpenFence) => {
    if (!fence.isMermaid) {
      return;
    }
    const block: MermaidBlock = {
      code: fence.lines.join('\n').trimEnd(),
      heading,
      line: fence.line
    };
    const tagged = headings.findLast((entry) => entry.sid);
    if (tagged) {
      block.sid = tagged.sid;
      if (tagged !== headings.at(-1)) {
        block.sidInherited = true;
      }
    }
    blocks.push(block);
  };

  for (const [index, text] of markdown.split(/\r?\n/).entries()) {
    if (open) {
      if (isClosingFence(text, open)) {
        close(open);
        open = undefined;
      } else {
        open.lines.push(stripIndent(text, open.indent));
      }
      continue;
    }

    const fence = FENCE.exec(text);
    if (fence) {
      const [, indent, marker, language] = fence;
      open = {
        indent: indent.length,
        isMermaid: language.toLowerCase() === 'mermaid',
        line: index + 1,
        lines: [],
        marker
      };
      continue;
    }

    if (DETAILS_OPEN_TAG.test(text)) {
      detailsDepth++;
      if (DETAILS_CLOSE_TAG.test(text)) {
        detailsDepth = Math.max(0, detailsDepth - 1);
      }
      continue;
    }
    if (DETAILS_CLOSE_TAG.test(text)) {
      detailsDepth = Math.max(0, detailsDepth - 1);
      continue;
    }
    if (detailsDepth > 0) {
      continue;
    }

    const headingMatch = HEADING.exec(text);
    if (headingMatch) {
      const [, hashes, text] = headingMatch;
      heading = text;
      headings = headings.filter((entry) => entry.level < hashes.length);
      headings.push({ level: hashes.length, sid: SID.exec(text)?.[1] });
    }
  }

  if (open) {
    close(open);
  }
  return blocks;
};
