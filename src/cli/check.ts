// Checks the Mermaid syntax of every ```mermaid block in markdown files.
// Bundled with mermaid into docs/cli/check.mjs by `pnpm build:check`, so
// `mermaid-md-viewer check <file.md>...` runs it with Node alone.
import DOMPurify from 'dompurify';
import { extractMermaidBlocks, type MermaidBlock } from '../lib/util/markdownBlocks';

export interface BlockError {
  block: MermaidBlock;
  message: string;
}

// Node has no DOM, so DOMPurify cannot set itself up; parsing never renders HTML,
// so a no-op stand-in is enough for the diagrams that register hooks at load.
if (!DOMPurify.isSupported) {
  DOMPurify.addHook ??= () => undefined;
  DOMPurify.sanitize = ((dirty: string) => dirty) as typeof DOMPurify.sanitize;
}

/** Returns the blocks of `markdown` that do not parse, with the parser's message. */
export const checkMarkdown = async (markdown: string): Promise<BlockError[]> => {
  const { default: mermaid } = await import('mermaid');
  const errors: BlockError[] = [];
  for (const block of extractMermaidBlocks(markdown)) {
    try {
      await mermaid.parse(block.code);
    } catch (error) {
      errors.push({ block, message: error instanceof Error ? error.message : String(error) });
    }
  }
  return errors;
};

/** Prints a report for each file and returns the process exit code. */
export const run = async (
  files: { path: string; text: string }[],
  log: (line: string) => void
): Promise<number> => {
  let failed = 0;
  for (const file of files) {
    const total = extractMermaidBlocks(file.text).length;
    const errors = await checkMarkdown(file.text);
    failed += errors.length;
    log(`${file.path}: ${total - errors.length}/${total} diagrams OK`);
    for (const { block, message } of errors) {
      log(`  ${file.path}:${block.line} ${block.heading ?? ''}`.trimEnd());
      log(message.replace(/^/gm, '    '));
    }
  }
  return failed > 0 ? 1 : 0;
};
