export interface MermaidBlock {
  code: string;
  /** Text of the nearest heading above the block, if any. */
  heading?: string;
  /** 1-based line of the opening fence in the markdown file. */
  line: number;
}

const FENCE = /^(\s*)(`{3,}|~{3,})\s*(\S*)/;
const HEADING = /^ {0,3}#{1,6}\s+(.*?)(?:\s+#+)?\s*$/;

interface OpenFence {
  indent: number;
  isMermaid: boolean;
  line: number;
  lines: string[];
  marker: string;
}

const isClosingFence = (text: string, open: OpenFence): boolean => {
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

  const close = (fence: OpenFence) => {
    if (fence.isMermaid) {
      blocks.push({ code: fence.lines.join('\n').trimEnd(), heading, line: fence.line });
    }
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

    const headingMatch = HEADING.exec(text);
    if (headingMatch) {
      heading = headingMatch[1];
    }
  }

  if (open) {
    close(open);
  }
  return blocks;
};
