// Reads and rewrites the layout direction of a Mermaid diagram, so the viewer
// can turn a left-to-right diagram top-down (and back) in the markdown file itself.
import { FENCE, isClosingFence, type MermaidBlock } from './markdownBlocks';

/** `LR` covers LR and RL; `TD` covers TB, TD and BT. */
export type Direction = 'LR' | 'TD';

const FLOWCHART = /^(\s*(?:flowchart-elk|flowchart|graph))(?:[ \t]+(TB|TD|BT|RL|LR)\b)?/;
// These diagrams take a `direction` statement in their body instead of the header.
const STATEMENT_DIAGRAM = /^\s*(?:stateDiagram(?:-v2)?|classDiagram(?:-v2)?|erDiagram)\b/;
const DIRECTION_STATEMENT = /^(\s*direction[ \t]+)(TB|TD|BT|RL|LR)\b/;

const toDirection = (value: string | undefined): Direction =>
  value === 'LR' || value === 'RL' ? 'LR' : 'TD';

/** Index of the diagram's header line, past front matter, blank lines and `%%` comments. */
const headerIndex = (lines: string[]): number => {
  let index = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.findIndex((line, i) => i > 0 && line.trim() === '---');
    index = end === -1 ? lines.length : end + 1;
  }
  while (index < lines.length && (!lines[index].trim() || lines[index].trim().startsWith('%%'))) {
    index++;
  }
  return index;
};

/** Index of the first `direction` statement outside any `{ … }` block, or -1. */
const topLevelDirectionIndex = (lines: string[], from: number): number => {
  let depth = 0;
  for (let index = from; index < lines.length; index++) {
    const line = lines[index];
    if (depth === 0 && DIRECTION_STATEMENT.test(line)) {
      return index;
    }
    depth += (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0);
  }
  return -1;
};

/** The diagram's direction, or `undefined` when its type has none (e.g. sequence). */
export const detectDirection = (code: string): Direction | undefined => {
  const lines = code.split('\n');
  const header = headerIndex(lines);
  const line = lines[header] ?? '';
  const flowchart = FLOWCHART.exec(line);
  if (flowchart) {
    return toDirection(flowchart[2]);
  }
  if (!STATEMENT_DIAGRAM.test(line)) {
    return undefined;
  }
  const statement = topLevelDirectionIndex(lines, header + 1);
  return toDirection(
    statement === -1 ? undefined : DIRECTION_STATEMENT.exec(lines[statement])?.[2]
  );
};

/** `code` laid out in `direction`; unchanged when the diagram type has no direction. */
export const withDirection = (code: string, direction: Direction): string => {
  // TB rather than TD: state and class diagrams only accept TB.
  const value = direction === 'LR' ? 'LR' : 'TB';
  const lines = code.split('\n');
  const header = headerIndex(lines);
  const line = lines[header] ?? '';
  if (FLOWCHART.test(line)) {
    lines[header] = line.replace(FLOWCHART, `$1 ${value}`);
    return lines.join('\n');
  }
  if (!STATEMENT_DIAGRAM.test(line)) {
    return code;
  }
  const statement = topLevelDirectionIndex(lines, header + 1);
  if (statement === -1) {
    lines.splice(header + 1, 0, `  direction ${value}`);
  } else {
    lines[statement] = lines[statement].replace(DIRECTION_STATEMENT, `$1${value}`);
  }
  return lines.join('\n');
};

/**
 * `markdown` with the direction of one ```mermaid block changed in place. Only
 * the direction line of that block changes (or one `direction` line is added),
 * so the file's own formatting and line endings stay as they were.
 */
export const setBlockDirection = (
  markdown: string,
  block: Pick<MermaidBlock, 'line'>,
  direction: Direction
): string => {
  const newline = markdown.includes('\r\n') ? '\r\n' : '\n';
  const lines = markdown.split(/\r?\n/);
  const fence = FENCE.exec(lines[block.line - 1] ?? '');
  if (!fence) {
    throw new Error(`No code fence on line ${block.line}`);
  }
  const start = block.line;
  let end = start;
  while (end < lines.length && !isClosingFence(lines[end], { marker: fence[2] })) {
    end++;
  }
  // Indented fences (inside lists) keep their indent: both regexes allow leading spaces.
  const code = withDirection(lines.slice(start, end).join('\n'), direction);
  lines.splice(start, end - start, ...code.split('\n'));
  return lines.join(newline);
};
