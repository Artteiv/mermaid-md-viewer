import DOMPurify from 'dompurify';
import { Marked } from 'marked';

/**
 * Renders markdown to sanitized HTML. The file may come from anywhere, so
 * everything goes through DOMPurify. `mermaidBlock` replaces each ```mermaid
 * fence, numbered in file order, with its own HTML.
 */
export const renderMarkdown = (
  markdown: string,
  mermaidBlock?: (index: number) => string
): string => {
  let index = 0;
  const marked = new Marked({
    renderer: {
      code({ lang }) {
        return lang === 'mermaid' && mermaidBlock ? mermaidBlock(index++) : false;
      }
    }
  });
  return DOMPurify.sanitize(marked.parse(markdown, { async: false }));
};
